import React, { useEffect } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { emailSchema } from "@shared/schema";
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
import { ArrowLeft, Mail } from "lucide-react";
import { AppSession } from "@/App";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface EmailReportProps {
  session: AppSession | null;
  updateSessionStep: (step: AppSession["step"]) => void;
}

// Extend the email schema to make it compatible with react-hook-form
const formSchema = emailSchema.extend({
  subscribedToNewsletter: z.boolean().default(false),
});

type FormData = z.infer<typeof formSchema>;

const EmailReport: React.FC<EmailReportProps> = ({
  session,
  updateSessionStep,
}) => {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Redirect if no session
  useEffect(() => {
    if (!session) {
      setLocation("/");
    }
  }, [session, setLocation]);

  // Form setup
  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: "",
      subscribedToNewsletter: false,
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
      await apiRequest("POST", "/api/email-report", {
        ...data,
        sessionId: session.sessionId,
      });

      updateSessionStep("success");
      setLocation("/success");
    } catch (error) {
      console.error("Error sending email report:", error);
      toast({
        title: "Error",
        description:
          "Failed to send the email report. Please try again later.",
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
        <Card>
          <CardContent className="px-6 py-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Get Your Babyproofing Report
            </h2>
            <p className="text-gray-600 mb-6">
              We'll email you a comprehensive safety report with all the analysis
              and recommendations for your home.
            </p>

            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="space-y-6"
              >
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email address</FormLabel>
                      <FormControl>
                        <Input
                          type="email"
                          placeholder="you@example.com"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="subscribedToNewsletter"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <FormLabel className="font-medium text-gray-700">
                          Subscribe to safety tips newsletter
                        </FormLabel>
                        <p className="text-gray-500 text-sm">
                          Get monthly updates on child safety and babyproofing
                          best practices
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
