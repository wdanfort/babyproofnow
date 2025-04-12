import { pgTable, text, serial, integer, boolean, jsonb, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// User table for storing email addresses and follow-up information
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().default(''), // Default value to satisfy NOT NULL constraint
  password: text("password").notNull().default(''), // Default value to satisfy NOT NULL constraint
  email: text("email").notNull().unique(),
  first_name: text("first_name"),
  last_name: text("last_name"),
  last_follow_up_date: text("last_follow_up_date"),
  next_follow_up_date: text("next_follow_up_date"),
  subscribedToNewsletter: boolean("subscribed_to_newsletter").default(false),
  notification_preferences: boolean("notification_preferences").default(true),
  zip_code: text("zip_code"), // Added for professional installation service
  wants_professional_installation: boolean("wants_professional_installation").default(false), // For installation service opt-in
});

// Room types
export const ROOM_TYPES = [
  "kitchen",
  "bedroom",
  "bathroom",
  "living_room",
  "yard",
  "unknown",
  "not_relevant"
] as const;

// Hazard category ontology
export const HAZARD_CATEGORIES = [
  "tip_over",
  "sharp_edge",
  "choking_hazard",
  "burn_risk",
  "electrical",
  "access_control",
  "fall_risk",
  "drowning",
  "poisoning",
  "strangulation",
  "crushing",
  "climbing_risk",
  "glass_hazard",
  "pet_interaction",
  "inadequate_sleep_environment",
  "unanchored_furniture",
  "window_access",
  "loose_objects",
  "open_storage",
  "supervision_risk",
  "obstructed_visibility"
] as const;

// Feedback types
export const FEEDBACK_TYPES = [
  "thumbs_up",
  "thumbs_down",
  "remove"
] as const;

// Hazard structure
export const hazardSchema = z.object({
  description: z.string(),
  risk_level: z.number().min(0).max(10),
  recommendation: z.string(),
  affiliate_product: z.object({
    type: z.string(),
    description: z.string(),
    link: z.string(),
  }).optional(),
  feedback: z.enum(FEEDBACK_TYPES).optional(), // Added to track user feedback
});

export type Hazard = z.infer<typeof hazardSchema>;

// Analysis result table
export const analyses = pgTable("analyses", {
  id: serial("id").primaryKey(),
  session_id: text("session_id").notNull(),
  filename: text("filename").notNull(),
  room_type: text("room_type").notNull(),
  risk_level: integer("risk_level").notNull(),
  hazards: jsonb("hazards").notNull().$type<Hazard[]>(),
  recommendations: jsonb("recommendations").notNull().$type<string[]>(),
  created_at: text("created_at").notNull(),
  // Track which prompt version was used for this analysis
  prompt_version: text("prompt_version"),
  model_name: text("model_name"),
  // We no longer store image data in the database for privacy and performance reasons
  // Images are only processed in memory and the results are stored
});

// Session table to track uploads
export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  email: text("email"),
  created_at: text("created_at").notNull(),
  completed: boolean("completed").default(false),
  step: text("step").default("upload"),
  child_age: text("child_age"),
  development_stage: text("development_stage"),
  home_type: text("home_type"),
});

// Insert schemas
export const insertUserSchema = createInsertSchema(users);

export const insertAnalysisSchema = createInsertSchema(analyses).omit({
  id: true,
});

export const insertSessionSchema = createInsertSchema(sessions).omit({
  id: true,
});

// Additional schemas for validation
export const emailSchema = z.object({
  email: z.string().email(),
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  subscribedToNewsletter: z.boolean().optional().default(false),
  notification_preferences: z.boolean().optional().default(true),
  zip_code: z.string().optional().refine(val => !val || /^\d{5}(-\d{4})?$/.test(val), {
    message: "Please enter a valid US ZIP code (e.g., 12345 or 12345-6789)"
  }),
  wants_professional_installation: z.boolean().optional().default(false),
});

export const uploadImageResponseSchema = z.object({
  imageUrl: z.string(),
  filename: z.string(),
});

// Hazard feedback table
export const hazardFeedback = pgTable("hazard_feedback", {
  id: serial("id").primaryKey(),
  analysis_id: integer("analysis_id").notNull(),
  hazard_index: integer("hazard_index").notNull(), // Index of the hazard in the analysis.hazards array
  hazard_description: text("hazard_description").notNull(),
  risk_level: integer("risk_level").notNull(),
  room_type: text("room_type").notNull(),
  feedback_type: text("feedback_type").notNull(), // thumbs_up, thumbs_down, remove
  hazard_category: text("hazard_category").notNull(), // From HAZARD_CATEGORIES
  prompt_id: text("prompt_id"), // The prompt or template ID used to generate this hazard
  model_version: text("model_version").notNull(), // The AI model version used (e.g., "gpt-4o")
  affiliate_product_type: text("affiliate_product_type"), // The type of product recommended
  affiliate_url: text("affiliate_url"), // The URL of the affiliate product
  // Note: clicked_at and converted_at are not in the actual table
  // clicked_at: timestamp("clicked_at"), // When the affiliate link was clicked (if at all)
  // converted_at: timestamp("converted_at"), // When the affiliate link led to a purchase (if at all)
  created_at: timestamp("created_at").defaultNow().notNull(),
  session_id: text("session_id").notNull(),
});

export const childInfoSchema = z.object({
  child_age: z.string().nullable().optional(),
  development_stage: z.string().nullable().optional(),
  home_type: z.string().nullable().optional()
});

// Hazard feedback schema for validation
export const hazardFeedbackSchema = z.object({
  analysisId: z.number(),
  hazardIndex: z.number(),
  feedbackType: z.enum(FEEDBACK_TYPES),
  sessionId: z.string(),
});

// Types
export type InsertUser = z.infer<typeof insertUserSchema>;
export type InsertAnalysis = z.infer<typeof insertAnalysisSchema>;
export type InsertSession = z.infer<typeof insertSessionSchema>;
export type User = typeof users.$inferSelect;
export type Analysis = typeof analyses.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type HazardFeedback = typeof hazardFeedback.$inferSelect;
export type EmailRequest = z.infer<typeof emailSchema>;
export type UploadImageResponse = z.infer<typeof uploadImageResponseSchema>;
export type RoomType = (typeof ROOM_TYPES)[number];
export type HazardCategory = (typeof HAZARD_CATEGORIES)[number];
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];

// Insert schemas for new tables
export const insertHazardFeedbackSchema = createInsertSchema(hazardFeedback).omit({
  id: true,
  created_at: true,
});

export type InsertHazardFeedback = z.infer<typeof insertHazardFeedbackSchema>;
