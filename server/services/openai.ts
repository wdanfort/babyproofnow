import OpenAI from "openai";
import { RoomType, ROOM_TYPES, Hazard, HAZARD_CATEGORIES, HazardCategory } from "@shared/schema";
import { findAffiliateProductForText } from "@shared/affiliate-links";
import crypto from 'crypto';

// the newest OpenAI model is "gpt-4o" which was released May 13, 2024. do not change this unless explicitly requested by the user
const DEFAULT_MODEL = "gpt-4o";

// Version tracking for prompt templates
// Increment this number when making substantive changes to the prompt template structure
const PROMPT_VERSION = "1.0";

if (!process.env.OPENAI_API_KEY) {
  console.warn("Warning: OPENAI_API_KEY environment variable is not set. AI features will not work.");
}

const openai = new OpenAI({ 
  apiKey: process.env.OPENAI_API_KEY || "missing-api-key"
});

/**
 * Generates a SHA-256 hash of the provided prompt text
 * @param promptText The prompt template text to hash
 * @returns A shortened hash that uniquely identifies the prompt
 */
function generatePromptHash(promptText: string): string {
  // Remove all whitespace and newlines to ensure consistent hashing
  const normalizedText = promptText.replace(/\s+/g, ' ').trim();
  const hash = crypto.createHash('sha256').update(normalizedText).digest('hex');
  
  // Return a shortened version of the hash for readability (first 10 characters)
  return `${PROMPT_VERSION}-${hash.substring(0, 10)}`;
}

export interface AnalysisResult {
  roomType: RoomType;
  hazards: Hazard[];
  overallRiskLevel: number;
  promptVersion?: string;
  modelName?: string;
}

export interface ChildInfo {
  childAge?: string | null;
  developmentStage?: string | null;
  homeType?: string | null;
}

/**
 * Categorizes a hazard description according to the defined hazard ontology
 * @param hazardDescription The natural language description of the hazard
 * @returns A standardized hazard category from the HAZARD_CATEGORIES list
 */
