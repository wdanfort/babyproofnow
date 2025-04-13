import dspy
import os
import json
from typing import List, Dict, Any, Optional

# Configure DSPy to use OpenAI
openai_api_key = os.environ.get('OPENAI_API_KEY')
if not openai_api_key:
    print("Warning: OPENAI_API_KEY environment variable is not set. AI features will not work.")

# Use the OpenAI API key
openai_lm = dspy.OpenAI(model="gpt-4o", api_key=openai_api_key)
dspy.settings.configure(lm=openai_lm)

class HazardInfo(dspy.Signature):
    """Information about a specific hazard in a room."""
    description: str
    risk_level: int
    recommendation: str

class RoomAnalysis(dspy.Signature):
    """Analyze a room for baby safety hazards."""
    room_type: str
    hazards: List[HazardInfo]
    overall_risk_level: int

class ImageAnalyzer(dspy.Module):
    """Analyze an image of a room to identify baby safety hazards."""
    def __init__(self, room_types):
        super().__init__()
        self.room_types = room_types
    
    def forward(self, 
                base64_image: str, 
                child_age: Optional[str] = None, 
                development_stage: Optional[str] = None, 
                home_type: Optional[str] = None) -> RoomAnalysis:
        
        # Build child info text when available
        child_info_text = ""
        if any([child_age, development_stage, home_type]):
            details = []
            if child_age: 
                details.append(f"Age: {child_age} months")
            if development_stage: 
                details.append(f"Development Stage: {development_stage}")
            if home_type: 
                details.append(f"Home Type: {home_type}")
            
            if details:
                child_info_text = f"""
Consider the following child-specific information when analyzing hazards:
{chr(10).join(details)}

IMPORTANT: Tailor your safety recommendations based on these specific criteria:

Development Stage: 
- Pre-Crawling: emphasize future-relevant items (and note this is for the future) or hazards from rolling (i.e. if placed on table) that an expert babyproofer would worry about at this stage. 
- Crawling: emphasize climbing hazards, choking risks, drowning, or future-relevant items involving assistant standing (like grabbing oven knobs) that an expert babyproofer would worry about at this stage. 
- Walking: Advice about opening doors, higher areas, stairs, or higher up appliances/sharp objects on tables, etc that an expert babyproofer would worry about at this stage.

Home Type (Own/Rent): 
- Rent: suggests temporary/removable safety solutions
- Own: can recommend permanent modifications including drilling in wall, removing or adding barriers, etc.

NOTE: Do not provide different recommendations based on child's age - use only the development stage and home type criteria above.
"""
        
        # Create a prompt that instructs the model to analyze the image
        prompt = f"""
You are an expert in child safety and babyproofing. Analyze this image of a room and identify potential hazards for babies and toddlers (0-3 years old).
{child_info_text}

Provide the following information:
1. Room type: Identify the type of room ({", ".join(self.room_types)})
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
"""
        
        # Use DSPy's built-in ChainOfThought for image processing
        # We're using a raw OpenAI call to handle the image
        response = openai_lm.complete(
            messages=[
                {"role": "user", "content": [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{base64_image}"}}
                ]}
            ],
            response_format={"type": "json_object"}
        )
            
        try:
            # Parse the JSON response
            result = json.loads(response.choices[0].message.content)
            
            # Ensure room type is valid
            room_type = result.get("room_type", "unknown")
            if room_type not in self.room_types:
                room_type = "unknown"
                
            # Validate and format hazards
            hazards = []
            if isinstance(result.get("hazards"), list):
                for h in result["hazards"]:
                    hazards.append(HazardInfo(
                        description=str(h.get("description", "Unknown hazard")),
                        risk_level=min(10, max(0, int(h.get("risk_level", 0)))),
                        recommendation=str(h.get("recommendation", "No recommendation provided"))
                    ))
            
            # Validate overall risk level
            overall_risk_level = min(10, max(0, int(result.get("overall_risk_level", 0))))
            
            return RoomAnalysis(
                room_type=room_type,
                hazards=hazards,
                overall_risk_level=overall_risk_level
            )
        
        except (json.JSONDecodeError, KeyError, ValueError) as e:
            print(f"Error processing model response: {e}")
            # Return a default response on error
            return RoomAnalysis(
                room_type="unknown",
                hazards=[HazardInfo(
                    description="Unable to analyze image", 
                    risk_level=0, 
                    recommendation="Please try uploading a clearer image of the room."
                )],
                overall_risk_level=0
            )

class HazardCategorizer(dspy.Module):
    """Categorize a hazard description according to predefined categories."""
    def __init__(self, hazard_categories, keyword_map):
        super().__init__()
        self.hazard_categories = hazard_categories
        self.keyword_map = keyword_map
        
    def forward(self, hazard_description: str) -> str:
        # First try keyword-based classification
        lower_description = hazard_description.lower()
        for keyword, category in self.keyword_map.items():
            if keyword in lower_description:
                return category
        
        # If no keyword match, use LLM to classify
        prompt = f"""
You are a safety expert categorizing baby hazards. Given the following hazard description:

"{hazard_description}"

Assign it to ONE of the following categories:
{", ".join(self.hazard_categories)}

Respond with ONLY the category name as a string with no additional text, quotes, or explanation.
Example response: tip_over
"""
        
        response = dspy.Predict("category")(context=prompt).category.strip().lower()
        
        # Verify the response is a valid category
        if response in self.hazard_categories:
            return response
        
        # Default fallback if response is invalid
        return "supervision_risk"

