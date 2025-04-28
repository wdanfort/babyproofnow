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
    
    case 'nursery':
      return 'Nurseries require special attention to sleep safety, furniture stability, and choking hazards. According to the American Academy of Pediatrics, sleep-related issues are the leading cause of death for infants 1-12 months. Proper crib setup, furniture anchoring, and removing strangulation hazards like window cords are essential for nursery safety.';
    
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
    console.log("SendGrid API key configured successfully - tracking disabled per email");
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
  professionalInstallation?: {
    zipCode: string;
  };
}

// Helper function to format room type strings
function formatRoomType(roomType: string): string {
  // Handle multiple room types separated by commas
  if (roomType.includes(',')) {
    return roomType.split(',')
      .map(room => formatRoomType(room.trim()))
      .join(', ');
  }
  
  // Split by underscore and capitalize each word
  return roomType
    .replace(/_/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
}

// Helper function to format child age for display
function formatChildAge(age: string | null | undefined): string {
  if (!age) return 'Not specified';
  return age;
}

// Helper function to format development stage for display
function formatDevelopmentStage(stage: string | null | undefined): string {
  if (!stage) return 'Not specified';
  
  // Capitalize first letter and replace underscores with spaces
  return stage
    .replace(/_/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
}

// Helper function to format home type for display
function formatHomeType(type: string | null | undefined): string {
  if (!type) return 'Not specified';
  
  switch (type.toLowerCase()) {
    case 'house': return 'House';
    case 'apartment': return 'Apartment';
    case 'townhouse': return 'Townhouse';
    case 'condo': return 'Condominium';
    case 'mobile_home': return 'Mobile Home';
    default: return type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }
}

// Main function to send safety report by email
export async function sendSafetyReport({
  to,
  analyses,
  subscribedToNewsletter,
  firstName = '',
  lastName = '',
  notificationPreferences = true,
  childInfo,
  professionalInstallation
}: SendReportParams): Promise<boolean> {
  try {
    if (!hasSendGridKey) {
      console.error("Cannot send safety report: SendGrid API key not configured");
      return false;
    }
    
    console.log(`Preparing to send email report to ${to} with ${analyses.length} analyses`);
    
    // Generate PDF report
    console.log('Generating PDF report...');
    const pdfFilePath = await generateSafetyReportPdf(analyses, './tmp', childInfo, professionalInstallation);
    console.log(`PDF report generated successfully at: ${pdfFilePath}`);
    
    // Group analyses by room type
    const roomAnalysesMap = new Map<string, Analysis[]>();
    
    analyses.forEach(analysis => {
      const roomType = analysis.room_type;
      if (!roomAnalysesMap.has(roomType)) {
        roomAnalysesMap.set(roomType, []);
      }
      roomAnalysesMap.get(roomType)?.push(analysis);
    });
    
    // Generate HTML for each room's analysis
    const roomsHtml = Array.from(roomAnalysesMap.entries())
      .map(([roomType, roomAnalyses]) => {
        // Format room type for display (change underscores to spaces, capitalize)
        const roomTypeFormatted = formatRoomType(roomType);
        
        // Sort hazards by risk level (highest first) and filter out removed hazards
        const allHazards = roomAnalyses.flatMap(analysis => {
          return (analysis.hazards || []).filter(hazard => {
            // Skip hazards that are marked for removal via feedback
            return !hazard.feedback || hazard.feedback !== 'remove';
          });
        });
        
        // Skip rooms with no hazards
        if (allHazards.length === 0) return '';
        
        const sortedHazards = [...allHazards].sort((a, b) => 
          (b.risk_level || 0) - (a.risk_level || 0)
        );
        
        // Generate HTML for each hazard
        const hazardsHtml = sortedHazards.map(hazard => {
          // Generate affiliate product link if available
          let affiliateLink = '';
          if (hazard.affiliate_product) {
            // Determine which Amazon link to use based on type
            let amazonUrl = '';
            switch(hazard.affiliate_product.type) {
              case 'baby_gate_pressure':
                amazonUrl = 'https://amzn.to/42n0IMP';
                break;
              case 'magnetic_cabinet_latch':
                amazonUrl = 'https://amzn.to/3Yfykvd';
                break;
              case 'outlet_cover':
                amazonUrl = 'https://amzn.to/4jqtljj';
                break;
              case 'corner_protector':
                amazonUrl = 'https://amzn.to/4i9vBdO';
                break;
              case 'baby_gate_stairs':
                amazonUrl = 'https://amzn.to/4cmiiVW';
                break;
              case 'appliance_lock':
                amazonUrl = 'https://amzn.to/3Rv7cEJ';
                break;
              case 'toilet_lock':
                amazonUrl = 'https://amzn.to/43Mh7wP';
                break;
              case 'stove_knob_lock':
                amazonUrl = 'https://amzn.to/3YoL6Y1';
                break;
              case 'furniture_anchor':
                amazonUrl = 'https://amzn.to/42n15XJ';
                break;
              default:
                amazonUrl = 'https://amazon.com';
            }
            
            affiliateLink = `
            <div style="margin-top: 10px; display: block;">
              <a href="${amazonUrl}" target="_blank" style="display: inline-block; font-size: 13px; background-color: #fff7ed; text-decoration: none; color: #ea580c; padding: 5px 10px; border: 1px solid #fed7aa; border-radius: 4px;">
                <span style="display: flex; align-items: center;">
                  <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 5px;"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>
                  ${hazard.affiliate_product.description}
                </span>
              </a>
            </div>
            <p style="margin: 5px 0 0 0; font-size: 10px; color: #666; font-style: italic;">
              As an Amazon Associate I earn from qualifying purchases
            </p>
          `;
          }
          
          // Get timing estimate based on risk level
          let fixTimeEstimate;
          if (hazard.risk_level >= 8) {
            fixTimeEstimate = "Fix today";
          } else if (hazard.risk_level >= 4) {
            fixTimeEstimate = "Fix this week";
          } else {
            fixTimeEstimate = "Fix when possible";
          }
          
          // Get risk level class and text
          let riskLevelClass = hazard.risk_level >= 8 ? 'risk-high' : (hazard.risk_level >= 4 ? 'risk-medium' : 'risk-low');
          let riskLevelText = hazard.risk_level >= 8 ? 'High' : (hazard.risk_level >= 4 ? 'Medium' : 'Low');
          
          return `
          <div style="margin-bottom: 18px; border: 1px solid ${hazard.risk_level >= 8 ? '#fecaca' : (hazard.risk_level >= 4 ? '#fed7aa' : '#bbf7d0')}; border-radius: 6px; overflow: hidden; background-color: white;">
            <div style="background-color: ${hazard.risk_level >= 8 ? '#fee2e2' : (hazard.risk_level >= 4 ? '#ffedd5' : '#dcfce7')}; padding: 10px 12px; border-bottom: 1px solid ${hazard.risk_level >= 8 ? '#fecaca' : (hazard.risk_level >= 4 ? '#fed7aa' : '#bbf7d0')}; display: flex; justify-content: space-between; align-items: center;">
              <p style="margin: 0; color: #333; font-weight: 600; font-size: 14px;">${hazard.description}</p>
              <span style="font-size: 15px; font-weight: bold; color: ${hazard.risk_level >= 8 ? '#ef4444' : (hazard.risk_level >= 4 ? '#f97316' : '#22c55e')}; white-space: nowrap;">${riskLevelText}</span>
            </div>
            <div style="padding: 12px;">
              <div style="display: block; margin-bottom: 10px;">
                <div style="font-size: 13px; display: inline-block; background-color: ${hazard.risk_level >= 7 ? '#fef2f2' : (hazard.risk_level >= 4 ? '#fff7ed' : '#f0fdf4')}; padding: 4px 10px; border-radius: 4px; color: ${hazard.risk_level >= 7 ? '#b91c1c' : (hazard.risk_level >= 4 ? '#c2410c' : '#15803d')}; font-weight: 500; margin-bottom: 8px;">
                  ${fixTimeEstimate}
                </div>
              </div>
              <p style="margin: 8px 0 10px 0; color: #4b5563; font-size: 13px; line-height: 1.5;">
                <strong>Action needed:</strong> ${hazard.recommendation}
                ${hazard.gate_width_inches ? `<br><br><strong style="color: #f97316;">Gate width:</strong> ${hazard.gate_width_inches} inches (${
                  hazard.gate_width_inches < 24 
                    ? 'You may need an extra-narrow gate' 
                    : hazard.gate_width_inches <= 48 
                    ? 'Standard pressure gate will fit' 
                    : hazard.gate_width_inches <= 60 
                    ? 'Extra-wide gate recommended' 
                    : 'Custom solution may be needed'
                })` : ''}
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
        
        // Get risk level text for room
        const roomRiskLevelText = avgRiskLevel >= 8 ? 'High' : (avgRiskLevel >= 4 ? 'Medium' : 'Low');
        
        return `
          <div id="${roomType}" style="margin-bottom: 30px; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 5px rgba(0,0,0,0.05);">
            <div style="background-color: ${avgRiskLevel >= 8 ? '#fee2e2' : (avgRiskLevel >= 4 ? '#ffedd5' : '#dcfce7')}; 
                        border-bottom: 2px solid ${avgRiskLevel >= 8 ? '#fecaca' : (avgRiskLevel >= 4 ? '#fed7aa' : '#bbf7d0')}; 
                        color: #333; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center;">
              <div>
                <h2 style="margin: 0; font-size: 18px;">${roomTypeFormatted}</h2>
                <p style="margin: 3px 0 0 0; font-size: 13px;">Found ${sortedHazards.length} hazard${sortedHazards.length !== 1 ? 's' : ''}</p>
              </div>
              <div style="font-size: 20px; font-weight: bold; color: ${avgRiskLevel >= 8 ? '#ef4444' : (avgRiskLevel >= 4 ? '#f97316' : '#22c55e')};">
                ${roomRiskLevelText}
              </div>
            </div>
            <div style="padding: 16px;">
              <div style="margin-bottom: 10px; padding-bottom: 10px; border-bottom: 1px solid #e5e7eb;">
                <div style="font-size: 14px; color: #4b5563; line-height: 1.5;">
                  ${getRoomSafetyContext(roomType)}
                </div>
              </div>
              
              <div>
                ${hazardsHtml}
              </div>
            </div>
          </div>
        `;
      }).join('');
    
    // Extract gate measurements from analyses
    const gateHazards = analyses.flatMap(analysis => {
      return (analysis.hazards || []).filter(hazard => {
        // Skip hazards that are marked for removal
        if (hazard.feedback === 'remove') {
          console.log(`Skipping gate hazard marked for removal: ${hazard.description}`);
          return false;
        }
        
        // Check if this is a gate-related hazard with measurements
        const isGateHazard = (
          (hazard.affiliate_product?.type === 'baby_gate_pressure' || 
          hazard.affiliate_product?.type === 'baby_gate_stairs') ||
          (hazard.recommendation?.toLowerCase().includes('gate') || 
          hazard.description?.toLowerCase().includes('gate'))
        );
        
        // Log info about gate measurements for debugging
        if (isGateHazard) {
          console.log(`Email gate hazard check: "${hazard.description}" has width: ${hazard.gate_width_inches || 'none'}`);
        }
        
        // Only include gates with valid measurements
        return isGateHazard && hazard.gate_width_inches && hazard.gate_width_inches > 0;
      }).map(hazard => ({
        ...hazard,
        roomType: analysis.room_type
      }));
    });
    
    // Group gates by room type
    const roomGateMap = new Map();
    gateHazards.forEach(hazard => {
      const roomType = hazard.roomType || 'unknown';
      if (!roomGateMap.has(roomType)) {
        roomGateMap.set(roomType, []);
      }
      roomGateMap.get(roomType).push(hazard);
    });
    
    // Generate gate measurements HTML
    let gateMeasurementsHTML = '';
    if (gateHazards.length > 0) {
      gateMeasurementsHTML = `
        <h2 style="color: #f97316; margin-top: 30px; border-bottom: 2px solid #f97316; padding-bottom: 8px;">Gate Measurements</h2>
        <div style="margin: 20px 0; background-color: #fff7ed; padding: 20px; border-radius: 8px; border: 1px solid #fed7aa;">
          <p style="margin-top: 0; margin-bottom: 15px;">Based on your photos, we've identified the following gate measurements needed for your home:</p>
          
          <div style="margin-top: 15px;">
      `;
      
      Array.from(roomGateMap.entries()).forEach(([roomType, gates]) => {
        const roomTypeFormatted = formatRoomType(roomType);
        
        gateMeasurementsHTML += `
          <div style="margin-bottom: 20px;">
            <h3 style="margin-top: 0; color: #333; font-size: 16px;">${roomTypeFormatted}:</h3>
            <div style="padding-left: 15px;">
        `;
        
        gates.forEach((gate: any) => {
          const location = gate.description.replace(/gate/i, '').trim() || 'Gate opening';
          let gateTypeRecommendation = '';
          
          if (gate.gate_width_inches < 24) {
            gateTypeRecommendation = 'You need an extra-narrow gate';
          } else if (gate.gate_width_inches <= 48) {
            gateTypeRecommendation = 'Standard pressure gate will fit';
          } else if (gate.gate_width_inches <= 60) {
            gateTypeRecommendation = 'Extra-wide gate recommended';
          } else {
            gateTypeRecommendation = 'Custom solution may be needed';
          }
          
          gateMeasurementsHTML += `
            <div style="margin-bottom: 12px; border-left: 3px solid #fdba74; padding-left: 10px;">
              <div style="font-size: 15px;">
                <span style="color: #ea580c; font-weight: bold;">${gate.gate_width_inches} inches</span> 
                <span style="color: #666;">- ${location}</span>
              </div>
              <div style="font-size: 13px; color: #666; margin-top: 3px;">${gateTypeRecommendation}</div>
            </div>
          `;
        });
        
        gateMeasurementsHTML += `
            </div>
          </div>
        `;
      });
      
      gateMeasurementsHTML += `
          </div>
          <p style="font-size: 13px; margin-top: 15px; color: #666;">
            <strong>Note:</strong> When purchasing gates, select a size slightly wider than your measured opening (usually by 1-2 inches) to ensure a proper fit. 
            For stairways, always use wall-mounted gates at the top of stairs, never pressure-mounted gates.
          </p>
        </div>
      `;
    }

    // Build email HTML
    const emailHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Your BabyProofNow Safety Report</title>
        <style>
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            color: #333;
            line-height: 1.5;
            margin: 0;
            padding: 0;
          }
          .container {
            max-width: 660px;
            margin: 0 auto;
          }
          .header {
            background-color: #f97316;
            color: white;
            text-align: center;
            padding: 25px 15px;
          }
          h1, h2, h3, h4 {
            margin-top: 0;
            color: #111827;
          }
          .box {
            background-color: #fff;
            border-radius: 8px;
            border: 1px solid #e5e7eb;
            padding: 20px;
            margin-bottom: 20px;
          }
          .risk {
            display: flex;
            align-items: center;
          }
          .risk-badge {
            font-weight: bold;
            border-radius: 9999px;
            padding: 2px 10px;
            margin-right: 6px;
            font-size: 14px;
          }
          .risk-high {
            background-color: #fee2e2;
            color: #b91c1c;
          }
          .risk-medium {
            background-color: #ffedd5;
            color: #c2410c;
          }
          .risk-low {
            background-color: #dcfce7;
            color: #15803d;
          }
          .footer {
            font-size: 12px;
            color: #6b7280;
            text-align: center;
            padding: 10px;
            border-top: 1px solid #e5e7eb;
          }
          .category-header {
            margin: 0;
            padding: 5px 15px;
            background-color: #f8fafc;
            border-left: 3px solid #f97316;
            font-size: 16px;
            color: #f97316;
          }
          .checklist-item {
            margin: 0 0 5px 0;
            padding-left: 25px;
            position: relative;
            font-size: 14px;
          }
          .checklist-item:before {
            content: "□";
            position: absolute;
            left: 0;
            top: 0;
            font-size: 18px;
            color: #f97316;
          }
          @media (max-width: 600px) {
            .container {
              width: 100%;
            }
            .header {
              padding: 15px 10px;
            }
            h1 {
              font-size: 24px;
            }
          }
          .top-fix {
            padding: 15px;
            border-left: 3px solid #ef4444;
          }
          .share-button {
            background-color: #f97316;
            color: white;
            text-decoration: none;
            padding: 8px 12px;
            border-radius: 4px;
            font-size: 13px;
            font-weight: 500;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1 style="margin: 0 0 10px 0; font-size: 28px;">Your Baby Safety Report</h1>
            <p style="margin: 0; font-size: 16px;">Custom hazard analysis and safety recommendations</p>
          </div>
          
          <div style="padding: 25px 15px; background-color: white;">
            ${(() => {
              return `
              <div class="box" style="border-left: 4px solid #f97316;">
                <h2 style="margin-top: 0; color: #f97316;">Safety Snapshot</h2>
                <div style="margin-bottom: 15px;">
                  <div style="display: flex; flex-wrap: wrap; gap: 15px;">
                    <div style="flex: 1; min-width: 150px;">
                      <div style="font-size: 14px; color: #6b7280; margin-bottom: 3px;">Analyzed</div>
                      <div style="font-size: 18px; font-weight: bold; color: #111827;">
                        ${analyses.length} ${analyses.length === 1 ? 'Room' : 'Rooms'}
                      </div>
                      <div style="font-size: 13px; color: #6b7280;">
                        ${Array.from(roomAnalysesMap.keys()).map(room => formatRoomType(room)).join(', ')}
                      </div>
                    </div>
                    
                    <div style="flex: 1; min-width: 150px;">
                      <div style="font-size: 14px; color: #6b7280; margin-bottom: 3px;">Overall Risk Level</div>
                      <div style="font-size: 24px; font-weight: bold; color: ${
                        analyses.length > 0 
                          ? (
                              // Average risk level across all analyses
                              (() => {
                                const avgRisk = Math.round(
                                  analyses.reduce((sum, a) => sum + a.risk_level, 0) / analyses.length
                                );
                                return avgRisk >= 8 ? '#ef4444' : (avgRisk >= 4 ? '#f97316' : '#22c55e');
                              })()
                            ) 
                          : '#6b7280'
                      };">
                        ${
                          analyses.length > 0 
                            ? (() => {
                                const avgRisk = Math.round(
                                  analyses.reduce((sum, a) => sum + a.risk_level, 0) / analyses.length
                                );
                                return avgRisk >= 8 ? 'High' : (avgRisk >= 4 ? 'Medium' : 'Low');
                              })()
                            : 'N/A'
                        }
                      </div>
                      <div style="font-size: 13px; color: #6b7280;">
                        ${
                          analyses.length > 0 
                            ? (() => {
                                const avgRisk = Math.round(
                                  analyses.reduce((sum, a) => sum + a.risk_level, 0) / analyses.length
                                );
                                return avgRisk >= 8 
                                  ? 'Immediate action recommended' 
                                  : (avgRisk >= 4 
                                      ? 'Action recommended soon' 
                                      : 'Minor improvements needed');
                              })()
                            : 'No rooms analyzed'
                        }
                      </div>
                    </div>
                    
                    ${childInfo ? `
                    <div style="flex: 1; min-width: 150px;">
                      <div style="font-size: 14px; color: #6b7280; margin-bottom: 3px;">Child Info</div>
                      <div style="font-size: 13px; line-height: 1.5;">
                        <div><span style="color: #6b7280;">Age:</span> <span style="font-weight: 500;">${formatChildAge(childInfo.childAge)}</span></div>
                        <div><span style="color: #6b7280;">Stage:</span> <span style="font-weight: 500;">${formatDevelopmentStage(childInfo.developmentStage)}</span></div>
                        <div><span style="color: #6b7280;">Home:</span> <span style="font-weight: 500;">${formatHomeType(childInfo.homeType)}</span></div>
                      </div>
                    </div>
                    ` : ''}
                  </div>
                </div>
                <div style="padding: 15px; background-color: #f9fafb; border-radius: 6px; font-size: 14px;">
                  <p style="margin: 0 0 10px 0; font-weight: 500;">
                    Hello ${firstName ? firstName : 'there'},
                  </p>
                  <p style="margin: 0 0 10px 0;">
                    Thanks for using BabyProofNow to assess your home's safety. We've analyzed your photos and identified ${
                      analyses.flatMap(a => a.hazards).length
                    } potential hazards across ${
                      Array.from(roomAnalysesMap.keys()).length
                    } room types.
                  </p>
                  <p style="margin: 0;">
                    As your child grows and develops new abilities, their safety needs will change. We recommend re-running this analysis in 3-6 months to get updated safety recommendations tailored to your child's development stage.
                  </p>
                  ${subscribedToNewsletter ? `
                  <p style="margin: 0; font-size: 14px; line-height: 1.5; background-color: #fef3c7; padding: 8px; border-left: 3px solid #f97316; color: #78350f;">
                    <strong>Follow-up Emails:</strong> You've opted in to receive safety reminders. We'll reach out in a few months with updated safety guidance as your child grows.
                  </p>
                  ` : ''}
                </div>
                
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
                  
                  // First, identify all removed product types to exclude them completely
                  const removedProductTypes = new Set<string>();
                  
                  analyses.forEach(analysis => {
                    const hazards = analysis.hazards || [];
                    hazards.forEach((hazard: any) => {
                      if (hazard.feedback === 'remove' && hazard.affiliate_product?.type) {
                        removedProductTypes.add(hazard.affiliate_product.type);
                        console.log(`Email: Marking product type "${hazard.affiliate_product.type}" as removed because hazard was trash-canned`);
                      }
                    });
                  });
                  
                  analyses.forEach(analysis => {
                    const hazards = analysis.hazards || [];
                    hazards.forEach((hazard: any) => {
                      // Skip hazards that are marked for removal
                      if (hazard.feedback === 'remove') {
                        return;
                      }
                      
                      if (hazard.affiliate_product && hazard.affiliate_product.type) {
                        // Skip if this product type was removed elsewhere
                        if (removedProductTypes.has(hazard.affiliate_product.type)) {
                          console.log(`Email: Filtering out product ${hazard.affiliate_product.type} because it was removed in another hazard`);
                          return;
                        }
                        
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
                            console.log(`Email: Adding product ${type} to recommendations`);
                          }
                        }
                      }
                    });
                  });
                  
                  // No longer adding default products when none are found
                  console.log(`Email template found ${productMap.size} affiliate products`);
                  
                  if (productMap.size === 0) {
                    return ''; // Don't show any products section
                  }
                  
                  // Limit to max 3 products in Safety Snapshot
                  const topProducts = Array.from(productMap.values()).slice(0, 3);
                  
                  return `
                  <div style="margin-top: 20px; border-top: 1px solid #e5e7eb; padding-top: 12px;">
                    <p style="margin: 0 0 12px 0; font-weight: bold; font-size: 14px;">Recommended Safety Products:</p>
                    <div style="display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 10px;">
                      ${topProducts.map(({ product, count }) => {
                        // Determine which Amazon link to use based on type
                        let amazonUrl = '';
                        switch(product.type) {
                          case 'baby_gate_pressure':
                            amazonUrl = 'https://amzn.to/42n0IMP';
                            break;
                          case 'magnetic_cabinet_latch':
                            amazonUrl = 'https://amzn.to/3Yfykvd';
                            break;
                          case 'outlet_cover':
                            amazonUrl = 'https://amzn.to/4jqtljj';
                            break;
                          case 'corner_protector':
                            amazonUrl = 'https://amzn.to/4i9vBdO';
                            break;
                          case 'baby_gate_stairs':
                            amazonUrl = 'https://amzn.to/4cmiiVW';
                            break;
                          case 'appliance_lock':
                            amazonUrl = 'https://amzn.to/3Rv7cEJ';
                            break;
                          case 'toilet_lock':
                            amazonUrl = 'https://amzn.to/43Mh7wP';
                            break;
                          case 'stove_knob_lock':
                            amazonUrl = 'https://amzn.to/3YoL6Y1';
                            break;
                          case 'furniture_anchor':
                            amazonUrl = 'https://amzn.to/42n15XJ';
                            break;
                          default:
                            amazonUrl = 'https://amazon.com';
                        }
                        
                        return `
                        <div style="flex: 1; min-width: 150px; border: 1px solid #e5e7eb; border-radius: 6px; overflow: hidden; background-color: white; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
                          <div style="background-color: #fff7ed; border-bottom: 1px solid #fed7aa; padding: 8px 10px;">
                            <h4 style="margin: 0; font-size: 14px; color: #f97316;">${product.description}</h4>
                          </div>
                          <div style="padding: 10px;">
                            <a href="${amazonUrl}" target="_blank" style="display: block; background-color: #f97316; color: white; text-decoration: none; padding: 6px 10px; border-radius: 4px; font-size: 12px; font-weight: 500; text-align: center;">Buy on Amazon</a>
                          </div>
                        </div>
                      `;
                      }).join('')}
                    </div>
                    <p style="margin: 5px 0 0 0; font-size: 11px; color: #666; font-style: italic;">
                      As an Amazon Associate I earn from qualifying purchases
                    </p>
                  </div>`;
                })()}
              </div>`;
            })()}

            <h2 style="color: #f97316; margin-top: 30px; border-bottom: 2px solid #f97316; padding-bottom: 8px;">Room-by-Room Action Plan</h2>
            
            ${(() => {
              // Find the highest risk room
              let highestRiskRoom = { roomType: '', avgRiskLevel: 0 };
              
              // Go through analyses grouped by room type to find the highest risk
              Array.from(roomAnalysesMap.entries()).forEach(([roomType, roomAnalyses]) => {
                // Filter out hazards that are marked for removal
                const allHazards = roomAnalyses.flatMap(analysis => {
                  return (analysis.hazards || []).filter(hazard => {
                    return !hazard.feedback || hazard.feedback !== 'remove';
                  });
                });
                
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
                const roomTypeFormatted = formatRoomType(highestRiskRoom.roomType);
                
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
            
            ${gateMeasurementsHTML}
            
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
            
            ${notificationPreferences || subscribedToNewsletter || (professionalInstallation && professionalInstallation.zipCode) ? `
              <div style="background-color: #fff7ed; padding: 18px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #f97316; box-shadow: 0 2px 5px rgba(0,0,0,0.05);">
                ${professionalInstallation && professionalInstallation.zipCode ? `
                <h3 style="margin-top: 0; color: #f97316; font-size: 16px; display: flex; align-items: center;">
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 8px;"><path d="M14 6l-4.9 5L6 8.5 7.5 7l1.6 1.5L12.5 4.5 14 6z"></path><path d="M22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v6z"></path></svg>
                  Professional Installation Services <span style="font-size: 12px; background-color: #dbeafe; color: #2563eb; padding: 2px 8px; border-radius: 4px; font-weight: normal; margin-left: 5px;">Coming Soon</span>
                </h3>
                <p style="margin-bottom: 15px; font-size: 14px; line-height: 1.5;">
                  Thank you for your interest in professional installation services in the <strong>${professionalInstallation.zipCode}</strong> area. When this service launches, we'll connect you with trusted partners who can provide a second opinion or installation help for the safety products recommended in this report.
                </p>
                <div style="padding: 8px; background-color: #fef3c7; border-left: 3px solid #f97316; margin-bottom: 15px; font-size: 13px; color: #78350f;">
                  <strong>Why consider professional installation:</strong> Professional installers ensure proper mounting of gates, anchors, and other safety equipment. They can spot hazards you might miss and recommend additional safety measures based on their experience with many families.
                </div>
                ` : ''}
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
                  <a href="https://twitter.com/intent/tweet?text=I%20just%20completed%20my%20BabyProofNow%20safety%20assessment%20and%20identified%20key%20hazards%20in%20my%20home.%20Get%20yours%20at%20https://babyproofnow.com%20Highly%20recommended%20for%20parents!" target="_blank" class="share-button" style="display: inline-block; margin: 5px; width: 120px; text-align: center;">Twitter</a>
                </div>
              </div>
            </div>
            
          </div>
          
          <div class="footer">
            <p>© ${new Date().getFullYear()} BabyProofNow. All rights reserved.</p>
            <p>This report is provided as a safety guide and should not replace professional safety consultation or medical advice.</p>
          </div>
        </div>
      </body>
      </html>
    `;
    
    console.log('Sending email via SendGrid...');
    
    // Read the PDF file
    const pdfAttachment = fs.readFileSync(pdfFilePath).toString('base64');
    console.log('PDF attachment added to email');
    
    // Send the email with PDF attachment
    const msg = {
      to: to,
      from: 'info@babyproofnow.com',
      subject: 'Your BabyProofNow Safety Report',
      html: emailHtml,
      attachments: [
        {
          content: pdfAttachment,
          filename: 'BabyProofNow_Safety_Report.pdf',
          type: 'application/pdf',
          disposition: 'attachment'
        }
      ],
      // Disable tracking specifically for this email to ensure all links work properly
      // This prevents SendGrid from rewriting our Amazon affiliate links
      trackingSettings: {
        clickTracking: {
          enable: false,
          enableText: false
        },
        openTracking: {
          enable: false
        },
        subscriptionTracking: {
          enable: false
        }
      }
    };
    
    const response = await sgMail.send(msg);
    console.log(`Email sent successfully! Status code: ${response[0].statusCode}`);
    console.log(`Message ID: ${response[0].headers['x-message-id']}`);
    
    // Clean up the temporary PDF file
    fs.unlinkSync(pdfFilePath);
    console.log('Temporary PDF file deleted');
    
    return true;
  } catch (error) {
    console.error('Error sending email:', error);
    return false;
  }
}