export async function categorizeHazard(hazardDescription: string): Promise<HazardCategory> {
  try {
    // Basic keyword mapping for simple cases to avoid unnecessary API calls
    const keywordMap: Record<string, HazardCategory> = {
      // Tip over hazards
      'tip over': 'tip_over',
      'tipping': 'tip_over',
      'bookshelf': 'tip_over',
      'tall furniture': 'tip_over',
      'unstable furniture': 'tip_over',
      
      // Sharp edges
      'sharp': 'sharp_edge',
      'corner': 'sharp_edge',
      'edge': 'sharp_edge',
      'pointed': 'sharp_edge',
      
      // Choking hazards
      'choking': 'choking_hazard',
      'small object': 'choking_hazard',
      'small part': 'choking_hazard',
      'tiny': 'choking_hazard',
      'swallow': 'choking_hazard',
      
      // Burn risks
      'burn': 'burn_risk',
      'hot': 'burn_risk',
      'stove': 'burn_risk',
      'oven': 'burn_risk',
      'fireplace': 'burn_risk',
      'radiator': 'burn_risk',
      
      // Electrical hazards
      'electric': 'electrical',
      'outlet': 'electrical',
      'plug': 'electrical',
      'cord': 'electrical',
      'socket': 'electrical',
      
      // Access control
      'access': 'access_control',
      'door': 'access_control',
      'gate': 'access_control',
      'barrier': 'access_control',
      'restrict': 'access_control',
      
      // Fall risks
      'fall': 'fall_risk',
      'stair': 'fall_risk',
      'step': 'fall_risk',
      'balcony': 'fall_risk',
      'height': 'fall_risk',
      
      // Drowning hazards
      'drown': 'drowning',
      'water': 'drowning',
      'bath': 'drowning',
      'tub': 'drowning',
      'pool': 'drowning',
      'bucket': 'drowning',
      'toilet': 'drowning',
      
      // Poisoning risks
      'poison': 'poisoning',
      'toxic': 'poisoning',
      'chemical': 'poisoning',
      'cleaning': 'poisoning',
      'medicine': 'poisoning',
      'medication': 'poisoning',
      'detergent': 'poisoning',
      
      // Strangulation risks
      'strangle': 'strangulation',
      'blind cord': 'strangulation',
      'curtain cord': 'strangulation',
      'rope': 'strangulation',
      'string': 'strangulation',
      
      // Crushing risks
      'crush': 'crushing',
      'heavy': 'crushing',
      'slam': 'crushing',
      'pinch': 'crushing',
      
      // Climbing risks
      'climb': 'climbing_risk',
      'scale': 'climbing_risk',
      
      // Glass hazards
      'glass': 'glass_hazard',
      'mirror': 'glass_hazard',
      'window': 'glass_hazard',
      'breakable': 'glass_hazard',
      
      // Pet interaction
      'pet': 'pet_interaction',
      'dog': 'pet_interaction',
      'cat': 'pet_interaction',
      'animal': 'pet_interaction',
      
      // Sleep environment
      'crib': 'inadequate_sleep_environment',
      'sleep': 'inadequate_sleep_environment',
      'bedding': 'inadequate_sleep_environment',
      'suffocation': 'inadequate_sleep_environment',
      'pillow': 'inadequate_sleep_environment',
      'blanket': 'inadequate_sleep_environment',
      
      // Unanchored furniture
      'anchor': 'unanchored_furniture',
      'secure furniture': 'unanchored_furniture',
      'strap': 'unanchored_furniture',
      'bolt': 'unanchored_furniture',
      
      // Window access
      'windowsill': 'window_access',
      'sill': 'window_access',
      'screen': 'window_access',
      
      // Loose objects
      'loose': 'loose_objects',
      'unsecured': 'loose_objects',
      'object': 'loose_objects',
      'decor': 'loose_objects',
      
      // Open storage
      'open': 'open_storage',
      'storage': 'open_storage',
      'shelf': 'open_storage',
      'cabinet': 'open_storage',
      'drawer': 'open_storage',
      
      // Supervision
      'supervision': 'supervision_risk',
      'supervise': 'supervision_risk',
      'monitor': 'supervision_risk',
      'watch': 'supervision_risk',
      
      // Visibility
      'visibility': 'obstructed_visibility',
      'view': 'obstructed_visibility',
      'see': 'obstructed_visibility',
      'blind spot': 'obstructed_visibility'
    };

    // Check for keyword matches first to avoid API calls for simple cases
    const lowerDescription = hazardDescription.toLowerCase();
    for (const [keyword, category] of Object.entries(keywordMap)) {
      if (lowerDescription.includes(keyword)) {
        return category as HazardCategory;
      }
    }
    
    // If no keyword match, use OpenAI to categorize
    const prompt = `
    You are a safety expert categorizing baby hazards. Given the following hazard description:
    
    "${hazardDescription}"
    
    Assign it to ONE of the following categories:
    ${HAZARD_CATEGORIES.join(", ")}
    
    Respond with ONLY the category name as a string with no additional text, quotes, or explanation.
    Example response: tip_over
    `;

    const response = await openai.chat.completions.create({
      model: DEFAULT_MODEL,
      messages: [
        {
          role: "system",
          content: "You are a precise categorization assistant that responds with only the exact category name from a provided list."
        },
        {
          role: "user",
          content: prompt
        }
      ],
      max_tokens: 20,
      temperature: 0.2
    });

    const categoryResponse = response.choices[0].message.content?.trim().toLowerCase();
    
    // Verify the response is a valid category
    if (categoryResponse && HAZARD_CATEGORIES.includes(categoryResponse as HazardCategory)) {
      return categoryResponse as HazardCategory;
    }
    
    // Default fallback if OpenAI response is invalid
    return "supervision_risk";
  } catch (error) {
    console.error("Error categorizing hazard:", error);
    // Default fallback category if we can't get a valid response
    return "supervision_risk";
  }
}

