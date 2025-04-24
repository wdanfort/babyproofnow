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
import { eq, and, sql } from "drizzle-orm";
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
  updateHazardProperty(analysisId: number, hazardIndex: number, property: string, value: any): Promise<boolean>;
  
  // Session methods
  createSession(session: InsertSession): Promise<Session>;
  getSession(id: string): Promise<Session | undefined>;
  updateSession(id: string, data: Partial<InsertSession>): Promise<Session>;
  
  // Hazard feedback methods
  addHazardFeedback(feedback: InsertHazardFeedback): Promise<HazardFeedback>;
  getHazardFeedback(analysisId: number, hazardIndex: number): Promise<HazardFeedback | undefined>;
  getHazardFeedbackBySession(sessionId: string): Promise<HazardFeedback[]>;
  getHazardsByFeedbackType(feedbackType: FeedbackType): Promise<HazardFeedback[]>;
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
    
    // Create analysis with properly typed data
    // Only include fields that are defined in the schema
    const analysisData = {
      session_id: insertAnalysis.session_id,
      filename: insertAnalysis.filename,
      room_type: insertAnalysis.room_type,
      risk_level: insertAnalysis.risk_level,
      prompt_version: insertAnalysis.prompt_version || null,
      model_name: insertAnalysis.model_name || 'gpt-4o',
      created_at: new Date().toISOString(), // Add timestamp
      hazards: typedHazards,
      recommendations: recommendations
    };
    
    // Log what we're trying to insert
    console.log('Creating analysis with data:', {
      ...analysisData, 
      hazards: `[${typedHazards.length} hazards]`,
      recommendations: `[${recommendations.length} recommendations]`
    });
    
    // Create the analysis
    const [analysis] = await db.insert(analyses).values(analysisData).returning();
    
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
  
  async updateHazardProperty(analysisId: number, hazardIndex: number, property: string, value: any): Promise<boolean> {
    try {
      console.log(`Attempting to update property "${property}" for analysis ${analysisId}, hazard ${hazardIndex} to value:`, value);
      
      // Get the analysis to update
      const [analysis] = await db
        .select()
        .from(analyses)
        .where(eq(analyses.id, analysisId));
      
      if (!analysis) {
        console.error(`Analysis with ID ${analysisId} not found`);
        return false;
      }
      
      // Check if hazards array exists and hazard index is valid
      if (!analysis.hazards || !Array.isArray(analysis.hazards) || hazardIndex >= analysis.hazards.length) {
        console.error(`Hazard at index ${hazardIndex} not found in analysis ${analysisId}`);
        return false;
      }
      
      // Log what we found
      console.log(`Found hazard: ${analysis.hazards[hazardIndex].description}`);
      
      // Create a deep copy of the hazards array
      const updatedHazards = JSON.parse(JSON.stringify(analysis.hazards));
      
      // Special logging for gate measurements
      if (property === 'gate_width_inches') {
        console.log(`Setting gate measurement for analysis ${analysisId}, hazard ${hazardIndex} to ${value}`);
        
        // Additional checks for gate measurements
        const hazard = updatedHazards[hazardIndex];
        const isGateHazard = (
          (hazard.affiliate_product?.type === 'baby_gate_pressure' || 
           hazard.affiliate_product?.type === 'baby_gate_stairs') ||
          (hazard.recommendation?.toLowerCase().includes('gate') || 
           hazard.description?.toLowerCase().includes('gate'))
        );
        
        if (!isGateHazard) {
          console.log(`Warning: Setting gate measurement for non-gate hazard: ${hazard.description}`);
        }
      }
      
      // Update the specified property for the hazard
      updatedHazards[hazardIndex][property] = value;
      
      // Update the analysis with the modified hazards array and use only fields that are in the schema
      try {
        const [updatedAnalysis] = await db
          .update(analyses)
          .set({
            hazards: updatedHazards
          })
          .where(eq(analyses.id, analysisId))
          .returning();
        
        console.log(`Successfully updated hazard property '${property}' for analysis ${analysisId}, hazard ${hazardIndex} to ${JSON.stringify(value)}`);
        return !!updatedAnalysis;
      } catch (updateError) {
        console.error('Error updating hazards:', updateError);
        return false;
      }
    } catch (error) {
      console.error('Error updating hazard property:', error);
      return false;
    }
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

  // Hazard feedback methods
  async addHazardFeedback(feedback: InsertHazardFeedback): Promise<HazardFeedback> {
    try {
      console.log(`Starting addHazardFeedback for analysis ${feedback.analysis_id}, hazard ${feedback.hazard_index}`);
      console.log('Feedback data:', JSON.stringify(feedback, null, 2));
      
      // Get the analysis to retrieve hazard details
      const [analysis] = await db
        .select()
        .from(analyses)
        .where(eq(analyses.id, feedback.analysis_id));
      
      if (!analysis) {
        throw new Error(`Analysis with ID ${feedback.analysis_id} not found`);
      }
      
      console.log(`Found analysis with room type: ${analysis.room_type}`);
      
      // Ensure the hazard index is valid
      if (!analysis.hazards[feedback.hazard_index]) {
        throw new Error(`Hazard at index ${feedback.hazard_index} not found in analysis ${feedback.analysis_id}`);
      }
      
      const hazard = analysis.hazards[feedback.hazard_index];
      console.log(`Found hazard: ${hazard.description}`);
      
      // Check if feedback already exists
      const [existingFeedback] = await db
        .select()
        .from(hazardFeedback)
        .where(
          and(
            eq(hazardFeedback.analysis_id, feedback.analysis_id),
            eq(hazardFeedback.hazard_index, feedback.hazard_index)
          )
        );
        
      // If feedback exists, update it
      if (existingFeedback) {
        console.log(`Updating existing feedback for analysis ${feedback.analysis_id}, hazard ${feedback.hazard_index}`);
        
        try {
          const [updatedFeedback] = await db
            .update(hazardFeedback)
            .set({
              feedback_type: feedback.feedback_type,
              // Don't update timestamps or other fields
            })
            .where(
              and(
                eq(hazardFeedback.analysis_id, feedback.analysis_id),
                eq(hazardFeedback.hazard_index, feedback.hazard_index)
              )
            )
            .returning();
            
          console.log('Successfully updated feedback');
          return updatedFeedback;
        } catch (updateError) {
          console.error('Error updating feedback:', updateError);
          throw updateError;
        }
      }
      
      // Otherwise, create new feedback
      console.log(`Creating new feedback for analysis ${feedback.analysis_id}, hazard ${feedback.hazard_index}`);
      
      // Prepare affiliate product info if available
      let affiliate_product_type = null;
      let affiliate_url = null;
      
      if (hazard.affiliate_product) {
        affiliate_product_type = hazard.affiliate_product.type;
        affiliate_url = hazard.affiliate_product.link;
        console.log(`Found affiliate product: ${affiliate_product_type}`);
      }
      
      // Create the insert values object explicitly to see the SQL error
      const insertValues = {
        analysis_id: feedback.analysis_id,
        hazard_index: feedback.hazard_index,
        hazard_description: hazard.description,
        risk_level: hazard.risk_level,
        room_type: analysis.room_type,
        feedback_type: feedback.feedback_type,
        hazard_category: feedback.hazard_category,
        prompt_id: feedback.prompt_id || null,
        model_version: feedback.model_version || 'gpt-4o', // Default to current model
        affiliate_product_type: affiliate_product_type,
        affiliate_url: affiliate_url,
        session_id: feedback.session_id,
      };
      
      console.log('Inserting feedback with values:', JSON.stringify(insertValues, null, 2));
      
      try {
        // Log the SQL query that would be executed
        const query = db.insert(hazardFeedback).values(insertValues);
        console.log('SQL query:', query.toSQL());
        
        const [newFeedback] = await query.returning();
          
        console.log('Successfully created new feedback');
        return newFeedback;
      } catch (insertError) {
        console.error('Error inserting feedback:', insertError);
        
        // Try extracting what's actually different between our schema and table
        try {
          const tableInfo = await db.execute(
            sql`SELECT column_name, data_type FROM information_schema.columns 
                WHERE table_name = 'hazard_feedback'`
          );
          console.log('Available columns in hazard_feedback table:', tableInfo);
        } catch (err) {
          console.error('Error getting table info:', err);
        }
        
        throw insertError;
      }
    } catch (error) {
      console.error('Error in addHazardFeedback:', error);
      throw error;
    }
  }
  
  async getHazardFeedback(analysisId: number, hazardIndex: number): Promise<HazardFeedback | undefined> {
    const [feedback] = await db
      .select()
      .from(hazardFeedback)
      .where(
        and(
          eq(hazardFeedback.analysis_id, analysisId),
          eq(hazardFeedback.hazard_index, hazardIndex)
        )
      );
      
    return feedback;
  }
  
  async getHazardFeedbackBySession(sessionId: string): Promise<HazardFeedback[]> {
    return db
      .select()
      .from(hazardFeedback)
      .where(eq(hazardFeedback.session_id, sessionId));
  }
  
  async getHazardsByFeedbackType(feedbackType: FeedbackType): Promise<HazardFeedback[]> {
    return db
      .select()
      .from(hazardFeedback)
      .where(eq(hazardFeedback.feedback_type, feedbackType));
  }
}

// Use database storage
export const storage = new DatabaseStorage();
