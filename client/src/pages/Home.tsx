import React, { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { AppSession } from "@/App";
import { ShieldCheck, Camera, Mail, AlertTriangle, Brain } from "lucide-react";
import heroImage from "../assets/HeroBabyProofNow.png";
import nurseryImage from "../assets/nursery.png";
import livingroomImage from "../assets/livingroom.png";
import mascotImage from "../assets/faviconBabyproofnow.png";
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
        <DialogContent className="max-w-md mx-auto p-6 pb-0 overflow-hidden">
          <DialogHeader className="flex flex-col items-center">
            <img 
              src={mascotImage} 
              alt="BabyProofNow mascot" 
              className="h-16 w-16 mb-2" 
            />
            <DialogTitle className="text-xl font-semibold text-center text-warmBrown">Disclaimer</DialogTitle>
          </DialogHeader>
          
          <div className="disclaimer-content max-h-60 overflow-y-auto pr-2 my-2">
            <p className="mb-4 text-gray-700">
              By using BabyProofNow, you acknowledge and agree that this tool is intended to provide general guidance and suggestions to support your babyproofing efforts. BabyProofNow does not guarantee complete safety or prevent all potential accidents or injuries.
            </p>
            <p className="mb-4 text-gray-700">
              We strongly recommend using BabyProofNow in conjunction with other trusted resources, such as the U.S. Consumer Product Safety Commission's guide to childproofing your home, as well as consulting with certified child safety experts where appropriate.
            </p>
            <p className="mb-4 text-sm text-gray-600 italic border-t border-gray-200 pt-4">
              To support this service, Babyproofnow.com may occasionally recommend products through affiliate links in addition to standard recommendations. We stand by the quality of these recommendations, but as an Amazon Associate, I earn from qualifying purchases.
            </p>
          </div>
          
          <div className="flex justify-center sticky bottom-0 mt-0 -mb-6 -mx-6 px-0 pt-0 pb-0 bg-gradient-to-b from-white/80 to-white">
            <Button 
              onClick={confirmStart} 
              className="w-full rounded-none rounded-b-lg shadow-none bg-warmOrange hover:bg-warmOrange/90 text-white font-medium py-4"
            >
              I Understand & Accept
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Hero Section */}
      <div className="hero-section relative overflow-hidden">
        <div className="max-w-7xl mx-auto">
          <div className="relative z-10 pb-8 sm:pb-16 md:pb-20 lg:max-w-2xl lg:w-full lg:pb-28 xl:pb-32 bg-gradient-to-r from-warmBeige to-transparent">
            <main className="mt-10 mx-auto max-w-7xl px-4 sm:mt-12 sm:px-6 md:mt-16 lg:mt-20 lg:px-8 xl:mt-28">
              <div className="sm:text-center lg:text-left">
                <h1 className="text-4xl tracking-tight font-extrabold text-warmBrown sm:text-5xl md:text-6xl">
                  <span className="block">Introducing the world's first</span>{" "}
                  <span className="block text-warmOrange">
                    AI-powered baby consultant
                  </span>
                </h1>
                <p className="mt-3 text-base text-gray-700 sm:mt-5 sm:text-lg sm:max-w-xl sm:mx-auto md:mt-5 md:text-xl lg:mx-0">
                  Save hundreds of dollars on babyproofing consultants with our guided home assessment to identify hazards and prevent injuries. BabyProofNow is fast, free, and always on your schedule.
                </p>
                <div className="mt-5 sm:mt-8 sm:flex sm:justify-center lg:justify-start">
                  <div className="rounded-md shadow">
                    <Button
                      className="btn-primary w-full px-8 py-6 text-base"
                      onClick={handleGetStarted}
                    >
                      Get Started
                    </Button>
                  </div>
                  <div className="mt-3 sm:mt-0 sm:ml-3">
                    <Button
                      variant="outline"
                      className="w-full px-8 py-6 text-base bg-white hover:bg-gray-50 border-warmOrange text-warmOrange"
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
          <img 
            src={heroImage} 
            alt="Parent using BabyProofNow to identify hazards while baby is crawling"
            className="h-56 w-full object-cover sm:h-72 md:h-96 lg:w-full lg:h-full"
          />
        </div>
      </div>

      {/* How It Works Section */}
      <div id="how-it-works" className="py-12 bg-warmBeige/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="lg:text-center">
            <h2 className="text-base text-warmOrange font-semibold tracking-wide uppercase">
              How It Works
            </h2>
            <p className="mt-2 text-3xl leading-8 font-extrabold tracking-tight text-warmBrown sm:text-4xl">
              Babyproofing made simple
            </p>
            <p className="mt-4 max-w-2xl text-xl text-gray-600 lg:mx-auto">
              Our AI-powered system helps you identify and address potential
              safety hazards in your home.
            </p>
          </div>

          <div className="mt-10">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
              <div className="card bg-white overflow-hidden">
                <div className="p-6">
                  <div className="flex items-center">
                    <div className="flex-shrink-0 h-12 w-12 rounded-full bg-warmOrange flex items-center justify-center">
                      <Camera className="h-6 w-6 text-white" />
                    </div>
                    <div className="ml-4">
                      <h3 className="text-xl font-bold text-warmBrown">
                        1. Upload Photos
                      </h3>
                    </div>
                  </div>
                  <p className="mt-4 text-gray-600">
                    Take photos of each room in your home and upload them to our
                    secure platform. Your images stay private and are only used for analysis.
                  </p>
                  <div className="mt-6 rounded-lg overflow-hidden">
                    <img 
                      src={nurseryImage} 
                      alt="Parent taking photos of nursery with smartphone"
                      className="w-full h-48 object-cover transition-transform hover:scale-105 duration-500"
                    />
                  </div>
                </div>
              </div>
              
              <div className="card bg-white overflow-hidden">
                <div className="p-6">
                  <div className="flex items-center">
                    <div className="flex-shrink-0 h-12 w-12 rounded-full bg-warmOrange flex items-center justify-center">
                      <Brain className="h-6 w-6 text-white" />
                    </div>
                    <div className="ml-4">
                      <h3 className="text-xl font-bold text-warmBrown">
                        2. AI Analysis
                      </h3>
                    </div>
                  </div>
                  <p className="mt-4 text-gray-600">
                    Our trained large language model (LLM) analyzes each image to identify 
                    potential hazards based on your child's age and development stage.
                  </p>
                  <div className="mt-6 rounded-lg overflow-hidden">
                    <img 
                      src={livingroomImage} 
                      alt="AI identifying hazards in a living room with babies"
                      className="w-full h-48 object-cover transition-transform hover:scale-105 duration-500"
                    />
                  </div>
                </div>
              </div>
              
              <div className="card bg-white overflow-hidden lg:col-span-2">
                <div className="p-6 lg:flex lg:items-center">
                  <div className="lg:flex-1">
                    <div className="flex items-center">
                      <div className="flex-shrink-0 h-12 w-12 rounded-full bg-warmOrange flex items-center justify-center">
                        <Mail className="h-6 w-6 text-white" />
                      </div>
                      <div className="ml-4">
                        <h3 className="text-xl font-bold text-warmBrown">
                          3. Personalized Report
                        </h3>
                      </div>
                    </div>
                    <p className="mt-4 text-gray-600">
                      Receive a comprehensive email report with personalized
                      recommendations tailored to your child's needs. Get product suggestions, safety 
                      tips, and a complete room-by-room analysis of potential hazards in your home.
                    </p>
                  </div>
                  <div className="mt-6 lg:mt-0 lg:ml-6 lg:flex-1">
                    <div className="bg-gradient-to-br from-warmOrange/10 to-babyYellow/20 p-4 rounded-lg">
                      <ul className="space-y-2">
                        <li className="flex items-start">
                          <span className="flex-shrink-0 h-5 w-5 text-warmOrange">✓</span>
                          <span className="ml-2 text-gray-700">Detailed risk assessment</span>
                        </li>
                        <li className="flex items-start">
                          <span className="flex-shrink-0 h-5 w-5 text-warmOrange">✓</span>
                          <span className="ml-2 text-gray-700">Room-by-room safety recommendations</span>
                        </li>
                        <li className="flex items-start">
                          <span className="flex-shrink-0 h-5 w-5 text-warmOrange">✓</span>
                          <span className="ml-2 text-gray-700">Age-appropriate safety products</span>
                        </li>
                        <li className="flex items-start">
                          <span className="flex-shrink-0 h-5 w-5 text-warmOrange">✓</span>
                          <span className="ml-2 text-gray-700">Follow-up guidance as your child grows</span>
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          
          <div className="mt-12 card bg-white p-6">
            <div className="flex items-start">
              <img 
                src={mascotImage} 
                alt="BabyProofNow mascot" 
                className="h-8 w-8 mt-1 mr-2 flex-shrink-0" 
              />
              <div>
                <h4 className="font-bold text-warmBrown text-lg mb-2">How our technology works</h4>
                <p className="text-gray-600">
                  BabyProofNow relies on advanced image recognition powered by OpenAI's multimodal large language model to 
                  analyze your home environment and identify potential safety hazards. The AI has been trained to 
                  recognize common household dangers and provides recommendations based on established 
                  child safety guidelines. While our technology is sophisticated, it's designed to supplement, 
                  not replace, your own careful assessment and professional advice.
                </p>
              </div>
            </div>
          </div>
          
          {/* Contact Us Section */}
          <div className="mt-16">
            <div className="lg:text-center mb-8">
              <h2 className="text-base text-warmOrange font-semibold tracking-wide uppercase">
                Contact Us
              </h2>
              <p className="mt-2 text-2xl leading-8 font-bold tracking-tight text-warmBrown sm:text-3xl">
                Have Questions or Feedback?
              </p>
              <p className="mt-4 max-w-2xl text-lg text-gray-600 lg:mx-auto">
                We're here to help you create a safer environment for your little one.
              </p>
            </div>
            
            <div className="card bg-white p-6 max-w-3xl mx-auto">
              <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex-1">
                  <div className="flex items-center mb-2">
                    <img 
                      src={mascotImage} 
                      alt="BabyProofNow mascot" 
                      className="h-8 w-8 mr-3" 
                    />
                    <h3 className="text-lg font-bold text-warmBrown">Get in Touch</h3>
                  </div>
                  <p className="text-gray-600 mb-4">
                    Have questions about our service? Want to provide feedback or suggestions?
                    Our team is ready to assist you.
                  </p>
                  <div className="flex items-center mb-3">
                    <Mail className="h-5 w-5 text-warmOrange mr-2" />
                    <a href="mailto:info@babyproofnow.com" className="text-warmOrange hover:text-warmOrange/80 font-medium">
                      info@babyproofnow.com
                    </a>
                  </div>
                </div>
                
                <div className="flex-shrink-0">
                  <a 
                    href="mailto:info@babyproofnow.com" 
                    className="btn-primary inline-flex items-center justify-center px-5 py-3"
                  >
                    <Mail className="h-5 w-5 mr-2" />
                    Contact Us
                  </a>
                </div>
              </div>
              
              <div className="mt-6 pt-6 border-t border-warmBeige/50">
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
      <div className="bg-gradient-to-br from-warmOrange to-warmOrange/80 mt-10">
        <div className="max-w-7xl mx-auto py-16 px-4 sm:px-6 lg:py-20 lg:px-8 lg:flex lg:items-center lg:justify-between">
          <div className="flex items-start">
            <div className="hidden md:block mr-6">
              <img 
                src={mascotImage} 
                alt="BabyProofNow mascot" 
                className="h-24 w-24 drop-shadow-md" 
              />
            </div>
            <div>
              <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                <span className="block">Ready to babyproof your home?</span>
                <span className="block text-babyYellow">
                  Start analyzing your space today.
                </span>
              </h2>
              <p className="mt-4 text-lg text-white/90">
                It's fast, free, and gives you peace of mind as a parent.
              </p>
            </div>
          </div>
          <div className="mt-8 flex lg:mt-0 lg:flex-shrink-0">
            <div className="inline-flex rounded-md shadow">
              <Button
                className="w-full px-8 py-4 text-lg bg-white text-warmBrown hover:bg-gray-50 font-bold"
                onClick={handleGetStarted}
              >
                Get Started Now
              </Button>
            </div>
          </div>
        </div>
        
        <div className="max-w-7xl mx-auto pb-6 px-4 sm:px-6">
          <p className="text-xs text-white/70 text-center italic">
            To support this service, Babyproofnow.com may occasionally recommend products through affiliate links.
            As an Amazon Associate, I earn from qualifying purchases.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Home;
