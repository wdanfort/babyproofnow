import { useState, useEffect } from "react";
import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import NotFound from "@/pages/not-found";
import Home from "@/pages/Home";
import Upload from "@/pages/Upload";
import Analysis from "@/pages/Analysis";
import EmailReport from "@/pages/EmailReport";
import Success from "@/pages/Success";
import Privacy from "@/pages/Privacy";
import Terms from "@/pages/Terms";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

export type AppSession = {
  sessionId: string;
  step: "upload" | "analysis" | "email" | "success";
  childAge?: string;
  developmentStage?: string;
  homeType?: string;
};

function Router() {
  const [session, setSession] = useState<AppSession | null>(null);

  useEffect(() => {
    // Restore session from localStorage if available
    const savedSession = localStorage.getItem("oopsProofSession");
    if (savedSession) {
      try {
        setSession(JSON.parse(savedSession));
      } catch (e) {
        console.error("Failed to parse saved session:", e);
        localStorage.removeItem("oopsProofSession");
      }
    }
  }, []);

  // Save session to localStorage when it changes
  useEffect(() => {
    if (session) {
      localStorage.setItem("oopsProofSession", JSON.stringify(session));
    }
  }, [session]);

  // Create a new session
  const createSession = async () => {
    try {
      console.log("Creating a new session...");
      const response = await fetch("/api/sessions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        console.error("Server returned error:", response.status, response.statusText);
        throw new Error("Failed to create session");
      }

      const data = await response.json();
      console.log("New session created:", data);
      
      const newSession: AppSession = {
        sessionId: data.id, // Changed from data.sessionId to data.id to match server response
        step: "upload",
      };

      console.log("Setting session:", newSession);
      setSession(newSession);
      localStorage.setItem("oopsProofSession", JSON.stringify(newSession));
      return newSession;
    } catch (error) {
      console.error("Error creating session:", error);
      throw error;
    }
  };

  // Update session step
  const updateSessionStep = (step: AppSession["step"]) => {
    if (session) {
      const updatedSession = { ...session, step };
      setSession(updatedSession);
      localStorage.setItem("oopsProofSession", JSON.stringify(updatedSession));
    }
  };

  // Reset session
  const resetSession = () => {
    localStorage.removeItem("oopsProofSession");
    setSession(null);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header resetSession={resetSession} />
      <main className="flex-grow">
        <Switch>
          <Route
            path="/"
            component={() => <Home createSession={createSession} session={session} />}
          />
          <Route
            path="/upload"
            component={() => (
              <Upload
                session={session}
                createSession={createSession}
                updateSessionStep={updateSessionStep}
              />
            )}
          />
          <Route
            path="/analysis"
            component={() => (
              <Analysis
                session={session}
                updateSessionStep={updateSessionStep}
              />
            )}
          />
          <Route
            path="/email"
            component={() => (
              <EmailReport
                session={session}
                updateSessionStep={updateSessionStep}
              />
            )}
          />
          <Route
            path="/success"
            component={() => (
              <Success 
                resetSession={resetSession}
              />
            )}
          />
          <Route
            path="/privacy"
            component={Privacy}
          />
          <Route
            path="/terms"
            component={Terms}
          />
          {/* Fallback to 404 */}
          <Route component={NotFound} />
        </Switch>
      </main>
      <Footer />
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Router />
      <Toaster />
    </QueryClientProvider>
  );
}

export default App;
