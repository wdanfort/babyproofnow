import React from "react";
import { useLocation } from "wouter";
import ProgressBar from "@/components/ProgressBar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Check, Copy, ShoppingBag, CheckCircle } from "lucide-react";

interface SuccessProps {
  resetSession: () => void;
}

const Success: React.FC<SuccessProps> = ({ resetSession }) => {
  const [, setLocation] = useLocation();

  const handleStartNewAnalysis = () => {
    resetSession();
    setLocation("/");
  };

  return (
    <>
      <ProgressBar currentStep="success" />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Card>
          <CardContent className="px-6 py-8 text-center">
            <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-green-100">
              <Check className="h-6 w-6 text-green-500" />
            </div>
            <h2 className="mt-4 text-2xl font-bold text-gray-900">
              Report Sent Successfully!
            </h2>
            <p className="mt-2 text-gray-600">
              Your babyproofing report has been sent to your email address.
              Please check your inbox (and spam folder, just in case).
            </p>

            <div className="mt-8">
              <Button onClick={handleStartNewAnalysis}>
                Start a New Analysis
              </Button>
            </div>

            <div className="mt-8 pt-6 border-t border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">
                What's Next?
              </h3>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="bg-gray-50 rounded-lg p-4">
                  <div className="flex items-center">
                    <div className="flex-shrink-0 h-10 w-10 rounded-full bg-primary-100 flex items-center justify-center">
                      <Copy className="h-6 w-6 text-primary" />
                    </div>
                    <div className="ml-4">
                      <h4 className="text-sm font-medium text-gray-900">
                        Review Your Report
                      </h4>
                      <p className="mt-1 text-xs text-gray-500">
                        Check all recommendations carefully
                      </p>
                    </div>
                  </div>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <div className="flex items-center">
                    <div className="flex-shrink-0 h-10 w-10 rounded-full bg-primary-100 flex items-center justify-center">
                      <ShoppingBag className="h-6 w-6 text-primary" />
                    </div>
                    <div className="ml-4">
                      <h4 className="text-sm font-medium text-gray-900">
                        Shop for Solutions
                      </h4>
                      <p className="mt-1 text-xs text-gray-500">
                        Get recommended safety products
                      </p>
                    </div>
                  </div>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <div className="flex items-center">
                    <div className="flex-shrink-0 h-10 w-10 rounded-full bg-primary-100 flex items-center justify-center">
                      <CheckCircle className="h-6 w-6 text-primary" />
                    </div>
                    <div className="ml-4">
                      <h4 className="text-sm font-medium text-gray-900">
                        Implement Changes
                      </h4>
                      <p className="mt-1 text-xs text-gray-500">
                        Make your home baby-safe
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
};

export default Success;
