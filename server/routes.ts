import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import multer from "multer";
import path from "path";
import fs from "fs/promises";
import { nanoid } from "nanoid";
import { 
  RoomType, 
  emailSchema, 
  insertSessionSchema, 
  insertAnalysisSchema 
} from "@shared/schema";
import { analyzeImage } from "./services/openai";
import { sendSafetyReport } from "./services/sendgrid";

// Set up multer for handling file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (_req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/heic', 'image/heif'];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only JPG, PNG, and HEIC images are allowed.') as any);
    }
  },
});

export async function registerRoutes(app: Express): Promise<Server> {
  // prefix all routes with /api
  app.post('/api/sessions', async (req: Request, res: Response) => {
    try {
      const sessionId = nanoid();
      
      await storage.createSession({
        id: sessionId,
        created_at: new Date().toISOString(),
        completed: false,
      });
      
      res.status(201).json({ sessionId });
    } catch (error) {
      console.error('Error creating session:', error);
      res.status(500).json({ message: 'Failed to create session' });
    }
  });

  app.post('/api/upload', upload.single('image'), async (req: Request, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: 'No image file provided' });
      }
      
      const { sessionId } = req.body;
      
      if (!sessionId) {
        return res.status(400).json({ message: 'No session ID provided' });
      }
      
      // Check if session exists
      const session = await storage.getSession(sessionId);
      
      if (!session) {
        return res.status(404).json({ message: 'Session not found' });
      }
      
      // Convert file buffer to base64
      const base64Image = req.file.buffer.toString('base64');
      const filename = req.file.originalname || `image-${Date.now()}${path.extname(req.file.originalname || '.jpg')}`;
      
      res.status(200).json({
        success: true,
        filename,
        sessionId,
      });
      
      // Background processing to analyze the image
      setTimeout(async () => {
        try {
          // Analyze the image using OpenAI
          const analysis = await analyzeImage(base64Image);
          
          // Store the analysis result
          await storage.createAnalysis({
            session_id: sessionId,
            filename,
            room_type: analysis.roomType as RoomType,
            risk_level: analysis.overallRiskLevel,
            hazards: analysis.hazards,
            recommendations: analysis.hazards.map(h => h.recommendation),
            created_at: new Date().toISOString(),
          });
        } catch (error) {
          console.error('Error processing image in background:', error);
        }
      }, 0);
    } catch (error) {
      console.error('Error uploading image:', error);
      res.status(500).json({ message: 'Failed to upload image' });
    }
  });

  app.get('/api/analyses/:sessionId', async (req: Request, res: Response) => {
    try {
      const { sessionId } = req.params;
      
      if (!sessionId) {
        return res.status(400).json({ message: 'No session ID provided' });
      }
      
      const analyses = await storage.getAnalysesBySessionId(sessionId);
      
      res.status(200).json(analyses);
    } catch (error) {
      console.error('Error fetching analyses:', error);
      res.status(500).json({ message: 'Failed to fetch analyses' });
    }
  });

  app.post('/api/email-report', async (req: Request, res: Response) => {
    try {
      // Validate request body
      const validation = emailSchema.safeParse(req.body);
      
      if (!validation.success) {
        return res.status(400).json({ 
          message: 'Invalid request data', 
          errors: validation.error.errors 
        });
      }
      
      const { email, subscribedToNewsletter } = validation.data;
      const { sessionId } = req.body;
      
      if (!sessionId) {
        return res.status(400).json({ message: 'No session ID provided' });
      }
      
      // Get the session
      const session = await storage.getSession(sessionId);
      
      if (!session) {
        return res.status(404).json({ message: 'Session not found' });
      }
      
      // Get analyses for the session
      const analyses = await storage.getAnalysesBySessionId(sessionId);
      
      if (analyses.length === 0) {
        return res.status(404).json({ message: 'No analyses found for this session' });
      }
      
      // Update session with email
      await storage.updateSession(sessionId, { 
        email, 
        completed: true 
      });
      
      // Send the email
      const emailSent = await sendSafetyReport({
        to: email,
        analyses,
        subscribedToNewsletter,
      });
      
      if (!emailSent) {
        return res.status(500).json({ message: 'Failed to send email report' });
      }
      
      res.status(200).json({ 
        success: true, 
        message: 'Report sent successfully',
      });
    } catch (error) {
      console.error('Error sending email report:', error);
      res.status(500).json({ message: 'Failed to send email report' });
    }
  });

  const httpServer = createServer(app);
  
  return httpServer;
}
