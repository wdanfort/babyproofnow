import React from "react";
import { Link } from "wouter";

const Footer: React.FC = () => {
  return (
    <footer className="bg-white border-t border-gray-200">
      <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        <div className="md:flex md:items-center md:justify-between">
          <div className="flex justify-center md:justify-start">
            <h2 className="text-base font-semibold text-gray-900">BabyProofNow</h2>
            <p className="ml-2 text-sm text-gray-500">
              AI-Powered Babyproofing Consultant
            </p>
          </div>
          <div className="mt-4 md:mt-0">
            <div className="flex space-x-6 justify-center md:justify-end">
              <Link href="/terms" className="text-gray-400 hover:text-gray-500">
                Terms
              </Link>
              <Link href="/privacy" className="text-gray-400 hover:text-gray-500">
                Privacy
              </Link>
              <a href="mailto:info@babyproofnow.com" className="text-gray-400 hover:text-gray-500">
                Contact
              </a>
            </div>
            <p className="mt-2 text-center md:text-right text-xs text-gray-500">
              © {new Date().getFullYear()} BabyProofNow LLC. All rights reserved.
            </p>
            <p className="mt-1 text-center md:text-right text-xs text-gray-500">
              As an Amazon Associate I earn from qualifying purchases. BabyProofNow may receive a small commission for product recommendations.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
