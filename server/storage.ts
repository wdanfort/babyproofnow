import {
  users,
  type User,
  type InsertUser,
  analyses,
  type Analysis,
  type InsertAnalysis,
  sessions,
  type Session,
  type InsertSession,
  type Hazard,
  hazardFeedback,
  type HazardFeedback,
  type InsertHazardFeedback,
  type FeedbackType
} from "@shared/schema";
import { db } from "./db";
import { eq, and } from "drizzle-orm";
import { nanoid } from "nanoid";

// Storage interface
export interface IStorage {
  // User methods
  getUser(id: number): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  createOrUpdateUser(email: string, data: Partial<InsertUser>): Promise<User>;
  getUsersForFollowUp(): Promise<User[]>;
  updateNextFollowUpDate(userId: number, nextFollowUpDate: string): Promise<void>;
  
  // Analysis methods
  createAnalysis(analysis: InsertAnalysis): Promise<Analysis>;
  getAnalysesBySessionId(sessionId: string): Promise<Analysis[]>;
  
  // Session methods
  createSession(session: InsertSession): Promise<Session>;
  getSession(id: string): Promise<Session | undefined>;
  updateSession(id: string, data: Partial<InsertSession>): Promise<Session>;
}

// Database implementation of storage
export class DatabaseStorage implements IStorage {
  // User methods
  async getUser(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    console.log(`Looking up user by email: ${email}`);
    const [user] = await db.select().from(users).where(eq(users.email, email));
    console.log(`User lookup result: ${user ? `Found (username: ${user.username})` : 'Not found'}`);
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }
  
  async createOrUpdateUser(email: string, data: Partial<InsertUser>): Promise<User> {
    // Check if user exists
    const existingUser = await this.getUserByEmail(email);
    
    if (existingUser) {
      // Log existing user for debugging
      console.log(`Updating existing user: ${email}, current username: ${existingUser.username}`);
      
      // Update the user but preserve username/password
      const [updatedUser] = await db
        .update(users)
        .set({
          ...data,
          // Keep original username and password
          username: existingUser.username,
          password: existingUser.password
        })
        .where(eq(users.email, email))
        .returning();
      
      return updatedUser;
    } else {
      // Create new user
      const now = new Date().toISOString();
      // Calculate next follow-up date (3 months from now by default)
      const nextFollowUpDate = new Date();
      nextFollowUpDate.setMonth(nextFollowUpDate.getMonth() + 3);
      
      // Generate a unique username based on email to avoid unique constraint violations
      const generatedUsername = `user_${email.replace(/[^a-zA-Z0-9]/g, '_')}`;
      
      const [newUser] = await db.insert(users).values({
        email,
        username: generatedUsername, // Use email-based username to ensure uniqueness
        password: 'placeholder_password', // Default password to satisfy NOT NULL constraint
        first_name: data.first_name || null,
        last_name: data.last_name || null,
        subscribedToNewsletter: data.subscribedToNewsletter || false,
        notification_preferences: data.notification_preferences !== undefined ? data.notification_preferences : true,
        last_follow_up_date: now,
        next_follow_up_date: nextFollowUpDate.toISOString()
      }).returning();
      
      return newUser;
    }
  }
  
  async getUsersForFollowUp(): Promise<User[]> {
    const today = new Date().toISOString();
    // Find users who have opted in for notifications and whose next follow-up date is today or earlier
    const usersToNotify = await db
      .select()
      .from(users)
      .where(
        eq(users.notification_preferences, true)
      );
    
    return usersToNotify.filter(user => {
      if (!user.next_follow_up_date) return false;
      return user.next_follow_up_date <= today;
    });
  }
  
  async updateNextFollowUpDate(userId: number, nextFollowUpDate: string): Promise<void> {
    await db
      .update(users)
      .set({
        last_follow_up_date: new Date().toISOString(),
        next_follow_up_date: nextFollowUpDate
      })
      .where(eq(users.id, userId));
  }

