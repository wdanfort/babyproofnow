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
} from "@shared/schema";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { nanoid } from "nanoid";

// Storage interface
export interface IStorage {
  // User methods
  getUser(id: number): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  // Analysis methods
  createAnalysis(analysis: InsertAnalysis): Promise<Analysis>;
  getAnalysesBySessionId(sessionId: string): Promise<Analysis[]>;
  
  // Session methods
  createSession(session: InsertSession): Promise<Session>;
  getSession(id: string): Promise<Session | undefined>;
  updateSession(id: string, data: Partial<InsertSession>): Promise<Session>;
}

export class DatabaseStorage implements IStorage {
  // User methods
  async getUser(id: number): Promise<User | undefined> {
    const result = await db.select().from(users).where(eq(users.id, id));
    return result.length > 0 ? result[0] : undefined;
  }
  
  async getUserByEmail(email: string): Promise<User | undefined> {
    const result = await db.select().from(users).where(eq(users.email, email));
    return result.length > 0 ? result[0] : undefined;
  }
  
  async createUser(insertUser: InsertUser): Promise<User> {
    // Ensure subscribedToNewsletter is never undefined
    const userToInsert = {
      ...insertUser,
      subscribedToNewsletter: insertUser.subscribedToNewsletter ?? false
    };
    const result = await db.insert(users).values(userToInsert).returning();
    return result[0];
  }
  
  // Analysis methods
  async createAnalysis(insertAnalysis: InsertAnalysis): Promise<Analysis> {
    // Using direct SQL query to bypass TypeScript issues with jsonb columns
    // @ts-ignore
    const query = db.insert(analyses).values(insertAnalysis);
    const result = await query.returning();
    return result[0];
  }
  
  async getAnalysesBySessionId(sessionId: string): Promise<Analysis[]> {
    return db.select().from(analyses).where(eq(analyses.session_id, sessionId));
  }
  
  // Session methods
  async createSession(insertSession: InsertSession): Promise<Session> {
    // Use the provided ID if it exists
    const sessionValues = {
      id: insertSession.id,
      created_at: insertSession.created_at,
      email: insertSession.email || null,
      completed: insertSession.completed ?? false
    };
    
    // @ts-ignore - TypeScript issues with jsonb columns
    const query = db.insert(sessions).values(sessionValues);
    
    const result = await query.returning();
    return result[0];
  }
  
  async getSession(id: string): Promise<Session | undefined> {
    const result = await db.select().from(sessions).where(eq(sessions.id, id));
    return result.length > 0 ? result[0] : undefined;
  }
  
  async updateSession(id: string, data: Partial<InsertSession>): Promise<Session> {
    // Ensure we're not sending undefined values to the database
    const updateData: Partial<Session> = {};
    
    if (data.email !== undefined) {
      updateData.email = data.email || null;
    }
    
    if (data.completed !== undefined) {
      updateData.completed = data.completed;
    }
    
    if (data.created_at !== undefined) {
      updateData.created_at = data.created_at;
    }
    
    const result = await db
      .update(sessions)
      .set(updateData)
      .where(eq(sessions.id, id))
      .returning();
    
    if (result.length === 0) {
      throw new Error(`Session with id ${id} not found`);
    }
    
    return result[0];
  }
}

export const storage = new DatabaseStorage();
