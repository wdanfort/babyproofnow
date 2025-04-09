import OpenAI from "openai";
import { RoomType, ROOM_TYPES, Hazard } from "@shared/schema";
import { findAffiliateProductForText } from "@shared/affiliate-links";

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

export interface ChildInfo {
  childAge?: string | null;
  developmentStage?: string | null;
  homeType?: string | null;
}

export async function generateEnhancedImage(
  base64Image: string, 
  hazard: Hazard, 
  roomType: string
): Promise<string | null> {
  try {
    console.log("generateEnhancedImage called with roomType:", roomType);
    console.log("Hazard:", hazard.description, "Risk level:", hazard.risk_level);
    
    if (!hazard.affiliate_product) {
      console.error("No affiliate product available for this hazard");
      return null; // Only generate enhanced images for hazards with product recommendations
    }

    // Get the product type for the prompt
    const productType = hazard.affiliate_product.type;
    console.log("Product type:", productType, "Description:", hazard.affiliate_product.description);

    // Determine the warning icon description based on risk level
    const warningDescription = hazard.risk_level >= 7 
      ? "an urgent red warning triangle with exclamation mark" 
      : hazard.risk_level >= 4 
        ? "an orange warning triangle with exclamation mark" 
        : "a yellow caution triangle with exclamation mark";

    const prompt = `
    You are an image editing AI. I need you to edit this image to add safety products.
    
    Specifically:
    1. Add a realistic-looking ${hazard.affiliate_product.description} in the appropriate location to address this hazard: "${hazard.description}"
    2. Place ${warningDescription} near the hazard area in a cartoon style that stands out
    3. Make the safety product look realistic and properly installed
    4. Do not add any text or other elements that weren't in the original image
    
    Your response should ONLY contain a base64-encoded image. Do not include any explanations, markdown, or code blocks.
    Return ONLY the edited image as base64, prefixed with "data:image/png;base64,".
    `;

    console.log("Using OpenAI model:", DEFAULT_MODEL);
    console.log("Starting vision API call for image generation...");
    
    // Using GPT-4o vision instead of DALL-E for image generation
    // the newest OpenAI model is "gpt-4o" which was released May 13, 2024. do not change this unless explicitly requested by the user
    const visionResponse = await openai.chat.completions.create({
      model: DEFAULT_MODEL,
      messages: [
        {
          role: "system",
          content: "You are an image editing AI that generates enhanced visuals. You respond ONLY with base64-encoded images."
        },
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
      max_tokens: 4096, // Allow enough tokens for the base64 image
    });

    console.log("OpenAI vision API call completed");
    const responseContent = visionResponse.choices[0].message.content;
    
    if (!responseContent) {
      console.error("Empty response from GPT-4o");
      return null;
    }

    console.log("Response content length:", responseContent.length);
    console.log("Response content starts with:", responseContent.substring(0, 50) + "...");

    // Extract the base64 image from the response
    // Look for a base64 pattern in the response
    const base64Pattern = /data:image\/[^;]+;base64,([^"]+)/;
    const base64Match = responseContent.match(base64Pattern);
    
    if (base64Match && base64Match[1]) {
      console.log("Found base64 image with prefix pattern, extracting base64 part");
      return base64Match[1]; // Return just the base64 part without the data:image prefix
    }
    
    // If response contains only base64 content without the prefix
    if (responseContent.match(/^[A-Za-z0-9+/=]+$/)) {
      console.log("Found raw base64 content without prefix");
      return responseContent;
    }
    
    console.error("Could not extract base64 image from response");
    console.log("Response format doesn't seem to be a base64 image");
    return null;
  } catch (error) {
    console.error("Error generating enhanced image:", error);
    if (error instanceof Error) {
      console.error("Error details:", error.message);
      console.error("Error stack:", error.stack);
    }
    return null; // Return null on error so the UI can handle it gracefully
  }
}

export async function analyzeImage(base64Image: string, childInfo?: ChildInfo): Promise<AnalysisResult> {
  try {
    // Customize prompt based on child information
    let childInfoText = "";
    if (childInfo) {
      const details = [];
      if (childInfo.childAge) details.push(`Age: ${childInfo.childAge} months`);
      if (childInfo.developmentStage) details.push(`Development Stage: ${childInfo.developmentStage}`);
      if (childInfo.homeType) details.push(`Home Type: ${childInfo.homeType === 'own' ? 'Owned' : 'Rented'}`);
      
      if (details.length > 0) {
        childInfoText = `
Consider the following child-specific information when analyzing hazards:
${details.join('\n')}

IMPORTANT: Tailor your recommendations to be appropriate for this specific child's needs and development stage:
- For younger infants (0-6 months), focus more on caregiver areas and items that will be relevant in coming months
- For mobile infants (7-18 months), focus on low items, climbing hazards, and choking risks
- For toddlers (19+ months), include advice about climbing, opening cabinets/doors, and accessing higher areas
- For rented homes, suggest temporary/removable safety solutions when possible
`;
      }
    }
    
    const prompt = `
    You are an expert in child safety and babyproofing. Analyze this image of a room and identify potential hazards for babies and toddlers (0-3 years old).${childInfoText}

    Provide the following information in JSON format:
    1. Room type: Identify the type of room (${ROOM_TYPES.join(", ")})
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
