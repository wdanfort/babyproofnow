import React from "react";
import { useLocation } from "wouter";
import { Home } from "lucide-react";
import { Button } from "./ui/button";
import logoImage from "../assets/faviconBabyproofnow.png";

interface HeaderProps {
  resetSession?: () => void;
}

const Header: React.FC<HeaderProps> = ({ resetSession }) => {
  const [, setLocation] = useLocation();
  
  const handleHomeClick = () => {
    // If resetSession function is provided, use it to properly reset app state
    if (resetSession) {
      resetSession();
    } else {
      // Fallback to just clearing localStorage if resetSession is not available
      localStorage.removeItem("babyProofNowSession");
    }
    
    // Redirect to home page
    setLocation("/");
  };
  
  return (
    <header className="bg-white shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center">
            <Button 
              variant="ghost" 
              className="flex items-center p-0 hover:bg-transparent" 
              onClick={handleHomeClick}
            >
              <img 
                src={logoImage} 
                alt="BabyProofNow mascot" 
                className="h-10 w-10" 
              />
              <h1 className="ml-2 text-xl font-bold text-softTeal">BabyProofNow</h1>
            </Button>
          </div>
          <nav className="flex space-x-4 items-center">
            <Button 
              variant="ghost" 
              className="flex items-center text-gray-500 hover:text-primary px-3 py-2 rounded-md text-sm font-medium"
              onClick={handleHomeClick}
            >
              <Home className="w-4 h-4 mr-1" />
              Home
            </Button>
          </nav>
        </div>
      </div>
    </header>
  );
};

export default Header;
