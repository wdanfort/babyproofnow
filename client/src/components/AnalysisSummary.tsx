import React, { useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { AlertTriangle, Check, Dumbbell, Home, ShoppingBag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { AffiliateProduct } from "@shared/affiliate-links";

interface AnalyzedData {
  roomCount: number;
  photoCount: number;
  roomTypes: string[];
  allAffiliateProducts?: AffiliateProduct[]; // Added to carry all affiliate products from all analyses
}

interface TopHazard {
  description: string;
  risk_level: number;
  recommendation: string;
  roomType?: string; // Added to associate hazard with room type
  roomId?: number;   // Added to uniquely identify the room analysis
  affiliate_product?: AffiliateProduct; // Added for affiliate product links
  count?: number;    // Used for consolidated hazards to show occurrence count
  feedback?: 'liked' | 'disliked' | 'remove'; // Added to track hazard feedback status
}

interface ChildInformation {
  childAge: string | null;
  developmentStage: string | null;
  homeType: string | null;
}

interface GateMeasurement {
  width: number;
  description: string;
  location?: string;
}

interface RoomGateMeasurements {
  roomType: string;
  gates: GateMeasurement[];
}

interface GateMeasurements {
  totalGates: number;
  measurementsByRoom: Record<string, RoomGateMeasurements>;
}

interface AnalysisSummaryProps {
  analyzed: AnalyzedData;
  overallRiskLevel: number;
  topHazards: TopHazard[];
  topRecommendations: string[];
  childInfo: ChildInformation | null;
  gateMeasurements?: GateMeasurements;
  isLoading: boolean;
}

// Function to consolidate similar hazards, inspired by server/services/hazardUtils.ts
const consolidateHazards = (hazards: TopHazard[]): TopHazard[] => {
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
  const categoryGroups: {[key: string]: TopHazard[]} = {};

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
    
    // If it doesn't fit into a predefined category, create a unique category based on words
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
  const consolidated: TopHazard[] = [];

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
      
      // Store the count for display
      baseHazard.count = group.length;
      
      // Collect room types
      const roomTypes = group
        .map(h => h.roomType)
        .filter((value, index, self) => 
          value !== undefined && self.indexOf(value) === index
        ) as string[];
      
      // Save room type as a comma-separated list if multiple, or the original if just one
      if (roomTypes.length > 1) {
        baseHazard.roomType = roomTypes.join(',');
      }
      
      // Combine recommendations, removing duplicates
      const uniqueRecommendations = new Set<string>();
      sortedGroup.forEach(h => uniqueRecommendations.add(h.recommendation));
      
      const combinedRecommendation = Array.from(uniqueRecommendations)
        .slice(0, 2) // Limit to top 2 recommendations to avoid lengthy text
        .join(' Also, ');
      
      baseHazard.recommendation = combinedRecommendation;
      
      // Preserve the affiliate product if available
      for (const h of sortedGroup) {
        if (h.affiliate_product && !baseHazard.affiliate_product) {
          baseHazard.affiliate_product = h.affiliate_product;
          break;
        }
      }
    }
    
    consolidated.push(baseHazard);
  }
  
  // Sort all consolidated hazards by risk level (highest first)
  return consolidated.sort((a, b) => b.risk_level - a.risk_level);
}

