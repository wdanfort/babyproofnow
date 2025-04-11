import React, { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Analysis } from "@shared/schema";
import ProgressBar from "@/components/ProgressBar";
import AnalysisResult from "@/components/AnalysisResult";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AppSession } from "@/App";
import { ArrowLeft, ArrowRight, Plus } from "lucide-react";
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
      console.log('Fetching analyses data, query key:', queryKey[0]);
      if (!queryKey[0]) return [];
      // Include removed hazards in the UI view so we can show them as grayed out
      const response = await fetch(`${queryKey[0]}?includeRemoved=true`);
      if (!response.ok) throw new Error('Failed to fetch analyses');
      const analysisData = await response.json();
      
      // Log how many hazards have feedback for debugging
      let feedbackCount = 0;
      analysisData.forEach((analysis: Analysis) => {
        analysis.hazards?.forEach((hazard) => {
          if (hazard.feedback) {
            feedbackCount++;
            console.log(`Hazard feedback found: ${hazard.feedback} for analysis ${analysis.id}, hazard description: ${hazard.description.substring(0, 50)}...`);
          }
        });
      });
      console.log(`Found ${feedbackCount} hazards with feedback in analyses response`);
      
      // Load any saved image previews from localStorage
      const sessionId = session?.sessionId;
      if (sessionId) {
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
              localStorage.setItem(`imagePreviewMap_${sessionId}`, JSON.stringify(updatedPreviews));
              setImagePreviewMap(updatedPreviews);
              console.log('Updated localStorage with missing server images');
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
            localStorage.setItem(`imagePreviewMap_${sessionId}`, JSON.stringify(newPreviews));
            setImagePreviewMap(newPreviews);
          }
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
                  Analyzing your photos with AI...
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

                {analyses && analyses.length > 0 ? (
                  // Sort analyses by risk level (highest first)
                  [...analyses].sort((a, b) => b.risk_level - a.risk_level).map((analysis) => (
                    <AnalysisResult
                      key={analysis.id}
                      filename={analysis.filename}
                      roomType={analysis.room_type}
                      riskLevel={analysis.risk_level}
                      hazards={analysis.hazards}
                      imageUrl={(analysis as any).imageUrl || imagePreviewMap[`analysis_${analysis.id}`]}
                      sessionId={session.sessionId}
                      analysisId={analysis.id}
                      onFeedbackSubmitted={() => {
                        console.log('Feedback submitted, refreshing analyses to update recommendations');
                        
                        // Refresh analyses when feedback is submitted
                        refetch();
                        
                        // Also invalidate the summary endpoint to ensure product recommendations are updated
                        // This will help keep product recommendations in sync when the user navigates to the email page
                        if (session) {
                          console.log('Refreshing summary data after feedback submission');
                          fetch(`/api/summary/${session.sessionId}`, { 
                            headers: { 'Cache-Control': 'no-cache' }
                          }).catch(err => {
                            console.error('Error refreshing summary data:', err);
                          });
                        }
                      }}
                      onImageLoaded={(imageUrl) => {
                        // Save the image URL to localStorage when it's loaded
                        if (imageUrl && session) {
                          const newMap = {
                            ...imagePreviewMap,
                            [`analysis_${analysis.id}`]: imageUrl
                          };
                          setImagePreviewMap(newMap);
                          
                          // Import the storeImageMapInLocalStorage function dynamically to prevent circular dependencies
                          import('@/lib/imageUtils').then(async ({ storeImageMapInLocalStorage }) => {
                            // Try to save with compression if needed
                            const stored = await storeImageMapInLocalStorage(session.sessionId, newMap);
                            if (!stored) {
                              console.warn('Could not store images in localStorage even with compression');
                              // Images will still display in current session but won't persist if user refreshes page
                            }
                          }).catch(error => {
                            console.error('Error importing imageUtils:', error);
                          });
                        }
                      }}
                    />
                  ))
                ) : (
                  <div className="text-center py-8">
                    <p className="text-gray-500">
                      No analysis results available yet. Please upload some photos first.
                    </p>
                  </div>
                )}

                <div className="flex flex-col items-center mb-8">
                  <Button
                    variant="outline"
                    onClick={handleBackToUpload}
                    className="border-blue-300 text-blue-700 hover:bg-blue-50"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Upload More Photos
                  </Button>
                  <p className="text-xs text-gray-500 mt-2">
                    Add more rooms to get a more comprehensive safety report
                  </p>
                </div>
                
                <div className="flex flex-wrap justify-between gap-4 mt-8">
                  <Button 
                    variant="outline" 
                    onClick={handleBackToUpload}
                    className="flex-shrink-0"
                  >
                    <ArrowLeft className="h-4 w-4 mr-1" />
                    Back to Upload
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
