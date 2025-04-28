import { join } from 'path';
import fs from 'fs';
import { createWriteStream } from 'fs';
import PDFDocument from 'pdfkit';
import { Analysis } from '@shared/schema';
import { getRoomSafetyContext } from './sendgrid';
import { consolidateHazards } from './hazardUtils';
import { getAffiliateProductByType } from '@shared/affiliate-links';

/**
 * Generates a PDF safety report based on analyses data
 * 
 * @param analyses Array of analysis objects containing room types, hazards, risk levels
 * @param outputDir Directory to save the PDF
 * @param childInfo Optional child information
 * @returns Promise that resolves to the path of the generated PDF file
 */
export async function generateSafetyReportPdf(
  analyses: Analysis[],
  outputDir: string = 'tmp',
  childInfo?: {
    childAge?: string | null;
    developmentStage?: string | null;
    homeType?: string | null;
  },
  professionalInstallation?: {
    zipCode: string;
  }
): Promise<string> {
  return new Promise((resolve, reject) => {
    try {
      // Create output directory if it doesn't exist
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }
      
      // Create unique filename
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `BabyProofNow_Safety_Report_${timestamp}.pdf`;
      const outputPath = join(outputDir, filename);

      // Initialize PDF document
      const doc = new PDFDocument({
        margins: { top: 40, bottom: 40, left: 40, right: 40 }
      });
      
      // Pipe PDF to file
      const stream = createWriteStream(outputPath);
      doc.pipe(stream);
      
      // Add title
      doc.font('Helvetica-Bold')
         .fontSize(24)
         .fillColor('#f97316')
         .text('Your Baby Safety Report', { align: 'center' });
      
      doc.moveDown(1);
      
      // Add introduction
      const firstName = childInfo?.childAge || childInfo?.developmentStage 
        ? 'you' 
        : 'will Dnaforth';
        
      doc.font('Helvetica')
         .fontSize(12)
         .fillColor('#333')
         .text(`Great job, ${firstName}! You've taken an important first step in creating a safer space for your little one. Here's your personalized safety analysis with actionable recommendations to help you protect your baby as they grow and explore.`)
         .moveDown(1.5);
      
      // Group analyses by room type
      const roomAnalysesMap = new Map<string, Analysis[]>();
      analyses.forEach(analysis => {
        if (!roomAnalysesMap.has(analysis.room_type)) {
          roomAnalysesMap.set(analysis.room_type, []);
        }
        roomAnalysesMap.get(analysis.room_type)?.push(analysis);
      });
      
      // Calculate overall risk score - filtering out removed hazards
      const allHazards = analyses.flatMap(analysis => {
        return (analysis.hazards || []).filter(hazard => {
          // Skip hazards that are marked for removal via feedback
          return !hazard.feedback || hazard.feedback !== 'remove';
        });
      });
      
      const overallScore = allHazards.length > 0 
        ? Math.round(allHazards.reduce((sum, h) => sum + h.risk_level, 0) / allHazards.length)
        : 0;
      
      // Determine safety status based on overall score
      let safetyStatus = 'Safe';
      if (overallScore >= 8) {
        safetyStatus = 'High Risk';
      } else if (overallScore >= 4) {
        safetyStatus = 'Medium Risk';
      } else if (overallScore >= 1) {
        safetyStatus = 'Low Risk';
      }
        
      // Add safety snapshot section header
      doc.font('Helvetica-Bold')
         .fontSize(16)
         .fillColor('#f97316')
         .text('Your Safety Snapshot')
         .moveDown(0.5);
      
      // Full width, left-aligned layout for better readability
      doc.font('Helvetica')
         .fontSize(12)
         .fillColor('#333');
      
      // Safety snapshot details as a simple list
      doc.text(`Safety Status: ${safetyStatus}`, { continued: false });
      doc.moveDown(0.3);
      
      // Convert score to text-based risk level
      const riskLevelText = overallScore >= 8 ? "High" : (overallScore >= 4 ? "Medium" : "Low");
      doc.text(`Risk Level: ${riskLevelText}`, { continued: false });
      doc.moveDown(0.3);
      doc.text(`Rooms Analyzed: ${roomAnalysesMap.size}`, { continued: false });
      doc.moveDown(0.3);
      doc.text(`Photos Processed: ${analyses.length}`, { continued: false });
      doc.moveDown(1);
      
      // Add child information if available
      if (childInfo && (childInfo.childAge || childInfo.developmentStage || childInfo.homeType)) {
        doc.font('Helvetica-Bold')
           .fillColor('#f97316')
           .text('Child Information:')
           .moveDown(0.3);
           
        doc.font('Helvetica')
           .fillColor('#333');
           
        if (childInfo.childAge) {
          doc.text(`Child's Age: ${childInfo.childAge}`, { continued: false });
          doc.moveDown(0.3);
        }
        
        if (childInfo.developmentStage) {
          doc.text(`Development Stage: ${childInfo.developmentStage}`, { continued: false });
          doc.moveDown(0.3);
        }
        
        if (childInfo.homeType) {
          doc.text(`Home Type: ${childInfo.homeType}`, { continued: false });
          doc.moveDown(0.3);
        }
        
        doc.moveDown(0.7);
      }
      
      // Extract and add gate measurements section
      const gateHazards = analyses.flatMap(analysis => {
        return (analysis.hazards || []).filter(hazard => {
          // Skip hazards that are marked for removal
          if (hazard.feedback === 'remove') return false;
          
          // Check if this is a gate-related hazard with measurements
          const isGateHazard = (
            (hazard.affiliate_product?.type === 'baby_gate_pressure' || 
             hazard.affiliate_product?.type === 'baby_gate_stairs') ||
            hazard.recommendation?.toLowerCase().includes('gate') ||
            hazard.description?.toLowerCase().includes('gate')
          );
          
          return isGateHazard && hazard.gate_width_inches;
        }).map(hazard => ({
          ...hazard,
          roomType: analysis.room_type
        }));
      });
      
      // Only add gate measurements section if we have gate measurements
      if (gateHazards.length > 0) {
        doc.moveDown(1.0);
        
        doc.font('Helvetica-Bold')
           .fillColor('#f97316')
           .text('Gate Measurements:')
           .moveDown(0.3);
        
        // Group gates by room type
        const roomGateMap = new Map();
        gateHazards.forEach(hazard => {
          const roomType = hazard.roomType || 'unknown';
          if (!roomGateMap.has(roomType)) {
            roomGateMap.set(roomType, []);
          }
          roomGateMap.get(roomType).push(hazard);
        });
        
        // Add gate measurements by room
        Array.from(roomGateMap.entries()).forEach(([roomType, gates]) => {
          const roomTypeFormatted = roomType.replace(/_/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase());
          
          doc.font('Helvetica-Bold')
             .fillColor('#333')
             .text(`${roomTypeFormatted}:`, { continued: false });
             
          gates.forEach((gate: any, index: number) => {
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
            
            doc.font('Helvetica')
               .fillColor('#333')
               .text(`• ${location}: ${gate.gate_width_inches} inches - ${gateTypeRecommendation}`, { 
                 indent: 10,
                 continued: false 
               });
          });
          
          doc.moveDown(0.5);
        });
        
        doc.moveDown(0.5);
      }
      
      // Add follow-up reminder
      doc.moveDown(0.5);
      doc.font('Helvetica-Bold')
         .fillColor('#f97316')
         .text('Next Steps:')
         .moveDown(0.3);
         
      doc.font('Helvetica')
         .fillColor('#333')
         .text('As your child grows and develops new abilities, their safety needs will change. We recommend re-running this analysis in 3-6 months to get updated safety recommendations tailored to your child\'s development stage.', { width: 500 });
      
      // Add professional installation info if requested
      if (professionalInstallation && professionalInstallation.zipCode) {
        doc.moveDown(1.0);
        
        doc.font('Helvetica-Bold')
           .fillColor('#f97316')
           .text('Professional Installation Services (Coming Soon):')
           .moveDown(0.3);
           
        doc.font('Helvetica')
           .fillColor('#333')
           .text(`Thank you for your interest in professional installation services in the ${professionalInstallation.zipCode} area. When this service launches, we'll connect you with trusted partners who can provide a second opinion or installation help for the safety products recommended in this report.`, { width: 500 });
           
        // Add bordered callout box for installation info
        const y = doc.y + 10;
        doc.moveTo(doc.x, y)
           .lineTo(doc.x + 500, y)
           .strokeColor('#fed7aa')
           .lineWidth(1)
           .stroke();
           
        doc.font('Helvetica-Bold')
           .fontSize(10)
           .fillColor('#c2410c')
           .text('Why consider professional installation:', { continued: false, indent: 10 })
           .moveDown(0.2);
           
        doc.font('Helvetica')
           .fontSize(10)
           .fillColor('#333')
           .text('Professional installers ensure proper mounting of gates, anchors, and other safety equipment. They can spot hazards you might miss and recommend additional safety measures based on their experience with many families.', { indent: 10, width: 480 });
           
        const endY = doc.y + 10;
        doc.moveTo(doc.x, endY)
           .lineTo(doc.x + 500, endY)
           .strokeColor('#fed7aa')
           .lineWidth(1)
           .stroke();
      }
      
      doc.moveDown(1.0);
      
      // Add recommended safety products within Safety Snapshot section
      doc.font('Helvetica-Bold')
         .fillColor('#f97316')
         .text('Recommended Safety Products:')
         .moveDown(0.5);
      
      // Extract unique affiliate products (filtering out hazards marked for removal)
      const productMap = new Map();
      
      // First, identify product types that should be completely removed
      const removedProductTypes = new Set<string>();
      
      analyses.forEach(analysis => {
        const hazards = analysis.hazards || [];
        hazards.forEach(hazard => {
          if (hazard.feedback === 'remove' && hazard.affiliate_product?.type) {
            removedProductTypes.add(hazard.affiliate_product.type);
            console.log(`PDF: Marking product type "${hazard.affiliate_product.type}" as removed because hazard was trash-canned`);
          }
        });
      });
      
      analyses.forEach(analysis => {
        const hazards = analysis.hazards || [];
        hazards.forEach(hazard => {
          // Skip hazards that are marked for removal
          if (hazard.feedback === 'remove') {
            return;
          }
          
          if (hazard.affiliate_product && hazard.affiliate_product.type) {
            const { type } = hazard.affiliate_product;
            
            // Skip if this product type was removed elsewhere
            if (removedProductTypes.has(type)) {
              console.log(`PDF: Filtering out product ${type} because it was removed in another hazard`);
              return;
            }
            
            if (productMap.has(type)) {
              productMap.get(type).count += 1;
            } else {
              productMap.set(type, { 
                product: hazard.affiliate_product, 
                count: 1 
              });
              console.log(`PDF: Adding product ${type} to recommendations`);
            }
          }
        });
      });
      
      // If no products were recommended, add some basic ones
      if (productMap.size === 0) {
        const safeGeneralProducts = [
          "outlet_cover", "magnetic_cabinet_latch", "corner_protector"
        ];
        
        safeGeneralProducts.forEach(type => {
          const product = getAffiliateProductByType(type);
          if (product) {
            productMap.set(type, { product, count: 1 });
          }
        });
      }
      
      // Add products to PDF
      Array.from(productMap.values()).forEach(({ product, count }) => {
        // Draw checkbox
        doc.rect(doc.x, doc.y, 12, 12)
           .stroke();
        
        // Move text to the right of the checkbox
        doc.font('Helvetica-Bold')
           .fillColor('#f97316')
           .text(product.description, { indent: 18 });
        
        if (count > 1) {
          doc.font('Helvetica')
             .fillColor('#666')
             .text(`Recommended in ${count} locations`, { indent: 18 });
        }
        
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
        
        // Add clickable link to Amazon with hardcoded URL
        doc.font('Helvetica')
           .fillColor('#0000FF')
           .text(`Buy on Amazon: ${amazonUrl}`, { 
             indent: 18, 
             underline: true,
             link: amazonUrl
           })
           .moveDown(0.8);
      });
      
      doc.fontSize(9)
         .fillColor('#666')
         .font('Helvetica-Oblique')
         .text('As an Amazon Associate I earn from qualifying purchases', { align: 'center' })
         .moveDown(1.5);
      
      // Add room-by-room action plan header (now after the products section)
      doc.addPage();
      doc.font('Helvetica-Bold')
         .fontSize(16)
         .fillColor('#f97316')
         .text('Room-by-Room Action Plan')
         .moveDown(0.5);
      
      // Add highest risk room section if applicable
      let highestRiskRoom = { roomType: '', avgRiskLevel: 0 };
              
      // Find the highest risk room - filtering out removed hazards
      Array.from(roomAnalysesMap.entries()).forEach(([roomType, roomAnalyses]) => {
        const allHazards = roomAnalyses.flatMap(analysis => {
          return (analysis.hazards || []).filter(hazard => {
            // Skip hazards that are marked for removal via feedback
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
        const roomTypeFormatted = highestRiskRoom.roomType.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
        
        doc.font('Helvetica-Bold')
           .fontSize(14)
           .fillColor('#ef4444')
           .text(`Top Priority: ${roomTypeFormatted}`, { underline: true });
        
        doc.font('Helvetica')
           .fontSize(12)
           .fillColor('#333')
           .text(`This room has our highest safety concerns with a risk level of ${highestRiskRoom.avgRiskLevel}/10. We recommend addressing these issues first.`)
           .moveDown(1.5);
      }
      
      // Process each room
      roomAnalysesMap.forEach((roomAnalyses, roomType) => {
        const roomTypeFormatted = roomType.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
        
        // Extract all hazards from all analyses for this room, filtering out hazards marked for removal
        const allHazards = roomAnalyses.flatMap(analysis => {
          return (analysis.hazards || []).filter(hazard => {
            // Skip hazards that are marked for removal via feedback
            return !hazard.feedback || hazard.feedback !== 'remove';
          });
        });
        
        // Consolidate similar hazards
        const consolidatedHazards = consolidateHazards(allHazards);
        
        // Sort hazards by risk level (highest to lowest)
        const sortedHazards = [...consolidatedHazards].sort((a, b) => b.risk_level - a.risk_level);
        
        // Calculate average risk level for this room
        const avgRiskLevel = Math.round(
          sortedHazards.reduce((sum, h) => sum + h.risk_level, 0) / sortedHazards.length
        );
        
        // Room header
        doc.font('Helvetica-Bold')
           .fontSize(16)
           .fillColor('#333')
           .text(roomTypeFormatted)
           .moveDown(0.2);
           
        // Room risk level on its own line
        doc.fontSize(12)
           .fillColor('#666')
           .text(`Risk Level: ${avgRiskLevel}/10`)
           .moveDown(0.3);
        
        // Why Safety Matters
        doc.fontSize(12)
           .font('Helvetica-Bold')
           .fillColor('#f97316')
           .text('Why Safety Matters:')
           .font('Helvetica')
           .fillColor('#333')
           .text(getRoomSafetyContext(roomType))
           .moveDown(0.8);
        
        // Process hazards
        if (sortedHazards.length > 0) {
          doc.font('Helvetica-Bold')
             .fillColor('#f97316')
             .text('Action Items:')
             .moveDown(0.3);
          
          sortedHazards.forEach((hazard, index) => {
            // Determine urgency based on risk level
            let fixTimeEstimate = "Fix Today";
            if (hazard.risk_level <= 3) {
              fixTimeEstimate = "Fix This Month";
            } else if (hazard.risk_level <= 7) {
              fixTimeEstimate = "Fix This Week";
            }
            
            // Determine text color based on risk level
            let riskColor = '#22c55e'; // Low risk (green)
            if (hazard.risk_level >= 8) {
              riskColor = '#ef4444'; // High risk (red)
            } else if (hazard.risk_level >= 4) {
              riskColor = '#f97316'; // Medium risk (orange)
            }
            
            // Determine risk level text
            let riskLevelText = hazard.risk_level >= 8 
              ? "High" 
              : (hazard.risk_level >= 4 ? "Medium" : "Low");
            
            // Draw checkbox
            doc.rect(doc.x, doc.y, 12, 12)
               .stroke();
            
            // Move text to the right of the checkbox
            doc.font('Helvetica-Bold')
               .fillColor(riskColor)
               .text(`${hazard.description} (${riskLevelText})`, { continued: false, indent: 18 });
            
            doc.font('Helvetica')
               .fillColor('#666')
               .text(`${fixTimeEstimate}`, { indent: 23 });
            
            doc.fillColor('#333')
               .text(`Action needed: ${hazard.recommendation}`, { indent: 23 });
            
            // Add gate width information if available
            if (hazard.gate_width_inches) {
              const gateWidthRecommendation = 
                hazard.gate_width_inches < 24 
                  ? 'You may need an extra-narrow gate' 
                  : hazard.gate_width_inches <= 48 
                  ? 'Standard pressure gate will fit' 
                  : hazard.gate_width_inches <= 60 
                  ? 'Extra-wide gate recommended' 
                  : 'Custom solution may be needed';
                
              doc.fillColor('#f97316')
                 .text(`Gate width: ${hazard.gate_width_inches} inches (${gateWidthRecommendation})`, { indent: 23 });
            }
            
            // Add affiliate product if available
            if (hazard.affiliate_product) {
              doc.fillColor('#f97316')
                 .text(`Recommended product: ${hazard.affiliate_product.description}`, { indent: 23 });
              
              // Use hardcoded Amazon links instead of dynamic variables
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
              
              doc.fillColor('#0000FF')
                 .text(`Buy on Amazon: ${amazonUrl}`, { indent: 23, underline: true });
            }
            
            doc.moveDown(0.5);
          });
        } else {
          doc.font('Helvetica')
             .fillColor('#22c55e')
             .text('No significant hazards detected in this room. Great job keeping this area safe!')
             .moveDown(0.5);
        }
        
        doc.moveDown(1);
      });
      
      // Add footer
      doc.fontSize(10)
         .fillColor('#666')
         .font('Helvetica')
         .text('This report is provided as a guide and does not substitute for professional safety consultation. Always use your judgment and consult pediatric safety experts for your specific situation.', { align: 'center' })
         .moveDown(0.5);
      
      doc.fontSize(10)
         .text(`© ${new Date().getFullYear()} BabyProofNow. All rights reserved.`, { align: 'center' })
         .moveDown(0.5);
         
      // Add website link
      doc.fontSize(10)
         .fillColor('#0000FF')
         .text('Visit us at: babyproofnow.com', { 
           align: 'center',
           underline: true,
           link: 'https://babyproofnow.com'
         });
      
      // Finalize the PDF
      doc.end();
      
      // When the stream is finished, resolve the promise with the file path
      stream.on('finish', () => {
        resolve(outputPath);
      });
      
      stream.on('error', (err) => {
        reject(err);
      });
    } catch (error) {
      reject(error);
    }
  });
}