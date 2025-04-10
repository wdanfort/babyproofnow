import PDFDocument from 'pdfkit';
import { Analysis } from '@shared/schema';
import fs from 'fs';
import path from 'path';
import { getAffiliateProductByType } from '@shared/affiliate-links';
import { getRoomSafetyContext } from './sendgrid';

// Function to consolidate similar hazards
function consolidateHazards(hazards: any[]): any[] {
  // Major categories for common household hazards
  const categories = {
    "bathtub": ["bathtub", "drowning", "water"],
    "toilet": ["toilet"],
    "cabinet": ["cabinet", "storage", "chemical", "cleaning"],
    "outlet": ["outlet", "electrical"],
    "corner": ["corner", "sharp", "edge"],
    "furniture": ["furniture", "tip", "table", "anchor"],
    "gate": ["gate", "stair", "stairs"]
  };
  
  // Group hazards by category
  const categoryGroups: {[key: string]: any[]} = {};
  
  // First pass - assign hazards to categories
  hazards.forEach(hazard => {
    let assigned = false;
    const desc = hazard.description.toLowerCase();
    
    for (const [category, keywords] of Object.entries(categories)) {
      if (keywords.some(keyword => desc.includes(keyword))) {
        if (!categoryGroups[category]) {
          categoryGroups[category] = [];
        }
        categoryGroups[category].push(hazard);
        assigned = true;
        break;
      }
    }
    
    // If it doesn't fit into a predefined category, create a unique category
    if (!assigned) {
      // Create a simplified key from the description
      const key = desc.split(' ').slice(0, 3).join('_');
      if (!categoryGroups[key]) {
        categoryGroups[key] = [];
      }
      categoryGroups[key].push(hazard);
    }
  });
  
  // Create consolidated hazards from groups
  const consolidated: any[] = [];
  
  for (const [category, group] of Object.entries(categoryGroups)) {
    if (group.length === 0) continue;
    
    // Sort the group by risk level (highest first)
    const sortedGroup = [...group].sort((a, b) => b.risk_level - a.risk_level);
    
    // Use the highest risk hazard as the base
    const baseHazard = { ...sortedGroup[0] };
    
    // If there's more than one hazard in the group, consolidate them
    if (group.length > 1) {
      // Set the description to a more generic one if it's a common category
      if (category === "bathtub") {
        baseHazard.description = "Bathtub and water safety hazards";
      } else if (category === "toilet") {
        baseHazard.description = "Toilet access and safety concerns";
      } else if (category === "cabinet") {
        baseHazard.description = "Unsecured cabinets with potential hazardous contents";
      } else if (category === "outlet") {
        baseHazard.description = "Exposed electrical outlets";
      } else if (category === "corner") {
        baseHazard.description = "Sharp corners and edges";
      } else if (category === "furniture") {
        baseHazard.description = "Unsecured furniture that could tip over";
      } else if (category === "gate") {
        baseHazard.description = "Staircase without proper safety gate";
      }
      
      // Use the highest risk level from the group
      baseHazard.risk_level = sortedGroup[0].risk_level;
      
      // Combine recommendations, removing duplicates
      const uniqueRecommendations = new Set<string>();
      sortedGroup.forEach(h => uniqueRecommendations.add(h.recommendation));
      
      const combinedRecommendation = Array.from(uniqueRecommendations)
        .slice(0, 2) // Limit to top 2 recommendations to avoid lengthy text
        .join(' Also, ');
      
      baseHazard.recommendation = `${combinedRecommendation} (Found in ${group.length} locations)`;
      
      // Preserve the first affiliate product if available
      for (const h of sortedGroup) {
        if (h.affiliate_product && !baseHazard.affiliate_product) {
          baseHazard.affiliate_product = h.affiliate_product;
          break;
        }
      }
    }
    
    consolidated.push(baseHazard);
  }
  
  return consolidated;
}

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
  lastName?: string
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
        margins: { top: 50, bottom: 50, left: 50, right: 50 },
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
         .text('AI-Powered Babyproofing Assistant', { align: 'center' })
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
      
      doc.font('Helvetica')
         .fontSize(12)
         .fillColor('#333')
         .text(`Safety Status: ${safetyStatus}`, { continued: true })
         .text(`Risk Level: ${overallScore}/10`, { align: 'right' })
         .text(`Rooms Analyzed: ${roomAnalysesMap.size}`, { continued: true })
         .text(`Photos Processed: ${analyses.length}`, { align: 'right' })
         .moveDown(1.5);
      
      // Add room-by-room action plan header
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
           .fontSize(11)
           .fillColor('#666')
           .text(`Risk Level: ${avgRiskLevel}/10`, { align: 'right' })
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
      
      // Add recommended safety products section
      doc.addPage();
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
      
      // Add footer
      doc.fontSize(10)
         .fillColor('#666')
         .font('Helvetica')
         .text('This report is provided as a guide and does not substitute for professional safety consultation. Always use your judgment and consult pediatric safety experts for your specific situation.', { align: 'center' })
         .moveDown(0.5);
      
      doc.fontSize(10)
         .text(`© ${new Date().getFullYear()} BabyProofNow. All rights reserved.`, { align: 'center' });
      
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