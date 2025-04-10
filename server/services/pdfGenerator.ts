import PDFDocument from 'pdfkit';
import { Analysis } from '@shared/schema';
import fs from 'fs';
import path from 'path';
import { getAffiliateProductByType } from '@shared/affiliate-links';
import { getRoomSafetyContext } from './sendgrid';
import { consolidateHazards } from './hazardUtils';

// Using the shared consolidateHazards function from hazardUtils.ts

/**
 * Generates a PDF safety report based on the analyses
 * @param analyses The analyses to include in the report
 * @param firstName Optional first name of the recipient
 * @param lastName Optional last name of the recipient
 * @returns The path to the generated PDF file
 */
export async function generateSafetyReportPdf(
  analyses: Analysis[],
  firstName?: string,
  lastName?: string,
  childInfo?: {
    childAge?: string | null;
    developmentStage?: string | null;
    homeType?: string | null;
  }
): Promise<string> {
  return new Promise((resolve, reject) => {
    try {
      // Create a unique filename for the PDF
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `BabyProofNow_Safety_Report_${timestamp}.pdf`;
      const tmpDir = path.join(process.cwd(), 'tmp');
      
      // Create tmp directory if it doesn't exist
      if (!fs.existsSync(tmpDir)) {
        fs.mkdirSync(tmpDir, { recursive: true });
      }
      
      const outputPath = path.join(tmpDir, filename);
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 50, bottom: 50, left: 40, right: 40 },
        info: {
          Title: 'BabyProofNow Safety Report',
          Author: 'BabyProofNow',
          Subject: 'Baby Safety Assessment',
          Keywords: 'baby safety, childproofing, hazard assessment'
        }
      });

      // Pipe the PDF to the file
      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);
      
      // Group the analyses by room type and consolidate repetitive hazards
      const roomAnalysesMap = new Map<string, Analysis[]>();
      
      analyses.forEach(analysis => {
        const roomType = analysis.room_type;
        if (!roomAnalysesMap.has(roomType)) {
          roomAnalysesMap.set(roomType, []);
        }
        roomAnalysesMap.get(roomType)?.push(analysis);
      });
      
      // Calculate overall risk score
      const overallScore = Math.round(analyses.reduce((sum, a) => sum + a.risk_level, 0) / analyses.length);
      
      // Get safety status text based on score
      let safetyStatus = "";
      if (overallScore >= 7) {
        safetyStatus = "Needs attention";
      } else if (overallScore >= 4) {
        safetyStatus = "Making progress";
      } else {
        safetyStatus = "Looking good";
      }
      
      // Add the header
      doc.font('Helvetica-Bold')
         .fontSize(25)
         .fillColor('#f97316')
         .text('BabyProofNow', { align: 'center' })
         .fontSize(14)
         .fillColor('#666')
         .text('AI-Powered Babyproofing Consultant', { align: 'center' })
         .moveDown(1);
      
      doc.fontSize(20)
         .fillColor('#f97316')
         .text('Your Baby Safety Report', { align: 'center' })
         .moveDown(0.5);
      
      // Add greeting with name if provided
      doc.fontSize(12)
         .fillColor('#333')
         .text(`${firstName ? `Great job, ${firstName}${lastName ? ' ' + lastName : ''}!` : 'Great job!'} You've taken an important first step in creating a safer space for your little one. Here's your personalized safety analysis with actionable recommendations to help you protect your baby as they grow and explore.`, { align: 'left' })
         .moveDown(1);
      
      // Add safety snapshot section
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
      doc.text(`Risk Level: ${overallScore}/10`, { continued: false });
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
      
      // Add follow-up reminder
      doc.font('Helvetica-Bold')
         .fillColor('#f97316')
         .text('Next Steps:')
         .moveDown(0.3);
         
      doc.font('Helvetica')
         .fillColor('#333')
         .text('As your child grows and develops new abilities, their safety needs will change. We recommend re-running this analysis in 3-6 months to get updated safety recommendations tailored to your child\'s development stage.', { width: 500 });
         
      doc.moveDown(1.5);
      
      // Add recommended safety products section first
      doc.font('Helvetica-Bold')
         .fontSize(16)
         .fillColor('#f97316')
         .text('Recommended Safety Products')
         .moveDown(0.5);
      
      // Extract unique affiliate products
      const productMap = new Map();
      
      analyses.forEach(analysis => {
        const hazards = analysis.hazards || [];
        hazards.forEach(hazard => {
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
        
        // Add clickable link to Amazon
        doc.font('Helvetica')
           .fillColor('#0000FF')
           .text(`Buy on Amazon: ${product.link}`, { 
             indent: 18, 
             underline: true,
             link: product.link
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
              
      // Find the highest risk room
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
        
        // Extract all hazards from all analyses for this room
        const allHazards = roomAnalyses.flatMap(analysis => analysis.hazards);
        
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
            } else if (hazard.risk_level <= 6) {
              fixTimeEstimate = "Fix This Week";
            }
            
            // Determine text color based on risk level
            let riskColor = '#22c55e'; // Low risk (green)
            if (hazard.risk_level >= 7) {
              riskColor = '#ef4444'; // High risk (red)
            } else if (hazard.risk_level >= 4) {
              riskColor = '#f97316'; // Medium risk (orange)
            }
            
            // Draw checkbox
            doc.rect(doc.x, doc.y, 12, 12)
               .stroke();
            
            // Move text to the right of the checkbox
            doc.font('Helvetica-Bold')
               .fillColor(riskColor)
               .text(`${hazard.description} (${hazard.risk_level}/10)`, { continued: false, indent: 18 });
            
            doc.font('Helvetica')
               .fillColor('#666')
               .text(`${fixTimeEstimate}`, { indent: 23 });
            
            doc.fillColor('#333')
               .text(`Action needed: ${hazard.recommendation}`, { indent: 23 });
            
            // Add affiliate product if available
            if (hazard.affiliate_product) {
              doc.fillColor('#f97316')
                 .text(`Recommended product: ${hazard.affiliate_product.description}`, { indent: 23 });
              
              doc.fillColor('#0000FF')
                 .text(`Buy on Amazon: ${hazard.affiliate_product.link}`, { indent: 23, underline: true });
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
      
      analyses.forEach(analysis => {
        const hazards = analysis.hazards || [];
        hazards.forEach(hazard => {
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
        
        // Add clickable link to Amazon
        doc.font('Helvetica')
           .fillColor('#0000FF')
           .text(`Buy on Amazon: ${product.link}`, { 
             indent: 18, 
             underline: true,
             link: product.link
           })
           .moveDown(0.8);
      });
      
      doc.fontSize(9)
         .fillColor('#666')
         .font('Helvetica-Oblique')
         .text('As an Amazon Associate I earn from qualifying purchases', { align: 'center' })
         .moveDown(1.5);
      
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