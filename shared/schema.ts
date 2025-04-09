import { pgTable, text, serial, integer, boolean, jsonb } from "drizzle-orm/pg-core";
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
  image_data: text("image_data"), // Base64 encoded image data with MIME type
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
});

export const uploadImageResponseSchema = z.object({
  imageUrl: z.string(),
  filename: z.string(),
});

export const childInfoSchema = z.object({
  child_age: z.string().nullable().optional(),
  development_stage: z.string().nullable().optional(),
  home_type: z.string().nullable().optional()
});

// Types
export type InsertUser = z.infer<typeof insertUserSchema>;
export type InsertAnalysis = z.infer<typeof insertAnalysisSchema>;
export type InsertSession = z.infer<typeof insertSessionSchema>;
export type User = typeof users.$inferSelect;
export type Analysis = typeof analyses.$inferSelect & {
  image_data?: string | null;
};
export type Session = typeof sessions.$inferSelect;
export type EmailRequest = z.infer<typeof emailSchema>;
export type UploadImageResponse = z.infer<typeof uploadImageResponseSchema>;
export type RoomType = (typeof ROOM_TYPES)[number];
