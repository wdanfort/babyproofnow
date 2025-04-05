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
      // Create a new session
      const session = await storage.createSession({
        created_at: new Date().toISOString()
      });
      
      console.log(`New session created with ID: ${session.id}`);
      
      res.status(201).json({ sessionId: session.id });
    } catch (error) {
      console.error('Error creating session:', error);
      res.status(500).json({ message: 'Failed to create session' });
    }
  });

  app.post('/api/upload', upload.single('image'), async (req: Request, res: Response) => {
    try {
      console.log('Upload request received');
      
      if (!req.file) {
        console.log('No file received in request');
        return res.status(400).json({ message: 'No image file provided' });
      }
      
      console.log(`File received: ${req.file.originalname}, mime type: ${req.file.mimetype}, size: ${req.file.size} bytes`);
      
      const { sessionId } = req.body;
      console.log(`Session ID from request: ${sessionId}`);
      
      if (!sessionId) {
        return res.status(400).json({ message: 'No session ID provided' });
      }
      
      // Check if session exists
      const session = await storage.getSession(sessionId);
      console.log(`Session found: ${!!session}`);
      
      if (!session) {
        return res.status(404).json({ message: 'Session not found' });
      }
      
      // Convert file buffer to base64
      const base64Image = req.file.buffer.toString('base64');
      const filename = req.file.originalname || `image-${Date.now()}${path.extname(req.file.originalname || '.jpg')}`;
      console.log(`Processing image: ${filename}`);
      
      // Send success response immediately
      res.status(200).json({
        success: true,
        filename,
        sessionId,
      });
      
      console.log('Response sent, beginning image analysis in background');
      
      // Background processing to analyze the image
      setTimeout(async () => {
        try {
          console.log(`Starting OpenAI analysis for ${filename}`);
          // Analyze the image using OpenAI
          const analysis = await analyzeImage(base64Image);
          console.log(`Analysis completed for ${filename}, room type: ${analysis.roomType}, risk level: ${analysis.overallRiskLevel}`);
          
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
          console.log(`Analysis saved for ${filename}`);
        } catch (error) {
          console.error(`Error processing image in background for ${filename}:`, error);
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
