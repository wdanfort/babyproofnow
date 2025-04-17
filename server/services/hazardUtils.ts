/**
 * Utility functions for handling hazards across different parts of the application
 * This includes logic for consolidating similar hazards for reports
 */

/**
 * Consolidates similar hazards to avoid repetitive recommendations
 * Used by both PDF generator and email service
 * 
 * @param hazards Array of hazards to consolidate
 * @returns Array of consolidated hazards
 */
export function consolidateHazards(hazards: any[]): any[] {
  // First, filter out any hazards marked for removal
  hazards = hazards.filter(hazard => hazard.feedback !== 'remove');
  
  // Log how many hazards remain after filtering
  console.log(`consolidateHazards: ${hazards.length} hazards after filtering out removed items`);
  
  // Major categories for common household hazards
  const categories = {
    "bathtub": ["bathtub", "drowning", "water"],
    "toilet": ["toilet"],
    "cabinet": ["cabinet", "storage", "chemical", "cleaning"],
    "outlet": ["outlet", "electrical"],
    "corner": ["corner", "sharp", "edge"],
    "furniture": ["furniture", "tip", "table", "anchor"],
    "gate": ["gate", "stair", "stairs"]
  };
  
  // Group hazards by category
  const categoryGroups: {[key: string]: any[]} = {};
  
  // First pass - assign hazards to categories
  hazards.forEach(hazard => {
    let assigned = false;
    const desc = hazard.description.toLowerCase();
    
    for (const [category, keywords] of Object.entries(categories)) {
      if (keywords.some(keyword => desc.includes(keyword))) {
        if (!categoryGroups[category]) {
          categoryGroups[category] = [];
        }
        categoryGroups[category].push(hazard);
        assigned = true;
        break;
      }
    }
    
    // If it doesn't fit into a predefined category, create a unique category
    if (!assigned) {
      // Create a simplified key from the description
      const key = desc.split(' ').slice(0, 3).join('_');
      if (!categoryGroups[key]) {
        categoryGroups[key] = [];
      }
      categoryGroups[key].push(hazard);
    }
  });
  
  // Create consolidated hazards from groups
  const consolidated: any[] = [];
  
  for (const [category, group] of Object.entries(categoryGroups)) {
    if (group.length === 0) continue;
    
    // Sort the group by risk level (highest first)
    const sortedGroup = [...group].sort((a, b) => b.risk_level - a.risk_level);
    
    // Use the highest risk hazard as the base
    const baseHazard = { ...sortedGroup[0] };
    
    // If there's more than one hazard in the group, consolidate them
    if (group.length > 1) {
      // Set the description to a more generic one if it's a common category
      if (category === "bathtub") {
        baseHazard.description = "Bathtub and water safety hazards";
      } else if (category === "toilet") {
        baseHazard.description = "Toilet access and safety concerns";
      } else if (category === "cabinet") {
        baseHazard.description = "Unsecured cabinets with potential hazardous contents";
      } else if (category === "outlet") {
        baseHazard.description = "Exposed electrical outlets";
      } else if (category === "corner") {
        baseHazard.description = "Sharp corners and edges";
      } else if (category === "furniture") {
        baseHazard.description = "Unsecured furniture that could tip over";
      } else if (category === "gate") {
        baseHazard.description = "Staircase without proper safety gate";
      }
      
      // Use the highest risk level from the group
      baseHazard.risk_level = sortedGroup[0].risk_level;
      
      // Combine recommendations, removing duplicates
      const uniqueRecommendations = new Set<string>();
      sortedGroup.forEach(h => uniqueRecommendations.add(h.recommendation));
      
      const combinedRecommendation = Array.from(uniqueRecommendations)
        .slice(0, 2) // Limit to top 2 recommendations to avoid lengthy text
        .join(' Also, ');
      
      baseHazard.recommendation = `${combinedRecommendation} (Found in ${group.length} locations)`;
      
      // Preserve the first affiliate product if available
      for (const h of sortedGroup) {
        if (h.affiliate_product && !baseHazard.affiliate_product) {
          baseHazard.affiliate_product = h.affiliate_product;
          break;
        }
      }
    }
    
    consolidated.push(baseHazard);
  }
  
  return consolidated;
}