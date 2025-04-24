// Global type definition for session images
declare global {
  var sessionImages: Record<string, Record<string, string>>;
}

import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import multer from "multer";
import path from "path";
import fs from "fs/promises";
import { nanoid } from "nanoid";
import rateLimit from 'express-rate-limit';
import { z } from "zod";
import { 
  RoomType, 
  emailSchema, 
  insertSessionSchema, 
  insertAnalysisSchema,
  childInfoSchema,
  hazardFeedbackSchema,
  User,
  FeedbackType
} from "@shared/schema";
import { AffiliateProduct } from "@shared/affiliate-links";
import { analyzeImage, categorizeHazard } from "./services/openai";
import { sendSafetyReport } from "./services/sendgrid";

// Rate limiters for security
const sessionRateLimit = rateLimit({
  windowMs: 24 * 60 * 60 * 1000, // 24 hours
  max: 10, // 10 sessions per IP per day
  message: { success: false, message: 'Too many sessions created from this IP, please try again tomorrow.' },
  standardHeaders: true,
  legacyHeaders: false,
  // Customize IP extraction so it's compatible with trust proxy
  keyGenerator: (request) => {
    // Use X-Forwarded-For if present (when behind proxy), otherwise use IP
    const xff = request.headers['x-forwarded-for'];
    const ip = xff ? (Array.isArray(xff) ? xff[0] : xff.split(',')[0]) : request.ip;
    return `session_${ip}`;
  },
  skip: (request, response) => false, // Don't skip any requests
});

const uploadRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 50, // 50 images per IP per hour
  message: { success: false, message: 'Too many uploads from this IP, please try again in an hour.' },
  standardHeaders: true,
  legacyHeaders: false,
  // Customize IP extraction so it's compatible with trust proxy
  keyGenerator: (request) => {
    // Use X-Forwarded-For if present (when behind proxy), otherwise use IP
    const xff = request.headers['x-forwarded-for'];
    const ip = xff ? (Array.isArray(xff) ? xff[0] : xff.split(',')[0]) : request.ip;
    return `upload_${ip}`;
  },
  skip: (request, response) => false, // Don't skip any requests
});

// Set up multer for handling file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
    files: 30 // Maximum 30 files per batch upload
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

