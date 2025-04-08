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

export class MemStorage implements IStorage {
  private users: Map<number, User>;
  private analyses: Map<number, Analysis>;
  private sessions: Map<string, Session>;
  private userIdCounter: number;
  private analysisIdCounter: number;
  
  constructor() {
    this.users = new Map();
    this.analyses = new Map();
    this.sessions = new Map();
    this.userIdCounter = 1;
    this.analysisIdCounter = 1;
  }
  
  // User methods
  async getUser(id: number): Promise<User | undefined> {
    return this.users.get(id);
  }
  
  async getUserByEmail(email: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.email === email,
    );
  }
  
  async createUser(insertUser: InsertUser): Promise<User> {
    const id = this.userIdCounter++;
    const user: User = {
      ...insertUser,
      id,
      subscribedToNewsletter: insertUser.subscribedToNewsletter || false
    };
    this.users.set(id, user);
    return user;
  }
  
  // Analysis methods
  async createAnalysis(insertAnalysis: InsertAnalysis): Promise<Analysis> {
    const id = this.analysisIdCounter++;
    
    // Create properly typed hazards array for Database
    const typedHazards: { description: string; risk_level: number; recommendation: string }[] = [];
    if (Array.isArray(insertAnalysis.hazards)) {
      for (const hazard of insertAnalysis.hazards) {
        typedHazards.push({
          description: String(hazard.description || ''),
          risk_level: Number(hazard.risk_level || 0),
          recommendation: String(hazard.recommendation || '')
        });
      }
    }
    
    // Create properly typed recommendations array
    const recommendations: string[] = [];
    if (Array.isArray(insertAnalysis.recommendations)) {
      for (const rec of insertAnalysis.recommendations) {
        recommendations.push(String(rec));
      }
    }
    
    // Handle image data properly 
    let image_data: string | null = null;
    if (typeof insertAnalysis.image_data === 'string') {
      image_data = insertAnalysis.image_data;
    }
    
    const analysis: Analysis = {
      id,
      session_id: insertAnalysis.session_id,
      filename: insertAnalysis.filename,
      room_type: insertAnalysis.room_type,
      risk_level: insertAnalysis.risk_level,
      hazards: typedHazards,
      recommendations,
      created_at: insertAnalysis.created_at,
      image_data
    };
    
    this.analyses.set(id, analysis);
    return analysis;
  }
  
  async getAnalysesBySessionId(sessionId: string): Promise<Analysis[]> {
    return Array.from(this.analyses.values()).filter(
      (analysis) => analysis.session_id === sessionId,
    );
  }
  
  // Session methods
  async createSession(insertSession: InsertSession): Promise<Session> {
    const sessionId = this.generateSessionId();
    
    const session: Session = { 
      ...insertSession,
      id: sessionId,
      email: null,
      completed: false,
      step: "upload",
      child_age: null,
      development_stage: null,
      home_type: null
    };
    
    this.sessions.set(sessionId, session);
    console.log(`Created session in storage with ID: ${sessionId}`);
    return session;
  }
  
  async getSession(id: string): Promise<Session | undefined> {
    const session = this.sessions.get(id);
    console.log(`Retrieved session for ID ${id}: ${session ? 'found' : 'not found'}`);
    return session;
  }
  
  async updateSession(id: string, data: Partial<InsertSession>): Promise<Session> {
    console.log(`Attempting to update session ${id} with data:`, data);
    
    // Check if session exists in map
    const session = this.sessions.get(id);
    
    if (!session) {
      console.log(`Session with ID ${id} not found. Available session IDs:`, Array.from(this.sessions.keys()));
      
      // Create a new session if it doesn't exist
      const newSession: Session = {
        id: id,
        created_at: new Date().toISOString(),
        email: data.email || null,
        completed: data.completed !== undefined ? data.completed : false,
        step: data.step || "upload",
        child_age: data.child_age || null,
        development_stage: data.development_stage || null,
        home_type: data.home_type || null
      };
      
      this.sessions.set(id, newSession);
      console.log(`Created new session for ID ${id} instead`);
      return newSession;
    }
    
    const updatedSession: Session = { ...session, ...data };
    this.sessions.set(id, updatedSession);
    console.log(`Updated session ${id} successfully`);
    return updatedSession;
  }
  
  private generateSessionId(): string {
    return Math.random().toString(36).substring(2, 15) + 
           Math.random().toString(36).substring(2, 15);
  }
}

export const storage = new MemStorage();