export async function analyzeImage(base64Image: string, childInfo?: ChildInfo): Promise<AnalysisResult> {
  try {
    console.log("Using direct OpenAI implementation for image analysis");
    
    // Customize prompt based on child information with updated rules
    let childInfoText = "";
    if (childInfo) {
      const details = [];
      if (childInfo.childAge) details.push(`Age: ${childInfo.childAge} months`);
      if (childInfo.developmentStage) details.push(`Development Stage: ${childInfo.developmentStage}`);
      if (childInfo.homeType) details.push(`Home Type: ${childInfo.homeType}`);
      
      if (details.length > 0) {
        childInfoText = `
Consider the following child-specific information when analyzing hazards:
${details.join('\n')}

IMPORTANT: Tailor your safety recommendations based on these specific criteria:

Development Stage: 
- Pre-Crawling: emphasize future-relevant items (and note this is for the future) or hazards from rolling (i.e. if placed on table) that an expert babyproofer would worry about at this stage. 
- Crawling: emphasize climbing hazards, choking risks, drowning, or future-relevant items involving assistant standing (like grabbing oven knobs) that an expert babyproofer would worry about at this stage. 
- Walking: Advice about opening doors, higher areas, stairs, or higher up appliances/sharp objects on tables, etc that an expert babyproofer would worry about at this stage.

Home Type (Own/Rent): 
- Rent: suggests temporary/removable safety solutions
- Own: can recommend permanent modifications including drilling in wall, removing or adding barriers, etc.

NOTE: Do not provide different recommendations based on child's age - use only the development stage and home type criteria above.
`;
      }
    }
    
    const prompt = `
    You are an expert in child safety and babyproofing. Analyze this image of a room and identify potential hazards for babies and toddlers (0-3 years old).${childInfoText}

    Provide the following information in JSON format:
    1. Room type: Identify the type of room (${ROOM_TYPES.join(", ")})
       IMPORTANT: When distinguishing between "bedroom" and "nursery":
       - Classify as "nursery" if the room contains: cribs, changing tables, baby monitors, infant toys, or is specifically set up for a baby/infant
       - Classify as "bedroom" for regular adult or older child bedrooms that lack specific infant/baby equipment
    2. Hazards: Identify up to 5 potential safety hazards in the room. For each hazard include:
       - description: Brief description of the hazard
       - risk_level: Risk level on a scale of 0-10 (0 being safe, 10 being extremely dangerous)
       - recommendation: Specific recommendation to mitigate the hazard. 
       
    IMPORTANT NOTE ON RECOMMENDATIONS:
    - Only recommend physical safety products when they're directly relevant to solving the specific hazard
    - For hazards involving crib safety, suffocation risks, water/drowning hazards, chemicals/poisons, medication storage, or supervision issues, DO NOT recommend physical products - focus on behavioral changes and safety practices instead
    - When appropriate, use specific terminology for physical products such as: "corner protector", "cabinet lock", "outlet cover", "baby gate", "pressure gate", "stair gate", "toilet lock", "stove knob lock", "furniture anchor", or "appliance lock"
    - Never force a product recommendation if it's not directly relevant to the hazard
    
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
      
    // Validate and format hazards, adding affiliate product links where applicable
    const hazards = Array.isArray(parsedResult.hazards) 
      ? parsedResult.hazards.map((hazard: any) => {
          const description = String(hazard.description || "Unknown hazard");
          const recommendation = String(hazard.recommendation || "No recommendation provided");
          
          // Look for matching affiliate products based on the hazard description and recommendation
          const affiliateProduct = findAffiliateProductForText(description) || 
                                  findAffiliateProductForText(recommendation);
          
          return {
            description,
            risk_level: Number(hazard.risk_level || 0),
            recommendation,
            ...(affiliateProduct ? { affiliate_product: affiliateProduct } : {})
          };
        })
      : [];
    
    // Validate overall risk level
    const overallRiskLevel = typeof parsedResult.overall_risk_level === 'number' 
      ? Math.min(10, Math.max(0, parsedResult.overall_risk_level)) 
      : 0;
    
    // Generate a hash of the prompt for versioning
    const promptHash = generatePromptHash(prompt);

    return {
      roomType,
      hazards,
      overallRiskLevel,
      promptVersion: promptHash,
      modelName: DEFAULT_MODEL
    };
  } catch (error) {
    console.error("Error analyzing image:", error);
    throw new Error(`Failed to analyze image: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}
