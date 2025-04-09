import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ShoppingBag,
  Loader2,
  Eye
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
  const [enhancedImages, setEnhancedImages] = useState<Record<number, string | null>>({});
  const [loadingImages, setLoadingImages] = useState<Record<number, boolean>>({});
  const [activeImage, setActiveImage] = useState<"original" | number>("original");

  // Helper function to format room type
  const formatRoomType = (type: string) => {
    return type
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
  };

  // Helper function to get risk level class and text
  const getRiskLevelInfo = (level: number) => {
    if (level >= 7) {
      return {
        className: "bg-red-500 bg-opacity-15 text-red-500",
        text: "High Risk",
      };
    } else if (level >= 4) {
      return {
        className: "bg-orange-500 bg-opacity-15 text-orange-500",
        text: "Medium Risk",
      };
    } else {
      return {
        className: "bg-green-500 bg-opacity-15 text-green-500",
        text: "Low Risk",
      };
    }
  };

  const riskLevelInfo = getRiskLevelInfo(riskLevel);
  
  // Use imageUrl or image_data from database
  const imageSource = imageUrl || image_data;
  
  const generateEnhancedImage = async (hazardIndex: number, hazard: Hazard) => {
    if (!hazard.affiliate_product || !imageSource) return;
    
    // If already loading or we already have this image, don't request again
    if (loadingImages[hazardIndex] || enhancedImages[hazardIndex] !== undefined) return;
    
    setLoadingImages(prev => ({ ...prev, [hazardIndex]: true }));
    
    try {
      // Extract base64 content if the imageSource starts with data:image
      const base64Image = imageSource.startsWith('data:image') 
        ? imageSource.split(',')[1] 
        : await fetchImageAsBase64(imageSource);
      
      if (!base64Image) {
        throw new Error("Could not get image data");
      }
      
      const response = await apiRequest<{ enhancedImage: string | null }>(`/api/generate-enhanced-image`, {
        method: 'POST',
        body: JSON.stringify({
          base64Image,
          hazard,
          roomType: formatRoomType(roomType)
        }),
      });

      if (response && response.enhancedImage) {
        setEnhancedImages(prev => ({ 
          ...prev, 
          [hazardIndex]: `data:image/jpeg;base64,${response.enhancedImage}`
        }));
      } else {
        setEnhancedImages(prev => ({ ...prev, [hazardIndex]: null }));
      }
    } catch (error) {
      console.error("Error generating enhanced image:", error);
      setEnhancedImages(prev => ({ ...prev, [hazardIndex]: null }));
    } finally {
      setLoadingImages(prev => ({ ...prev, [hazardIndex]: false }));
    }
  };
  
  // Helper function to fetch an image and convert to base64
  const fetchImageAsBase64 = async (url: string): Promise<string | null> => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch (error) {
      console.error("Error fetching image:", error);
      return null;
    }
  };

  return (
    <div className="mb-8 pb-8 border-b border-gray-200 last:border-0 last:mb-0 last:pb-0">
      <div className="flex flex-col sm:flex-row gap-6">
        <div className="sm:w-1/3">
          {/* Image with original/enhanced toggle */}
          <div className="aspect-square bg-gray-100 rounded-lg overflow-hidden">
            {activeImage === "original" && imageSource ? (
              <img
                src={imageSource}
                alt={`${formatRoomType(roomType)} photo`}
                className="object-cover h-full w-full"
              />
            ) : typeof activeImage === "number" && enhancedImages[activeImage] ? (
              <img
                src={enhancedImages[activeImage]}
                alt={`Enhanced ${formatRoomType(roomType)} with safety product`}
                className="object-cover h-full w-full"
              />
            ) : (
              <div className="flex items-center justify-center h-full w-full bg-gray-200">
                <p className="text-gray-500">
                  {imageSource ? "AI generating enhanced image..." : "No preview available"}
                </p>
              </div>
            )}
          </div>
          
          {/* Image selector tabs */}
          {imageSource && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant={activeImage === "original" ? "default" : "outline"}
                size="sm"
                className="text-xs px-2 py-1 h-auto"
                onClick={() => setActiveImage("original")}
              >
                Original
              </Button>
              
              {/* Only show enhanced image options for hazards with affiliate products */}
              {hazards
                .filter(hazard => hazard.affiliate_product)
                .map((hazard, index) => {
                  const isLoading = loadingImages[index];
                  const hasImage = enhancedImages[index] !== undefined;
                  
                  // If we haven't tried to generate this image yet, show a "Generate" button
                  if (!hasImage && !isLoading) {
                    return (
                      <Button
                        key={index}
                        variant="outline"
                        size="sm"
                        className="text-xs px-2 py-1 h-auto"
                        onClick={() => generateEnhancedImage(index, hazard)}
                      >
                        <Eye className="h-3 w-3 mr-1" />
                        {hazard.affiliate_product && (hazard.affiliate_product.type.charAt(0).toUpperCase() + hazard.affiliate_product.type.slice(1))}
                      </Button>
                    );
                  }
                  
                  // If we're loading or failed to generate, show a disabled button
                  if (isLoading || enhancedImages[index] === null) {
                    return (
                      <Button
                        key={index}
                        variant="outline"
                        size="sm"
                        className="text-xs px-2 py-1 h-auto"
                        disabled={true}
                      >
                        {isLoading ? (
                          <>
                            <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                            Generating...
                          </>
                        ) : (
                          <>
                            <Eye className="h-3 w-3 mr-1" />
                            Unavailable
                          </>
                        )}
                      </Button>
                    );
                  }
                  
                  // If we successfully generated an image, show a toggle button
                  return (
                    <Button
                      key={index}
                      variant={activeImage === index ? "default" : "outline"}
                      size="sm"
                      className="text-xs px-2 py-1 h-auto"
                      onClick={() => setActiveImage(index)}
                    >
                      <Eye className="h-3 w-3 mr-1" />
                      {hazard.affiliate_product && (hazard.affiliate_product.type.charAt(0).toUpperCase() + hazard.affiliate_product.type.slice(1))}
                    </Button>
                  );
                })
              }
            </div>
          )}
          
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
                {[...hazards].sort((a, b) => b.risk_level - a.risk_level).map((hazard, index) => {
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
