import sgMail from '@sendgrid/mail';
import { Analysis } from '@shared/schema';
import { AffiliateProduct, getAffiliateProductByType } from '@shared/affiliate-links';
import { generateSafetyReportPdf } from './pdfGenerator';
import path from 'path';
import fs from 'fs';
import { consolidateHazards } from './hazardUtils';

// Function to provide safety context based on room type
export function getRoomSafetyContext(roomType: string): string {
  switch(roomType) {
    case 'kitchen':
      return 'Kitchens present multiple hazards for young children including burns, poisoning, and sharp objects. According to the CDC, approximately 300 children ages 0-19 are treated in emergency rooms daily for burn-related injuries, with many occurring in the kitchen. Safety measures like cabinet locks, stove knob covers, and keeping chemicals out of reach are essential.';
    
    case 'bathroom':
      return 'Bathrooms combine drowning, poisoning, and slip-and-fall risks. The CDC reports that drowning is the leading cause of injury death in children ages 1-4, and even small amounts of water can be dangerous. Medicine cabinet locks, toilet lid locks, and non-slip mats are critical safety features.';
    
    case 'bedroom':
      return 'Bedrooms can harbor furniture tip-over risks, strangulation hazards from window cords, and choking hazards from small objects. The Consumer Product Safety Commission (CPSC) reports that a child is injured every 46 minutes from furniture tip-overs in the US. Furniture anchors and cord-free window coverings are recommended.';
    
    case 'living_room':
      return 'Living rooms often contain multiple tip-over hazards (TVs, bookshelves), choking hazards, and potential fall areas. According to SafeKids Worldwide, TVs tip over every 30 minutes in the US, causing injuries. Corner guards on furniture, anchoring heavy items, and covering electrical outlets are important safety measures.';
    
    case 'yard':
      return 'Outdoor areas present risks including drowning (pools, water features), falls, toxic plants, and equipment hazards. The CPSC reports that approximately 35,000 children under 5 are treated for play equipment-related injuries annually. Proper fencing, removing toxic plants, and supervising outdoor play are essential.';
    
    default:
      return 'Each room in your home presents unique safety challenges. Regular safety assessments as your child grows and develops new abilities is crucial. According to the CDC, more than 9.2 million children visit emergency rooms for unintentional injuries each year, with the majority occurring in the home.';
  }
}

// Check if SendGrid API key is properly configured
const hasSendGridKey = !!process.env.SENDGRID_API_KEY && 
                       process.env.SENDGRID_API_KEY !== "missing-api-key";

if (!hasSendGridKey) {
  console.warn("Warning: SENDGRID_API_KEY environment variable is not set or invalid. Email functionality will not work.");
}

// Set SendGrid API key if we have one
if (hasSendGridKey) {
  try {
    sgMail.setApiKey(process.env.SENDGRID_API_KEY as string);
    console.log("SendGrid API key configured successfully");
  } catch (error) {
    console.error("Error configuring SendGrid API key:", error);
  }
}

interface SendReportParams {
  to: string;
  analyses: Analysis[];
  subscribedToNewsletter: boolean;
  firstName?: string;
  lastName?: string;
  notificationPreferences?: boolean;
  childInfo?: {
    childAge?: string | null;
    developmentStage?: string | null;
    homeType?: string | null;
  };
}

