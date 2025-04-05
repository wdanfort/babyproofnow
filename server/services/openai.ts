import OpenAI from "openai";
import { RoomType, ROOM_TYPES, Hazard } from "@shared/schema";

// the newest OpenAI model is "gpt-4o" which was released May 13, 2024. do not change this unless explicitly requested by the user
const DEFAULT_MODEL = "gpt-4o";

if (!process.env.OPENAI_API_KEY) {
  console.warn("Warning: OPENAI_API_KEY environment variable is not set. AI features will not work.");
}

const openai = new OpenAI({ 
  apiKey: process.env.OPENAI_API_KEY || "missing-api-key"
});

export interface AnalysisResult {
  roomType: RoomType;
  hazards: Hazard[];
  overallRiskLevel: number;
}

export async function analyzeImage(base64Image: string): Promise<AnalysisResult> {
  try {
    const prompt = `
    You are an expert in child safety and babyproofing. Analyze this image of a room and identify potential hazards for babies and toddlers (0-3 years old).

    Provide the following information in JSON format:
    1. Room type: Identify the type of room (${ROOM_TYPES.join(", ")})
    2. Hazards: Identify up to 5 potential safety hazards in the room. For each hazard include:
       - description: Brief description of the hazard
       - risk_level: Risk level on a scale of 0-10 (0 being safe, 10 being extremely dangerous)
       - recommendation: Specific recommendation to mitigate the hazard
    3. overall_risk_level: Overall risk level of the room on a scale of 0-10

    Response should be formatted as valid JSON.
    `;

    const visionResponse = await openai.chat.completions.create({
      model: DEFAULT_MODEL,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: prompt
            },
            {
              type: "image_url",
              image_url: {
                url: `data:image/jpeg;base64,${base64Image}`
              }
            }
          ],
        },
      ],
      response_format: { type: "json_object" },
      max_tokens: 1000,
    });

    const responseContent = visionResponse.choices[0].message.content;
    
    if (!responseContent) {
      throw new Error("No response from OpenAI");
    }

    const parsedResult = JSON.parse(responseContent);
    
    // Ensure room type is valid
    const roomType = ROOM_TYPES.includes(parsedResult.room_type as RoomType) 
      ? parsedResult.room_type 
      : "unknown";
      
    // Validate and format hazards
    const hazards = Array.isArray(parsedResult.hazards) 
      ? parsedResult.hazards.map((hazard: any) => ({
          description: String(hazard.description || "Unknown hazard"),
          risk_level: Number(hazard.risk_level || 0),
          recommendation: String(hazard.recommendation || "No recommendation provided")
        }))
      : [];
    
    // Validate overall risk level
    const overallRiskLevel = typeof parsedResult.overall_risk_level === 'number' 
      ? Math.min(10, Math.max(0, parsedResult.overall_risk_level)) 
      : 0;

    return {
      roomType,
      hazards,
      overallRiskLevel
    };
  } catch (error) {
    console.error("Error analyzing image:", error);
    throw new Error(`Failed to analyze image: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}
