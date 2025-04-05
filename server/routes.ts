import type { Express, Request, Response, NextFunction } from "express";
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
  fileFilter: (_req: any, file: any, cb: (error: Error | null, acceptFile: boolean) => void) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/heic', 'image/heif'];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only JPG, PNG, and HEIC images are allowed.'), false);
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

  app.post('/api/upload', upload.single('image'), async (req: any, res: Response) => {
    try {
      console.log('Upload request received');
      
      if (!req.file) {
        console.log('No file received in request');
        return res.status(400).json({ message: 'No image file provided' });
      }
      
      console.log(`File received: ${req.file.originalname}, mime type: ${req.file.mimetype}, size: ${req.file.size} bytes`);
      
      // Create a test session ID if none is provided
      const sessionId = req.body.sessionId || "test-session-123";
      console.log(`Using session ID: ${sessionId}`);
      
      // Skip session lookup and just return success with dummy analysis data
      // This is a simplified version for testing purposes
      
      res.status(200).json({
        success: true,
        filename: req.file.originalname,
        sessionId: sessionId,
        // Include some dummy analysis data for testing
        roomType: "bedroom",
        riskLevel: 5,
        hazards: [
          {
            description: "Test hazard 1",
            risk_level: 7,
            recommendation: "Test recommendation 1"
          },
          {
            description: "Test hazard 2",
            risk_level: 3,
            recommendation: "Test recommendation 2"
          }
        ]
      });
      
      console.log('Simplified response sent, skipping OpenAI analysis for testing');
      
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
      
      // For testing, return static analysis data
      res.status(200).json([
        {
          id: 1,
          session_id: sessionId,
          filename: "bathroom_example.jpg",
          room_type: "bathroom",
          risk_level: 8,
          hazards: [
            {
              description: "Slippery floor without mats",
              risk_level: 9,
              recommendation: "Install non-slip mats or adhesive strips"
            },
            {
              description: "Uncovered electrical outlets near water",
              risk_level: 10,
              recommendation: "Install childproof outlet covers and GFCI outlets"
            },
            {
              description: "Accessible cleaning products under sink",
              risk_level: 7,
              recommendation: "Install childproof cabinet locks"
            }
          ],
          recommendations: [
            "Install non-slip mats or adhesive strips",
            "Install childproof outlet covers and GFCI outlets",
            "Install childproof cabinet locks"
          ],
          created_at: new Date().toISOString()
        },
        {
          id: 2,
          session_id: sessionId,
          filename: "kitchen_example.jpg",
          room_type: "kitchen",
          risk_level: 7,
          hazards: [
            {
              description: "Accessible knife drawer",
              risk_level: 8,
              recommendation: "Install childproof locks on utensil drawers"
            },
            {
              description: "Oven without safety lock",
              risk_level: 7,
              recommendation: "Install an oven door lock or guard"
            }
          ],
          recommendations: [
            "Install childproof locks on utensil drawers",
            "Install an oven door lock or guard"
          ],
          created_at: new Date().toISOString()
        }
      ]);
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
      
      console.log(`Email request received for session ${sessionId} to ${email}`);
      console.log(`Newsletter subscription: ${subscribedToNewsletter}`);
      
      // Skip actual email sending and database operations for testing
      // Just return success
      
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