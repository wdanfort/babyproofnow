/**
 * Maps hazard mitigation types to affiliate product links
 */
export interface AffiliateProduct {
  type: string;
  description: string;
  link: string;
}

export const affiliateProducts: AffiliateProduct[] = [
  {
    type: "baby_gate_pressure",
    description: "Pressure-mounted baby gate (not for top of stairs)",
    link: "https://amzn.to/42n0IMP"
  },
  {
    type: "magnetic_cabinet_latch",
    description: "Magnetic latches for cabinet security",
    link: "https://amzn.to/3Yfykvd"
  },
  {
    type: "outlet_cover",
    description: "Electrical outlet covers",
    link: "https://amzn.to/4jqtljj"
  },
  {
    type: "corner_protector",
    description: "Corner protectors for tables and countertops",
    link: "https://amzn.to/4i9vBdO"
  },
  {
    type: "baby_gate_stairs",
    description: "Wall-mounted baby gate for top of stairs",
    link: "https://amzn.to/4cmiiVW"
  },
  {
    type: "appliance_lock",
    description: "Refrigerator or dishwasher lock",
    link: "https://amzn.to/3Rv7cEJ"
  },
  {
    type: "toilet_lock",
    description: "Toilet lock",
    link: "https://amzn.to/43Mh7wP"
  },
  {
    type: "stove_knob_lock",
    description: "Stove knob locks",
    link: "https://amzn.to/3YoL6Y1"
  },
  {
    type: "furniture_anchor",
    description: "Furniture anchors",
    link: "https://amzn.to/42n15XJ"
  }
];

/**
 * Returns the affiliate product information if a keyword match is found in the text
 */
export function findAffiliateProductForText(text: string): AffiliateProduct | null {
  if (!text) return null;
  
  const textLower = text.toLowerCase();
  
  // Map of keywords to product types - ordered from most specific to most general
  const keywordMap: Record<string, string> = {
    // Baby gates
    "pressure gate": "baby_gate_pressure",
    "pressure-mounted gate": "baby_gate_pressure",
    "pressure mounted gate": "baby_gate_pressure",
    "stair gate": "baby_gate_stairs",
    "stairway gate": "baby_gate_stairs",
    "gate at top of stairs": "baby_gate_stairs",
    "gate for top of stairs": "baby_gate_stairs",
    "top of stairs": "baby_gate_stairs",
    "staircase": "baby_gate_stairs",
    
    // Cabinet security
    "cabinet latch": "magnetic_cabinet_latch",
    "cabinet lock": "magnetic_cabinet_latch",
    "childproof cabinet": "magnetic_cabinet_latch",
    "secure cabinet": "magnetic_cabinet_latch",
    "child-proof cabinet": "magnetic_cabinet_latch",
    "child proof cabinet": "magnetic_cabinet_latch",
    
    // Electrical safety
    "outlet cover": "outlet_cover",
    "outlet cap": "outlet_cover",
    "plug cover": "outlet_cover",
    "electrical outlet": "outlet_cover",
    "socket cover": "outlet_cover",
    "cover outlet": "outlet_cover",
    
    // Corner protection
    "corner protector": "corner_protector",
    "edge guard": "corner_protector",
    "corner guard": "corner_protector",
    "table corner": "corner_protector",
    "counter corner": "corner_protector",
    "sharp corner": "corner_protector",
    "fireplace edge": "corner_protector",
    "countertop edge": "corner_protector",
    
    // Appliance safety
    "refrigerator lock": "appliance_lock",
    "fridge lock": "appliance_lock",
    "dishwasher lock": "appliance_lock",
    "appliance lock": "appliance_lock",
    "lock appliance": "appliance_lock",
    
    // Bathroom safety
    "toilet lock": "toilet_lock",
    "toilet lid lock": "toilet_lock",
    "toilet seat lock": "toilet_lock",
    "secure toilet": "toilet_lock",
    
    // Kitchen safety
    "stove knob": "stove_knob_lock",
    "stove knob lock": "stove_knob_lock",
    "stove knob cover": "stove_knob_lock",
    "oven knob": "stove_knob_lock",
    "oven control": "stove_knob_lock",
    "range knob": "stove_knob_lock",
    "cooktop control": "stove_knob_lock",
    "protect stove": "stove_knob_lock",
    
    // Furniture safety
    "furniture anchor": "furniture_anchor",
    "anti-tip": "furniture_anchor",
    "anti tip": "furniture_anchor",
    "tip-over": "furniture_anchor",
    "tip over": "furniture_anchor",
    "anchor furniture": "furniture_anchor",
    "anchor bookcase": "furniture_anchor",
    "anchor bookshelf": "furniture_anchor",
    "secure bookcase": "furniture_anchor",
    "secure dresser": "furniture_anchor",
    "secure shelf": "furniture_anchor",
    "television anchor": "furniture_anchor",
    "tv anchor": "furniture_anchor",
    
    // More general terms as fallbacks
    "baby gate": "baby_gate_pressure",
    "gate": "baby_gate_pressure",
    "corner": "corner_protector",
    "outlet": "outlet_cover",
    "cabinet": "magnetic_cabinet_latch"
  };
  
  // Check for any keyword matches
  for (const [keyword, productType] of Object.entries(keywordMap)) {
    if (textLower.includes(keyword)) {
      return affiliateProducts.find(product => product.type === productType) || null;
    }
  }
  
  // If no specific match is found, do a second pass with more general category matching
  const categoryMap: Record<string, string> = {
    "stair": "baby_gate_stairs",
    "step": "baby_gate_stairs",
    "drawer": "magnetic_cabinet_latch",
    "stove": "stove_knob_lock",
    "oven": "stove_knob_lock",
    "sharp": "corner_protector",
    "corner": "corner_protector",
    "plug": "outlet_cover",
    "electric": "outlet_cover",
    "furniture": "furniture_anchor",
    "bookcase": "furniture_anchor",
    "dresser": "furniture_anchor",
    "shelf": "furniture_anchor",
    "tv": "furniture_anchor",
    "television": "furniture_anchor"
  };
  
  for (const [keyword, productType] of Object.entries(categoryMap)) {
    if (textLower.includes(keyword)) {
      return affiliateProducts.find(product => product.type === productType) || null;
    }
  }
  
  return null;
}

/**
 * Gets an affiliate product by its type
 */
export function getAffiliateProductByType(type: string): AffiliateProduct | undefined {
  return affiliateProducts.find(product => product.type === type);
}