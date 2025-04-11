import React from "react";
import { Link } from "wouter";
import { ArrowLeft, Lock, Shield, Eye, Camera } from "lucide-react";

export default function Privacy() {
  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div className="mb-8">
        <Link to="/" className="inline-flex items-center text-blue-600 hover:text-blue-800">
          <ArrowLeft className="h-4 w-4 mr-1" /> 
          Back to Home
        </Link>
      </div>

      <h1 className="text-3xl font-bold mb-6 text-gray-900">Privacy & Data Policy</h1>
      
      <div className="mb-8 p-4 bg-blue-50 rounded-lg border border-blue-100">
        <div className="flex items-start gap-3">
          <Lock className="h-6 w-6 text-blue-500 mt-1 flex-shrink-0" />
          <p className="text-blue-700">
            <strong>Your privacy matters to us.</strong> We've designed our service with privacy as a priority. 
            Here's how we handle your data and images.
          </p>
        </div>
      </div>

      <section className="mb-8">
        <h2 className="text-xl font-semibold mb-3 flex items-center gap-2 text-gray-800">
          <Camera className="h-5 w-5 text-orange-500" />
          In-Memory Image Processing
        </h2>
        <p className="mb-4 text-gray-700">
          When you upload photos of your home for safety analysis, we process those images in-memory, 
          which means:
        </p>
        <ul className="list-disc pl-6 mb-4 space-y-2 text-gray-700">
          <li>Your photos are <strong>never stored</strong> in our database</li>
          <li>Images are temporarily held in memory only for the duration needed to analyze them</li>
          <li>After analysis is complete and results are generated, the images are automatically discarded</li>
          <li>We transmit the image back to your browser for display purposes only</li>
        </ul>
        <p className="text-gray-700">
          This approach ensures your privacy while still providing the full functionality of our safety analysis.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="text-xl font-semibold mb-3 flex items-center gap-2 text-gray-800">
          <Shield className="h-5 w-5 text-orange-500" />
          Data We Do Store
        </h2>
        <p className="mb-4 text-gray-700">
          We only store the following information:
        </p>
        <ul className="list-disc pl-6 mb-4 space-y-2 text-gray-700">
          <li>Analysis results (identified hazards, risk levels, and recommendations)</li>
          <li>Email address (if provided for report delivery)</li>
          <li>Child information (age, development stage) to personalize recommendations</li>
          <li>Your feedback on hazard recommendations (to improve our service)</li>
        </ul>
      </section>

      <section className="mb-8">
        <h2 className="text-xl font-semibold mb-3 flex items-center gap-2 text-gray-800">
          <Eye className="h-5 w-5 text-orange-500" />
          AI Processing
        </h2>
        <p className="mb-4 text-gray-700">
          We use OpenAI's advanced image recognition technology to analyze your photos and identify potential hazards.
          While images are sent to OpenAI for processing, this is done securely and the images are not retained by 
          OpenAI beyond the processing duration. OpenAI adheres to strict data privacy standards.
        </p>
      </section>

      <div className="p-4 bg-gray-50 rounded-lg border border-gray-200 mt-8">
        <p className="text-sm text-gray-600">
          If you have any questions about our privacy practices, please contact us at privacy@babyproofnow.com
        </p>
      </div>
    </div>
  );
}