import sgMail from '@sendgrid/mail';
import { Analysis } from '@shared/schema';
import { AffiliateProduct, getAffiliateProductByType } from '@shared/affiliate-links';

// Function to provide safety context based on room type
function getRoomSafetyContext(roomType: string): string {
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
}

export async function sendSafetyReport({ to, analyses, subscribedToNewsletter, firstName, lastName, notificationPreferences = true }: SendReportParams): Promise<boolean> {
  // Check if SendGrid is configured properly before attempting to send email
  if (!hasSendGridKey) {
    console.error('Cannot send email: SendGrid API key is missing or invalid');
    throw new Error('SendGrid API key is not configured. Please provide a valid API key.');
  }
  
  try {
    console.log(`Preparing to send email report to ${to} with ${analyses.length} analyses`);
    
    // Format the analyses into a readable HTML format
    const analysesHtml = analyses.map((analysis) => {
      const roomTypeFormatted = analysis.room_type.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
      const riskLevelClass = analysis.risk_level >= 7 ? 'red' : (analysis.risk_level >= 4 ? 'orange' : 'green');
      
      // Format hazards
      const hazardsHtml = (analysis.hazards as any[]).map((hazard) => `
        <div style="margin-bottom: 15px;">
          <p style="margin: 0; color: #333; font-weight: 500;">⚠️ ${hazard.description}</p>
          <p style="margin: 5px 0 0 20px; color: #666;">
            <strong>Risk Level:</strong> <span style="color: ${hazard.risk_level >= 7 ? 'red' : (hazard.risk_level >= 4 ? 'orange' : 'green')};">${hazard.risk_level}/10</span>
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
      
      // Sort hazards by risk level (highest first)
      const sortedHazards = [...allHazards].sort((a: any, b: any) => b.risk_level - a.risk_level);
      
      // Format hazards
      const hazardsHtml = sortedHazards.map((hazard: any) => {
        // Check if there's an affiliate product link
        const affiliateLink = hazard.affiliate_product ? `
          <p style="margin: 6px 0 0 0;">
            <a href="${hazard.affiliate_product.link}" target="_blank" style="display: inline-block; background-color: #3b82f6; color: white; text-decoration: none; padding: 5px 10px; border-radius: 4px; font-size: 12px;">
              View ${hazard.affiliate_product.description} on Amazon
            </a>
          </p>
        ` : '';
        
        return `
        <div style="margin-bottom: 14px; border-left: 2px solid ${hazard.risk_level >= 7 ? '#ef4444' : (hazard.risk_level >= 4 ? '#f97316' : '#22c55e')}; padding-left: 12px;">
          <p style="margin: 0; color: #333; font-weight: 600; font-size: 14px;">⚠️ ${hazard.description}</p>
          <p style="margin: 3px 0 0 0; color: #666; font-size: 12px;">
            <strong>Risk Level:</strong> <span style="color: ${hazard.risk_level >= 7 ? '#ef4444' : (hazard.risk_level >= 4 ? '#f97316' : '#22c55e')}; font-weight: 600;">${hazard.risk_level}/10</span>
          </p>
          <p style="margin: 3px 0 0 0; color: #666; font-size: 13px;">
            <strong>Recommendation:</strong> ${hazard.recommendation}
          </p>
          ${affiliateLink}
          <p style="margin: 6px 0 0 0;">
            <label class="checklist-item" style="font-size: 12px;">Add to my safety to-do list</label>
          </p>
        </div>
      `;
      }).join('');

      // Calculate average risk level for this room
      const avgRiskLevel = Math.round(
        sortedHazards.reduce((sum: number, h: any) => sum + h.risk_level, 0) / sortedHazards.length
      );
      
      return `
        <div style="margin-bottom: 30px; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
          <div style="background-color: rgb(189, 227, 250); color: #333; padding: 10px 16px;">
            <h2 style="margin: 0; font-size: 18px;">${roomTypeFormatted}</h2>
            <p style="margin: 3px 0 0 0; font-size: 13px;">Overall Risk Level: <span style="font-weight: bold;">${avgRiskLevel}/10</span></p>
          </div>
          
          <div style="padding: 16px;">
            <h3 style="margin-top: 0; color: #4b5563; font-size: 16px;">Identified Hazards & Recommendations</h3>
            ${hazardsHtml}
            
            <div style="margin-top: 15px; background-color: #f8fafc; padding: 12px; border-radius: 4px;">
              <h4 style="margin-top: 0; color: #4b5563; font-size: 14px;">Safety Context for ${roomTypeFormatted}</h4>
              <p style="margin-bottom: 0; color: #4b5563; font-size: 13px;">
                ${getRoomSafetyContext(roomType)}
              </p>
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Create the email - use a valid sender email address
    // The from address must be a verified sender in your SendGrid account
    const msg = {
      to,
      from: 'wbdanforth@gmail.com', // This is a verified sender in SendGrid
      subject: 'Your BabyProofNow Safety Report',
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Your BabyProofNow Safety Report</title>
            <style>
              body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 800px; margin: 0 auto; padding: 20px; }
              .header { text-align: center; margin-bottom: 30px; }
              .logo { color: rgb(189, 227, 250); font-size: 24px; font-weight: bold; }
              .title-text { color: rgb(189, 227, 250); }
              .footer { margin-top: 30px; text-align: center; font-size: 12px; color: #666; border-top: 1px solid #eaeaea; padding-top: 15px; }
              .checklist-item { display: flex; align-items: flex-start; margin-bottom: 8px; }
              .checklist-item::before { content: ""; display: inline-block; width: 16px; height: 16px; border: 2px solid rgb(189, 227, 250); border-radius: 4px; margin-right: 8px; flex-shrink: 0; margin-top: 2px; }
              .checklist-item.checked::before { background-color: rgb(189, 227, 250); background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='20 6 9 17 4 12'%3E%3C/polyline%3E%3C/svg%3E"); background-position: center; background-repeat: no-repeat; }
              .category-header { background-color: rgb(189, 227, 250); color: #333; padding: 8px 12px; border-radius: 4px; font-weight: bold; }
              .share-button { display: inline-block; background-color: rgb(189, 227, 250); color: #333; padding: 6px 12px; margin: 0 4px; border-radius: 4px; text-decoration: none; }
            </style>
          </head>
          <body>
            <div class="header">
              <div class="logo">BabyProofNow</div>
              <p>AI-Powered Babyproofing Assistant</p>
            </div>
            
            <h1 style="text-align: center; margin-bottom: 15px; color: rgb(189, 227, 250);">Your Baby Safety Report</h1>
            
            <p style="font-size: 16px;">${firstName ? `Hello ${firstName}${lastName ? ' ' + lastName : ''}!` : 'Hello!'} Thank you for using BabyProofNow. Here is your comprehensive babyproofing safety analysis with personalized recommendations based on the photos you've shared, along with other tips we've found useful.</p>
            
            <div style="margin: 15px 0 25px; background-color: #f8fafc; padding: 15px; border-radius: 8px; border-left: 4px solid rgb(189, 227, 250);">
              <h3 style="margin-top: 0; color: #4b5563;">Analysis Summary</h3>
              <p style="margin-bottom: 5px;">
                • <strong>Rooms Analyzed:</strong> ${roomAnalysesMap.size}
              </p>
              <p style="margin-bottom: 5px;">
                • <strong>Photos Processed:</strong> ${analyses.length}
              </p>
              <p style="margin-bottom: 0;">
                • <strong>Overall Safety Score:</strong> ${
                  Math.round(analyses.reduce((sum, a) => sum + a.risk_level, 0) / analyses.length)
                }/10 risk level
              </p>
            </div>
            
            <h2 style="color: rgb(189, 227, 250); margin-top: 30px; border-bottom: 2px solid rgb(189, 227, 250); padding-bottom: 8px;">Room-by-Room Analysis</h2>
            
            <div style="margin: 20px 0;">
              ${roomsHtml}
            </div>
            
            <h2 style="color: rgb(189, 227, 250); margin-top: 30px; border-bottom: 2px solid rgb(189, 227, 250); padding-bottom: 8px;">Recommended Safety Products</h2>
            
            <div style="margin: 20px 0; background-color: #f0f9ff; padding: 20px; border-radius: 8px; border: 1px solid #bae6fd;">
              <p style="margin-top: 0; margin-bottom: 15px;">Based on our analysis, here are some safety products we recommend to address the hazards we identified:</p>
              
              <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 15px;">
                ${(() => {
                  // Extract unique affiliate products across all hazards
                  const productMap = new Map();
                  
                  analyses.forEach(analysis => {
                    const hazards = analysis.hazards || [];
                    hazards.forEach((hazard: any) => {
                      if (hazard.affiliate_product) {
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
                    });
                  });
                  
                  // If no affiliate products were found in hazards, add some common ones based on room types
                  if (productMap.size < 3) {
                    // Get unique room types from analyses
                    const roomTypes = new Set(analyses.map(a => a.room_type));
                    
                    // Map of common product recommendations by room type
                    const roomProductMap: Record<string, string[]> = {
                      'kitchen': ['stove_knob_lock', 'magnetic_cabinet_latch', 'corner_protector'],
                      'bathroom': ['toilet_lock', 'magnetic_cabinet_latch'],
                      'living_room': ['corner_protector', 'furniture_anchor', 'outlet_cover'],
                      'bedroom': ['furniture_anchor', 'outlet_cover', 'corner_protector'],
                      'nursery': ['furniture_anchor', 'outlet_cover', 'corner_protector', 'baby_gate_pressure'],
                      'hallway': ['baby_gate_pressure', 'outlet_cover'],
                      'stairs': ['baby_gate_stairs'],
                      'yard': ['baby_gate_pressure'],
                      'playroom': ['corner_protector', 'furniture_anchor', 'outlet_cover'],
                      'dining_room': ['corner_protector', 'furniture_anchor'],
                      'laundry': ['appliance_lock', 'magnetic_cabinet_latch', 'outlet_cover']
                    };
                    
                    // Add room-specific recommended products
                    roomTypes.forEach(roomType => {
                      const recommendedProducts = roomProductMap[roomType] || 
                                                 ['outlet_cover', 'magnetic_cabinet_latch', 'corner_protector', 'baby_gate_pressure'];
                      
                      recommendedProducts.forEach(type => {
                        if (!productMap.has(type)) {
                          const product = getAffiliateProductByType(type);
                          if (product) {
                            productMap.set(type, { product, count: 1 });
                          }
                        }
                      });
                    });
                    
                    // Always ensure we have at least 3 product recommendations by adding general ones if needed
                    if (productMap.size < 3) {
                      ['outlet_cover', 'magnetic_cabinet_latch', 'corner_protector', 'baby_gate_pressure', 'furniture_anchor']
                        .forEach(type => {
                          if (!productMap.has(type)) {
                            const product = getAffiliateProductByType(type);
                            if (product && productMap.size < 3) {
                              productMap.set(type, { product, count: 1 });
                            }
                          }
                        });
                    }
                  }
                  
                  return Array.from(productMap.values())
                    .map(({ product, count }) => `
                      <div style="border: 1px solid #e5e7eb; border-radius: 6px; overflow: hidden; background-color: white;">
                        <div style="background-color: rgb(189, 227, 250); padding: 8px 12px;">
                          <h3 style="margin: 0; font-size: 16px;">${product.description}</h3>
                        </div>
                        <div style="padding: 12px;">
                          ${count > 1 ? `<p style="margin-top: 0; margin-bottom: 8px; font-size: 13px;">Recommended in ${count} locations</p>` : ''}
                          <a href="${product.link}" target="_blank" style="display: inline-block; background-color: #3b82f6; color: white; text-decoration: none; padding: 8px 12px; border-radius: 4px; font-size: 14px;">View on Amazon</a>
                        </div>
                      </div>
                    `)
                    .join('');
                })()}
              </div>
              
              <p style="margin-top: 15px; font-size: 12px; color: #666; font-style: italic; text-align: center;">
                As an Amazon Associate I earn from qualifying purchases
              </p>
            </div>
            
            <h2 style="color: rgb(189, 227, 250); margin-top: 30px; border-bottom: 2px solid rgb(189, 227, 250); padding-bottom: 8px;">Your Custom Safety Checklist</h2>
            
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
            
            <div style="margin: 25px 0; background-color: #edf6fd; padding: 18px; border-radius: 8px; border-left: 4px solid rgb(189, 227, 250);">
              <h3 style="margin-top: 0; color: #333; font-size: 16px;">Did You Know? Baby Safety Facts</h3>
              <ul style="margin-bottom: 0; padding-left: 20px;">
                <li style="margin-bottom: 8px; font-size: 14px;">According to the CDC, unintentional injuries are the leading cause of death in children ages 0-4, with most incidents occurring in the home.</li>
                <li style="margin-bottom: 8px; font-size: 14px;">CPSC data shows that about 2,800 children are treated in emergency rooms annually for injuries related to tip-over incidents.</li>
                <li style="margin-bottom: 8px; font-size: 14px;">Window cord strangulation claims the lives of about one child per month in the United States, according to the Window Covering Safety Council.</li>
                <li style="margin-bottom: 0; font-size: 14px;">The good news: Most childhood injuries are preventable with proper safety measures and supervision.</li>
              </ul>
            </div>
            
            <div style="margin: 25px 0; background-color: #f8fafc; padding: 18px; border-radius: 8px; border-left: 4px solid rgb(189, 227, 250);">
              <h3 style="margin-top: 0; color: rgb(189, 227, 250); font-size: 16px;">Recommended Next Steps</h3>
              <ol style="margin-bottom: 0; padding-left: 20px;">
                <li style="margin-bottom: 8px; font-size: 14px;"><strong>Address high-risk hazards first</strong> - Focus on dangers with the highest risk levels in your report.</li>
                <li style="margin-bottom: 8px; font-size: 14px;"><strong>Create a safety shopping list</strong> - Use our recommendations to compile a list of safety products you'll need.</li>
                <li style="margin-bottom: 8px; font-size: 14px;"><strong>Consider professional installation</strong> - For items like gates and furniture anchors, professional installation ensures proper security.</li>
                <li style="margin-bottom: 8px; font-size: 14px;"><strong>Establish a regular safety check routine</strong> - Re-evaluate safety measures monthly as your child develops new abilities.</li>
                <li style="margin-bottom: 0; font-size: 14px;"><strong>Share this report</strong> - Make sure all caregivers are aware of the identified hazards and safety protocols.</li>
              </ol>
            </div>
            
            ${notificationPreferences || subscribedToNewsletter ? `
              <div style="background-color: #edf6fd; padding: 16px; border-radius: 8px; margin: 20px 0; border-left: 4px solid rgb(189, 227, 250);">
                ${notificationPreferences ? `
                <h3 style="margin-top: 0; color: #333; font-size: 16px;">Your Growth-Based Safety Updates</h3>
                <p style="margin-bottom: ${subscribedToNewsletter ? '15px' : '0'}; font-size: 14px;">
                  We'll send you personalized safety recommendations as your child reaches key developmental milestones. Each stage brings new abilities—and new safety considerations. Our AI will tailor advice based on your child's age and environment.
                </p>
                ` : ''}
                ${subscribedToNewsletter ? `
                <h3 style="margin-top: 0; color: #333; font-size: 16px;">Your Safety Newsletter Subscription</h3>
                <p style="margin-bottom: 0; font-size: 14px;">
                  You'll receive our monthly safety newsletter with seasonal safety tips, product recalls, expert advice, and the latest childproofing techniques based on current research.
                </p>
                ` : ''}
              </div>
            ` : ''}
            
            <div style="margin: 20px 0; padding: 16px; border-radius: 8px; border: 1px solid #e1e7f0; text-align: center; background-color: #fafcff;">
              <h3 style="margin-top: 0; color: rgb(189, 227, 250); font-size: 16px;">Questions or Feedback?</h3>
              <p style="margin-bottom: 12px; font-size: 14px;">We'd love to hear from you! Reach out with any questions about your safety report.</p>
              <p style="margin-bottom: 15px;"><a href="mailto:info@babyproofnow.com" style="color: rgb(189, 227, 250); font-weight: bold; text-decoration: none;">info@babyproofnow.com</a></p>
              
              <div style="margin: 15px 0;">
                <p style="margin-bottom: 8px; font-weight: bold; font-size: 14px;">Share This Report:</p>
                <a href="#" class="share-button">Facebook</a>
                <a href="#" class="share-button">Twitter</a>
                <a href="#" class="share-button">Email</a>
              </div>
              
              <p style="margin-top: 15px; font-size: 14px;">
                <a href="https://www.babyproofnow.com" style="color: rgb(189, 227, 250); font-weight: bold; text-decoration: none;">Visit our website</a> for more safety resources, products, and professional consultation options.
              </p>
            </div>
            
            <div class="footer">
              <p style="margin-bottom: 8px; font-size: 12px;">This report is provided as a guide and does not substitute for professional safety consultation. Always use your judgment and consult pediatric safety experts for your specific situation.</p>
              <p style="margin-bottom: 10px; font-size: 12px;">© ${new Date().getFullYear()} BabyProofNow. All rights reserved.</p>
              <p>
                <a href="#" style="color: rgb(189, 227, 250); text-decoration: none; margin: 0 10px; font-size: 12px;">Terms</a> | 
                <a href="#" style="color: rgb(189, 227, 250); text-decoration: none; margin: 0 10px; font-size: 12px;">Privacy</a> | 
                <a href="#" style="color: rgb(189, 227, 250); text-decoration: none; margin: 0 10px; font-size: 12px;">Contact</a>
              </p>
            </div>
          </body>
        </html>
      `,
    };

    console.log('Sending email via SendGrid...');
    try {
      const response = await sgMail.send(msg);
      console.log(`Email sent successfully! Status code: ${response[0]?.statusCode}`);
      console.log(`Message ID: ${response[0]?.headers['x-message-id'] || 'Unknown'}`);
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
