import React from "react";
import { AlertTriangle, Shield } from "lucide-react";
import mascotImage from "../assets/faviconBabyproofnow.png";

const Terms: React.FC = () => {
  return (
    <div className="bg-gray-50 py-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <img 
              src={mascotImage} 
              alt="BabyProofNow mascot" 
              className="h-16 w-16" 
            />
          </div>
          <h1 className="text-3xl font-bold text-warmBrown">Terms of Service</h1>
          <p className="mt-2 text-gray-600">
            Last Updated: {new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
          </p>
        </div>

        <div className="bg-white p-6 rounded-lg shadow-sm">
          <div className="mb-6 bg-red-50 border-l-4 border-red-500 p-4">
            <div className="flex items-start">
              <AlertTriangle className="h-6 w-6 text-red-600 mr-3 flex-shrink-0 mt-0.5" />
              <div>
                <h2 className="text-lg font-bold text-red-800">Important Disclaimer</h2>
                <p className="text-red-700">
                  By using BabyProofNow, you acknowledge and agree that the safety of children is ultimately the responsibility of their parents or guardians. Our service is provided as an informational tool only, and does not replace proper supervision.
                </p>
              </div>
            </div>
          </div>

          <section className="mb-8">
            <h2 className="text-xl font-bold text-warmBrown mb-4">1. Acceptance of Terms</h2>
            <p className="text-gray-700 mb-3">
              By accessing or using BabyProofNow ("the Service"), you agree to be bound by these Terms of Service. If you do not agree to all of these terms, you must not access or use the Service.
            </p>
            <p className="text-gray-700">
              These Terms of Service constitute a legally binding agreement between you and BabyProofNow regarding your use of the Service. You must be at least 18 years old to use the Service.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="text-xl font-bold text-warmBrown mb-4">2. Limitation of Liability</h2>
            <div className="bg-warmBeige/10 p-4 rounded-md mb-4">
              <div className="flex items-start">
                <Shield className="h-5 w-5 text-warmOrange mr-2 flex-shrink-0 mt-1" />
                <p className="text-gray-900 font-medium">
                  TO THE MAXIMUM EXTENT PERMITTED BY LAW, BABYPROOFNOW AND ITS AFFILIATES, OFFICERS, EMPLOYEES, AGENTS, PARTNERS AND LICENSORS WILL NOT BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL OR PUNITIVE DAMAGES, INCLUDING WITHOUT LIMITATION, LOSS OF PROFITS, DATA, USE, GOODWILL, OR OTHER INTANGIBLE LOSSES, RESULTING FROM:
                </p>
              </div>
            </div>
            <ul className="list-disc pl-8 mb-4 text-gray-700 space-y-2">
              <li>Your use or inability to use the Service;</li>
              <li>Any injury or harm to persons or property resulting from babyproofing measures taken or not taken based on the Service's recommendations;</li>
              <li>Any failure of the Service to identify all potential safety hazards in your home;</li>
              <li>Interruption or cessation of transmission to or from the Service;</li>
              <li>Any bugs, viruses, or other harmful components that may be transmitted through the Service;</li>
              <li>Any errors or omissions in the Service's content; and</li>
              <li>Any actions taken in reliance on the Service.</li>
            </ul>
            <p className="text-gray-900 font-bold">
              BABYPROOFNOW IS PROVIDED "AS IS" WITHOUT WARRANTIES OF ANY KIND, WHETHER EXPRESS OR IMPLIED.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="text-xl font-bold text-warmBrown mb-4">3. Release of Claims</h2>
            <p className="text-gray-700 mb-3">
              By using BabyProofNow, you hereby release and forever discharge BabyProofNow and its officers, directors, employees, agents, licensors, and affiliates from, and hereby waive and relinquish, any and all past, present or future claims, demands, obligations, causes of action, rights, damages, costs, expenses, and liabilities of any nature whatsoever, whether based on contract, tort, statute or other legal or equitable theory of recovery, arising from or in any way related to your use of the Service.
            </p>
            <div className="border-l-4 border-warmOrange p-4 bg-warmBeige/10">
              <p className="text-gray-800 font-medium">
                You acknowledge that babyproofing is a complex process that requires ongoing vigilance and personal judgment. The AI-assisted analysis provided by our Service is intended to be a supplemental tool only and cannot identify every possible hazard in every environment.
              </p>
            </div>
          </section>

          <section className="mb-8">
            <h2 className="text-xl font-bold text-warmBrown mb-4">4. Indemnification</h2>
            <p className="text-gray-700">
              You agree to indemnify, defend, and hold harmless BabyProofNow, its officers, directors, employees, agents, licensors, and affiliates from and against any and all claims, losses, expenses, damages, and costs, including reasonable attorneys' fees, resulting from or arising out of your use of the Service, any violation of these Terms by you, or your violation of any rights of another.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="text-xl font-bold text-warmBrown mb-4">5. No Professional Advice</h2>
            <p className="text-gray-700 mb-3">
              BabyProofNow is not a substitute for professional childproofing services or expert safety advice. Our Service does not provide professional or licensed childproofing, home inspection, or safety services. The information provided is for general informational purposes only.
            </p>
            <p className="text-gray-700">
              We strongly recommend consulting with certified childproofing experts, pediatricians, and other qualified professionals for comprehensive safety assessments and advice tailored to your specific situation.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="text-xl font-bold text-warmBrown mb-4">6. Affiliate Links</h2>
            <p className="text-gray-700">
              BabyProofNow may recommend products through affiliate links. As an Amazon Associate, BabyProofNow earns from qualifying purchases. Product recommendations are provided for convenience only and do not constitute an endorsement or guarantee of any product's effectiveness, safety, or suitability for your specific needs.
            </p>
          </section>

          <section className="mb-8">
            <h2 className="text-xl font-bold text-warmBrown mb-4">7. Privacy</h2>
            <p className="text-gray-700">
              Your use of the Service is also governed by our Privacy Policy, which is incorporated herein by reference. Please review our Privacy Policy to understand our practices regarding the collection and use of your information.
            </p>
          </section>

          <section className="mb-4">
            <h2 className="text-xl font-bold text-warmBrown mb-4">8. Modification of Terms</h2>
            <p className="text-gray-700">
              BabyProofNow reserves the right, at its sole discretion, to modify or replace these Terms at any time. It is your responsibility to check the Terms periodically for changes. Your continued use of the Service following the posting of any changes to the Terms constitutes acceptance of those changes.
            </p>
          </section>

          <div className="mt-8 bg-gray-50 p-4 rounded-md border border-gray-200">
            <p className="text-sm text-gray-600 italic">
              By using BabyProofNow, you acknowledge that you have read and understood these Terms of Service and agree to be bound by them. If you do not agree to these terms, please do not use our Service.
            </p>
            <p className="text-sm text-gray-600 mt-2 italic">
              For questions about these Terms, please contact us at info@babyproofnow.com.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Terms;