import React from "react";
import { Link, useLocation } from "wouter";
import { Info, RefreshCw, Home } from "lucide-react";
import { Button } from "./ui/button";

const Header: React.FC = () => {
  const [location, setLocation] = useLocation();
  
  const handleReset = () => {
    // Clear any local storage values we might be using
    localStorage.removeItem("sessionId");
    
    // Redirect to home page
    setLocation("/");
    
    // Reload the page to restart the app
    window.location.reload();
  };
  
  return (
    <header className="bg-white shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center">
            <Link href="/">
              <a className="flex items-center">
                <Info className="h-8 w-8 text-primary" />
                <h1 className="ml-2 text-xl font-bold text-primary">OopsProof</h1>
              </a>
            </Link>
          </div>
          <nav className="flex space-x-4 items-center">
            <Link href="/">
              <a className="flex items-center text-gray-500 hover:text-primary px-3 py-2 rounded-md text-sm font-medium">
                <Home className="w-4 h-4 mr-1" />
                Home
              </a>
            </Link>
            
            <Button 
              variant="outline" 
              size="sm" 
              onClick={handleReset}
              className="flex items-center"
            >
              <RefreshCw className="w-4 h-4 mr-1" />
              Reset App
            </Button>
          </nav>
        </div>
      </div>
    </header>
  );
};

export default Header;