const formatRoomType = (roomType: string): string => {
  return roomType
    .replace(/_/g, " ")
    .split(" ")
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

const getRiskLevelColor = (riskLevel: number): string => {
  if (riskLevel >= 8) return "bg-red-100 text-red-800 border-red-200";
  if (riskLevel >= 4) return "bg-yellow-100 text-yellow-800 border-yellow-200";
  return "bg-green-100 text-green-800 border-green-200";
};

const formatDevelopmentStage = (stage: string | null): string => {
  if (!stage) return "Not specified";
  return stage.charAt(0).toUpperCase() + stage.slice(1);
};

const formatHomeType = (type: string | null): string => {
  if (!type) return "Not specified";
  return type === "own" ? "Owned Home" : "Rental Property";
};

const formatChildAge = (age: string | null): string => {
  if (!age) return "Not specified";
  return age === "25+" ? "25+ months" : `${age} months`;
};

const AnalysisSummary: React.FC<AnalysisSummaryProps> = ({
  analyzed,
  overallRiskLevel,
  topHazards,
  topRecommendations,
  childInfo,
  gateMeasurements,
  isLoading,
}) => {
  if (isLoading) {
    return (
      <Card className="mb-6">
        <CardContent className="p-6">
          <div className="animate-pulse space-y-4">
            <div className="h-6 bg-gray-200 rounded w-3/4"></div>
            <div className="space-y-2">
              <div className="h-4 bg-gray-200 rounded w-1/2"></div>
              <div className="h-4 bg-gray-200 rounded w-5/6"></div>
            </div>
            <div className="h-24 bg-gray-200 rounded"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Extract unique affiliate products from both top hazards and all analyses
  const affiliateProducts = React.useMemo(() => {
    const productMap = new Map<string, { product: AffiliateProduct, count: number }>();
    
    // Keywords that should NOT have product recommendations
    const noRecommendationKeywords = [
      'crib', 'blanket', 'bumper', 'pillow', 'stuffed animal', 
      'toy', 'suffocation', 'cord', 'blind cord', 'window blind',
      'pool', 'water', 'bathtub', 'drowning', 'medicine', 'medication',
      'chemical', 'cleaning supply', 'detergent', 'poison', 
      'supervision', 'supervise', 'monitor', 'allergen', 'temperature'
    ];
    
    // First, identify all product types that should be completely removed
    // (because they're associated with trash-canned hazards)
    const removedProductTypes = new Set<string>();
    
    topHazards.forEach(hazard => {
      if (hazard.feedback === 'remove' && hazard.affiliate_product?.type) {
        removedProductTypes.add(hazard.affiliate_product.type);
        console.log(`UI: Marking product type "${hazard.affiliate_product.type}" as removed because hazard was trash-canned`);
      }
    });
    
    // Then collect any products already detected in top hazards that weren't removed
    topHazards.forEach(hazard => {
      // Skip if the hazard is marked as "removed" via feedback
      if (hazard.feedback === 'remove') {
        console.log('Skipping hazard marked for removal:', hazard.description);
        return;
      }
      
      if (hazard.affiliate_product && hazard.affiliate_product.type) {
        // Skip if this product type was removed elsewhere
        if (removedProductTypes.has(hazard.affiliate_product.type)) {
          console.log(`UI: Filtering out product ${hazard.affiliate_product.type} because it was removed in another hazard`);
          return;
        }
        
        // Check if this hazard should have a product recommendation
        const hazardText = (hazard.description + ' ' + hazard.recommendation).toLowerCase();
        const shouldSkipRecommendation = noRecommendationKeywords.some(keyword => 
          hazardText.includes(keyword)
        );
        
        if (!shouldSkipRecommendation) {
          const { type } = hazard.affiliate_product;
          if (productMap.has(type)) {
            productMap.get(type)!.count += 1;
            console.log(`Incremented count for product type ${type}`);
          } else {
            productMap.set(type, { product: hazard.affiliate_product, count: 1 });
            console.log(`Added product ${type} to recommendations`);
          }
        }
      }
    });
    
    // Then add products from all analyses that aren't already included
    console.log('Entire analyzed object:', JSON.stringify(analyzed, null, 2));
    
    if (analyzed.allAffiliateProducts && analyzed.allAffiliateProducts.length > 0) {
      console.log("Found allAffiliateProducts in summary:", analyzed.allAffiliateProducts.length);
      analyzed.allAffiliateProducts.forEach((product, index) => {
        console.log(`Product ${index+1} from all analyses:`, product.type, product.description);
        
        // Skip removed product types
        if (product && product.type) {
          if (removedProductTypes.has(product.type)) {
            console.log(`UI: Filtering out global product ${product.type} because it was removed in a hazard`);
            return;
          }
          
          if (!productMap.has(product.type)) {
            productMap.set(product.type, { product, count: 1 });
            console.log(`Added product ${product.type} to recommendations`);
          }
        }
      });
    } else {
      console.log("No allAffiliateProducts found in analyzed data");
      console.log("Analyzed data structure:", Object.keys(analyzed));
      // Check if nested within a sub-property
      Object.keys(analyzed).forEach(key => {
        const value = analyzed[key as keyof typeof analyzed];
        if (typeof value === 'object' && value !== null) {
          console.log(`Checking sub-property: ${key}`, value);
        }
      });
    }
    
    // Remove default products feature
    // No longer adding default products when none are found
    console.log(`Final product map size: ${productMap.size} products`);
    // If no products are found, we'll show no products section
    
    // Get up to 6 products to display (to avoid overcrowding)
    return Array.from(productMap.values()).slice(0, 6);
  }, [topHazards, analyzed]);

  // Consolidate top hazards with AI - first filter out any hazards marked for removal
  const consolidatedHazards = useMemo(() => {
    // Filter out hazards marked for removal
    const filteredHazards = topHazards.filter(hazard => {
      const isRemoved = hazard.feedback === 'remove';
      if (isRemoved) {
        console.log('Filtering out hazard from consolidation:', hazard.description);
      }
      return !isRemoved;
    });
    
    console.log(`Consolidating ${filteredHazards.length} top hazards after filtering out ${topHazards.length - filteredHazards.length} removed hazards`);
    return consolidateHazards(filteredHazards);
  }, [topHazards]);

  // Prepare consolidated recommendations
  const consolidatedRecommendations = useMemo(() => {
    if (!topRecommendations || topRecommendations.length === 0) {
      return [];
    }
    
    // Create categories for common recommendation types
    const categories = {
      "bathtub": ["bathtub", "drowning", "water", "tub", "bath"],
      "toilet": ["toilet"],
      "cabinet": ["cabinet", "storage", "chemical", "cleaning"],
      "outlet": ["outlet", "electrical"],
      "corner": ["corner", "sharp", "edge"],
      "furniture": ["furniture", "tip", "table", "anchor"],
      "gate": ["gate", "stair", "stairs"],
      "supervision": ["supervise", "supervision", "unattended", "leave"]
    };
    
    // Group similar recommendations
    const recommendationGroups: {[key: string]: string[]} = {};
    
    // Process each recommendation
    topRecommendations.forEach(rec => {
      // Extract just the recommendation part (before any parentheses with room info)
      const mainRec = rec.split(/\s*\(/).shift()?.trim() || rec;
      const recLower = mainRec.toLowerCase();
      
      let assigned = false;
      
      // Try to assign to a category
      for (const [category, keywords] of Object.entries(categories)) {
        if (keywords.some(keyword => recLower.includes(keyword))) {
          if (!recommendationGroups[category]) {
            recommendationGroups[category] = [];
          }
          recommendationGroups[category].push(mainRec);
          assigned = true;
          break;
        }
      }
      
      // If not assigned to a category, create a unique key
      if (!assigned) {
        // Create a key from first few significant words
        const key = recLower
          .replace(/[.,;]/g, '')
          .split(/\s+/)
          .filter(word => word.length > 3)
          .slice(0, 3)
          .join('_');
          
        if (!recommendationGroups[key]) {
          recommendationGroups[key] = [];
        }
        recommendationGroups[key].push(mainRec);
      }
    });
    
    // Consolidate recommendations from groups
    const consolidated: string[] = [];
    
    for (const group of Object.values(recommendationGroups)) {
      if (group.length === 0) continue;
      
      if (group.length === 1) {
        // Just add the one recommendation
        consolidated.push(group[0]);
      } else {
        // For groups with multiple similar recommendations,
        // take the most comprehensive one (usually the longest)
        const best = group.sort((a, b) => b.length - a.length)[0];
        consolidated.push(best);
      }
    }
    
    // Return sorted by length (longest first usually means more comprehensive)
    return consolidated.sort((a, b) => b.length - a.length);
  }, [topRecommendations]);

  return (
    <Card className="mb-6">
      <CardContent className="p-6">
        <h3 className="text-xl font-bold text-gray-900 mb-4">
          Your Safety Analysis Summary
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="bg-blue-50 p-4 rounded-lg">
            <div className="font-medium text-gray-800 mb-1">Analyzed</div>
            <div className="text-xl font-bold text-blue-600">{analyzed.photoCount} photos</div>
            <div className="text-sm text-gray-600">
              {analyzed.roomCount} {analyzed.roomCount === 1 ? "room type" : "room types"}
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {analyzed.roomTypes.map((type) => (
                <Badge key={type} variant="outline" className="bg-white">
                  {formatRoomType(type)}
                </Badge>
              ))}
            </div>
          </div>

          <div className={`p-4 rounded-lg border ${getRiskLevelColor(overallRiskLevel)}`}>
            <div className="font-medium text-gray-800 mb-1">Overall Risk Level</div>
            <div className="text-3xl font-bold">
              {overallRiskLevel >= 8
                ? "High"
                : overallRiskLevel >= 4
                ? "Medium"
                : "Low"}
            </div>
            <div className="text-sm mt-1">
              {overallRiskLevel >= 8
                ? "Immediate action recommended"
                : overallRiskLevel >= 4
                ? "Action recommended soon"
                : "Minor improvements needed"}
            </div>
          </div>

          {childInfo && (
            <div className="bg-purple-50 p-4 rounded-lg">
              <div className="font-medium text-gray-800 mb-1">Child Information</div>
              <div className="space-y-1 text-sm">
                <div className="flex items-center">
                  <span className="text-gray-600 mr-2">Age:</span>
                  <span className="font-medium">{formatChildAge(childInfo.childAge)}</span>
                </div>
                <div className="flex items-center">
                  <span className="text-gray-600 mr-2">Stage:</span>
                  <span className="font-medium">
                    {formatDevelopmentStage(childInfo.developmentStage)}
                  </span>
                </div>
                <div className="flex items-center">
                  <span className="text-gray-600 mr-2">Home:</span>
                  <span className="font-medium">{formatHomeType(childInfo.homeType)}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-gray-200 pt-4 mb-4">
          <h4 className="font-bold text-gray-800 flex items-center mb-3">
            <AlertTriangle className="h-5 w-5 mr-2 text-red-500" />
            Top Priority Hazards
          </h4>
          <div className="space-y-3">
            {consolidatedHazards.slice(0, 4).map((hazard, index) => (
              <div key={index} className="flex">
                <div className="flex-shrink-0 mr-3 mt-1">
                  <Badge variant="outline" className={getRiskLevelColor(hazard.risk_level)}>
                    {hazard.risk_level >= 8
                      ? "High"
                      : hazard.risk_level >= 4
                      ? "Medium"
                      : "Low"}
                  </Badge>
                </div>
                <div>
                  <div className="font-medium text-gray-800">{hazard.description}</div>
                  <div className="text-sm text-gray-600">{hazard.recommendation}</div>
                  {hazard.count && hazard.count > 1 && (
                    <div className="text-xs text-amber-600 mt-1 font-medium">
                      Found in {hazard.count} locations
                    </div>
                  )}
                  {hazard.roomType && (
                    <div className="text-xs text-blue-600 mt-1">
                      Location: {hazard.roomType.includes(',') 
                        ? hazard.roomType.split(',').map(room => formatRoomType(room)).join(', ')
                        : formatRoomType(hazard.roomType)
                      }
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-green-50 p-4 rounded-lg border border-green-100">
          <h4 className="font-bold text-gray-800 flex items-center mb-2">
            <Check className="h-5 w-5 mr-2 text-green-500" />
            Key Recommendations
          </h4>
          <ul className="list-disc pl-5 space-y-1 text-sm text-gray-700">
            {consolidatedRecommendations.map((recommendation, index) => (
              <li key={index}>{recommendation}</li>
            ))}
          </ul>
        </div>
        
        <div className="mt-4 bg-blue-50 p-4 rounded-lg border border-blue-100">
          <h4 className="font-bold text-gray-800 flex items-center mb-2">
            <ShoppingBag className="h-5 w-5 mr-2 text-blue-500" />
            Recommended Safety Products
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
            {affiliateProducts.map(({ product, count }, index) => (
              <a 
                key={index}
                href={product.link}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center p-2 bg-white rounded border border-blue-200 hover:border-blue-400 transition-colors duration-200"
              >
                <ShoppingBag className="h-4 w-4 text-blue-500 mr-2" />
                <div>
                  <div className="text-sm font-medium text-blue-700">{product.description}</div>
                  {count > 1 && (
                    <div className="text-xs text-gray-500">Recommended {count} times</div>
                  )}
                </div>
              </a>
            ))}
          </div>
          <div className="mt-2 text-xs text-gray-500 italic">
            As an Amazon Associate, we earn from qualifying purchases
          </div>
        </div>

        {gateMeasurements && gateMeasurements.totalGates > 0 && (
          <div className="mt-4 bg-orange-50 p-4 rounded-lg border border-orange-100">
            <h4 className="font-bold text-gray-800 flex items-center mb-2">
              <Home className="h-5 w-5 mr-2 text-orange-500" />
              Gate Measurements
            </h4>
            <div className="space-y-3">
              {Object.values(gateMeasurements.measurementsByRoom).map((roomData, roomIndex) => (
                <div key={roomIndex} className="border-b border-orange-100 pb-2 last:border-b-0 last:pb-0">
                  <div className="font-medium text-gray-700 mb-1">{formatRoomType(roomData.roomType)}</div>
                  <div className="space-y-2">
                    {roomData.gates.map((gate, gateIndex) => {
                      let gateTypeRecommendation = '';
                      if (gate.width < 24) {
                        gateTypeRecommendation = 'You need an extra-narrow gate';
                      } else if (gate.width <= 48) {
                        gateTypeRecommendation = 'Standard pressure gate will fit';
                      } else if (gate.width <= 60) {
                        gateTypeRecommendation = 'Extra-wide gate recommended';
                      } else {
                        gateTypeRecommendation = 'Custom solution may be needed';
                      }
                      
                      return (
                        <div key={gateIndex} className="flex items-start pl-3 border-l-2 border-orange-200">
                          <div>
                            <div className="flex items-center text-sm">
                              <span className="font-semibold text-orange-600 mr-1">{gate.width} inches</span> 
                              <span className="text-gray-600">- {gate.location || 'Gate opening'}</span>
                            </div>
                            <div className="text-xs text-gray-600 mt-0.5">{gateTypeRecommendation}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 text-center border-t border-gray-200 pt-4">
          <p className="text-sm text-gray-600 italic">
            Enter your email below to receive the full detailed report with additional recommendations
            customized for your child's needs.
          </p>
        </div>
      </CardContent>
    </Card>
  );
};

export default AnalysisSummary;