# Function to analyze an image with DSPy from TypeScript
def analyze_image(base64_image, room_types, hazard_categories, child_info=None):
    """
    Analyze an image to identify baby safety hazards.
    
    Args:
        base64_image: The base64-encoded image data
        room_types: List of valid room types
        hazard_categories: List of valid hazard categories
        child_info: Optional dictionary with childAge, developmentStage, and homeType

    Returns:
        A dictionary with roomType, hazards, and overallRiskLevel
    """
    # Create keyword map for hazard categorization
    keyword_map = {
        'tip over': 'tip_over',
        'tipping': 'tip_over',
        'bookshelf': 'tip_over',
        'tall furniture': 'tip_over',
        'unstable furniture': 'tip_over',
        'sharp': 'sharp_edge',
        'corner': 'sharp_edge',
        'edge': 'sharp_edge',
        'pointed': 'sharp_edge',
        'choking': 'choking_hazard',
        'small object': 'choking_hazard',
        'small part': 'choking_hazard',
        'tiny': 'choking_hazard',
        'swallow': 'choking_hazard',
        'burn': 'burn_risk',
        'hot': 'burn_risk',
        'stove': 'burn_risk',
        'oven': 'burn_risk',
        'fireplace': 'burn_risk',
        'radiator': 'burn_risk',
        'electric': 'electrical',
        'outlet': 'electrical',
        'plug': 'electrical',
        'cord': 'electrical',
        'socket': 'electrical',
        'access': 'access_control',
        'door': 'access_control',
        'gate': 'access_control',
        'barrier': 'access_control',
        'restrict': 'access_control',
        'fall': 'fall_risk',
        'stair': 'fall_risk',
        'step': 'fall_risk',
        'balcony': 'fall_risk',
        'height': 'fall_risk',
        'drown': 'drowning',
        'water': 'drowning',
        'bath': 'drowning',
        'tub': 'drowning',
        'pool': 'drowning',
        'bucket': 'drowning',
        'toilet': 'drowning',
        'poison': 'poisoning',
        'toxic': 'poisoning',
        'chemical': 'poisoning',
        'cleaning': 'poisoning',
        'medicine': 'poisoning',
        'medication': 'poisoning',
        'detergent': 'poisoning',
        'strangle': 'strangulation',
        'blind cord': 'strangulation',
        'curtain cord': 'strangulation',
        'rope': 'strangulation',
        'string': 'strangulation',
        'crush': 'crushing',
        'heavy': 'crushing',
        'slam': 'crushing',
        'pinch': 'crushing',
        'climb': 'climbing_risk',
        'scale': 'climbing_risk',
        'glass': 'glass_hazard',
        'mirror': 'glass_hazard',
        'window': 'glass_hazard',
        'breakable': 'glass_hazard',
        'pet': 'pet_interaction',
        'dog': 'pet_interaction',
        'cat': 'pet_interaction',
        'animal': 'pet_interaction',
        'crib': 'inadequate_sleep_environment',
        'sleep': 'inadequate_sleep_environment',
        'bedding': 'inadequate_sleep_environment',
        'suffocation': 'inadequate_sleep_environment',
        'pillow': 'inadequate_sleep_environment',
        'blanket': 'inadequate_sleep_environment',
        'anchor': 'unanchored_furniture',
        'secure furniture': 'unanchored_furniture',
        'strap': 'unanchored_furniture',
        'bolt': 'unanchored_furniture',
        'windowsill': 'window_access',
        'sill': 'window_access',
        'screen': 'window_access',
        'loose': 'loose_objects',
        'unsecured': 'loose_objects',
        'object': 'loose_objects',
        'decor': 'loose_objects',
        'open': 'open_storage',
        'storage': 'open_storage',
        'shelf': 'open_storage',
        'cabinet': 'open_storage',
        'drawer': 'open_storage',
        'supervision': 'supervision_risk',
        'supervise': 'supervision_risk',
        'monitor': 'supervision_risk',
        'watch': 'supervision_risk',
        'visibility': 'obstructed_visibility',
        'view': 'obstructed_visibility',
        'see': 'obstructed_visibility',
        'blind spot': 'obstructed_visibility'
    }
    
    # Initialize the modules
    image_analyzer = ImageAnalyzer(room_types)
    hazard_categorizer = HazardCategorizer(hazard_categories, keyword_map)
    
    # Extract child info
    child_age = None
    development_stage = None
    home_type = None
    
    if child_info:
        child_age = child_info.get('childAge')
        development_stage = child_info.get('developmentStage')
        home_type = child_info.get('homeType')
    
    # Analyze the image
    result = image_analyzer(base64_image, child_age, development_stage, home_type)
    
    # Format the result for the TypeScript interface
    hazards = []
    for h in result.hazards:
        # Categorize each hazard
        category = hazard_categorizer(h.description)
        
        hazards.append({
            'description': h.description,
            'risk_level': h.risk_level,
            'recommendation': h.recommendation,
            'category': category
        })
    
    return {
        'roomType': result.room_type,
        'hazards': hazards,
        'overallRiskLevel': result.overall_risk_level
    }

# Example of how to call from Node.js:
# This function would be called from TypeScript via a child process or an API endpoint
if __name__ == "__main__":
    import sys
    
    # Get command line arguments
    if len(sys.argv) > 1:
        # Expecting input in JSON format
        input_data = json.loads(sys.argv[1])
        base64_image = input_data.get('base64Image')
        room_types = input_data.get('roomTypes', [])
        hazard_categories = input_data.get('hazardCategories', [])
        child_info = input_data.get('childInfo')
        
        if base64_image and room_types and hazard_categories:
            result = analyze_image(base64_image, room_types, hazard_categories, child_info)
            print(json.dumps(result))
        else:
            print(json.dumps({"error": "Missing required parameters"}))
    else:
        print(json.dumps({"error": "No input provided"}))