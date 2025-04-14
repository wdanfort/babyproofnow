import React, { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { AppSession } from "@/App";
import { ShieldCheck, Camera, Mail, AlertTriangle, Brain, X } from "lucide-react";
import heroImage from "../assets/HeroBabyProofNow.png";
import nurseryImage from "../assets/nursery.png";
import livingroomImage from "../assets/livingroom.png";
import mascotImage from "../assets/faviconBabyproofnow.png";
import newParentsImage from "../assets/new-parents.png";
import grandparentsImage from "../assets/grandparents.png";
import vacationTravelersImage from "../assets/vacation-travelers.png";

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

  // Direct, non-async approach to improve Safari compatibility
  const handleGetStarted = () => {
    // Directly set state without setTimeout for immediate UI feedback
    setDisclaimerOpen(true);
    console.log("Get Started button clicked");
  };

  const confirmStart = async () => {
    try {
      // Close dialog first
      setDisclaimerOpen(false);
      
      console.log("Creating new session...");
      // Wait for the session to be created
      const newSession = await createSession();
      console.log("Session created successfully:", newSession.sessionId);
      
      // Use a small delay before navigation to ensure dialog closing completes first
      setTimeout(() => {
        setLocation("/upload");
      }, 50);
    } catch (error) {
      console.error("Failed to create session:", error);
    }
  };

  const scrollToLearnMore = () => {
    const howItWorksSection = document.getElementById("how-it-works");
    if (howItWorksSection) {
      howItWorksSection.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="bg-gray-50">
      {/* Custom Disclaimer Modal - more compatible with Safari */}
      {disclaimerOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="relative bg-white rounded-lg max-w-md w-full max-h-[90vh] overflow-hidden">
            <button 
              onClick={() => setDisclaimerOpen(false)}
              className="absolute right-4 top-4 text-gray-500 hover:text-gray-700"
              aria-label="Close modal"
            >
              <X size={20} />
            </button>
            
            <div className="p-6">
              <div className="flex flex-col items-center">
                <img
                  src={mascotImage}
                  alt="BabyProofNow mascot"
                  className="h-16 w-16 mb-2"
                />
                <h2 className="text-xl font-semibold text-center text-warmBrown">
                  Disclaimer
                </h2>
              </div>

              <div className="disclaimer-content max-h-60 overflow-y-auto pr-2 my-4">
                <p className="mb-4 text-gray-700">
                  By using the services of Babyproofnow LLC, you acknowledge and agree that this tool is
                  intended to provide general guidance and suggestions to support
                  your babyproofing efforts. BabyProofNow does not guarantee
                  complete safety or prevent all potential accidents or injuries.
                </p>
                <p className="mb-4 text-gray-700">
                  We strongly recommend using BabyProofNow in conjunction with other
                  trusted resources, such as the U.S. Consumer Product Safety
                  Commission's guide to childproofing your home, as well as
                  consulting with certified child safety experts where appropriate.
                </p>
                <p className="mb-4 text-sm text-gray-600 italic border-t border-gray-200 pt-4">
                  To support this service, Babyproofnow LLC may occasionally
                  recommend products through affiliate links in addition to standard
                  recommendations. We stand by the quality of these recommendations,
                  but as an Amazon Associate, I earn from qualifying purchases.
                </p>
              </div>
            </div>

            <div className="flex justify-center bg-gradient-to-b from-white/80 to-white">
              <button
                onClick={confirmStart}
                className="w-full py-4 bg-warmOrange hover:bg-warmOrange/90 text-white font-medium rounded-b-lg"
              >
                I Understand & Accept
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hero Section */}
      <div className="hero-section relative overflow-hidden">
        <div className="max-w-7xl mx-auto">
          <div className="relative z-10 pb-8 sm:pb-16 md:pb-20 lg:max-w-2xl lg:w-full lg:pb-28 xl:pb-32 bg-gradient-to-r from-warmBeige to-transparent">
            <main className="mt-10 mx-auto max-w-7xl px-4 sm:mt-12 sm:px-6 md:mt-16 lg:mt-20 lg:px-8 xl:mt-28">
              <div className="sm:text-center lg:text-left">
                <h1 className="text-4xl tracking-tight font-extrabold text-warmBrown sm:text-5xl md:text-6xl">
                  <span className="block"> Babyproof your home </span>{" "}
                  <span className="block text-warmOrange">
                    —without the stress.
                  </span>
                </h1>
                <h2 className="mt-3 text-lg font-medium text-warmOrange sm:mt-4 sm:text-xl max-w-xl sm:mx-auto md:mt-4 lg:mx-0">
                  Get peace of mind in under 15 minutes.
                  No appointments. No guesswork. Scan again anytime as your baby grows.
                </h2>

                <div className="mt-3 flex items-center text-xs text-gray-600 sm:text-sm sm:mt-4 max-w-xl sm:mx-auto lg:mx-0">
                  <ShieldCheck className="h-4 w-4 text-warmOrange mr-1 flex-shrink-0" />
                  <span>
                    <strong>Your photos are never saved or shared</strong>
                  </span>
                </div>
                <div className="mt-5 sm:mt-8 sm:flex sm:justify-center lg:justify-start">
                  <div className="rounded-md shadow">
                    <Button
                      className="w-full px-8 py-6 text-base bg-babyYellow text-warmBrown hover:bg-babyYellow/90 font-medium shadow-lg shadow-warmOrange/20 border border-warmOrange/10 transition-all duration-300 hover:scale-105"
                      onClick={handleGetStarted}
                    >
                      Get Started Now — It’s Free!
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
              Our system helps you identify and address
              safety hazards in your home.
            </p>
            <p className="mt-2 max-w-2xl text-base text-warmBrown font-medium lg:mx-auto">
              Built on trusted guidelines. Reviewed by parents. Powered by AI.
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
                    Take photos of each room in your home. We'll analyze them
                    instantly—no storage, ever.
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
                        2. Analysis
                      </h3>
                    </div>
                  </div>
                  <p className="mt-4 text-gray-600">
                    We flag dangers and hazards relevant to your child's development stage based on trusted safety standards.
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
                      Get a comprehensive safety analysis with risk ratings,
                      room-by-room tips, and curated product recommendations.
                    </p>
                    <p className="mt-1 text-xs text-gray-500 italic">
                      Delivered to your inbox in minutes—always free.
                    </p>
                  </div>
                  <div className="mt-6 lg:mt-0 lg:ml-6 lg:flex-1">
                    <div className="bg-gradient-to-br from-warmOrange/10 to-babyYellow/20 p-4 rounded-lg">
                      <ul className="space-y-3">
                        <li className="flex items-start">
                          <span className="flex-shrink-0 h-5 w-5 text-warmOrange font-bold">
                            ✓
                          </span>
                          <div className="ml-2">
                            <span className="font-medium text-warmBrown">
                              Detailed risk assessment
                            </span>
                            <p className="text-xs text-gray-600 mt-0.5">
                              Prioritized hazards with risk level ratings
                            </p>
                          </div>
                        </li>
                        <li className="flex items-start">
                          <span className="flex-shrink-0 h-5 w-5 text-warmOrange font-bold">
                            ✓
                          </span>
                          <div className="ml-2">
                            <span className="font-medium text-warmBrown">
                              Room-by-room safety plan
                            </span>
                            <p className="text-xs text-gray-600 mt-0.5">
                              Organized by location for easy implementation
                            </p>
                          </div>
                        </li>
                        <li className="flex items-start">
                          <span className="flex-shrink-0 h-5 w-5 text-warmOrange font-bold">
                            ✓
                          </span>
                          <div className="ml-2">
                            <span className="font-medium text-warmBrown">
                              Recommended safety products
                            </span>
                            <p className="text-xs text-gray-600 mt-0.5">
                              Curated for your child's specific needs
                            </p>
                          </div>
                        </li>
                        <li className="flex items-start">
                          <span className="flex-shrink-0 h-5 w-5 text-warmOrange font-bold">
                            ✓
                          </span>
                          <div className="ml-2">
                            <span className="font-medium text-warmBrown">
                              Growth-stage follow-ups
                            </span>
                            <p className="text-xs text-gray-600 mt-0.5">
                              Updates as your baby's mobility changes
                            </p>
                          </div>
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
                <h4 className="font-bold text-warmBrown text-lg mb-2">
                  How our technology works
                </h4>
                <p className="text-gray-600">
                  BabyProofNow relies on a multimodal large language model to
                  analyze your home environment and identify potential safety
                  hazards. This AI model recognizes common household dangers and
                  provides recommendations based on established child safety
                  guidelines. While this technology is sophisticated, it's
                  designed to supplement, not replace, your own careful
                  assessment and professional advice.
                </p>
              </div>
            </div>
          </div>

          {/* Who It's For Section */}
          <div className="mt-16">
            <div className="lg:text-center mb-8">
              <h2 className="text-base text-warmOrange font-semibold tracking-wide uppercase">
                Who It's For
              </h2>
              <p className="mt-2 text-2xl leading-8 font-bold tracking-tight text-warmBrown sm:text-3xl">
                Safety for every family situation
              </p>
              <p className="mt-4 max-w-2xl text-lg text-gray-600 lg:mx-auto">
                Discover how BabyProofNow helps protect little ones.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
              {/* New or Expecting Parents */}
              <div className="card bg-warmBeige/10 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                <div className="h-48 overflow-hidden">
                  <img
                    src={newParentsImage}
                    alt="New parent watching baby crawl near hazards"
                    className="w-full h-full object-cover transition-transform hover:scale-105 duration-500"
                  />
                </div>
                <div className="p-6">
                  <h3 className="text-xl font-bold text-warmBrown mb-2">
                    New or Expecting Parents
                  </h3>
                  <p className="text-gray-600">
                    From nursery setup to first steps, we help new parents spot
                    hidden hazards in their home as their baby grows. Upload
                    photos of your space and get a personalized safety
                    report—fast.
                  </p>
                </div>
              </div>

              {/* Grandparents & Caregivers */}
              <div className="card bg-warmBeige/10 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                <div className="h-48 overflow-hidden">
                  <img
                    src={vacationTravelersImage}
                    alt="Grandparents with visiting grandchild and safety hazards"
                    className="w-full h-full object-cover transition-transform hover:scale-105 duration-500"
                  />
                </div>
                <div className="p-6">
                  <h3 className="text-xl font-bold text-warmBrown mb-2">
                    Grandparents & Caregivers
                  </h3>
                  <p className="text-gray-600">
                    Watching your grandchild or someone else's kids for the
                    weekend? We'll help you make your home safer for little
                    visitors—even if it's been years since a baby's been around.
                  </p>
                </div>
              </div>

              {/* Vacation Travelers */}
              <div className="card bg-warmBeige/10 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                <div className="h-48 overflow-hidden">
                  <img
                    src={grandparentsImage}
                    alt="Parents checking rental property for baby safety hazards"
                    className="w-full h-full object-cover transition-transform hover:scale-105 duration-500"
                  />
                </div>
                <div className="p-6">
                  <h3 className="text-xl font-bold text-warmBrown mb-2">
                    Vacation Travelers
                  </h3>
                  <p className="text-gray-600">
                    Headed to a short-term rental like Airbnb or Vrbo? Just
                    upload photos or listing screenshots, and we'll flag the
                    potential risks before you even finish booking.
                  </p>
                </div>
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
                We're here to make infant safety accessible.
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
                    <h3 className="text-lg font-bold text-warmBrown">
                      Get in Touch
                    </h3>
                  </div>
                  <p className="text-gray-600 mb-4">
                    Have questions about our service? Want to provide feedback
                    or suggestions? Our team is ready to assist you.
                  </p>
                  <div className="flex items-center mb-3">
                    <Mail className="h-5 w-5 text-warmOrange mr-2" />
                    <a
                      href="mailto:info@babyproofnow.com"
                      className="text-warmOrange hover:text-warmOrange/80 font-medium"
                    >
                      info@babyproofnow.com
                    </a>
                  </div>
                </div>

                <div className="flex-shrink-0">
                  <a
                    href="mailto:info@babyproofnow.com"
                    className="inline-flex items-center justify-center px-5 py-3 bg-warmOrange text-white hover:bg-warmOrange/90 font-medium rounded-md shadow-md transition-all duration-200 hover:shadow-lg"
                  >
                    <Mail className="h-5 w-5 mr-2" />
                    Contact Us
                  </a>
                </div>
              </div>

              <div className="mt-6 pt-6 border-t border-warmBeige/50">
                <p className="text-sm text-gray-500 italic">
                  We value your feedback and are committed to continually
                  improving our service. Your suggestions help us enhance the
                  safety recommendations for all families.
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
                It's fast, free, and gives you{" "}
                <span className="font-bold text-babyYellow">peace of mind</span>{" "}
                as a parent.
              </p>
            </div>
          </div>
          <div className="mt-8 flex lg:mt-0 lg:flex-shrink-0">
            <div className="inline-flex rounded-md shadow">
              <Button
                className="w-full px-8 py-4 text-lg bg-babyYellow text-warmBrown hover:bg-babyYellow/90 font-bold shadow-lg shadow-warmOrange/20 border border-white/20 transition-all duration-300 hover:scale-105"
                onClick={handleGetStarted}
              >
                Get Started Now
              </Button>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto pb-6 px-4 sm:px-6">
          <div className="flex justify-center items-center mb-4">
            <ShieldCheck className="h-5 w-5 text-babyYellow mr-2" />
            <p className="text-sm text-white font-medium">
              We worry about hazards so you don't have to.
            </p>
          </div>
          <p className="text-xs text-white/70 text-center italic">
            To support this service, Babyproofnow LLC may occasionally recommend
            products through affiliate links. As an Amazon Associate, we earn
            from qualifying purchases.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Home;
