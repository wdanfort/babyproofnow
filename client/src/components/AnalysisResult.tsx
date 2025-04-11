import React, { useState, useEffect } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ShoppingBag,
  ThumbsUp,
  ThumbsDown,
  Trash2
} from "lucide-react";
import { Hazard } from "@shared/schema";
import { getAffiliateProductByType, findAffiliateProductForText, AffiliateProduct } from "@shared/affiliate-links";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface AnalysisResultProps {
  filename: string;
  roomType: string;
  riskLevel: number;
  hazards: Hazard[];
  imageUrl?: string; // Used for in-memory image processing (base64 data)
  sessionId?: string;
  analysisId?: number;
  onImageLoaded?: (imageUrl: string) => void; // Callback for when image is loaded
}

const AnalysisResult: React.FC<AnalysisResultProps> = ({
  filename,
  roomType,
  riskLevel,
  hazards,
  imageUrl,
  sessionId,
  analysisId,
  onImageLoaded,
}) => {
  const { toast } = useToast();
  // Track which hazards have received feedback
  const [hazardFeedback, setHazardFeedback] = useState<Record<number, string>>({});
  
  // Initialize feedback from hazards that already have feedback
  useEffect(() => {
    // Check if hazards have feedback property (it would be added by the API)
    const initialFeedback: Record<number, string> = {};
    
    hazards.forEach((hazard, index) => {
      if (hazard.feedback) {
        initialFeedback[index] = hazard.feedback;
      }
    });
    
    // Only update state if we have initial feedback
    if (Object.keys(initialFeedback).length > 0) {
      setHazardFeedback(initialFeedback);
    }
  }, [hazards]);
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
  
  // Use imageUrl for the image display (sent in-memory)
  const imageSource = imageUrl;
  console.log(`Analysis ${analysisId} image source:`, imageSource ? 'Present (start of URL: ' + imageSource.substring(0, 30) + '...)' : 'Missing');
  
  // Function to handle feedback submissions
  const submitFeedback = async (hazardIndex: number, feedbackType: string) => {
    // Can't submit feedback if we don't have a session ID or analysis ID
    if (!sessionId || !analysisId) {
      toast({
        title: "Can't submit feedback",
        description: "Session information is missing. Try refreshing the page.",
        variant: "destructive"
      });
      return;
    }
    
    try {
      // First, update the UI state
      setHazardFeedback({
        ...hazardFeedback,
        [hazardIndex]: feedbackType
      });
      
      // Then, submit to the API
      const response = await fetch('/api/hazard-feedback', {
        method: 'POST',
        body: JSON.stringify({
          sessionId,
          analysisId,
          hazardIndex,
          feedbackType
        }),
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        const result = await response.json();
        
        // Custom feedback messages based on feedback type
        let message = "Thank you for helping us improve!";
        let title = "Feedback submitted";
        
        if (feedbackType === 'thumbs_up') {
          message = "We're glad this recommendation was helpful!";
        } else if (feedbackType === 'thumbs_down') {
          message = "We'll use your feedback to improve our recommendations.";
        } else if (feedbackType === 'remove') {
          message = "This item will be removed from your final report.";
          title = "Item removed";
        }
        
        toast({
          title: title,
          description: message,
          variant: "default"
        });
      } else {
        console.error('Failed to submit feedback:', await response.text());
        toast({
          title: "Failed to submit feedback",
          description: "Something went wrong. Please try again.",
          variant: "destructive"
        });
        
        // Remove from UI state on failure
        const updatedFeedback = { ...hazardFeedback };
        delete updatedFeedback[hazardIndex];
        setHazardFeedback(updatedFeedback);
      }
    } catch (error) {
      console.error('Error submitting feedback:', error);
      toast({
        title: "Error",
        description: "Failed to send feedback. Please try again.",
        variant: "destructive"
      });
      
      // Remove from UI state on error
      const updatedFeedback = { ...hazardFeedback };
      delete updatedFeedback[hazardIndex];
      setHazardFeedback(updatedFeedback);
    }
  };

  return (
    <div className="mb-8 pb-8 border-b border-gray-200 last:border-0 last:mb-0 last:pb-0">
      <div className="flex flex-col gap-4">
        {/* Room info and image */}
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-medium text-gray-900">
            {formatRoomType(roomType)}
          </h3>
          <span
            className={`px-2 py-1 ${riskLevelInfo.className} rounded text-xs font-medium`}
          >
            {riskLevelInfo.text} ({riskLevel}/10)
          </span>
        </div>
        
        {/* Image */}
        <div className="w-full aspect-video bg-gray-100 rounded-lg overflow-hidden mb-4">
          {imageSource ? (
            <img
              src={imageSource}
              alt={`${formatRoomType(roomType)} photo`}
              className="object-cover h-full w-full"
              onLoad={() => {
                // When the image loads, call the callback to save it to localStorage if provided
                if (onImageLoaded && imageSource) {
                  onImageLoaded(imageSource);
                }
              }}
            />
          ) : (
            <div className="flex items-center justify-center h-full w-full bg-gray-200">
              <p className="text-gray-500">No preview available</p>
            </div>
          )}
        </div>

        {/* Hazards & Recommendations */}
        <h4 className="text-lg font-medium text-gray-900 mb-2">
          Hazards & Recommendations
        </h4>
        
        {/* Cards instead of table for better mobile experience */}
        <div className="space-y-4">
          {/* Sort hazards by risk level, highest first */}
          {[...hazards]
            .sort((a, b) => b.risk_level - a.risk_level)
            .map((hazard, index) => {
              const hazardRiskInfo = getRiskLevelInfo(hazard.risk_level);
              const isRemoved = hazardFeedback[index] === 'remove';
              
              return (
                <div 
                  key={index} 
                  className={`border border-gray-200 rounded-lg p-4 bg-white transition-all duration-300 ${
                    isRemoved ? 'opacity-60 bg-gray-50 border-dashed' : ''
                  }`}
                >
                  {/* Hazard */}
                  <div className="flex items-start gap-2 mb-3">
                    <AlertCircle className="h-5 w-5 text-red-500 mt-0.5 flex-shrink-0" />
                    <div className="flex-1">
                      <div className="flex justify-between gap-2">
                        <p className="text-sm font-medium text-gray-900">{hazard.description}</p>
                        <span className={`px-2 h-6 flex items-center ${hazardRiskInfo.className} rounded text-xs font-medium whitespace-nowrap`}>
                          {hazard.risk_level}/10
                        </span>
                      </div>
                    </div>
                  </div>
                  
                  {/* Recommendation */}
                  <div className="flex items-start gap-2 mb-2 ml-2">
                    <CheckCircle2 className="h-5 w-5 text-green-500 mt-0.5 flex-shrink-0" />
                    <p className="text-sm text-gray-700">{hazard.recommendation}</p>
                  </div>
                  
                  {/* Affiliate products */}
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
                        <div className="ml-7 mt-1">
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
                        <div className="ml-7 mt-1">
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
                  
                  {/* Enhanced Feedback buttons */}
                  {sessionId && analysisId && !hazardFeedback[index] && (
                    <div className="mt-3 pt-2 border-t border-gray-100 flex items-center justify-between">
                      <div className="text-xs text-gray-500">
                        Was this recommendation helpful?
                      </div>
                      
                      <div className="flex gap-3">
                        <button
                          onClick={() => submitFeedback(index, 'thumbs_up')}
                          className="p-1 rounded-full hover:bg-green-50 text-gray-400 hover:text-green-500 transition-colors"
                          aria-label="Thumbs up"
                          title="This was helpful"
                        >
                          <ThumbsUp className="h-5 w-5" />
                        </button>
                        <button
                          onClick={() => submitFeedback(index, 'thumbs_down')}
                          className="p-1 rounded-full hover:bg-red-50 text-gray-400 hover:text-red-500 transition-colors"
                          aria-label="Thumbs down"
                          title="This wasn't helpful"
                        >
                          <ThumbsDown className="h-5 w-5" />
                        </button>
                        <button
                          onClick={() => submitFeedback(index, 'remove')}
                          className="p-1 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-colors"
                          aria-label="Remove"
                          title="Remove this from my final report - not applicable to my situation"
                        >
                          <Trash2 className="h-5 w-5" />
                        </button>
                      </div>
                    </div>
                  )}
                  
                  {/* Enhanced Feedback confirmation */}
                  {sessionId && analysisId && hazardFeedback[index] && (
                    <div className="mt-3 pt-2 border-t border-gray-100 flex items-center justify-center">
                      {hazardFeedback[index] === 'thumbs_up' && (
                        <div className="text-xs text-green-600 flex items-center">
                          <CheckCircle2 className="h-4 w-4 mr-1" />
                          Thank you for your positive feedback!
                        </div>
                      )}
                      {hazardFeedback[index] === 'thumbs_down' && (
                        <div className="text-xs text-amber-600 flex items-center">
                          <CheckCircle2 className="h-4 w-4 mr-1" />
                          We'll improve our recommendations. Thank you!
                        </div>
                      )}
                      {hazardFeedback[index] === 'remove' && (
                        <div className="text-xs text-gray-600 flex items-center">
                          <CheckCircle2 className="h-4 w-4 mr-1" />
                          This item will be removed from your final report. Thank you!
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
};

export default AnalysisResult;
