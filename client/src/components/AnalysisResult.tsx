import React, { useState, useEffect, useRef } from "react";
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

// Function to convert numeric risk level to text-based risk level
export const getRiskLevelText = (riskLevel: number): string => {
  if (riskLevel >= 7) return "High";
  if (riskLevel >= 4) return "Medium";
  return "Low";
};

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
  // Track gate width measurements for baby gates
  const [gateWidths, setGateWidths] = useState<Record<number, number>>({});
  // Store timeout references for debouncing
  const saveTimeouts = useRef<Record<number, NodeJS.Timeout>>({});
  
  // Initialize feedback and gate width measurements from hazards
  useEffect(() => {
    // Check if hazards have feedback or gate width properties
    const initialFeedback: Record<number, string> = {};
    const initialGateWidths: Record<number, number> = {};
    
    hazards.forEach((hazard, index) => {
      // Initialize feedback
      if (hazard.feedback) {
        initialFeedback[index] = hazard.feedback;
      }
      
      // Initialize gate widths if they exist
      if (hazard.gate_width_inches) {
        initialGateWidths[index] = hazard.gate_width_inches;
      }
    });
    
    // Only update states if we have initial values
    if (Object.keys(initialFeedback).length > 0) {
      setHazardFeedback(initialFeedback);
    }
    
    if (Object.keys(initialGateWidths).length > 0) {
      setGateWidths(initialGateWidths);
    }
  }, [hazards]);
  
  // Cleanup timeouts when component unmounts
  useEffect(() => {
    return () => {
      // Clear all pending timeouts
      Object.values(saveTimeouts.current).forEach(timeout => {
        clearTimeout(timeout);
      });
    };
  }, []);
  // Helper function to format room type
  const formatRoomType = (type: string) => {
    return type
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
  };

  // Helper function to get risk level class and text
  const getRiskLevelInfo = (level: number) => {
    if (level >= 8) {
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
        toast({
          title: "Feedback submitted",
          description: "Thank you for helping us improve!",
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
  
  // Function to handle gate width measurements
  const updateGateWidth = async (hazardIndex: number, width: number) => {
    // Can't update if we don't have a session ID or analysis ID
    if (!sessionId || !analysisId) {
      toast({
        title: "Can't save measurement",
        description: "Session information is missing. Try refreshing the page.",
        variant: "destructive"
      });
      return;
    }
    
    try {
      // First, update the UI state - for zero/reset case, we want to remove the value
      if (width <= 0) {
        const updatedWidths = { ...gateWidths };
        delete updatedWidths[hazardIndex];
        setGateWidths(updatedWidths);
      } else {
        setGateWidths({
          ...gateWidths,
          [hazardIndex]: width
        });
      }
      
      // Then, update the hazard in the database with the gate width
      // For width = 0, we'll send a special null value to indicate removal
      const response = await fetch('/api/hazard-update', {
        method: 'PATCH',
        body: JSON.stringify({
          sessionId,
          analysisId,
          hazardIndex,
          gateWidthInches: width <= 0 ? null : width
        }),
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        // More subtle toast for auto-save
        toast({
          title: "Measurement saved",
          description: "Gate width measurement updated automatically",
          variant: "default",
          duration: 2000 // shorter display time for better UX
        });
      } else {
        console.error('Failed to save measurement:', await response.text());
        toast({
          title: "Failed to save measurement",
          description: "Something went wrong. Please try again.",
          variant: "destructive"
        });
        
        // Remove from UI state on failure
        const updatedWidths = { ...gateWidths };
        delete updatedWidths[hazardIndex];
        setGateWidths(updatedWidths);
      }
    } catch (error) {
      console.error('Error saving measurement:', error);
      toast({
        title: "Error",
        description: "Failed to save measurement. Please try again.",
        variant: "destructive"
      });
      
      // Remove from UI state on error
      const updatedWidths = { ...gateWidths };
      delete updatedWidths[hazardIndex];
      setGateWidths(updatedWidths);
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
            {riskLevelInfo.text}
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
                  className={`border border-gray-200 rounded-lg p-4 bg-white ${isRemoved ? 'opacity-60' : ''}`}
                >
                  {/* Hazard */}
                  <div className="flex items-start gap-2 mb-3">
                    <AlertCircle className="h-5 w-5 text-red-500 mt-0.5 flex-shrink-0" />
                    <div className="flex-1">
                      <div className="flex justify-between gap-2">
                        <p className="text-sm font-medium text-gray-900">{hazard.description}</p>
                        <span className={`px-2 h-6 flex items-center ${hazardRiskInfo.className} rounded text-xs font-medium whitespace-nowrap`}>
                          {hazardRiskInfo.text}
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
                  
                  {/* Gate Width Measurement - only shown for gate recommendations */}
                  {(() => {
                    // Check if this is a baby gate recommendation
                    const isGateRecommendation = (
                      (hazard.affiliate_product?.type === 'baby_gate_pressure' || 
                       hazard.affiliate_product?.type === 'baby_gate_stairs') ||
                      hazard.recommendation.toLowerCase().includes('gate') ||
                      hazard.description.toLowerCase().includes('gate')
                    );
                    
                    if (!isGateRecommendation) {
                      return null;
                    }
                    
                    return (
                      <div className="ml-7 mt-3 mb-2">
                        <div className="bg-orange-50 rounded-lg border border-orange-100 p-3">
                          <p className="text-xs font-medium text-orange-700 mb-2">
                            Measure opening width from inside of frame to inside of frame
                          </p>
                          <div className="flex items-center gap-3">
                            <input
                              type="number"
                              min="1"
                              max="72"
                              step="0.5"
                              placeholder="Width"
                              value={gateWidths[index] || hazard.gate_width_inches || ''}
                              onChange={(e) => {
                                // Handle empty string input case
                                if (e.target.value === '') {
                                  // Update local state to remove the measurement
                                  const updatedWidths = { ...gateWidths };
                                  delete updatedWidths[index];
                                  setGateWidths(updatedWidths);
                                  
                                  // Clear any existing timeout for this hazard
                                  if (saveTimeouts.current[index]) {
                                    clearTimeout(saveTimeouts.current[index]);
                                  }
                                  
                                  // Set gate width to null/0 in database
                                  saveTimeouts.current[index] = setTimeout(() => {
                                    updateGateWidth(index, 0);
                                  }, 800);
                                  
                                  return;
                                }
                                
                                const value = parseFloat(e.target.value);
                                if (!isNaN(value) && value >= 0) {
                                  // Update local state
                                  setGateWidths({
                                    ...gateWidths,
                                    [index]: value
                                  });
                                  
                                  // Clear any existing timeout for this hazard
                                  if (saveTimeouts.current[index]) {
                                    clearTimeout(saveTimeouts.current[index]);
                                  }
                                  
                                  // Auto-save to database after a short delay (debounce)
                                  saveTimeouts.current[index] = setTimeout(() => {
                                    updateGateWidth(index, value);
                                  }, 800); // Increased delay for better UX
                                }
                              }}
                              className="w-20 px-2 py-1 text-sm border border-orange-200 rounded"
                            />
                            <span className="text-xs text-orange-700">inches</span>
                          </div>
                          {(typeof gateWidths[index] === 'number' || hazard.gate_width_inches) && (
                            <p className="text-xs text-orange-700 mt-2">
                              {typeof gateWidths[index] === 'number' ? gateWidths[index] : hazard.gate_width_inches} inch opening. 
                              {(() => {
                                const width = typeof gateWidths[index] === 'number' ? gateWidths[index] : (hazard.gate_width_inches || 0);
                                if (width <= 0) {
                                  return "";
                                } else if (width < 24) {
                                  return " Most pressure gates fit openings 24-48 inches.";
                                } else if (width <= 48) {
                                  return " Standard pressure gates will fit this opening.";
                                } else if (width <= 60) {
                                  return " You'll need an extra-wide gate for this opening.";
                                } else {
                                  return " This opening may be too wide for a standard gate. Consider a custom solution.";
                                }
                              })()}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                  
                  {/* Simplified Feedback buttons */}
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
                  
                  {/* Feedback confirmation */}
                  {sessionId && analysisId && hazardFeedback[index] && (
                    <div className="mt-3 pt-2 border-t border-gray-100 flex items-center justify-center">
                      {hazardFeedback[index] === 'thumbs_up' && (
                        <div className="text-xs text-green-600 flex items-center">
                          <CheckCircle2 className="h-4 w-4 mr-1" />
                          Thank you for your feedback!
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
