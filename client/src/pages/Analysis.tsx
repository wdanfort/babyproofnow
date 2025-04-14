import React, { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Analysis, ROOM_TYPES } from "@shared/schema";
import ProgressBar from "@/components/ProgressBar";
import AnalysisResult from "@/components/AnalysisResult";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AppSession } from "@/App";
import { ArrowLeft, ArrowRight, Plus, Camera, Bath, Utensils, Bed, Sofa, Palmtree, Baby } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/hooks/use-toast";

interface AnalysisPageProps {
  session: AppSession | null;
  updateSessionStep: (step: AppSession["step"]) => void;
}

const AnalysisPage: React.FC<AnalysisPageProps> = ({
  session,
  updateSessionStep,
}) => {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [isInitialLoading, setIsInitialLoading] = useState(true);

  // Redirect if no session
  useEffect(() => {
    if (!session) {
      setLocation("/");
    }
  }, [session, setLocation]);

  // Store to track image previews that we store in localStorage
  const [imagePreviewMap, setImagePreviewMap] = useState<Record<string, string>>({});
  
  // Fetch analysis results - we'll include removed hazards in the UI but style them differently
  const { data: analyses, isLoading, isError, refetch } = useQuery<Analysis[]>({
    queryKey: [session ? `/api/analyses/${session.sessionId}` : null],
    enabled: !!session,
    refetchInterval: isInitialLoading ? 2000 : false, // Poll every 2 seconds while initial loading
    queryFn: async ({ queryKey }) => {
      if (!queryKey[0]) return [];
      // Include removed hazards in the UI view so we can show them as grayed out
      const response = await fetch(`${queryKey[0]}?includeRemoved=true`);
      if (!response.ok) throw new Error('Failed to fetch analyses');
      let analysisData = await response.json();
      
      // Check for deleted images in localStorage and filter them out
      if (session) {
        // Check both old and new format keys for backward compatibility
        const oldFormatKey = `deleted_analyses_${session.sessionId}`;
        const newFormatKey = `deletedAnalyses_${session.sessionId}`;
        
        try {
          // Try the new format key first
          let deletedAnalysesJson = localStorage.getItem(newFormatKey);
          
          // If not found, try the old format key
          if (!deletedAnalysesJson) {
            deletedAnalysesJson = localStorage.getItem(oldFormatKey);
            
            // If we found data in the old format, migrate it to the new format
            if (deletedAnalysesJson) {
              localStorage.setItem(newFormatKey, deletedAnalysesJson);
              console.log(`Migrated deleted analyses from ${oldFormatKey} to ${newFormatKey}`);
            }
          }
          
          if (deletedAnalysesJson) {
            const deletedAnalyses = JSON.parse(deletedAnalysesJson) as number[];
            if (deletedAnalyses.length > 0) {
              console.log(`Filtering out ${deletedAnalyses.length} deleted analyses from view`);
              analysisData = analysisData.filter((analysis: any) => !deletedAnalyses.includes(analysis.id));
            }
          }
        } catch (e) {
          console.error("Error filtering deleted analyses:", e);
        }
      }
      
      // Load any saved image previews from localStorage
      const sessionId = session?.sessionId;
      if (sessionId) {
        try {
          const savedPreviews = localStorage.getItem(`imagePreviewMap_${sessionId}`);
          if (savedPreviews) {
            try {
              const parsedPreviews = JSON.parse(savedPreviews);
              setImagePreviewMap(parsedPreviews);
              console.log(`Loaded ${Object.keys(parsedPreviews).length} image previews from localStorage`);
              
              // Check if any server-provided images are missing from localStorage and add them
              let updatedPreviewMap = false;
              const updatedPreviews = { ...parsedPreviews };
              
              analysisData.forEach((analysis: any) => {
                const key = `analysis_${analysis.id}`;
                if (analysis.imageUrl && !parsedPreviews[key]) {
                  console.log(`Adding missing image for analysis ${analysis.id} to localStorage`);
                  updatedPreviews[key] = analysis.imageUrl;
                  updatedPreviewMap = true;
                }
              });
              
              // Save updated map if we added any server images
              if (updatedPreviewMap) {
                try {
                  localStorage.setItem(`imagePreviewMap_${sessionId}`, JSON.stringify(updatedPreviews));
                  setImagePreviewMap(updatedPreviews);
                  console.log('Updated localStorage with missing server images');
                } catch (storageError) {
                  console.error('Error saving to localStorage:', storageError);
                  // If quota exceeded, try clearing some space
                  try {
                    // Only keep current session data
                    Object.keys(localStorage).forEach(key => {
                      if (!key.includes(sessionId)) {
                        localStorage.removeItem(key);
                      }
                    });
                    // Try again with reduced data
                    localStorage.setItem(`imagePreviewMap_${sessionId}`, JSON.stringify(updatedPreviews));
                  } catch (retryError) {
                    console.error('Still cannot save to localStorage after cleanup:', retryError);
                  }
                }
              }
            } catch (e) {
              console.error('Error parsing localStorage image previews:', e);
            }
          } else {
            // No localStorage data found, check if we can create it from server data
            const newPreviews: Record<string, string> = {};
            let hasServerImages = false;
            
            analysisData.forEach((analysis: any) => {
              if (analysis.imageUrl) {
                const key = `analysis_${analysis.id}`;
                newPreviews[key] = analysis.imageUrl;
                hasServerImages = true;
              }
            });
            
            if (hasServerImages) {
              console.log(`Saving ${Object.keys(newPreviews).length} server images to localStorage`);
              try {
                localStorage.setItem(`imagePreviewMap_${sessionId}`, JSON.stringify(newPreviews));
                setImagePreviewMap(newPreviews);
              } catch (storageError) {
                console.error('Error saving new previews to localStorage:', storageError);
                // We'll still use the previews in memory, just won't persist them
                setImagePreviewMap(newPreviews);
              }
            }
          }
        } catch (mainError) {
          console.error('Error accessing localStorage:', mainError);
        }
      }
      
      return analysisData;
    }
  });
  
  // Refresh analysis when component mounts or becomes visible
  useEffect(() => {
    if (session) {
      refetch();
    }
  }, [session, refetch]);

  // Handle showing initial loading state
  useEffect(() => {
    if (analyses && analyses.length > 0) {
      setIsInitialLoading(false);
    }

    // Set a timeout to stop loading state after 30 seconds
    const timeout = setTimeout(() => {
      setIsInitialLoading(false);
    }, 30000);

    return () => clearTimeout(timeout);
  }, [analyses]);

  const handleBackToUpload = () => {
    if (session) {
      updateSessionStep("upload");
      setLocation("/upload");
    }
  };

  const handleContinueToEmail = () => {
    if (session) {
      updateSessionStep("email");
      setLocation("/email");
    }
  };

  if (!session) {
    return null; // Will redirect in useEffect
  }

  // Filter out deleted analyses
  const getFilteredAnalyses = () => {
    if (!analyses || !analyses.length) return [];
    
    // Check both old and new format keys for backward compatibility
    const oldFormatKey = `deleted_analyses_${session.sessionId}`;
    const newFormatKey = `deletedAnalyses_${session.sessionId}`;
    let deletedAnalyses: number[] = [];
    
    // Try the new format key first
    let deletedAnalysesJson = localStorage.getItem(newFormatKey);
    
    // If not found, try the old format key
    if (!deletedAnalysesJson) {
      deletedAnalysesJson = localStorage.getItem(oldFormatKey);
      
      // If we found data in the old format, migrate it to the new format
      if (deletedAnalysesJson) {
        localStorage.setItem(newFormatKey, deletedAnalysesJson);
        console.log(`Migrated deleted analyses from ${oldFormatKey} to ${newFormatKey}`);
      }
    }
    
    if (deletedAnalysesJson) {
      try {
        deletedAnalyses = JSON.parse(deletedAnalysesJson);
        console.log(`Analysis filter: Filtering out ${deletedAnalyses.length} deleted photos`);
      } catch (e) {
        console.error('Error parsing deleted analyses:', e);
      }
    }
    
    return [...analyses]
      .filter(analysis => !deletedAnalyses.includes(analysis.id))
      .sort((a, b) => b.risk_level - a.risk_level);
  };

  const filteredAnalyses = getFilteredAnalyses();

  return (
    <>
      <ProgressBar currentStep="analysis" />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Card>
          <CardContent className="px-6 py-8">
            {/* Loading state */}
            {(isLoading || isInitialLoading) && (
              <div className="flex items-center justify-center mb-8">
                <Spinner className="h-12 w-12" />
                <p className="ml-4 text-lg font-medium text-gray-700">
                  Analyzing your photos...
                </p>
              </div>
            )}

            {/* Error state */}
            {isError && (
              <div className="text-center py-8">
                <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-red-100">
                  <svg
                    className="h-6 w-6 text-red-600"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                    />
                  </svg>
                </div>
                <h3 className="mt-4 text-lg font-medium text-gray-900">
                  Error loading analysis
                </h3>
                <p className="mt-2 text-gray-500">
                  There was an error fetching your analysis results. Please try again.
                </p>
                <div className="mt-6">
                  <Button onClick={() => window.location.reload()}>
                    Retry
                  </Button>
                </div>
              </div>
            )}

            {/* Results */}
            {!isLoading && !isError && !isInitialLoading && (
              <div>
                <h2 className="text-2xl font-bold text-gray-900 mb-6">
                  Safety Analysis Results
                </h2>

                {filteredAnalyses.length > 0 ? (
                  <div className="space-y-6">
                    {filteredAnalyses.map((analysis) => (
                      <AnalysisResult
                        key={analysis.id}
                        filename={analysis.filename}
                        roomType={analysis.room_type}
                        riskLevel={analysis.risk_level}
                        hazards={analysis.hazards}
                        imageUrl={(analysis as any).imageUrl || imagePreviewMap[`analysis_${analysis.id}`]}
                        sessionId={session.sessionId}
                        analysisId={analysis.id}
                        onImageLoaded={(imageUrl) => {
                          // Save the image URL to localStorage when it's loaded
                          if (imageUrl && session) {
                            const newMap = {
                              ...imagePreviewMap,
                              [`analysis_${analysis.id}`]: imageUrl
                            };
                            setImagePreviewMap(newMap);
                            
                            // Use try-catch to handle localStorage errors (quota exceeded)
                            try {
                              localStorage.setItem(`imagePreviewMap_${session.sessionId}`, JSON.stringify(newMap));
                              console.log(`Saved compressed image for analysis ${analysis.id} to localStorage`);
                            } catch (error) {
                              console.error('Failed to save to localStorage:', error);
                              // If quota exceeded, try to clear older entries
                              try {
                                // Only keep current session data
                                Object.keys(localStorage).forEach(key => {
                                  if (!key.includes(session.sessionId)) {
                                    localStorage.removeItem(key);
                                  }
                                });
                                // Try again with reduced data
                                localStorage.setItem(`imagePreviewMap_${session.sessionId}`, JSON.stringify(newMap));
                              } catch (secondError) {
                                console.error('Still cannot save to localStorage after cleanup:', secondError);
                              }
                            }
                          }
                        }}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <p className="text-gray-500">
                      {analyses && analyses.length > 0 
                        ? "All photos have been removed. Please upload new photos to analyze." 
                        : "No analysis results available yet. Please upload some photos first."}
                    </p>
                  </div>
                )}

                {/* Room type recommendations */}
                {analyses && analyses.length > 0 && (
                  <div className="bg-blue-50 rounded-lg p-4 mt-8 mb-6">
                    <h3 className="text-lg font-semibold text-blue-800 flex items-center mb-2">
                      <Camera className="h-5 w-5 mr-2" />
                      Recommended rooms to photograph
                    </h3>
                    
                    {(() => {
                      // Get the room types that have already been analyzed
                      const analyzedRoomTypes = analyses.map(a => a.room_type);
                      // Filter out "unknown" and "not_relevant" room types
                      const validRoomTypes = ROOM_TYPES.filter(
                        rt => rt !== "unknown" && rt !== "not_relevant"
                      );
                      // Get room types that haven't been analyzed yet
                      const recommendedRoomTypes = validRoomTypes.filter(
                        rt => !analyzedRoomTypes.includes(rt)
                      );

                      if (recommendedRoomTypes.length === 0) {
                        return (
                          <p className="text-blue-700">
                            Great job! You've photographed all the important areas of your home.
                          </p>
                        );
                      }

                      return (
                        <>
                          <p className="text-blue-700 mb-3">
                            For a more comprehensive safety assessment, consider taking photos of these areas:
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {recommendedRoomTypes.map(roomType => {
                              // Get the appropriate icon for each room type
                              let RoomIcon;
                              switch(roomType) {
                                case 'kitchen':
                                  RoomIcon = Utensils;
                                  break;
                                case 'bathroom':
                                  RoomIcon = Bath;
                                  break;
                                case 'bedroom':
                                  RoomIcon = Bed;
                                  break;
                                case 'nursery':
                                  RoomIcon = Baby;
                                  break;
                                case 'living_room':
                                  RoomIcon = Sofa;
                                  break;
                                case 'yard':
                                  RoomIcon = Palmtree;
                                  break;
                                default:
                                  RoomIcon = Camera;
                              }
                              
                              return (
                                <span 
                                  key={roomType} 
                                  className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-blue-100 text-blue-800"
                                >
                                  <RoomIcon className="h-4 w-4 mr-1.5" />
                                  {roomType.split('_').map(word => 
                                    word.charAt(0).toUpperCase() + word.slice(1)
                                  ).join(' ')}
                                </span>
                              );
                            })}
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}
                
                <div className="flex flex-wrap justify-between gap-4 mt-6">
                  <Button
                    variant="outline"
                    onClick={handleBackToUpload}
                    className="border-blue-300 text-blue-700 hover:bg-blue-50"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Upload More Photos
                  </Button>
                 
                  <Button
                    onClick={handleContinueToEmail}
                    disabled={!analyses || analyses.length === 0}
                    className="flex-shrink-0 min-w-fit"
                  >
                    Continue to Email Report
                    <ArrowRight className="h-4 w-4 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
};

export default AnalysisPage;