// Helper function to format room type for display
const formatRoomType = (roomType: string): string => {
  return roomType
    .replace(/_/g, " ")
    .split(" ")
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

// Function to check if two recommendations are similar
const isSimilarRecommendation = (rec1: string, rec2: string): boolean => {
  // Normalize and split into words
  const words1 = rec1.toLowerCase().split(/\s+/);
  const words2 = rec2.toLowerCase().split(/\s+/);
  
  // Count common significant words (excluding common words like "a", "the", etc.)
  const significantWords1 = words1.filter(w => w.length > 3);
  const significantWords2 = words2.filter(w => w.length > 3);
  
  // Count matches
  const commonWords = significantWords1.filter(w => significantWords2.includes(w));
  
  // Calculate similarity percentage based on the shorter array
  const shortestLength = Math.min(significantWords1.length, significantWords2.length);
  const similarity = shortestLength > 0 ? commonWords.length / shortestLength : 0;
  
  // Consider similar if 60% or more words match
  return similarity >= 0.6;
};

export async function registerRoutes(app: Express): Promise<Server> {
  // prefix all routes with /api
  // Create a new session (rate limited: 10 sessions per IP per day)
  app.post('/api/sessions', sessionRateLimit, async (req: Request, res: Response) => {
    try {
      // Create a new session
      const session = await storage.createSession({
        created_at: new Date().toISOString()
      });
      
      console.log(`New session created with ID: ${session.id}`);
      
      // Return the entire session object
      res.status(201).json(session);
    } catch (error) {
      console.error('Error creating session:', error);
      res.status(500).json({ message: 'Failed to create session' });
    }
  });
  
  // Update session with child information
  app.patch('/api/sessions/:sessionId', async (req: Request, res: Response) => {
    try {
      const { sessionId } = req.params;
      
      if (!sessionId) {
        return res.status(400).json({ message: 'No session ID provided' });
      }
      
      // Validate request body
      const validation = childInfoSchema.safeParse(req.body);
      
      if (!validation.success) {
        return res.status(400).json({ 
          message: 'Invalid child information data', 
          errors: validation.error.errors 
        });
      }
      
      const { child_age, development_stage, home_type } = validation.data;
      
      // Update session with child information
      const updatedSession = await storage.updateSession(sessionId, {
        child_age: child_age || null,
        development_stage: development_stage || null,
        home_type: home_type || null
      });
      
      console.log(`Session ${sessionId} updated with child information`);
      res.status(200).json(updatedSession);
    } catch (error) {
      console.error('Error updating session:', error);
      res.status(500).json({ message: 'Failed to update session' });
    }
  });

  app.post('/api/upload', uploadRateLimit, upload.single('image'), async (req: any, res: Response) => {
    try {
      console.log('Upload request received');
      
      if (!req.file) {
        console.log('No file received in request');
        return res.status(400).json({ message: 'No image file provided' });
      }
      
      console.log(`File received: ${req.file.originalname}, mime type: ${req.file.mimetype}, size: ${req.file.size} bytes`);
      
      const sessionId = req.body.sessionId;
      if (!sessionId) {
        return res.status(400).json({ message: 'No session ID provided' });
      }
      
      console.log(`Using session ID: ${sessionId}`);
      
      // Get the base64-encoded image
      const imageBuffer = req.file.buffer;
      const base64Image = imageBuffer.toString('base64');
      
      // Check if we have a valid API key before attempting to use OpenAI
      if (!process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY === "missing-api-key") {
        console.error('Missing OpenAI API key - Cannot analyze image');
        return res.status(400).json({ 
          message: 'OpenAI API key is missing or invalid. Please provide a valid API key to use image analysis.'
        });
      }

      try {
        // Get session information for child details
        const session = await storage.getSession(sessionId);
        
        // Prepare child information for analysis if available
        const childInfo = session ? {
          childAge: session.child_age || undefined,
          developmentStage: session.development_stage || undefined, 
          homeType: session.home_type || undefined
        } : undefined;
        
        // Call OpenAI to analyze the image with child information
        console.log('Calling OpenAI to analyze image...', childInfo ? 'With child info' : 'Without child info');
        const analysisResult = await analyzeImage(base64Image, childInfo);
        console.log('OpenAI analysis complete:', analysisResult);
        
        // Create analysis record in storage without image data for privacy
        // Images are only processed in memory and not persisted
        const analysis = await storage.createAnalysis({
          session_id: sessionId,
          filename: req.file.originalname,
          room_type: analysisResult.roomType,
          risk_level: analysisResult.overallRiskLevel,
          hazards: analysisResult.hazards,
          recommendations: analysisResult.hazards.map(h => h.recommendation),
          created_at: new Date().toISOString(),
          prompt_version: analysisResult.promptVersion,
          model_name: analysisResult.modelName,
          // No image_data stored in database
        });
        
        console.log(`Analysis saved with ID: ${analysis.id}`);
        
        // Return success with analysis data, including image data for the frontend to save in localStorage
        const imageData = `data:${req.file.mimetype};base64,${base64Image}`;
        
        // Save this image URL to a temporary object in memory
        // This allows us to send it back when the analysis page fetches results
        
        if (!global.sessionImages) {
          global.sessionImages = {};
        }
        if (!global.sessionImages[sessionId]) {
          global.sessionImages[sessionId] = {};
        }
        global.sessionImages[sessionId][analysis.id] = imageData;
        
        res.status(200).json({
          success: true,
          filename: req.file.originalname,
          sessionId: sessionId,
          analysisId: analysis.id, // Include the analysis ID so we can use it as a key in localStorage
          roomType: analysisResult.roomType,
          riskLevel: analysisResult.overallRiskLevel,
          hazards: analysisResult.hazards,
          imageUrl: imageData
        });
        
      } catch (analysisError) {
        console.error('Error analyzing image with OpenAI:', analysisError);
        return res.status(500).json({ 
          message: 'Failed to analyze image with OpenAI. Please try again.',
          error: analysisError instanceof Error ? analysisError.message : 'Unknown error'
        });
      }
      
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
      
      // Get analyses from storage
      const analyses = await storage.getAnalysesBySessionId(sessionId);
      console.log(`Found ${analyses.length} analyses for session ${sessionId}`);
      
      // Get all hazard feedback for this session
      const feedbacks = await storage.getHazardFeedbackBySession(sessionId);
      console.log(`Found ${feedbacks.length} feedback entries for session ${sessionId}`);
      
      // Map feedback by analysis_id and hazard_index
      const feedbackMap = new Map();
      feedbacks.forEach(feedback => {
        const key = `${feedback.analysis_id}_${feedback.hazard_index}`;
        feedbackMap.set(key, feedback);
      });
      
      // Attach feedback to each hazard and add image data if available
      const processedAnalyses = analyses.map(analysis => {
        // Clone analysis to avoid modifying the original
        const processedAnalysis = { ...analysis };
        
        // Create a new hazards array with feedback info
        if (Array.isArray(processedAnalysis.hazards)) {
          // Add feedback status to each hazard
          processedAnalysis.hazards = processedAnalysis.hazards.map((hazard, index) => {
            const key = `${analysis.id}_${index}`;
            const feedback = feedbackMap.get(key);
            
            // Add feedback info to hazard
            return {
              ...hazard,
              feedback: feedback ? feedback.feedback_type : null
            };
          });
        }
        
        // Add the image data if it's available in global memory
        if (global.sessionImages && 
            global.sessionImages[sessionId] && 
            global.sessionImages[sessionId][analysis.id]) {
          (processedAnalysis as any).imageUrl = global.sessionImages[sessionId][analysis.id];
        }
        
        return processedAnalysis;
      });
      
      res.status(200).json(processedAnalyses);
    } catch (error) {
      console.error('Error fetching analyses:', error);
      res.status(500).json({ message: 'Failed to fetch analyses' });
    }
  });
  
  // Get analysis summary
  app.get('/api/summary/:sessionId', async (req: Request, res: Response) => {
    try {
      const { sessionId } = req.params;
      
      if (!sessionId) {
        return res.status(400).json({ message: 'No session ID provided' });
      }
      
      // Get analyses from storage
      let analyses = await storage.getAnalysesBySessionId(sessionId);
      
      if (analyses.length === 0) {
        return res.status(404).json({ message: 'No analyses found for this session' });
      }
      
      // Check for deleted_analyses in the query params
      const deletedAnalysesForSummaryParam = req.query.deleted_analyses;
      if (typeof deletedAnalysesForSummaryParam === 'string' && deletedAnalysesForSummaryParam) {
        try {
          const deletedAnalyses = JSON.parse(deletedAnalysesForSummaryParam);
          if (Array.isArray(deletedAnalyses) && deletedAnalyses.length > 0) {
            console.log(`Filtering out ${deletedAnalyses.length} deleted analyses from summary`);
            analyses = analyses.filter(analysis => !deletedAnalyses.includes(analysis.id));
          }
        } catch (e) {
          console.error('Error parsing deleted_analyses query param:', e);
        }
      }
      
      // Get all hazard feedback for this session to filter out removed hazards
      const feedbacks = await storage.getHazardFeedbackBySession(sessionId);
      console.log(`Found ${feedbacks.length} feedback entries for summary of session ${sessionId}`);
      
      // Map feedback by analysis_id and hazard_index
      const feedbackMap = new Map();
      feedbacks.forEach(feedback => {
        const key = `${feedback.analysis_id}_${feedback.hazard_index}`;
        feedbackMap.set(key, feedback);
      });
      
      // Ensure hazards are properly parsed from JSON if stored as string
      analyses.forEach(analysis => {
        if (typeof analysis.hazards === 'string') {
          try {
            analysis.hazards = JSON.parse(analysis.hazards);
            console.log(`Had to parse hazards from string for analysis ${analysis.id}`);
          } catch (e) {
            console.error('Error parsing hazards JSON:', e);
            analysis.hazards = [];
          }
        }
        
        // Verify we have an array of hazards with affiliate_product objects
        if (analysis.hazards && Array.isArray(analysis.hazards)) {
          analysis.hazards.forEach((hazard, index) => {
            console.log(`Analysis ${analysis.id}, Hazard ${index}:`, 
              hazard.description, 
              'Has affiliate_product:', !!hazard.affiliate_product);
          });
        }
      });
      
      // Get unique room types
      const roomTypes = Array.from(new Set(analyses.map(a => a.room_type)));
      
      // Calculate total risk level (average)
      const totalRiskLevel = Math.round(
        analyses.reduce((acc, curr) => acc + curr.risk_level, 0) / analyses.length
      );
      
      // Get the highest risk hazards (top 3) with room information
      // Create a comprehensive set of hazards to exclude based on both trashing and feedback
      const excludedHazardsForTopHazards = new Set<string>();
      
      // Add all hazards marked for removal to the excluded set
      feedbacks.forEach(feedback => {
        if (feedback.feedback_type === 'remove') {
          const key = `${feedback.analysis_id}_${feedback.hazard_index}`;
          excludedHazardsForTopHazards.add(key);
          console.log(`Adding hazard ${key} to exclusion list from feedback (for top hazards)`);
        }
      });
      
      // Also filter out hazards that have been marked for removal
      const allHazards = analyses.flatMap(a => 
        a.hazards
          // Filter out any hazards marked for removal
          .filter((h, index) => {
            const key = `${a.id}_${index}`;
            const feedback = feedbackMap.get(key);
            const isRemoved = feedback && feedback.feedback_type === 'remove';
            
            if (isRemoved) {
              console.log(`Excluding hazard ${a.id}_${index} from summary due to removal feedback`);
            }
            
            return !isRemoved;
          })
          .map(h => ({
            ...h,
            roomType: a.room_type,
            roomId: a.id,
            // Add feedback type for proper tracking in UI
            feedback: (function() {
              const key = `${a.id}_${a.hazards.indexOf(h)}`;
              const feedback = feedbackMap.get(key);
              return feedback ? feedback.feedback_type : undefined;
            })()
          }))
      );
      const sortedHazards = [...allHazards].sort((a, b) => b.risk_level - a.risk_level);
      const topHazards = sortedHazards.slice(0, 8);
      
      // Consolidate similar recommendations
      const allRecommendations = allHazards.map(h => ({
        text: h.recommendation,
        roomType: h.roomType,
        risk: h.risk_level
      }));
      
      // Group similar recommendations using similarity detection
      const uniqueRecommendations: { text: string, roomTypes: string[], risk: number }[] = [];
      
      allRecommendations.forEach(rec => {
        // Check if a similar recommendation already exists
        const similarIndex = uniqueRecommendations.findIndex(unique => 
          // Simple similarity check - words in common
          isSimilarRecommendation(unique.text, rec.text)
        );
        
        if (similarIndex >= 0) {
          // Add this room type if not already included
          if (!uniqueRecommendations[similarIndex].roomTypes.includes(rec.roomType)) {
            uniqueRecommendations[similarIndex].roomTypes.push(rec.roomType);
          }
          // Take the higher risk level
          uniqueRecommendations[similarIndex].risk = Math.max(
            uniqueRecommendations[similarIndex].risk, 
            rec.risk
          );
        } else {
          // Add as a new unique recommendation
          uniqueRecommendations.push({
            text: rec.text,
            roomTypes: [rec.roomType],
            risk: rec.risk
          });
        }
      });
      
      // Sort by risk level and take top ones
      const sortedRecommendations = uniqueRecommendations
        .sort((a, b) => b.risk - a.risk)
        .slice(0, 5);
      
      // Format recommendations with room types
      const topRecommendations = sortedRecommendations.map(rec => 
        `${rec.text} (${rec.roomTypes.map(rt => formatRoomType(rt)).join(', ')})`
      );
      
      // Use the similarity check function defined outside of this block
      
      // Using formatRoomType function defined at the top
      
      // Get session info for child details
      const session = await storage.getSession(sessionId);
      const childInfo = session ? {
        childAge: session.child_age,
        developmentStage: session.development_stage,
        homeType: session.home_type
      } : null;
      
      // Add detailed logging to diagnose the issue
      console.log('Analyses count:', analyses.length);
      
      analyses.forEach((analysis, index) => {
        console.log(`Analysis ${index + 1} room type:`, analysis.room_type);
        console.log(`Analysis ${index + 1} hazards count:`, (analysis.hazards || []).length);
        
        // Check hazards structure
        if (analysis.hazards && Array.isArray(analysis.hazards)) {
          analysis.hazards.forEach((hazard, hIndex) => {
            console.log(`Hazard ${index + 1}.${hIndex + 1}:`, 
              hazard.description, 
              'Has affiliate product:', !!hazard.affiliate_product);
            
            if (hazard.affiliate_product) {
              console.log(`Affiliate product for ${index + 1}.${hIndex + 1}:`, 
                hazard.affiliate_product.type, 
                hazard.affiliate_product.description);
            }
          });
        } else {
          console.log(`Analysis ${index + 1} hazards is not an array or undefined:`, analysis.hazards);
        }
      });
      
      // Extract all affiliate products for the summary page
      // First filter analyses that should be excluded
      const filteredAnalyses = [...analyses];
      
      // Check for deleted_analyses in the query params again specifically for affiliate products
      // This ensures consistency between what's shown in UI and what's included in reports
      const deletedAnalysesForAffiliateParam = req.query.deleted_analyses;
      if (typeof deletedAnalysesForAffiliateParam === 'string' && deletedAnalysesForAffiliateParam) {
        try {
          const deletedAnalyses = JSON.parse(deletedAnalysesForAffiliateParam);
          if (Array.isArray(deletedAnalyses) && deletedAnalyses.length > 0) {
            console.log(`Filtering out ${deletedAnalyses.length} deleted analyses from affiliate products`);
            // Filter deleted analyses
            const filteredByDeleted = filteredAnalyses.filter(analysis => !deletedAnalyses.includes(analysis.id));
            // Only change if filtering actually did something
            if (filteredByDeleted.length !== filteredAnalyses.length) {
              console.log(`Removed ${filteredAnalyses.length - filteredByDeleted.length} analyses for affiliate products`);
              filteredAnalyses.length = 0; // Clear array
              filteredAnalyses.push(...filteredByDeleted); // Replace with filtered version
            }
          }
        } catch (e) {
          console.error('Error parsing deleted_analyses for affiliate filtering:', e);
        }
      }
      
      // Create a comprehensive set of hazards to exclude based on both trashing and feedback
      const excludedHazards = new Set<string>();
      
      // Add all hazards marked for removal to the excluded set
      feedbacks.forEach(feedback => {
        if (feedback.feedback_type === 'remove') {
          const key = `${feedback.analysis_id}_${feedback.hazard_index}`;
          excludedHazards.add(key);
          console.log(`Adding hazard ${key} to exclusion list from feedback`);
        }
      });
      
      // Log complete exclusion list for debugging
      console.log(`Total excluded hazards: ${excludedHazards.size}`);
      
      // Create a map to track all removed products by type for more comprehensive filtering
      const removedProductTypes = new Set<string>();
      
      // First, identify all product types that have been removed via trash can
      for (const analysis of filteredAnalyses) {
        if (!analysis.hazards || !Array.isArray(analysis.hazards)) continue;
        
        analysis.hazards.forEach((hazard, index) => {
          const key = `${analysis.id}_${index}`;
          if (excludedHazards.has(key) && hazard.affiliate_product?.type) {
            // Add this product type to our removed set
            removedProductTypes.add(hazard.affiliate_product.type);
            console.log(`Marking product type "${hazard.affiliate_product.type}" as removed because hazard was trash-canned`);
          }
        });
      }
      
      // Now filter out hazards marked for removal AND products of types that have been removed
      // Create a deeply filtered copy with no duplicates
      const uniqueProductTypes = new Set<string>();
      const allAffiliateProducts = filteredAnalyses.flatMap(a => {
        if (!a.hazards || !Array.isArray(a.hazards)) return [];
        
        const productsFromAnalysis = a.hazards
          .filter((h, index) => {
            // Filter out if hazard is removed
            const key = `${a.id}_${index}`;
            const isExcluded = excludedHazards.has(key);
            
            if (isExcluded) {
              console.log(`Filtering out hazard ${a.id}_${index} from affiliate products due to removal feedback`);
              return false;
            }
            
            // Check if product exists
            if (!h.affiliate_product || !h.affiliate_product.type) {
              return false;
            }
            
            // IMPORTANT: Filter out if this product type has been removed elsewhere via trash can
            if (removedProductTypes.has(h.affiliate_product.type)) {
              console.log(`Filtering out product ${h.affiliate_product.type} because it was removed in another hazard`);
              return false;
            }
            
            // Check for duplicates and skip if we already have this product type
            if (uniqueProductTypes.has(h.affiliate_product.type)) {
              console.log(`Skipping duplicate product ${h.affiliate_product.type}`);
              return false;
            }
            
            // Add to our set of seen product types
            uniqueProductTypes.add(h.affiliate_product.type);
            return true;
          })
          .map(h => {
            if (h.affiliate_product && h.affiliate_product.type) {
              console.log(`Adding product ${h.affiliate_product.type} for hazard: ${h.description}`);
              return h.affiliate_product;
            }
            return null;
          })
          .filter(product => product !== null);
          
        return productsFromAnalysis;
      });
      
      console.log(`Filtered affiliate products count after removing feedback: ${allAffiliateProducts.length}`);
      
      // Debug information
      console.log('Found affiliate products for summary:', allAffiliateProducts.length);
      allAffiliateProducts
        .filter((product): product is AffiliateProduct => 
          product !== null && 
          product !== undefined && 
          typeof product === 'object' && 
          'type' in product && 
          'description' in product)
        .forEach((product, index) => {
          console.log(`Product ${index + 1}: ${product.type} - ${product.description}`);
        });
      
      // Extract gate measurements from hazards - use excludedHazardsForTopHazards
      const gateHazards = allHazards.filter(h => {
        // Check if this is a gate-related hazard
        const isGateHazard = (
          (h.affiliate_product?.type === 'baby_gate_pressure' || 
           h.affiliate_product?.type === 'baby_gate_stairs') ||
          h.recommendation?.toLowerCase().includes('gate') ||
          h.description?.toLowerCase().includes('gate')
        );
        
        // Check for gate_width_inches - log additional debug info
        if (isGateHazard) {
          console.log(`Found gate-related hazard: "${h.description}" with width: ${h.gate_width_inches || 'none'}`);
        }
        
        // Only include if it has gate_width_inches measurement
        return isGateHazard && h.gate_width_inches && h.gate_width_inches > 0;
      });
      
      // Organize measured gates by room type
      const gateMeasurements = {
        totalGates: gateHazards.length,
        measurementsByRoom: {} as Record<string, { roomType: string, gates: Array<{width: number, description: string, location?: string}> }>
      };
      
      gateHazards.forEach(hazard => {
        const roomType = hazard.roomType || 'unknown';
        if (!gateMeasurements.measurementsByRoom[roomType]) {
          gateMeasurements.measurementsByRoom[roomType] = {
            roomType,
            gates: []
          };
        }
        
        gateMeasurements.measurementsByRoom[roomType].gates.push({
          width: hazard.gate_width_inches || 0,
          description: hazard.description,
          location: hazard.description.replace(/gate/i, '').trim() // Extract location from description
        });
      });
      
      res.status(200).json({
        analyzed: {
          roomCount: roomTypes.length,
          photoCount: analyses.length,
          roomTypes,
          // Move allAffiliateProducts inside analyzed object since that's where we access it
          allAffiliateProducts
        },
        overallRiskLevel: totalRiskLevel,
        topHazards,
        topRecommendations,
        gateMeasurements,
        childInfo
      });
    } catch (error) {
      console.error('Error generating summary:', error);
      res.status(500).json({ message: 'Failed to generate summary' });
    }
  });

  // Endpoint to send follow-up emails to users
  app.get('/api/follow-up-emails', async (req: Request, res: Response) => {
    try {
      // Check for API key
      const apiKey = req.headers['x-api-key'];
      if (!apiKey || apiKey !== process.env.API_SECRET) {
        return res.status(401).json({ message: 'Unauthorized: Invalid API key' });
      }

      // Find users who need follow-up emails
      const usersForFollowUp = await storage.getUsersForFollowUp();
      console.log(`Found ${usersForFollowUp.length} users who need follow-up emails`);

      // For each user, send an appropriate follow-up email based on their child's development stage
      const results = [];
      for (const user of usersForFollowUp) {
        try {
          // In a real implementation, you would:
          // 1. Generate personalized content based on user's child data
          // 2. Send email with updated recommendations
          // 3. Update the next follow-up date
          
          // For now, just record that we processed the user and update their follow-up date
          console.log(`Would send follow-up email to ${user.email}`);
          
          // Calculate next follow-up date (6 months from now)
          const nextFollowUpDate = new Date();
          nextFollowUpDate.setMonth(nextFollowUpDate.getMonth() + 6);
          
          // Update the user's follow-up date
          await storage.updateNextFollowUpDate(user.id, nextFollowUpDate.toISOString());
          
          results.push({
            userId: user.id,
            email: user.email,
            status: 'processed',
            nextFollowUp: nextFollowUpDate.toISOString()
          });
        } catch (userError) {
          console.error(`Error processing follow-up for user ${user.id}:`, userError);
          results.push({
            userId: user.id,
            email: user.email,
            status: 'error',
            error: userError instanceof Error ? userError.message : 'Unknown error'
          });
        }
      }
      
      res.status(200).json({
        processed: results.length,
        results
      });
    } catch (error) {
      console.error('Error processing follow-up emails:', error);
      res.status(500).json({ message: 'Failed to process follow-up emails' });
    }
  });
  
  app.post('/api/email-report', async (req: Request, res: Response) => {
    try {
      console.log('Email report request received:', req.body);
      
      // Validate request body
      const validation = emailSchema.safeParse(req.body);
      
      if (!validation.success) {
        console.log('Email report validation failed:', validation.error.errors);
        return res.status(400).json({ 
          message: 'Invalid request data', 
          errors: validation.error.errors 
        });
      }
      
      const { 
        email, 
        subscribedToNewsletter, 
        first_name, 
        last_name, 
        notification_preferences = true,
        zip_code
      } = validation.data;
      const { sessionId } = req.body;
      
      if (!sessionId) {
        return res.status(400).json({ message: 'No session ID provided' });
      }
      
      console.log(`Email request received for session ${sessionId} to ${email}`);
      console.log(`Newsletter subscription: ${subscribedToNewsletter}`);
      
      try {
        // Get analyses from storage
        let analyses = await storage.getAnalysesBySessionId(sessionId);
        
        if (analyses.length === 0) {
          console.log('No analyses found for email report');
          return res.status(400).json({ message: 'No analyses found for this session. Please upload and analyze at least one photo first.' });
        }

        // Check for deleted_analyses in the query params
        const deletedAnalysesForEmailParam = req.query.deleted_analyses;
        if (typeof deletedAnalysesForEmailParam === 'string' && deletedAnalysesForEmailParam) {
          try {
            const deletedAnalyses = JSON.parse(deletedAnalysesForEmailParam);
            if (Array.isArray(deletedAnalyses) && deletedAnalyses.length > 0) {
              console.log(`Filtering out ${deletedAnalyses.length} deleted analyses from email report`);
              const prevCount = analyses.length;
              analyses = analyses.filter(analysis => !deletedAnalyses.includes(analysis.id));
              const removedCount = prevCount - analyses.length;
              console.log(`Removed ${removedCount} analyses from email report that were marked as deleted`);
            }
          } catch (e) {
            console.error('Error parsing deleted_analyses query param:', e);
          }
        }
        
        // Get all hazard feedback for this session to filter out removed hazards
        const feedbacks = await storage.getHazardFeedbackBySession(sessionId);
        console.log(`Found ${feedbacks.length} feedback entries for email report of session ${sessionId}`);
        
        // Map feedback by analysis_id and hazard_index
        const feedbackMap = new Map();
        feedbacks.forEach(feedback => {
          const key = `${feedback.analysis_id}_${feedback.hazard_index}`;
          feedbackMap.set(key, feedback);
        });
        
        // Filter out hazards marked for removal
        const excludedHazardsForEmail = new Set<string>();
        
        // First build a set of all excluded hazards
        feedbacks.forEach(feedback => {
          if (feedback.feedback_type === 'remove') {
            const key = `${feedback.analysis_id}_${feedback.hazard_index}`;
            excludedHazardsForEmail.add(key);
            console.log(`Adding hazard ${key} to exclusion list for email`);
          }
        });
        
        console.log(`Total excluded hazards for email: ${excludedHazardsForEmail.size}`);
        
        // Now filter out hazards and ensure feedback property is set
        analyses.forEach(analysis => {
          if (analysis.hazards && Array.isArray(analysis.hazards)) {
            analysis.hazards = analysis.hazards.filter((hazard, index) => {
              const key = `${analysis.id}_${index}`;
              const feedback = feedbackMap.get(key);
              
              // Add feedback property to the hazard object for filtering in other places
              if (feedback) {
                hazard.feedback = feedback.feedback_type;
              }
              
              const isExcluded = excludedHazardsForEmail.has(key);
              if (isExcluded) {
                console.log(`Filtering out hazard ${key} from email: ${hazard.description}`);
                return false;
              }
              
              return !feedback || feedback.feedback_type !== 'remove';
            });
          }
        });
        
        // Ensure hazards are properly parsed from JSON if stored as string
        analyses.forEach(analysis => {
          if (typeof analysis.hazards === 'string') {
            try {
              analysis.hazards = JSON.parse(analysis.hazards);
              console.log(`Had to parse hazards from string for email analysis ${analysis.id}`);
            } catch (e) {
              console.error('Error parsing hazards JSON for email:', e);
              analysis.hazards = [];
            }
          }
          
          // Debug each hazard's affiliate product
          if (analysis.hazards && Array.isArray(analysis.hazards)) {
            analysis.hazards.forEach((hazard, idx) => {
              console.log(`Email analysis hazard ${idx}:`, 
                hazard.description, 
                'Has affiliate product:', !!hazard.affiliate_product);
              
              if (hazard.affiliate_product) {
                console.log(`Email affiliate product:`, hazard.affiliate_product.type);
              }
            });
          }
        });
        
        // Get session to retrieve child information
        const session = await storage.getSession(sessionId);
        
        // Check if SendGrid API key is available
        if (!process.env.SENDGRID_API_KEY || process.env.SENDGRID_API_KEY === "missing-api-key") {
          console.error('Missing SendGrid API key - Cannot send email');
          return res.status(400).json({ 
            message: 'SendGrid API key is missing or invalid. Please provide a valid API key to send emails.'
          });
        }
        
        try {
          // Send the email report
          console.log(`Sending safety report email to ${email} with ${analyses.length} analyses`);
          
          // First update the session with email
          await storage.updateSession(sessionId, { 
            email, 
            completed: true,
            step: "success"
          });
          
          // Create or update the user for follow-up emails
          const userData = {
            first_name: first_name,
            last_name: last_name,
            subscribedToNewsletter,
            notification_preferences,
            zip_code: zip_code || null
          };
          
          // Store user with child information for follow-up emails
          const user = await storage.createOrUpdateUser(email, userData);
          console.log(`User ${user.id} created/updated for follow-up emails`);
          
          // Calculate age-appropriate follow-up date based on child's current age
          if (session && session.child_age) {
            try {
              // Extract numeric age from string like "3 months" or "2 years"
              const ageString = session.child_age.toLowerCase();
              const ageMatch = ageString.match(/(\d+)/);
              let months = 0;
              
              if (ageMatch && ageMatch[1]) {
                const ageNumber = parseInt(ageMatch[1], 10);
                
                if (ageString.includes('month')) {
                  months = ageNumber;
                } else if (ageString.includes('year')) {
                  months = ageNumber * 12;
                }
                
                // Determine follow-up timing based on age
                let followUpMonths = 3; // Default to 3 months
                
                if (months < 6) {
                  // For babies under 6 months, follow up in 2 months
                  followUpMonths = 2;
                } else if (months < 12) {
                  // For babies 6-12 months, follow up in 3 months
                  followUpMonths = 3;
                } else if (months < 24) {
                  // For toddlers 1-2 years, follow up in 4 months
                  followUpMonths = 4;
                } else {
                  // For older children, follow up in 6 months
                  followUpMonths = 6;
                }
                
                // Calculate next follow-up date
                const nextFollowUpDate = new Date();
                nextFollowUpDate.setMonth(nextFollowUpDate.getMonth() + followUpMonths);
                
                // Update user with next follow-up date
                await storage.updateNextFollowUpDate(user.id, nextFollowUpDate.toISOString());
                console.log(`Set next follow-up date for user ${user.id} to ${nextFollowUpDate.toISOString()}`);
              }
            } catch (ageError) {
              console.error('Error calculating follow-up date from age:', ageError);
              // Use default follow-up date (handled in createOrUpdateUser)
            }
          }
          
          console.log('Email flow completed, attempting to send email...');
          
          // Return success to the user immediately so they don't have to wait
          res.status(200).json({ 
            success: true, 
            message: 'Your safety report has been processed and will be emailed to you shortly.',
          });
          
          // Try to send email in the background but don't make it blocking
          sendSafetyReport({
            to: email,
            analyses,
            subscribedToNewsletter,
            firstName: first_name,
            lastName: last_name,
            notificationPreferences: notification_preferences,
            professionalInstallation: zip_code ? {
              zipCode: zip_code
            } : undefined
          }).then(() => {
            console.log(`Email successfully sent to ${email}`);
          }).catch(err => {
            console.error('Error sending email via SendGrid:', err);
            console.error('Error details:', err.response?.body || err.message);
          });
          
        } catch (sendGridError) {
          console.error('Error with SendGrid email:', sendGridError);
          // Still return success to user since this is a demo
          return res.status(200).json({ 
            success: true, 
            message: 'Analysis complete! In a production environment, your report would be emailed to you.'
          });
        }
      } catch (emailError) {
        console.error('Error in email sending process:', emailError);
        res.status(500).json({ message: 'Error processing email request' });
      }
    } catch (error) {
      console.error('Error sending email report:', error);
      res.status(500).json({ message: 'Failed to send email report' });
    }
  });

  // Endpoint for submitting hazard feedback
  app.post('/api/hazard-feedback', async (req: Request, res: Response) => {
    try {
      console.log('Hazard feedback request received:', req.body);
      
      // Validate request data
      const validation = hazardFeedbackSchema.safeParse(req.body);
      
      if (!validation.success) {
        return res.status(400).json({ 
          message: 'Invalid hazard feedback data', 
          errors: validation.error.errors 
        });
      }
      
      const { analysisId, hazardIndex, feedbackType, sessionId } = validation.data;
      
      // Get the analysis to retrieve the hazard description
      const analyses = await storage.getAnalysesBySessionId(sessionId);
      const analysis = analyses.find(a => a.id === analysisId);
      
      if (!analysis) {
        return res.status(404).json({ 
          message: 'Analysis not found'
        });
      }
      
      if (!analysis.hazards || !Array.isArray(analysis.hazards) || !analysis.hazards[hazardIndex]) {
        return res.status(404).json({ 
          message: 'Hazard not found in the specified analysis'
        });
      }
      
      // Get the hazard description for categorization
      const hazard = analysis.hazards[hazardIndex];
      
      // Categorize the hazard using our ML-based or keyword-based categorization
      const hazardCategory = await categorizeHazard(hazard.description);
      
      console.log(`Categorized hazard: "${hazard.description}" → ${hazardCategory}`);
      
      // Store the feedback
      const feedback = await storage.addHazardFeedback({
        analysis_id: analysisId,
        hazard_index: hazardIndex,
        feedback_type: feedbackType as FeedbackType,
        hazard_category: hazardCategory,
        session_id: sessionId,
        hazard_description: hazard.description,
        risk_level: hazard.risk_level,
        room_type: analysis.room_type,
        model_version: analysis.model_name || 'gpt-4o',
        prompt_id: analysis.prompt_version || null // Include the prompt version if available
      });
      
      // Return the created feedback
      res.status(201).json({
        success: true,
        feedback
      });
      
    } catch (error) {
      console.error('Error processing hazard feedback:', error);
      res.status(500).json({ 
        message: 'Failed to process hazard feedback',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });
  
  // New endpoint for updating hazard properties (like gate_width_inches)
  app.patch('/api/hazard-update', async (req: Request, res: Response) => {
    try {
      console.log('PATCH /api/hazard-update received request:', req.body);
      
      // Extract values from request body with type safety
      const sessionId = req.body.sessionId;
      const analysisId = req.body.analysisId;
      const hazardIndex = req.body.hazardIndex;
      const gateWidthInches = req.body.gateWidthInches; 
      
      // Perform manual validation for each field
      if (!sessionId || typeof sessionId !== 'string') {
        return res.status(400).json({ message: 'Invalid sessionId' });
      }
      
      if (!analysisId || typeof analysisId !== 'number') {
        return res.status(400).json({ message: 'Invalid analysisId' });
      }
      
      if (hazardIndex === undefined || typeof hazardIndex !== 'number' || hazardIndex < 0) {
        return res.status(400).json({ message: 'Invalid hazardIndex' });
      }
      
      // Validate gateWidthInches if provided
      if (gateWidthInches !== undefined && gateWidthInches !== null) {
        if (typeof gateWidthInches !== 'number') {
          return res.status(400).json({ message: 'Invalid gateWidthInches' });
        }
      }
      
      // Get the analysis to verify it exists and belongs to the session
      const analyses = await storage.getAnalysesBySessionId(sessionId);
      const analysis = analyses.find(a => a.id === analysisId);
      
      if (!analysis) {
        return res.status(404).json({ 
          message: 'Analysis not found'
        });
      }
      
      if (!analysis.hazards || !Array.isArray(analysis.hazards) || !analysis.hazards[hazardIndex]) {
        return res.status(404).json({ 
          message: 'Hazard not found in the specified analysis'
        });
      }
      
      // If gate width is provided, update it
      if (gateWidthInches !== undefined) {
        const success = await storage.updateHazardProperty(
          analysisId, 
          hazardIndex, 
          'gate_width_inches', 
          gateWidthInches
        );
        
        if (!success) {
          return res.status(500).json({ 
            message: 'Failed to update gate width'
          });
        }
        
        return res.status(200).json({
          success: true,
          message: 'Gate width updated successfully',
          gateWidthInches
        });
      } else {
        return res.status(400).json({ 
          message: 'No properties to update were provided'
        });
      }
    } catch (error) {
      console.error('Error updating hazard properties:', error);
      res.status(500).json({ 
        message: 'Failed to update hazard properties',
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  const httpServer = createServer(app);
  
  return httpServer;
}