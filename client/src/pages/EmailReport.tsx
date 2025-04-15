import React, { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import ProgressBar from "@/components/ProgressBar";
import { Card, CardContent } from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ArrowLeft, Mail, Plus } from "lucide-react";
import { AppSession } from "@/App";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import AnalysisSummary from "@/components/AnalysisSummary";

interface EmailReportProps {
  session: AppSession | null;
  updateSessionStep: (step: AppSession["step"]) => void;
}

// Create a more detailed email schema
const formSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  notification_preferences: z.boolean().default(true),
  subscribedToNewsletter: z.boolean().default(false),
  zip_code: z.string().optional().refine(val => !val || /^\d{5}$/.test(val), {
    message: "Please enter a valid 5-digit US ZIP code"
  }),
});

type FormData = z.infer<typeof formSchema>;

const EmailReport: React.FC<EmailReportProps> = ({
  session,
  updateSessionStep,
}) => {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [summaryData, setSummaryData] = useState<any>(null);
  const [isSummaryLoading, setIsSummaryLoading] = useState(true);

  // Redirect if no session
  useEffect(() => {
    if (!session) {
      setLocation("/");
    }
  }, [session, setLocation]);
  
  // Fetch summary data
  useEffect(() => {
    if (session) {
      setIsSummaryLoading(true);

      // Get deleted analyses from localStorage to filter them out
      // Check both old and new format keys
      const oldFormatKey = `deleted_analyses_${session.sessionId}`;
      const newFormatKey = `deletedAnalyses_${session.sessionId}`;
      let queryParams = '';
      
      // First try the new format key
      let deletedAnalysesJson = localStorage.getItem(newFormatKey);
      
      // If not found, try the old format
      if (!deletedAnalysesJson) {
        deletedAnalysesJson = localStorage.getItem(oldFormatKey);
        
        // If found in old format, migrate it to new format
        if (deletedAnalysesJson) {
          localStorage.setItem(newFormatKey, deletedAnalysesJson);
          console.log(`Migrated deleted analyses from ${oldFormatKey} to ${newFormatKey}`);
        }
      }
      
      if (deletedAnalysesJson) {
        try {
          const deletedAnalyses = JSON.parse(deletedAnalysesJson);
          if (Array.isArray(deletedAnalyses) && deletedAnalyses.length > 0) {
            // Add deleted analyses as a query parameter
            queryParams = `?deleted_analyses=${encodeURIComponent(deletedAnalysesJson)}`;
            console.log(`Found ${deletedAnalyses.length} deleted analyses to filter out from summary`);
          }
        } catch (e) {
          console.error('Error parsing deleted analyses from localStorage:', e);
        }
      }

      fetch(`/api/summary/${session.sessionId}${queryParams}`)
        .then(response => {
          if (!response.ok) {
            throw new Error("Failed to fetch summary data");
          }
          return response.json();
        })
        .then(data => {
          setSummaryData(data);
          setIsSummaryLoading(false);
        })
        .catch(error => {
          console.error("Error fetching summary:", error);
          setIsSummaryLoading(false);
          toast({
            title: "Error",
            description: "Failed to load analysis summary. Some data may be incomplete.",
            variant: "destructive",
          });
        });
    }
  }, [session, toast]);

  // Form setup
  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: "",
      first_name: "",
      last_name: "",
      notification_preferences: true,
      subscribedToNewsletter: false,
      zip_code: "",
    },
  });

  const handleBackToAnalysis = () => {
    if (session) {
      updateSessionStep("analysis");
      setLocation("/analysis");
    }
  };

  const onSubmit = async (data: FormData) => {
    if (!session) {
      toast({
        title: "Error",
        description: "Session not found. Please try again.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);

    try {
      // Show a pending toast
      toast({
        title: "Sending report...",
        description: "We're preparing and sending your safety report.",
      });
      
      // Get deleted analyses from localStorage to filter them out
      // Check both old and new format keys
      const oldFormatKey = `deleted_analyses_${session.sessionId}`;
      const newFormatKey = `deletedAnalyses_${session.sessionId}`;
      let requestUrl = '/api/email-report';
      
      // First try the new format key
      let deletedAnalysesJson = localStorage.getItem(newFormatKey);
      
      // If not found, try the old format
      if (!deletedAnalysesJson) {
        deletedAnalysesJson = localStorage.getItem(oldFormatKey);
        
        // If found in old format, migrate it to new format
        if (deletedAnalysesJson) {
          localStorage.setItem(newFormatKey, deletedAnalysesJson);
          console.log(`Migrated deleted analyses from ${oldFormatKey} to ${newFormatKey}`);
        }
      }
      
      if (deletedAnalysesJson) {
        try {
          const deletedAnalyses = JSON.parse(deletedAnalysesJson);
          if (Array.isArray(deletedAnalyses) && deletedAnalyses.length > 0) {
            // Add deleted analyses as a query parameter
            requestUrl = `/api/email-report?deleted_analyses=${encodeURIComponent(deletedAnalysesJson)}`;
            console.log(`Including ${deletedAnalyses.length} deleted analyses in email report request`);
          }
        } catch (e) {
          console.error('Error parsing deleted analyses from localStorage:', e);
        }
      }
      
      const response = await apiRequest("POST", requestUrl, {
        ...data,
        sessionId: session.sessionId
      });
      
      // Show success toast
      toast({
        title: "Success!",
        description: "Your safety report has been processed and will be emailed to you shortly.",
        variant: "default",
      });
      
      // Update session step and navigate to success page
      updateSessionStep("success");
      setLocation("/success");
    } catch (error: any) {
      console.error("Error sending email report:", error);
      
      // Determine the specific error message if possible
      let errorMessage = "Failed to send the email report. Please try again later.";
      
      if (error.response && error.response.data && error.response.data.message) {
        errorMessage = error.response.data.message;
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!session) {
    return null; // Will redirect in useEffect
  }

  return (
    <>
      <ProgressBar currentStep="email" />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {isSummaryLoading ? (
          <AnalysisSummary 
            analyzed={{roomCount: 0, photoCount: 0, roomTypes: []}}
            overallRiskLevel={0}
            topHazards={[]}
            topRecommendations={[]}
            childInfo={null}
            gateMeasurements={undefined}
            isLoading={true}
          />
        ) : summaryData && (
          <>
            <AnalysisSummary 
              analyzed={summaryData.analyzed}
              overallRiskLevel={summaryData.overallRiskLevel}
              topHazards={summaryData.topHazards}
              topRecommendations={summaryData.topRecommendations}
              childInfo={summaryData.childInfo}
              gateMeasurements={summaryData.gateMeasurements}
              isLoading={false}
            />
            <div className="flex justify-center mb-6">
              <Button
                variant="outline"
                onClick={() => {
                  if (session) {
                    updateSessionStep("upload");
                    setLocation("/upload");
                  }
                }}
                className="border-blue-300 text-blue-700 hover:bg-blue-50"
              >
                <Plus className="h-4 w-4 mr-2" />
                Upload More Photos
              </Button>
            </div>
          </>
        )}
        
        <Card>
          <CardContent className="px-6 py-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Email Your Complete Safety Report
            </h2>
            <p className="text-gray-600 mb-6">
              Enter your email to receive this complete analysis plus customized product recommendations
              tailored to your child's specific development stage and needs.
            </p>

            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="space-y-6"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="first_name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>First name <span className="text-sm font-normal text-gray-500">(optional)</span></FormLabel>
                        <FormControl>
                          <Input
                            type="text"
                            placeholder="Your first name"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <FormField
                    control={form.control}
                    name="last_name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Last name <span className="text-sm font-normal text-gray-500">(optional)</span></FormLabel>
                        <FormControl>
                          <Input
                            type="text"
                            placeholder="Your last name"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email address <span className="text-sm font-normal text-red-500">*</span></FormLabel>
                      <FormControl>
                        <Input
                          type="email"
                          placeholder="you@example.com"
                          {...field}
                          required
                        />
                      </FormControl>
                      <p className="text-xs text-gray-500 mt-1">Please enter a valid email address (e.g., name@example.com)</p>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                {/* ZIP Code Input with Professional Installation Info */}
                <FormField
                  control={form.control}
                  name="zip_code"
                  render={({ field }) => (
                    <FormItem className="rounded-md border p-4 bg-blue-50">
                      <FormLabel className="font-medium text-blue-800">
                        Interested in professional help for a second opinion or installation help?
                      </FormLabel>
                      <p className="text-sm text-blue-700 mb-3">
                        Add your ZIP code and we'll connect you with a trusted partner
                        <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
                          Coming Soon
                        </span>
                      </p>
                      <FormControl>
                        <Input
                          type="text"
                          placeholder="Enter ZIP code"
                          {...field}
                          maxLength={5}
                          className="bg-white"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                {/* Professional installation now only uses ZIP code without an additional checkbox */}
                
                {/* Growth-based safety updates checkbox */}
                <FormField
                  control={form.control}
                  name="notification_preferences"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <FormLabel>
                          Send me growth-based safety updates
                        </FormLabel>
                        <p className="text-sm text-gray-500">
                          We'll send updated recommendations as your child grows and reaches new developmental milestones
                        </p>
                      </div>
                    </FormItem>
                  )}
                />

                <div className="bg-gray-50 border border-gray-200 rounded-md p-4">
                  <div className="flex">
                    <div className="flex-shrink-0">
                      <svg
                        className="h-5 w-5 text-secondary-500"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 20 20"
                        fill="currentColor"
                      >
                        <path
                          fillRule="evenodd"
                          d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                          clipRule="evenodd"
                        />
                      </svg>
                    </div>
                    <div className="ml-3">
                      <h3 className="text-sm font-medium text-gray-800">
                        Your report will include:
                      </h3>
                      <div className="mt-2 text-sm text-gray-600">
                        <ul className="list-disc pl-5 space-y-1">
                          <li>Detailed analysis of all uploaded photos</li>
                          <li>
                            Room-by-room safety hazard identification
                          </li>
                          <li>Risk level assessment for each hazard</li>
                          <li>Specific product recommendations</li>
                          <li>Printable checklist for implementation</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-between">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleBackToAnalysis}
                    disabled={isSubmitting}
                  >
                    <ArrowLeft className="h-4 w-4 mr-1" />
                    Back to Analysis
                  </Button>
                  <Button type="submit" disabled={isSubmitting}>
                    <Mail className="h-4 w-4 mr-1" />
                    {isSubmitting ? "Sending..." : "Send Report"}
                  </Button>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>
    </>
  );
};

export default EmailReport;
