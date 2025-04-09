import React, { useState, useEffect } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ShoppingBag,
  Loader2,
  Eye,
  Wand
} from "lucide-react";
import { Hazard } from "@shared/schema";
import { getAffiliateProductByType, findAffiliateProductForText, AffiliateProduct } from "@shared/affiliate-links";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/queryClient";

interface AnalysisResultProps {
  filename: string;
  roomType: string;
  riskLevel: number;
  hazards: Hazard[];
  imageUrl?: string;
  image_data?: string;
  sessionId: string;
}

const AnalysisResult: React.FC<AnalysisResultProps> = ({
  filename,
  roomType,
  riskLevel,
  hazards,
  imageUrl,
  image_data,
  sessionId
}) => {
  const [enhancedImage, setEnhancedImage] = useState<string | null>(null);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [activeImage, setActiveImage] = useState<"original" | "enhanced">("original");
  const [imageGenerationAttempted, setImageGenerationAttempted] = useState(false);

  // Helper function to format room type
  const formatRoomType = (type: string) => {
    return type
      .toLowerCase()
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  // Get risk level info (color, classes, etc.)
  const getRiskLevelInfo = (level: number) => {
    if (level >= 7) {
      return {
        className: "bg-red-100 text-red-800",
        text: "High Risk",
      };
    } else if (level >= 4) {
      return {
        className: "bg-amber-100 text-amber-800",
        text: "Medium Risk",
      };
    } else {
      return {
        className: "bg-green-100 text-green-800",
        text: "Low Risk",
      };
    }
  };

  const riskLevelInfo = getRiskLevelInfo(riskLevel);
  
  // Use imageUrl or image_data from database
  const imageSource = imageUrl || image_data;
  
  // Find the highest risk hazard with an affiliate product
  const getHighestRiskHazardWithAffiliateProduct = () => {
    // Make sure hazards is an array before processing
    if (!Array.isArray(hazards)) {
      console.error("Hazards is not an array:", hazards);
      return null;
    }
    
    const hazardsWithProducts = hazards.filter(h => h && h.affiliate_product);
    if (hazardsWithProducts.length === 0) {
      return null;
    }
    
    // Sort by risk level, highest first
    return hazardsWithProducts.sort((a, b) => b.risk_level - a.risk_level)[0];
  };
  
  // Generate an enhanced version of the image with safety product shown
  const generateEnhancedImage = async () => {
    console.log("Generate enhanced image function called");
    setImageGenerationAttempted(true);
    
    // If no image source or already loading, don't do anything
    if (!imageSource) {
      console.error("No image source available");
      return;
    }
    
    if (isGeneratingImage) {
      console.log("Already generating image, ignoring call");
      return;
    }
    
    if (enhancedImage) {
      console.log("Enhanced image already exists");
      return;
    }
    
    const highestRiskHazard = getHighestRiskHazardWithAffiliateProduct();
    if (!highestRiskHazard) {
      console.error("No hazard with affiliate product found");
      return;
    }
    
    console.log("Using hazard for image generation:", highestRiskHazard.description);
    console.log("Affiliate product:", JSON.stringify(highestRiskHazard.affiliate_product));
    
    setIsGeneratingImage(true);
    
    try {
      // Extract base64 content if the imageSource starts with data:image
      let base64Image;
      if (imageSource.startsWith('data:image')) {
        base64Image = imageSource.split(',')[1];
        console.log("Image is already in base64 format, length:", base64Image.length);
      } else {
        console.log("Fetching image as base64 from URL:", imageSource);
        base64Image = await fetchImageAsBase64(imageSource);
        console.log("Fetched image as base64, success:", !!base64Image);
      }
      
      if (!base64Image) {
        console.error("Could not get image data");
        setIsGeneratingImage(false);
        return;
      }
      
      console.log("Making API request to generate enhanced image");
      console.log("Request payload with hazard:", highestRiskHazard.description);
      console.log("Room type:", formatRoomType(roomType));
      
      const response = await apiRequest<{ enhancedImage: string | null }>(`/api/generate-enhanced-image`, {
        method: 'POST',
        body: JSON.stringify({
          base64Image,
          hazard: highestRiskHazard,
          roomType: formatRoomType(roomType)
        }),
      });

      console.log("API response received:", response ? "success" : "empty response");
      
      if (response && response.enhancedImage) {
        console.log("Setting enhanced image from response, length:", response.enhancedImage.length);
        setEnhancedImage(`data:image/jpeg;base64,${response.enhancedImage}`);
        setActiveImage("enhanced"); // Auto-switch to the enhanced view
      } else {
        console.error("Failed to generate enhanced image - no valid image data in response");
      }
    } catch (error) {
      console.error("Error generating enhanced image:", error);
    } finally {
      console.log("Image generation process complete");
      setIsGeneratingImage(false);
    }
  };
  
  // Helper function to fetch an image and convert to base64
  const fetchImageAsBase64 = async (url: string): Promise<string | null> => {
    try {
      console.log(`Fetching image from URL: ${url}`);
      const response = await fetch(url);
      
      if (!response.ok) {
        console.error(`Failed to fetch image: ${response.status} ${response.statusText}`);
        return null;
      }
      
      const blob = await response.blob();
      console.log(`Image fetched, size: ${blob.size} bytes`);
      
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = reader.result as string;
          const base64Data = result.split(',')[1];
          console.log(`Image converted to base64, length: ${base64Data.length}`);
          resolve(base64Data);
        };
        reader.onerror = (error) => {
          console.error("Error reading file:", error);
          reject(error);
        };
        reader.readAsDataURL(blob);
      });
    } catch (error) {
      console.error("Error fetching image:", error);
      return null;
    }
  };

  // Check if we have at least one hazard with an affiliate product
  const hasHazardsWithProducts = Array.isArray(hazards) && hazards.some(h => h && h.affiliate_product);

  // Auto-generate enhanced images for the highest priority hazard with an affiliate product
  useEffect(() => {
    const attemptGeneration = async () => {
      // Only attempt generation once and if we have an image source
      if (!imageSource || isGeneratingImage || enhancedImage || imageGenerationAttempted) {
        return;
      }
      
      // Check if we have affiliate products
      if (hasHazardsWithProducts) {
        console.log("Auto-generating enhanced image for safety visualization");
        setImageGenerationAttempted(true);
        generateEnhancedImage();
      } else {
        // Mark as attempted to prevent further auto-generation
        setImageGenerationAttempted(true);
      }
    };
    
    attemptGeneration();
  }, [imageSource, hazards]);

  return (
    <div className="mb-8 pb-8 border-b border-gray-200 last:border-0 last:mb-0 last:pb-0">
      <div className="flex flex-col sm:flex-row gap-6">
        <div className="sm:w-1/3">
          {/* Main image */}
          <div className="aspect-square bg-gray-100 rounded-lg overflow-hidden relative">
            {imageSource ? (
              <img
                src={imageSource}
                alt={`${formatRoomType(roomType)} photo`}
                className="object-cover h-full w-full"
              />
            ) : (
              <div className="flex items-center justify-center h-full w-full bg-gray-200">
                <p className="text-gray-500">No image available</p>
              </div>
            )}
            
            {/* "Visualize Safety Solutions" button overlay */}
            {imageSource && hasHazardsWithProducts && !enhancedImage && !isGeneratingImage && !imageGenerationAttempted && (
              <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-40">
                <Button 
                  onClick={generateEnhancedImage}
                  className="bg-white text-blue-600 hover:bg-blue-50"
                >
                  <Wand className="h-4 w-4 mr-2" />
                  Visualize Safety Solution
                </Button>
              </div>
            )}
          </div>
          
          {/* Enhanced image display or generation button */}
          <div className="mt-4">
            {isGeneratingImage ? (
              <div className="aspect-square bg-gray-100 rounded-lg overflow-hidden flex items-center justify-center">
                <div className="text-center">
                  <Loader2 className="h-8 w-8 animate-spin mx-auto text-blue-600" />
                  <p className="mt-2 text-sm text-gray-600">Creating safety visualization...</p>
                </div>
              </div>
            ) : enhancedImage ? (
              <div className="space-y-3 bg-blue-50 p-3 rounded-lg border border-blue-100">
                <div className="flex items-center space-x-2">
                  <Wand className="h-4 w-4 text-blue-600" />
                  <h4 className="text-sm font-medium text-blue-900">Example Fix</h4>
                </div>
                <div className="aspect-square bg-white rounded-lg overflow-hidden shadow-sm">
                  <img
                    src={enhancedImage}
                    alt={`Enhanced ${formatRoomType(roomType)} with safety product`}
                    className="object-cover h-full w-full"
                  />
                </div>
                <p className="text-xs text-blue-700">
                  This AI-generated visualization shows how a recommended safety product could be placed in your home.
                </p>
              </div>
            ) : imageGenerationAttempted && hasHazardsWithProducts ? (
              <Button
                variant="outline"
                onClick={generateEnhancedImage}
                className="w-full flex items-center justify-center gap-2 p-3"
                disabled={isGeneratingImage}
              >
                <Wand className="h-4 w-4" />
                <div className="text-left">
                  <div className="font-medium">Create Safety Visualization</div>
                  <div className="text-xs text-muted-foreground">See how safety products would look in your space</div>
                </div>
              </Button>
            ) : null}
          </div>
          
          <div className="mt-3">
            <div className="flex justify-between items-center">
              <h3 className="font-medium text-gray-900">
                {formatRoomType(roomType)}
              </h3>
              <span
                className={`px-2 py-1 ${riskLevelInfo.className} rounded text-xs font-medium`}
              >
                {riskLevelInfo.text} ({riskLevel}/10)
              </span>
            </div>
          </div>
        </div>

        <div className="sm:w-2/3">
          <h4 className="text-lg font-medium text-gray-900 mb-3">
            Hazards & Recommendations
          </h4>
          
          <div className="overflow-x-auto rounded-md border border-gray-200">
            <table className="w-full divide-y divide-gray-200 table-fixed">
              <thead className="bg-gray-50">
                <tr>
                  <th scope="col" className="py-3 px-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/4">
                    Hazard
                  </th>
                  <th scope="col" className="py-3 px-2 text-center text-xs font-medium text-gray-500 uppercase tracking-wider w-[90px]">
                    Risk Level
                  </th>
                  <th scope="col" className="py-3 px-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Recommendation
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {/* Sort hazards by risk level, highest first */}
                {Array.isArray(hazards) && [...hazards].sort((a, b) => b.risk_level - a.risk_level).map((hazard, index) => {
                  const hazardRiskInfo = getRiskLevelInfo(hazard.risk_level);
                  
                  return (
                    <tr key={index}>
                      <td className="py-4 px-3">
                        <div className="flex items-start">
                          <AlertCircle className="h-5 w-5 text-red-500 mt-0.5 flex-shrink-0" />
                          <p className="ml-2 text-sm text-gray-700 break-words">{hazard.description}</p>
                        </div>
                      </td>
                      <td className="py-4 px-2 text-center">
                        <span className={`px-2 py-1 ${hazardRiskInfo.className} rounded text-xs font-medium`}>
                          {hazard.risk_level}/10
                        </span>
                      </td>
                      <td className="py-4 px-3">
                        <div className="flex items-start">
                          <CheckCircle2 className="h-5 w-5 text-green-500 mt-0.5 flex-shrink-0" />
                          <div className="ml-2">
                            <p className="text-sm text-gray-700 break-words">{hazard.recommendation}</p>
                            
                            {(() => {
                              // Check if hazard description contains keywords that should NOT have product recommendations
                              const noRecommendationKeywords = [
                                'crib', 'blanket', 'bumper', 'pillow', 'stuffed animal', 
                                'toy', 'suffocation', 'cord', 'blind cord', 'window blind',
                                'pool', 'water', 'bathtub', 'drowning', 'medicine', 'medication',
                                'chemical', 'cleaning supply', 'detergent', 'poison', 
                                'supervision', 'supervise', 'monitor', 'allergen', 'temperature'
                              ];
                              
                              // If the hazard contains any of these keywords, don't show a product recommendation
                              const hazardText = (hazard.description + ' ' + hazard.recommendation).toLowerCase();
                              const shouldSkipRecommendation = noRecommendationKeywords.some(keyword => 
                                hazardText.includes(keyword)
                              );
                              
                              if (shouldSkipRecommendation) {
                                return null;
                              }
                                
                              // First try to use the existing affiliate product if available
                              if (hazard.affiliate_product) {
                                return (
                                  <div className="mt-2">
                                    <a 
                                      href={hazard.affiliate_product.link} 
                                      target="_blank" 
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center text-xs text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1 rounded transition-colors duration-200"
                                    >
                                      <ShoppingBag className="h-3 w-3 mr-1" />
                                      View {hazard.affiliate_product.description}
                                    </a>
                                  </div>
                                );
                              }
                              
                              // If no affiliate product, try to find one based on recommendation text
                              const recommendedProduct = findAffiliateProductForText(hazard.recommendation);
                              if (recommendedProduct) {
                                return (
                                  <div className="mt-2">
                                    <a 
                                      href={recommendedProduct.link} 
                                      target="_blank" 
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center text-xs text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1 rounded transition-colors duration-200"
                                    >
                                      <ShoppingBag className="h-3 w-3 mr-1" />
                                      View {recommendedProduct.description}
                                    </a>
                                  </div>
                                );
                              }
                              
                              // No fallback recommendations - if we can't find a relevant product, 
                              // just don't show one rather than suggesting something irrelevant
                              return null;
                            })()}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnalysisResult;