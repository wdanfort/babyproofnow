import React, { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { AppSession } from "@/App";
import { ShieldCheck, Camera, Mail, AlertTriangle, Brain, Info } from "lucide-react";
import { 
  Dialog,
  DialogContent, 
  DialogDescription, 
  DialogHeader, 
  DialogTitle 
} from "@/components/ui/dialog";

interface HomeProps {
  createSession: () => Promise<AppSession>;
  session: AppSession | null;
}

const Home: React.FC<HomeProps> = ({ createSession, session }) => {
  const [, setLocation] = useLocation();
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);

  useEffect(() => {
    // If there's an active session, redirect to the appropriate step
    if (session) {
      switch (session.step) {
        case "upload":
          setLocation("/upload");
          break;
        case "analysis":
          setLocation("/analysis");
          break;
        case "email":
          setLocation("/email");
          break;
        case "success":
          setLocation("/success");
          break;
      }
    }
  }, [session, setLocation]);

  const handleGetStarted = async () => {
    try {
      setDisclaimerOpen(true);
    } catch (error) {
      console.error("Failed to create session:", error);
    }
  };

  const confirmStart = async () => {
    try {
      setDisclaimerOpen(false);
      await createSession();
      setLocation("/upload");
    } catch (error) {
      console.error("Failed to create session:", error);
    }
  };

  const scrollToLearnMore = () => {
    const howItWorksSection = document.getElementById('how-it-works');
    if (howItWorksSection) {
      howItWorksSection.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="bg-gray-50">
      {/* Disclaimer Dialog */}
      <Dialog open={disclaimerOpen} onOpenChange={setDisclaimerOpen}>
        <DialogContent className="max-w-md mx-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold text-center">Disclaimer</DialogTitle>
            <DialogDescription className="text-base text-gray-700 mt-2">
              <p className="mb-4">
                By using BabyProofNow, you acknowledge and agree that this tool is intended to provide general guidance and suggestions to support your babyproofing efforts. BabyProofNow does not guarantee complete safety or prevent all potential accidents or injuries. You agree not to hold BabyProofNow or its creators liable for any harm, damage, or injury that may result from the use or misuse of this service.
              </p>
              <p className="mb-4">
                We strongly recommend using BabyProofNow in conjunction with other trusted resources, such as the U.S. Consumer Product Safety Commission's guide to childproofing your home, as well as consulting with certified child safety experts where appropriate.
              </p>
              <p className="mb-4 text-sm text-gray-600 italic border-t border-gray-200 pt-4">
                To support this service, Babyproofnow.com may occasionally recommend products through affiliate links in addition to standard recommendations. We stand by the quality of these recommendations, but as an Amazon Associate, I earn from qualifying purchases. BabyProofNow may receive a small commission for product recommendations.
              </p>
              <div className="mt-6 flex justify-center">
                <Button onClick={confirmStart} className="w-full">
                  I Understand & Accept
                </Button>
              </div>
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>

      {/* Hero Section */}
      <div className="relative bg-white overflow-hidden">
        <div className="max-w-7xl mx-auto">
          <div className="relative z-10 pb-8 bg-white sm:pb-16 md:pb-20 lg:max-w-2xl lg:w-full lg:pb-28 xl:pb-32">
            <main className="mt-10 mx-auto max-w-7xl px-4 sm:mt-12 sm:px-6 md:mt-16 lg:mt-20 lg:px-8 xl:mt-28">
              <div className="sm:text-center lg:text-left">
                <h1 className="text-4xl tracking-tight font-extrabold text-gray-900 sm:text-5xl md:text-6xl">
                  <span className="block xl:inline">AI-Powered</span>{" "}
                  <span className="block text-primary xl:inline">
                    Babyproofing Assistant
                  </span>
                </h1>
                <p className="mt-3 text-base text-gray-500 sm:mt-5 sm:text-lg sm:max-w-xl sm:mx-auto md:mt-5 md:text-xl lg:mx-0">
                  Save hundreds of dollars on babyproofing consultants with our guided home assessment to identify hazards and prevent injuries. BabyProofNow is fast, free, and always on your schedule.
                </p>
                <div className="mt-5 sm:mt-8 sm:flex sm:justify-center lg:justify-start">
                  <div className="rounded-md shadow">
                    <Button
                      size="lg"
                      className="w-full px-8 py-6 text-base"
                      onClick={handleGetStarted}
                    >
                      Get Started
                    </Button>
                  </div>
                  <div className="mt-3 sm:mt-0 sm:ml-3">
                    <Button
                      variant="outline"
                      size="lg"
                      className="w-full px-8 py-6 text-base"
                      onClick={scrollToLearnMore}
                    >
                      Learn More
                    </Button>
                  </div>
                </div>
              </div>
            </main>
          </div>
        </div>
        <div className="lg:absolute lg:inset-y-0 lg:right-0 lg:w-1/2">
          <div className="h-56 w-full object-cover sm:h-72 md:h-96 lg:w-full lg:h-full bg-gradient-to-r from-primary/10 to-primary/30 flex items-center justify-center">
            <div className="text-center px-4">
              <ShieldCheck className="h-24 w-24 text-primary mx-auto" />
              <p className="mt-4 text-xl font-medium text-gray-900">
                Keep your little ones safe
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* How It Works Section */}
      <div id="how-it-works" className="py-12 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="lg:text-center">
            <h2 className="text-base text-primary font-semibold tracking-wide uppercase">
              How It Works
            </h2>
            <p className="mt-2 text-3xl leading-8 font-extrabold tracking-tight text-gray-900 sm:text-4xl">
              Babyproofing made simple
            </p>
            <p className="mt-4 max-w-2xl text-xl text-gray-500 lg:mx-auto">
              Our AI-powered system helps you identify and address potential
              safety hazards in your home.
            </p>
          </div>

          <div className="mt-10">
            <div className="space-y-10 md:space-y-0 md:grid md:grid-cols-3 md:gap-x-8 md:gap-y-10">
              <div className="flex flex-col items-center md:items-start">
                <div className="flex items-center justify-center h-12 w-12 rounded-md bg-primary text-white">
                  <Camera className="h-6 w-6" />
                </div>
                <div className="mt-5 text-center md:text-left">
                  <h3 className="text-lg leading-6 font-medium text-gray-900">
                    1. Upload Photos
                  </h3>
                  <p className="mt-2 text-base text-gray-500">
                    Take photos of each room in your home and upload them to our
                    secure platform. Your images stay private and are only used for analysis.
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-center md:items-start">
                <div className="flex items-center justify-center h-12 w-12 rounded-md bg-primary text-white">
                  <Brain className="h-6 w-6" />
                </div>
                <div className="mt-5 text-center md:text-left">
                  <h3 className="text-lg leading-6 font-medium text-gray-900">
                    2. AI Analysis
                  </h3>
                  <p className="mt-2 text-base text-gray-500">
                    Our trained large language model (LLM) analyzes each image to identify 
                    potential hazards based on room type and child development stage.
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-center md:items-start">
                <div className="flex items-center justify-center h-12 w-12 rounded-md bg-primary text-white">
                  <Mail className="h-6 w-6" />
                </div>
                <div className="mt-5 text-center md:text-left">
                  <h3 className="text-lg leading-6 font-medium text-gray-900">
                    3. Personalized Report
                  </h3>
                  <p className="mt-2 text-base text-gray-500">
                    Receive a comprehensive email report with personalized
                    recommendations tailored to your child's age and development.
                  </p>
                </div>
              </div>
            </div>
          </div>
          
          <div className="mt-12 bg-gray-50 p-6 rounded-lg shadow-sm border border-gray-100">
            <div className="flex items-start">
              <Info className="h-6 w-6 text-primary mt-1 mr-2 flex-shrink-0" />
              <p className="text-sm text-gray-600">
                <span className="font-medium">How our technology works: </span> 
                BabyProofNow relies on advanced image recognition powered by a trained large language model (LLM) to 
                analyze your home environment and identify potential safety hazards. The AI has been trained to 
                recognize common household dangers and provides recommendations based on established 
                child safety guidelines. While our technology is sophisticated, it's designed to supplement, 
                not replace, your own careful assessment and professional advice.
              </p>
            </div>
          </div>
          
          {/* Contact Us Section */}
          <div className="mt-16">
            <div className="lg:text-center mb-8">
              <h2 className="text-base text-primary font-semibold tracking-wide uppercase">
                Contact Us
              </h2>
              <p className="mt-2 text-2xl leading-8 font-bold tracking-tight text-gray-900 sm:text-3xl">
                Have Questions or Feedback?
              </p>
              <p className="mt-4 max-w-2xl text-lg text-gray-500 lg:mx-auto">
                We're here to help you create a safer environment for your little one.
              </p>
            </div>
            
            <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100 max-w-3xl mx-auto">
              <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex-1">
                  <h3 className="text-lg font-medium text-gray-900 mb-2">Get in Touch</h3>
                  <p className="text-sm text-gray-600 mb-4">
                    Have questions about our service? Want to provide feedback or suggestions?
                    Our team is ready to assist you.
                  </p>
                  <div className="flex items-center mb-3">
                    <Mail className="h-5 w-5 text-primary mr-2" />
                    <a href="mailto:info@babyproofnow.com" className="text-primary hover:text-primary/80 font-medium">
                      info@babyproofnow.com
                    </a>
                  </div>
                </div>
                
                <div className="flex-shrink-0">
                  <a 
                    href="mailto:info@babyproofnow.com" 
                    className="inline-flex items-center justify-center px-5 py-3 border border-transparent text-base font-medium rounded-md text-white bg-primary hover:bg-primary/90"
                  >
                    <Mail className="h-5 w-5 mr-2" />
                    Contact Us
                  </a>
                </div>
              </div>
              
              <div className="mt-6 pt-6 border-t border-gray-200">
                <p className="text-sm text-gray-500 italic">
                  We value your feedback and are committed to continually improving our service.
                  Your suggestions help us enhance the safety recommendations for all families.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* CTA Section */}
      <div className="bg-primary">
        <div className="max-w-7xl mx-auto py-12 px-4 sm:px-6 lg:py-16 lg:px-8 lg:flex lg:items-center lg:justify-between">
          <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            <span className="block">Ready to babyproof your home?</span>
            <span className="block text-indigo-100">
              Start analyzing your space today.
            </span>
          </h2>
          <div className="mt-8 flex lg:mt-0 lg:flex-shrink-0">
            <div className="inline-flex rounded-md shadow">
              <Button
                size="lg"
                className="w-full bg-white text-primary hover:bg-gray-50"
                onClick={handleGetStarted}
              >
                Get Started
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Home;
