import React, { useEffect } from "react";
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

  const handleUploadComplete = (_images: UploadedImage[]) => {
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
              Upload Room Photos for Safety Analysis
            </h2>
            <p className="text-gray-600 mb-6">
              Our AI will analyze your photos, identify potential hazards, and
              provide babyproofing recommendations.
            </p>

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
