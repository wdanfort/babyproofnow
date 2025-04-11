import React, { useEffect, useState } from "react";
import { useLocation } from "wouter";
import ProgressBar from "@/components/ProgressBar";
import ImageUpload, { UploadedImage } from "@/components/ImageUpload";
import { Card, CardContent } from "@/components/ui/card";
import { AppSession } from "@/App";
import { useToast } from "@/hooks/use-toast";

interface UploadProps {
  session: AppSession | null;
  createSession: () => Promise<AppSession>;
  updateSessionStep: (step: AppSession["step"]) => void;
}

const Upload: React.FC<UploadProps> = ({
  session,
  createSession,
  updateSessionStep,
}) => {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [childAge, setChildAge] = useState<string>("");
  const [developmentStage, setDevelopmentStage] = useState<string>("");
  const [homeType, setHomeType] = useState<string>("");

  useEffect(() => {
    // If there's no session, create one
    if (!session) {
      createSession().catch((error) => {
        console.error("Failed to create session:", error);
        toast({
          title: "Error",
          description: "Failed to create a new session. Please try again.",
          variant: "destructive",
        });
      });
    }
  }, [session, createSession, toast]);

  // Save child information to session
  const saveChildInfo = async (): Promise<boolean> => {
    if (session) {
      try {
        console.log("Saving child info to server:", {
          childAge,
          developmentStage,
          homeType
        });
        
        // Create an updated session for localStorage
        const updatedSession = {
          ...session,
          childAge,
          developmentStage,
          homeType
        };
        
        // Update localStorage
        localStorage.setItem("oopsProofSession", JSON.stringify(updatedSession));
        
        // Update server-side session
        const response = await fetch(`/api/sessions/${session.sessionId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            child_age: childAge,
            development_stage: developmentStage,
            home_type: homeType
          }),
        });
        
        if (!response.ok) {
          throw new Error(`Failed to update session: ${response.status} ${response.statusText}`);
        }
        
        const data = await response.json();
        console.log("Session updated on server:", data);
        
        // Verify the server actually saved the values
        const hasStageInfo = data.development_stage === developmentStage;
        const hasHomeType = data.home_type === homeType;
        
        console.log(`Server saved stage info correctly: ${hasStageInfo}, home type correctly: ${hasHomeType}`);
        
        return true;
      } catch (error) {
        console.error("Error updating session with child info:", error);
        toast({
          title: "Warning",
          description: "Could not save child information for personalized recommendations.",
          variant: "destructive",
        });
        return false;
      }
    }
    return false;
  };

  const handleUploadComplete = async (_images: UploadedImage[]) => {
    // Save child information before proceeding and wait for it to complete
    if (childAge || developmentStage || homeType) {
      await saveChildInfo();
      
      // Small delay to ensure the server has processed the update
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    if (session) {
      updateSessionStep("analysis");
      setLocation("/analysis");
    }
  };

  if (!session) {
    return (
      <div className="py-16 text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
        <p className="mt-4 text-lg font-medium text-gray-700">
          Setting up your session...
        </p>
      </div>
    );
  }

  return (
    <>
      <ProgressBar currentStep="upload" />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Card>
          <CardContent className="px-6 py-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Upload Photos to Begin
            </h2>
            <p className="text-gray-600 mb-6">
              Our AI will analyze your photos of your home, identify potential hazards, and
              provide babyproofing recommendations. Take some time to photograph the spaces that you expect your child will access (intentionally or accidentally).
            </p>
            <div className="bg-blue-50 p-4 rounded-lg mb-6">
              <h3 className="font-medium text-gray-900 mb-2">We recommend starting with these:</h3>
              <ul className="list-disc pl-5 space-y-1 text-gray-700">
                <li>Kitchens</li>
                <li>Nurseries</li>
                <li>Hallways or areas with Staircases</li>
                <li>Bedrooms</li>
                <li>Bathrooms</li>
                <li>Outdoor areas</li>
              </ul>
            </div>
            
            <div className="border border-blue-200 rounded-lg p-4 mb-6">
              <h3 className="font-medium text-gray-900 mb-3">Child Information <span className="text-sm font-normal text-gray-500">(optional)</span></h3>
              <p className="text-sm text-gray-600 mb-3">Filling this out helps tailor recommendations to your baby's age and stage, creating a more personalized safety plan for your home.</p>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <label htmlFor="childAge" className="block text-sm font-medium text-gray-700">Age</label>
                  <select 
                    id="childAge" 
                    name="childAge" 
                    value={childAge}
                    onChange={(e) => setChildAge(e.target.value)}
                    className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md"
                  >
                    <option value="">Select age</option>
                    <option value="0-6">0-6 months</option>
                    <option value="7-12">7-12 months</option>
                    <option value="13-18">13-18 months</option>
                    <option value="19-24">19-24 months</option>
                    <option value="25+">25+ months</option>
                  </select>
                </div>
                
                <div className="space-y-2">
                  <label htmlFor="developmentStage" className="block text-sm font-medium text-gray-700">Development Stage</label>
                  <select 
                    id="developmentStage" 
                    name="developmentStage"
                    value={developmentStage}
                    onChange={(e) => setDevelopmentStage(e.target.value)}
                    className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md"
                  >
                    <option value="">Select stage</option>
                    <option value="pre-crawling">Pre-Crawling</option>
                    <option value="crawling">Crawling</option>
                    <option value="walking">Walking</option>
                  </select>
                </div>
                
                <div className="space-y-2">
                  <label htmlFor="homeType" className="block text-sm font-medium text-gray-700">Home Type</label>
                  <select 
                    id="homeType" 
                    name="homeType"
                    value={homeType}
                    onChange={(e) => setHomeType(e.target.value)}
                    className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md"
                  >
                    <option value="">Select type</option>
                    <option value="own">Own</option>
                    <option value="rent">Rent</option>
                  </select>
                </div>
              </div>
            </div>

            <ImageUpload
              sessionId={session.sessionId}
              onUploadComplete={handleUploadComplete}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
};

export default Upload;