export async function sendSafetyReport({ to, analyses, subscribedToNewsletter, firstName, lastName, notificationPreferences = true, childInfo }: SendReportParams): Promise<boolean> {
  // Check if SendGrid is configured properly before attempting to send email
  if (!hasSendGridKey) {
    console.error('Cannot send email: SendGrid API key is missing or invalid');
    throw new Error('SendGrid API key is not configured. Please provide a valid API key.');
  }
  
  try {
    console.log(`Preparing to send email report to ${to} with ${analyses.length} analyses`);
    
    // Generate PDF report
    console.log('Generating PDF report...');
    let pdfPath: string | null = null;
    try {
      pdfPath = await generateSafetyReportPdf(analyses, 'tmp', childInfo);
      console.log(`PDF report generated successfully at: ${pdfPath}`);
    } catch (pdfError) {
      console.error('Failed to generate PDF report:', pdfError);
      // Continue anyway - we'll send the email without the PDF
    }
    
    // Format the analyses into a readable HTML format
    const analysesHtml = analyses.map((analysis) => {
      const roomTypeFormatted = analysis.room_type.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
      const riskLevelClass = analysis.risk_level >= 7 ? 'red' : (analysis.risk_level >= 4 ? 'orange' : 'green');
      
      // Format hazards
      const hazardsHtml = (analysis.hazards as any[]).map((hazard) => `
        <div style="margin-bottom: 15px;">
          <p style="margin: 0; color: #333; font-weight: 500;">${hazard.description}</p>
          <p style="margin: 5px 0 0 20px; color: #666;">
            <strong>Risk Level:</strong> <span style="color: ${hazard.risk_level >= 7 ? 'red' : (hazard.risk_level >= 4 ? 'orange' : 'green')}; white-space: nowrap;">${hazard.risk_level}/10</span>
          </p>
          <p style="margin: 5px 0 0 20px; color: #666;">
            <strong>Recommendation:</strong> ${hazard.recommendation}
          </p>
        </div>
      `).join('');

      return `
        <div style="margin-bottom: 30px; border-bottom: 1px solid #eaeaea; padding-bottom: 20px;">
          <h2 style="color: #333; font-size: 18px; margin-bottom: 10px;">${roomTypeFormatted}</h2>
          <p style="margin-bottom: 15px;">
            <strong>Overall Risk Level:</strong> 
            <span style="color: ${riskLevelClass}; font-weight: 500;">${analysis.risk_level}/10</span>
          </p>
          
          <h3 style="color: #555; font-size: 16px; margin-bottom: 10px;">Identified Hazards</h3>
          ${hazardsHtml}
        </div>
      `;
    }).join('');

    // Group analyses by room type
    const roomAnalysesMap = new Map<string, any[]>();
    analyses.forEach(analysis => {
      const roomType = analysis.room_type;
      if (!roomAnalysesMap.has(roomType)) {
        roomAnalysesMap.set(roomType, []);
      }
      roomAnalysesMap.get(roomType)?.push(analysis);
    });

    // Create content for each room type
    const roomsHtml = Array.from(roomAnalysesMap.entries()).map(([roomType, roomAnalyses]) => {
      const roomTypeFormatted = roomType.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
      
      // Get all hazards for this room type
      const allHazards = roomAnalyses.flatMap(analysis => analysis.hazards);
      
      // Consolidate similar hazards using the same logic as in the PDF generator
      const consolidatedHazards = consolidateHazards(allHazards);
      
      // Sort hazards by risk level (highest first)
      const sortedHazards = [...consolidatedHazards].sort((a: any, b: any) => b.risk_level - a.risk_level);
      
      // Format hazards
      const hazardsHtml = sortedHazards.map((hazard: any) => {
        // Check if there's an affiliate product link
        const affiliateLink = hazard.affiliate_product ? `
          <div style="margin: 10px 0 8px 0;">
            <a href="${hazard.affiliate_product.link}" target="_blank" rel="notrack" style="display: inline-block; background-color: #f97316; color: white; text-decoration: none; padding: 8px 12px; border-radius: 4px; font-size: 13px; font-weight: 500;">
              Buy ${hazard.affiliate_product.description} on Amazon
            </a>
            <p style="margin-top: 5px; font-size: 11px; color: #666;">
              <a href="${hazard.affiliate_product.link}" target="_blank" rel="notrack" style="color: #0000FF; text-decoration: underline;">${hazard.affiliate_product.link}</a>
            </p>
          </div>
        ` : '';
        
        // Get timing estimate based on risk level
        let fixTimeEstimate;
        if (hazard.risk_level >= 8) {
          fixTimeEstimate = "Fix today";
        } else if (hazard.risk_level >= 5) {
          fixTimeEstimate = "Fix this week";
        } else {
          fixTimeEstimate = "Fix when possible";
        }
        
        // Get risk level class
        let riskLevelClass = hazard.risk_level >= 7 ? 'risk-high' : (hazard.risk_level >= 4 ? 'risk-medium' : 'risk-low');
        
        return `
        <div style="margin-bottom: 18px; border: 1px solid ${hazard.risk_level >= 7 ? '#fecaca' : (hazard.risk_level >= 4 ? '#fed7aa' : '#bbf7d0')}; border-radius: 6px; overflow: hidden; background-color: white;">
          <div style="background-color: ${hazard.risk_level >= 7 ? '#fee2e2' : (hazard.risk_level >= 4 ? '#ffedd5' : '#dcfce7')}; padding: 10px 12px; border-bottom: 1px solid ${hazard.risk_level >= 7 ? '#fecaca' : (hazard.risk_level >= 4 ? '#fed7aa' : '#bbf7d0')}; display: flex; justify-content: space-between; align-items: center;">
            <p style="margin: 0; color: #333; font-weight: 600; font-size: 14px;">${hazard.description}</p>
            <span style="font-size: 15px; font-weight: bold; color: ${hazard.risk_level >= 7 ? '#ef4444' : (hazard.risk_level >= 4 ? '#f97316' : '#22c55e')}; white-space: nowrap;">${hazard.risk_level}/10</span>
          </div>
          <div style="padding: 12px;">
            <div style="display: block; margin-bottom: 10px;">
              <div style="font-size: 13px; display: inline-block; background-color: ${hazard.risk_level >= 7 ? '#fef2f2' : (hazard.risk_level >= 4 ? '#fff7ed' : '#f0fdf4')}; padding: 4px 10px; border-radius: 4px; color: ${hazard.risk_level >= 7 ? '#b91c1c' : (hazard.risk_level >= 4 ? '#c2410c' : '#15803d')}; font-weight: 500; margin-bottom: 8px;">
                ${fixTimeEstimate}
              </div>
            </div>
            <p style="margin: 8px 0 10px 0; color: #4b5563; font-size: 13px; line-height: 1.5;">
              <strong>Action needed:</strong> ${hazard.recommendation}
            </p>
            ${affiliateLink}
          </div>
        </div>
      `;
      }).join('');

      // Calculate average risk level for this room
      const avgRiskLevel = Math.round(
        sortedHazards.reduce((sum: number, h: any) => sum + h.risk_level, 0) / sortedHazards.length
      );
      
      return `
        <div id="${roomType}" style="margin-bottom: 30px; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 5px rgba(0,0,0,0.05);">
          <div style="background-color: ${avgRiskLevel >= 7 ? '#fee2e2' : (avgRiskLevel >= 4 ? '#ffedd5' : '#dcfce7')}; 
                      border-bottom: 2px solid ${avgRiskLevel >= 7 ? '#fecaca' : (avgRiskLevel >= 4 ? '#fed7aa' : '#bbf7d0')}; 
                      color: #333; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center;">
            <div>
              <h2 style="margin: 0; font-size: 18px;">${roomTypeFormatted}</h2>
              <p style="margin: 3px 0 0 0; font-size: 13px;">Found ${sortedHazards.length} hazard${sortedHazards.length !== 1 ? 's' : ''}</p>
            </div>
            <div style="text-align: right;">
              <div style="font-size: 22px; font-weight: bold; color: ${avgRiskLevel >= 7 ? '#ef4444' : (avgRiskLevel >= 4 ? '#f97316' : '#22c55e')};">
                ${avgRiskLevel}/10
              </div>
              <div style="font-size: 11px; color: #666; text-transform: uppercase; letter-spacing: 0.5px;">
                Risk Level
              </div>
            </div>
          </div>
          
          <div style="padding: 16px;">
            <div style="margin-bottom: 18px; background-color: #f8fafc; padding: 12px; border-radius: 6px; border: 1px solid #e5e7eb;">
              <h4 style="margin-top: 0; margin-bottom: 6px; color: #4b5563; font-size: 14px; display: flex; align-items: center;">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 6px;"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
                Why ${roomTypeFormatted} Safety Matters
              </h4>
              <p style="margin-bottom: 0; color: #4b5563; font-size: 13px; line-height: 1.5;">
                ${getRoomSafetyContext(roomType)}
              </p>
            </div>
            
            ${sortedHazards.length > 0 ? `
              <h3 style="margin-top: 0; margin-bottom: 12px; color: #4b5563; font-size: 16px; display: flex; align-items: center;">
                <span style="display: inline-block; width: 18px; height: 18px; background-color: ${avgRiskLevel >= 7 ? '#ef4444' : (avgRiskLevel >= 4 ? '#f97316' : '#22c55e')}; 
                border-radius: 50%; margin-right: 8px; flex-shrink: 0;"></span>
                Action Items
              </h3>
              ${hazardsHtml}
            ` : `
              <p style="color: #22c55e; font-weight: 500; font-size: 14px; border: 1px solid #bbf7d0; background-color: #f0fdf4; padding: 10px; border-radius: 6px; margin-top: 0;">
                No significant hazards detected in this room. Great job keeping this area safe!
              </p>
            `}
          </div>
        </div>
      `;
    }).join('');

    // Create the email - use a valid sender email address
    // The from address must be a verified sender in your SendGrid account
    const msg: any = {
      to,
      from: 'info@babyproofnow.com', // Company email contact
      subject: 'Your BabyProofNow Safety Report',
      trackingSettings: {
        clickTracking: {
          enable: false
        }
      },
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Your BabyProofNow Safety Report</title>
            <style>
              body { font-family: 'Segoe UI', Roboto, Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 16px; }
              .header { text-align: center; margin-bottom: 25px; }
              .logo { color: #f97316; font-size: 28px; font-weight: bold; }
              .title-text { color: #f97316; }
              .footer { margin-top: 25px; text-align: center; font-size: 12px; color: #666; border-top: 1px solid #eaeaea; padding-top: 15px; }
              .checklist-item { display: flex; align-items: flex-start; margin-bottom: 8px; cursor: pointer; }
              .checklist-item::before { content: ""; display: inline-block; width: 16px; height: 16px; border: 2px solid #f97316; border-radius: 4px; margin-right: 8px; flex-shrink: 0; margin-top: 2px; }
              .checklist-item.checked::before { background-color: #f97316; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='20 6 9 17 4 12'%3E%3C/polyline%3E%3C/svg%3E"); background-position: center; background-repeat: no-repeat; }
              .category-header { background-color: #f97316; color: white; padding: 8px 12px; border-radius: 4px; font-weight: bold; }
              .share-button { display: inline-block; background-color: #f97316; color: white; padding: 8px 12px; margin: 0 4px; border-radius: 4px; text-decoration: none; font-weight: 500; }
              .safety-score { font-size: 18px; font-weight: bold; }
              .risk-high { color: #ef4444; }
              .risk-medium { color: #f97316; }
              .risk-low { color: #22c55e; }
              .action-button { display: inline-block; background-color: #f97316; color: white; text-decoration: none; padding: 8px 15px; border-radius: 6px; font-weight: 500; text-align: center; }
              .card { border-radius: 8px; box-shadow: 0 2px 5px rgba(0,0,0,0.08); overflow: hidden; margin-bottom: 15px; }
              .card-header { padding: 12px 15px; font-weight: bold; }
              .card-body { padding: 15px; }
              .top-fix { border: 2px solid #ef4444; border-radius: 8px; padding: 15px; margin-bottom: 20px; }
            </style>
          </head>
          <body>
            <div class="header">
              <div class="logo">BabyProofNow</div>
              <p>AI-Powered Babyproofing Consultant</p>
            </div>
            
            <h1 style="text-align: center; margin-bottom: 15px; color: #f97316;">Your Baby Safety Report</h1>
            
            <p style="font-size: 16px; line-height: 1.5;">${firstName ? `Great job, ${firstName}${lastName ? ' ' + lastName : ''}!` : 'Great job!'} You've taken an important first step in creating a safer space for your little one. Here's your personalized safety analysis with actionable recommendations to help you protect your baby as they grow and explore.</p>
            
            ${(() => {
              // Calculate overall score
              const overallScore = Math.round(analyses.reduce((sum, a) => sum + a.risk_level, 0) / analyses.length);
              
              // Get safety status text based on score
              let safetyStatus, safetyColor, safetyMessage;
              if (overallScore >= 7) {
                safetyStatus = "Needs attention";
                safetyColor = "#ef4444";
                safetyMessage = "Let's address some important hazards right away.";
              } else if (overallScore >= 4) {
                safetyStatus = "Making progress";
                safetyColor = "#f97316";
                safetyMessage = "You're on your way to a safer space!";
              } else {
                safetyStatus = "Looking good";
                safetyColor = "#22c55e";
                safetyMessage = "Your home is well on its way to being baby-safe.";
              }
              
              return `
              <div class="card" style="margin: 20px 0 25px;">
                <div class="card-header" style="background-color: #f8fafc; border-bottom: 1px solid #e5e7eb;">
                  <h3 style="margin: 0; color: #4b5563;">Your Safety Snapshot</h3>
                </div>
                <div class="card-body" style="padding: 15px; background-color: white;">
                  <div style="margin-bottom: 15px;">
                    <div style="margin-bottom: 12px;">
                      <p style="margin: 0 0 3px 0; font-weight: bold;">Safety Status:</p>
                      <p style="margin: 0; font-size: 18px; color: ${safetyColor};">${safetyStatus}</p>
                      <p style="margin: 5px 0 0 0; font-size: 14px;">${safetyMessage}</p>
                    </div>
                    <div style="border-top: 1px solid #e5e7eb; padding-top: 10px;">
                      <p style="margin: 0; font-weight: bold;">Risk Level:</p>
                      <p style="margin: 0; font-size: 24px; font-weight: bold; color: ${safetyColor}; line-height: 1.2;">
                        ${overallScore}/10
                      </p>
                    </div>
                  </div>
                  
                  <div style="border-top: 1px solid #e5e7eb; padding-top: 12px; margin-top: 10px;">
                    <p style="margin: 0 0 8px 0; font-size: 14px;">
                      <strong>Rooms Analyzed:</strong> ${roomAnalysesMap.size}
                    </p>
                    <p style="margin: 0 0 8px 0; font-size: 14px;">
                      <strong>Photos Processed:</strong> ${analyses.length}
                    </p>
                    
                    ${childInfo && (childInfo.childAge || childInfo.developmentStage || childInfo.homeType) ? `
                    <div style="margin-top: 12px; border-top: 1px solid #e5e7eb; padding-top: 12px;">
                      <p style="margin: 0 0 5px 0; font-weight: bold; font-size: 14px;">Child Information:</p>
                      ${childInfo.childAge ? `<p style="margin: 0 0 5px 0; font-size: 14px;"><strong>Child's Age:</strong> ${childInfo.childAge}</p>` : ''}
                      ${childInfo.developmentStage ? `<p style="margin: 0 0 5px 0; font-size: 14px;"><strong>Development Stage:</strong> ${childInfo.developmentStage}</p>` : ''}
                      ${childInfo.homeType ? `<p style="margin: 0 0 5px 0; font-size: 14px;"><strong>Home Type:</strong> ${childInfo.homeType}</p>` : ''}
                    </div>
                    ` : ''}
                    
                    <div style="margin-top: 12px; border-top: 1px solid #e5e7eb; padding-top: 12px;">
                      <p style="margin: 0 0 5px 0; font-weight: bold; font-size: 14px;">Next Steps:</p>
                      <p style="margin: 0 0 10px 0; font-size: 14px; line-height: 1.5;">
                        As your child grows and develops new abilities, their safety needs will change. We recommend re-running this analysis in 3-6 months to get updated safety recommendations tailored to your child's development stage.
                      </p>
                      ${subscribedToNewsletter ? `
                      <p style="margin: 0; font-size: 14px; line-height: 1.5; background-color: #fef3c7; padding: 8px; border-left: 3px solid #f97316; color: #78350f;">
                        <strong>Follow-up Emails:</strong> You've opted in to receive safety reminders. We'll reach out in a few months with updated safety guidance as your child grows.
                      </p>
                      ` : ''}
                    </div>
                    
                    <div style="margin-top: 20px; border-top: 1px solid #e5e7eb; padding-top: 12px;">
                      <p style="margin: 0 0 12px 0; font-weight: bold; font-size: 14px;">Recommended Safety Products:</p>
                      
                      ${(() => {
                        // Keywords that should NOT have product recommendations
                        const noRecommendationKeywords = [
                          'crib', 'blanket', 'bumper', 'pillow', 'stuffed animal', 
                          'toy', 'suffocation', 'cord', 'blind cord', 'window blind',
                          'pool', 'water', 'bathtub', 'drowning', 'medicine', 'medication',
                          'chemical', 'cleaning supply', 'detergent', 'poison', 
                          'supervision', 'supervise', 'monitor', 'allergen', 'temperature'
                        ];
                        
                        // Extract unique affiliate products across all hazards
                        const productMap = new Map();
                        
                        analyses.forEach(analysis => {
                          const hazards = analysis.hazards || [];
                          hazards.forEach((hazard: any) => {
                            if (hazard.affiliate_product) {
                              // Check if this hazard should have a product recommendation
                              const hazardText = (hazard.description + ' ' + hazard.recommendation).toLowerCase();
                              const shouldSkipRecommendation = noRecommendationKeywords.some(keyword => 
                                hazardText.includes(keyword)
                              );
                              
                              if (!shouldSkipRecommendation) {
                                const { type } = hazard.affiliate_product;
                                if (productMap.has(type)) {
                                  productMap.get(type).count += 1;
                                } else {
                                  productMap.set(type, { 
                                    product: hazard.affiliate_product, 
                                    count: 1 
                                  });
                                }
                              }
                            }
                          });
                        });
                        
                        // If we don't have any products, we should add some common safety recommendations
                        if (productMap.size === 0) {
                          // Only add products that are generally safe to recommend for any household with children
                          const safeGeneralProducts = [
                            "outlet_cover", "magnetic_cabinet_latch", "corner_protector"
                          ];
                          
                          // Add these basic safety products
                          safeGeneralProducts.forEach(type => {
                            const product = getAffiliateProductByType(type);
                            if (product) {
                              productMap.set(type, { product, count: 1 });
                            }
                          });
                        }
                        
                        // Limit to max 3 products in Safety Snapshot
                        const topProducts = Array.from(productMap.values()).slice(0, 3);
                        
                        return `
                          <div style="display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 10px;">
                            ${topProducts.map(({ product, count }) => `
                              <div style="flex: 1; min-width: 150px; border: 1px solid #e5e7eb; border-radius: 6px; overflow: hidden; background-color: white; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
                                <div style="background-color: #fff7ed; border-bottom: 1px solid #fed7aa; padding: 8px 10px;">
                                  <h4 style="margin: 0; font-size: 14px; color: #f97316;">${product.description}</h4>
                                </div>
                                <div style="padding: 10px;">
                                  <a href="${product.link}" target="_blank" rel="notrack" style="display: block; background-color: #f97316; color: white; text-decoration: none; padding: 6px 10px; border-radius: 4px; font-size: 12px; font-weight: 500; text-align: center;">Buy on Amazon</a>
                                </div>
                              </div>
                            `).join('')}
                          </div>
                          <p style="margin: 5px 0 0 0; font-size: 11px; color: #666; font-style: italic;">
                            As an Amazon Associate I earn from qualifying purchases
                          </p>
                        `;
                      })()}
                    </div>
                  </div>
                </div>
              </div>`;
            })()}

            <h2 style="color: #f97316; margin-top: 30px; border-bottom: 2px solid #f97316; padding-bottom: 8px;">Room-by-Room Action Plan</h2>
            
            ${(() => {
              // Find the highest risk room
              let highestRiskRoom = { roomType: '', avgRiskLevel: 0 };
              
              // Go through analyses grouped by room type to find the highest risk
              Array.from(roomAnalysesMap.entries()).forEach(([roomType, roomAnalyses]) => {
                const allHazards = roomAnalyses.flatMap(analysis => analysis.hazards);
                if (allHazards.length > 0) {
                  const avgRiskLevel = Math.round(
                    allHazards.reduce((sum: any, h: any) => sum + h.risk_level, 0) / allHazards.length
                  );
                  
                  if (avgRiskLevel > highestRiskRoom.avgRiskLevel) {
                    highestRiskRoom = {
                      roomType, 
                      avgRiskLevel
                    };
                  }
                }
              });
              
              // Only show top hazards section if we have a highest risk room
              if (highestRiskRoom.roomType) {
                const roomTypeFormatted = highestRiskRoom.roomType.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
                
                return `
                <div class="top-fix" style="background-color: #fef2f2; margin: 20px 0 25px;">
                  <h3 style="margin-top: 0; font-size: 16px; color: #ef4444;">Top Priority: ${roomTypeFormatted}</h3>
                  <p style="font-size: 14px; margin-bottom: 15px;">
                    This room has our highest safety concerns with a risk level of <strong>${highestRiskRoom.avgRiskLevel}/10</strong>. 
                    We recommend addressing these issues first. Check the ${roomTypeFormatted} section below.
                  </p>
                </div>`;
              }
              
              return '';
            })()}
            
            <div style="margin: 20px 0;">
              ${roomsHtml}
            </div>
            
            <h2 style="color: #f97316; margin-top: 30px; border-bottom: 2px solid #f97316; padding-bottom: 8px;">Your Custom Safety Checklist</h2>
            
            <div style="margin: 20px 0; background-color: #f8fafc; padding: 20px; border-radius: 8px;">
              <p style="margin-top: 0; margin-bottom: 15px;">Beyond the specific issues identified in your photos, here's a comprehensive checklist to ensure your home is fully childproofed:</p>
              
              <div style="margin-top: 20px;">
                <h3 class="category-header">Poison Prevention</h3>
                <div style="padding: 15px;">
                  <p class="checklist-item">Store cleaning supplies out of reach or in a locked area</p>
                  <p class="checklist-item">Keep medications, supplements, and toiletries out of reach</p>
                  <p class="checklist-item">Remove any poisonous houseplants</p>
                  <p class="checklist-item">Keep the Poison Control number handy: (800) 222-1222</p>
                </div>
              </div>
              
              <div style="margin-top: 20px;">
                <h3 class="category-header">Fall Prevention</h3>
                <div style="padding: 15px;">
                  <p class="checklist-item">Never use pressure gates at the top of stairways</p>
                  <p class="checklist-item">Install hard-mounted gates at top of stairs</p>
                  <p class="checklist-item">Install window guards or locks</p>
                  <p class="checklist-item">Move furniture away from windows</p>
                  <p class="checklist-item">Place non-slip padding under area rugs</p>
                </div>
              </div>
              
              <div style="margin-top: 20px;">
                <h3 class="category-header">Drowning Prevention</h3>
                <div style="padding: 15px;">
                  <p class="checklist-item">Remember a toddler can drown in only 1 inch of water</p>
                  <p class="checklist-item">Install toilet lid locks</p>
                  <p class="checklist-item">Use an approved pool fence</p>
                  <p class="checklist-item">Never leave a child unattended around water</p>
                  <p class="checklist-item">Learn CPR</p>
                </div>
              </div>
              
              <div style="margin-top: 20px;">
                <h3 class="category-header">Tipping & Choking Hazards</h3>
                <div style="padding: 15px;">
                  <p class="checklist-item">Anchor furniture taller than it is wide to wall studs</p>
                  <p class="checklist-item">Mount or secure TVs properly</p>
                  <p class="checklist-item">Remove small objects that could be choking hazards</p>
                  <p class="checklist-item">Test small items: if they pass through a toilet paper tube, they're a potential choking risk</p>
                </div>
              </div>
              
              <div style="margin-top: 20px;">
                <h3 class="category-header">Burn Prevention</h3>
                <div style="padding: 15px;">
                  <p class="checklist-item">Set water heater temperature at 120°F or below</p>
                  <p class="checklist-item">Keep hot beverages out of reach</p>
                  <p class="checklist-item">Use back burners when cooking and turn pot handles away from the front</p>
                  <p class="checklist-item">Install hearth gates around fireplaces</p>
                </div>
              </div>
              
              <div style="margin-top: 20px;">
                <h3 class="category-header">Sleep Safety</h3>
                <div style="padding: 15px;">
                  <p class="checklist-item">Place babies on their backs in a crib with a firm mattress</p>
                  <p class="checklist-item">Keep crib free of pillows, blankets, and stuffed animals</p>
                  <p class="checklist-item">Ensure crib mattress fits snugly with no gaps</p>
                  <p class="checklist-item">Follow AAP (American Academy of Pediatrics) guidelines for safe sleep</p>
                </div>
              </div>
              
              <p style="margin-top: 20px; font-style: italic; font-size: 14px;">
                Source: This checklist is based on guidelines from the American Academy of Pediatrics, Consumer Product Safety Commission, and SafeKids Worldwide.
              </p>
            </div>
            
            <div style="margin: 25px 0; background-color: #fff7ed; padding: 18px; border-radius: 8px; border-left: 4px solid #f97316;">
              <h3 style="margin-top: 0; color: #f97316; font-size: 16px; display: flex; align-items: center;">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 8px;"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
                Did You Know? Baby Safety Facts
              </h3>
              <ul style="margin-bottom: 0; padding-left: 20px; line-height: 1.5;">
                <li style="margin-bottom: 8px; font-size: 14px;">According to the CDC, unintentional injuries are the leading cause of death in children ages 0-4, with most incidents occurring in the home.</li>
                <li style="margin-bottom: 8px; font-size: 14px;">CPSC data shows that about 2,800 children are treated in emergency rooms annually for injuries related to tip-over incidents.</li>
                <li style="margin-bottom: 8px; font-size: 14px;">Window cord strangulation claims the lives of about one child per month in the United States, according to the Window Covering Safety Council.</li>
                <li style="margin-bottom: 0; font-size: 14px; color: #15803d; font-weight: 500;">The good news: Most childhood injuries are preventable with proper safety measures and supervision.</li>
              </ul>
            </div>
            
            <div style="margin: 25px 0; background-color: #fffbeb; padding: 18px; border-radius: 8px; border-left: 4px solid #f97316; box-shadow: 0 2px 5px rgba(0,0,0,0.05);">
              <h3 style="margin-top: 0; color: #f97316; font-size: 16px; display: flex; align-items: center;">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 8px;"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"></path></svg>
                Your Action Plan
              </h3>
              <ol style="margin-bottom: 0; padding-left: 25px; line-height: 1.6;">
                <li style="margin-bottom: 10px; font-size: 14px; padding-left: 5px;">
                  <strong style="color: #ef4444;">Address high-risk hazards first</strong>
                  <p style="margin: 3px 0 0 0; color: #666;">Focus on dangers with the highest risk levels (7-10) in your report immediately.</p>
                </li>
                <li style="margin-bottom: 10px; font-size: 14px; padding-left: 5px;">
                  <strong style="color: #f97316;">Create a safety shopping list</strong>
                  <p style="margin: 3px 0 0 0; color: #666;">Use our recommendations to compile a list of safety products to purchase.</p>
                </li>
                <li style="margin-bottom: 10px; font-size: 14px; padding-left: 5px;">
                  <strong style="color: #f97316;">Consider professional installation</strong>
                  <p style="margin: 3px 0 0 0; color: #666;">For critical items like gates and furniture anchors, professional installation ensures proper security.</p>
                </li>
                <li style="margin-bottom: 10px; font-size: 14px; padding-left: 5px;">
                  <strong style="color: #f97316;">Establish a regular safety check routine</strong>
                  <p style="margin: 3px 0 0 0; color: #666;">Re-evaluate safety measures monthly as your child develops new abilities.</p>
                </li>
                <li style="margin-bottom: 0; font-size: 14px; padding-left: 5px;">
                  <strong style="color: #f97316;">Share this report</strong>
                  <p style="margin: 3px 0 0 0; color: #666;">Make sure all caregivers are aware of the identified hazards and safety protocols.</p>
                </li>
              </ol>
            </div>
            
            ${notificationPreferences || subscribedToNewsletter ? `
              <div style="background-color: #fff7ed; padding: 18px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #f97316; box-shadow: 0 2px 5px rgba(0,0,0,0.05);">
                ${notificationPreferences ? `
                <h3 style="margin-top: 0; color: #f97316; font-size: 16px; display: flex; align-items: center;">
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 8px;"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>
                  Your Growth-Based Safety Updates
                </h3>
                <p style="margin-bottom: ${subscribedToNewsletter ? '15px' : '0'}; font-size: 14px; line-height: 1.5;">
                  We'll send you personalized safety recommendations as your child reaches key developmental milestones. Each stage brings new abilities—and new safety considerations. Our AI will tailor advice based on your child's age and environment.
                </p>
                ` : ''}
                ${subscribedToNewsletter ? `
                <h3 style="margin-top: 0; color: #f97316; font-size: 16px; display: flex; align-items: center;">
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 8px;"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>
                  Your Safety Newsletter Subscription
                </h3>
                <p style="margin-bottom: 0; font-size: 14px; line-height: 1.5;">
                  You'll receive our monthly safety newsletter with seasonal safety tips, product recalls, expert advice, and the latest childproofing techniques based on current research.
                </p>
                ` : ''}
              </div>
            ` : ''}
            
            <div style="margin: 20px 0; padding: 20px; border-radius: 8px; border: 1px solid #fed7aa; text-align: center; background-color: #fff7ed; box-shadow: 0 2px 5px rgba(0,0,0,0.05);">
              <h3 style="margin-top: 0; color: #f97316; font-size: 16px; display: flex; align-items: center; justify-content: center;">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 8px;"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>
                Questions or Feedback?
              </h3>
              <p style="margin-bottom: 12px; font-size: 14px; line-height: 1.5;">We'd love to hear from you! Reach out with any questions about your safety report.</p>
              <p style="margin-bottom: 15px;"><a href="mailto:info@babyproofnow.com" style="color: #f97316; font-weight: bold; text-decoration: none;">info@babyproofnow.com</a></p>
              
              <div style="margin: 15px 0; border-top: 1px dashed #fed7aa; padding-top: 15px;">
                <p style="margin-bottom: 10px; font-weight: 500; font-size: 14px;">Share This Report:</p>
                <div style="text-align: center; margin: 0 auto;">
                  <a href="mailto:?subject=BabyProofNow%20Safety%20Report&body=I%20just%20completed%20my%20BabyProofNow%20assessment%20and%20thought%20you%20might%20find%20it%20useful.%20Get%20yours%20at%20https://babyproofnow.com" target="_blank" class="share-button" style="display: inline-block; margin: 5px; width: 120px; text-align: center;">Email to a Friend</a>
                  <a href="https://bsky.app/intent/compose?text=I%20just%20completed%20my%20BabyProofNow%20assessment%20and%20identified%20key%20safety%20hazards%20in%20my%20home.%20Get%20yours%20at%20https://babyproofnow.com%20Highly%20recommended%20for%20parents!" target="_blank" class="share-button" style="display: inline-block; margin: 5px; width: 120px; text-align: center;">Bluesky</a>
                  <a href="https://twitter.com/intent/tweet?text=I%20just%20completed%20my%20BabyProofNow%20safety%20assessment%20and%20identified%20key%20hazards%20in%20my%20home.%20Get%20yours%20at%20https://babyproofnow.com%20Highly%20recommended%20for%20parents!" target="_blank" class="share-button" style="display: inline-block; margin: 5px; width: 120px; text-align: center;">X (Twitter)</a>
                </div>
              </div>
            </div>
            
            <div class="footer" style="margin-top: 25px; text-align: center; font-size: 12px; color: #666; border-top: 1px solid #fed7aa; padding-top: 15px;">
              <p style="margin-bottom: 10px; font-size: 12px; line-height: 1.5;">This report is provided as a guide and does not substitute for professional safety consultation. Always use your judgment and consult pediatric safety experts for your specific situation.</p>
              <p style="margin-bottom: 12px; font-size: 12px;">© ${new Date().getFullYear()} BabyProofNow. All rights reserved.</p>
              <p style="margin-bottom: 12px; font-size: 12px;"><a href="https://babyproofnow.com" style="color: #f97316; text-decoration: underline; font-weight: 500;" rel="notrack">Visit us at babyproofnow.com</a></p>
              <p>
                <a href="#" style="color: #f97316; text-decoration: none; margin: 0 10px; font-size: 12px; font-weight: 500;">Terms</a> | 
                <a href="#" style="color: #f97316; text-decoration: none; margin: 0 10px; font-size: 12px; font-weight: 500;">Privacy</a> | 
                <a href="#" style="color: #f97316; text-decoration: none; margin: 0 10px; font-size: 12px; font-weight: 500;">Contact</a>
              </p>
            </div>
          </body>
        </html>
      `,
    };

    console.log('Sending email via SendGrid...');
    try {
      // Add PDF attachment if generated successfully
      if (pdfPath) {
        try {
          const pdfContent = fs.readFileSync(pdfPath);
          const base64PDF = pdfContent.toString('base64');
          
          // Add attachment to the email
          msg.attachments = [{
            content: base64PDF,
            filename: 'BabyProofNow_Safety_Report.pdf',
            type: 'application/pdf',
            disposition: 'attachment'
          }];
          
          console.log('PDF attachment added to email');
        } catch (attachmentError) {
          console.error('Error attaching PDF to email:', attachmentError);
          // Continue sending email without attachment
        }
      }
      
      const response = await sgMail.send(msg);
      console.log(`Email sent successfully! Status code: ${response[0]?.statusCode}`);
      console.log(`Message ID: ${response[0]?.headers['x-message-id'] || 'Unknown'}`);
      
      // Clean up the temporary PDF file
      if (pdfPath && fs.existsSync(pdfPath)) {
        try {
          fs.unlinkSync(pdfPath);
          console.log('Temporary PDF file deleted');
        } catch (cleanupError) {
          console.error('Error cleaning up PDF file:', cleanupError);
        }
      }
      
      return true;
    } catch (sendError: any) {
      // Log detailed SendGrid API error information
      console.error('SendGrid API error:');
      
      if (sendError.response) {
        console.error(`Status code: ${sendError.response.statusCode}`);
        console.error('Error body:', sendError.response.body);
        
        // Check for common SendGrid issues
        if (sendError.response.statusCode === 403) {
          console.error('AUTHORIZATION ERROR: Your SendGrid API key may not have the correct permissions');
        } else if (sendError.response.statusCode === 401) {
          console.error('AUTHENTICATION ERROR: Your SendGrid API key may be invalid');
        } else if (sendError.response.body && sendError.response.body.errors) {
          console.error('Specific errors:');
          sendError.response.body.errors.forEach((err: any) => {
            console.error(`- ${err.message} (${err.field || 'unknown field'})`);
          });
        }
      } else {
        console.error('Network or connection error:', sendError.message);
      }
      
      throw new Error(`Failed to send email via SendGrid: ${sendError.message || 'Unknown error'}`);
    }
  } catch (error) {
    console.error('SendGrid email preparation error:', error);
    throw new Error(`Failed to send email: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}