  // Analysis methods
  async createAnalysis(insertAnalysis: InsertAnalysis): Promise<Analysis> {
    // Ensure proper typing for hazards and recommendations
    const typedHazards: Hazard[] = [];
    if (Array.isArray(insertAnalysis.hazards)) {
      for (const hazard of insertAnalysis.hazards) {
        if (hazard && typeof hazard === 'object') {
          const hazardObject: Hazard = {
            description: String(hazard.description || ''),
            risk_level: Number(hazard.risk_level || 0),
            recommendation: String(hazard.recommendation || '')
          };
          
          // Preserve affiliate_product if it exists
          if (hazard.affiliate_product && 
              typeof hazard.affiliate_product === 'object' &&
              'type' in hazard.affiliate_product && 
              'description' in hazard.affiliate_product && 
              'link' in hazard.affiliate_product) {
            
            const ap = hazard.affiliate_product;
            hazardObject.affiliate_product = {
              type: String(ap.type || ''),
              description: String(ap.description || ''),
              link: String(ap.link || '')
            };
          }
          
          typedHazards.push(hazardObject);
        }
      }
    }
    
    // Create properly typed recommendations array
    const recommendations: string[] = [];
    if (Array.isArray(insertAnalysis.recommendations)) {
      for (const rec of insertAnalysis.recommendations) {
        recommendations.push(String(rec));
      }
    }
    
    // Handle image data
    let image_data: string | null = null;
    if (typeof insertAnalysis.image_data === 'string') {
      image_data = insertAnalysis.image_data;
    }
    
    // Create analysis with properly typed data
    const [analysis] = await db.insert(analyses).values({
      ...insertAnalysis,
      hazards: typedHazards,
      recommendations: recommendations,
      image_data
    }).returning();
    
    return analysis;
  }

  async getAnalysesBySessionId(sessionId: string): Promise<Analysis[]> {
    const results = await db.select().from(analyses).where(eq(analyses.session_id, sessionId));
    
    // For debugging - log each analysis's hazards and whether they include affiliate products
    for (const analysis of results) {
      if (analysis.hazards && Array.isArray(analysis.hazards)) {
        analysis.hazards.forEach((hazard, index) => {
          console.log(`Analysis ${analysis.id}, Hazard ${index}: ${hazard.description}. Has affiliate_product: ${Boolean(hazard.affiliate_product)}`);
        });
      }
    }
    
    return results;
  }

  // Session methods
  async createSession(insertSession: InsertSession): Promise<Session> {
    const sessionId = nanoid(16);
    
    // Create new session with default values
    const [session] = await db.insert(sessions).values({
      ...insertSession,
      id: sessionId,
      email: null,
      completed: false,
      step: "upload",
      child_age: null,
      development_stage: null,
      home_type: null
    }).returning();
    
    console.log(`Created session in database with ID: ${sessionId}`);
    return session;
  }

  async getSession(id: string): Promise<Session | undefined> {
    const [session] = await db.select().from(sessions).where(eq(sessions.id, id));
    console.log(`Retrieved session for ID ${id}: ${session ? 'found' : 'not found'}`);
    return session;
  }

  async updateSession(id: string, data: Partial<InsertSession>): Promise<Session> {
    console.log(`Attempting to update session ${id} with data:`, data);
    
    // Check if session exists in database
    const [existingSession] = await db.select().from(sessions).where(eq(sessions.id, id));
    
    if (!existingSession) {
      console.log(`Session with ID ${id} not found. Creating new session.`);
      
      // Create a new session if it doesn't exist
      const [newSession] = await db.insert(sessions).values({
        id: id,
        created_at: new Date().toISOString(),
        email: data.email || null,
        completed: data.completed !== undefined ? data.completed : false,
        step: data.step || "upload",
        child_age: data.child_age || null,
        development_stage: data.development_stage || null,
        home_type: data.home_type || null
      }).returning();
      
      console.log(`Created new session for ID ${id}`);
      return newSession;
    }
    
    // Update existing session
    const [updatedSession] = await db
      .update(sessions)
      .set(data)
      .where(eq(sessions.id, id))
      .returning();
    
    console.log(`Updated session ${id} successfully`);
    return updatedSession;
  }
}

// Use database storage
export const storage = new DatabaseStorage();
