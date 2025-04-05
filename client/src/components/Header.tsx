import React from "react";
import { Link } from "wouter";
import { Info } from "lucide-react";

const Header: React.FC = () => {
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
          <nav className="flex space-x-4">
            <a
              href="#"
              className="text-gray-500 hover:text-primary px-3 py-2 rounded-md text-sm font-medium"
            >
              How It Works
            </a>
            <a
              href="#"
              className="text-gray-500 hover:text-primary px-3 py-2 rounded-md text-sm font-medium"
            >
              About
            </a>
            <a
              href="#"
              className="bg-primary text-white px-3 py-2 rounded-md text-sm font-medium hover:bg-primary/90 transition"
            >
              Sign In
            </a>
          </nav>
        </div>
      </div>
    </header>
  );
};

export default Header;
