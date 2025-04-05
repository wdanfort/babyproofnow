import React from "react";

interface ProgressBarProps {
  currentStep: "upload" | "analysis" | "email" | "success";
}

const ProgressBar: React.FC<ProgressBarProps> = ({ currentStep }) => {
  // Calculate progress width
  const getProgressWidth = () => {
    switch (currentStep) {
      case "upload":
        return "w-1/3";
      case "analysis":
        return "w-2/3";
      case "email":
      case "success":
        return "w-full";
      default:
        return "w-1/3";
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
      <div className="relative">
        <div className="overflow-hidden h-2 mb-4 text-xs flex rounded bg-gray-200">
          <div
            className={`shadow-none flex flex-col text-center whitespace-nowrap text-white justify-center bg-primary ${getProgressWidth()}`}
          ></div>
        </div>
        <div className="flex text-xs text-gray-600 justify-between">
          <div
            className={`${
              currentStep === "upload" ? "font-semibold text-primary" : "text-gray-400"
            }`}
          >
            1. Upload Images
          </div>
          <div
            className={`${
              currentStep === "analysis" ? "font-semibold text-primary" : "text-gray-400"
            }`}
          >
            2. AI Analysis
          </div>
          <div
            className={`${
              currentStep === "email" || currentStep === "success"
                ? "font-semibold text-primary"
                : "text-gray-400"
            }`}
          >
            3. Review & Send
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProgressBar;
