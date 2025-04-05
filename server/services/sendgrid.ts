import sgMail from '@sendgrid/mail';
import { Analysis } from '@shared/schema';

if (!process.env.SENDGRID_API_KEY) {
  console.warn("Warning: SENDGRID_API_KEY environment variable is not set. Email functionality will not work.");
}

// Set SendGrid API key
sgMail.setApiKey(process.env.SENDGRID_API_KEY || "missing-api-key");

interface SendReportParams {
  to: string;
  analyses: Analysis[];
  subscribedToNewsletter: boolean;
}

export async function sendSafetyReport({ to, analyses, subscribedToNewsletter }: SendReportParams): Promise<boolean> {
  try {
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

    // Create the email
    const msg = {
      to,
      from: {
        email: 'noreply@oopsproof.com',
        name: 'OopsProof Baby Safety'
      }, // This email should be verified with SendGrid
      subject: 'Your OopsProof Baby Safety Report',
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Your OopsProof Baby Safety Report</title>
            <style>
              body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
              .header { text-align: center; margin-bottom: 30px; }
              .logo { color: #4f46e5; font-size: 24px; font-weight: bold; }
              .footer { margin-top: 40px; text-align: center; font-size: 12px; color: #666; border-top: 1px solid #eaeaea; padding-top: 20px; }
            </style>
          </head>
          <body>
            <div class="header">
              <div class="logo">OopsProof</div>
              <p>AI-Powered Babyproofing Assistant</p>
            </div>
            
            <h1 style="color: #4f46e5; text-align: center; margin-bottom: 30px;">Your Baby Safety Report</h1>
            
            <p>Thank you for using OopsProof! Below is a detailed analysis of potential safety hazards in your home and our recommendations for making your space safer for your little one.</p>
            
            <div style="margin: 30px 0;">
              ${analysesHtml}
            </div>
            
            <div style="background-color: #f9fafb; padding: 20px; border-radius: 5px; margin: 30px 0;">
              <h3 style="margin-top: 0;">Next Steps</h3>
              <ol style="margin-bottom: 0;">
                <li>Review all the identified hazards and recommendations</li>
                <li>Create a plan to address the highest risk items first</li>
                <li>Purchase any needed safety equipment</li>
                <li>Implement the safety measures as soon as possible</li>
                <li>Regularly re-evaluate as your child grows and develops new abilities</li>
              </ol>
            </div>
            
            ${subscribedToNewsletter ? `
              <p style="background-color: #eff6ff; padding: 15px; border-radius: 5px; border-left: 4px solid #4f46e5;">
                <strong>Thank you for subscribing to our safety tips newsletter!</strong><br>
                You'll receive monthly updates on child safety and baby-proofing best practices.
              </p>
            ` : ''}
            
            <div class="footer">
              <p>© 2023 OopsProof. All rights reserved.</p>
              <p>
                <a href="#" style="color: #4f46e5; text-decoration: none;">Terms</a> | 
                <a href="#" style="color: #4f46e5; text-decoration: none;">Privacy</a> | 
                <a href="#" style="color: #4f46e5; text-decoration: none;">Contact</a>
              </p>
            </div>
          </body>
        </html>
      `,
    };

    await sgMail.send(msg);
    return true;
  } catch (error: unknown) {
    console.error('SendGrid email error:', error);
    
    // Log additional details if available
    if (error && typeof error === 'object' && 'code' in error) {
      console.error('SendGrid error details:', {
        statusCode: (error as any).code,
        body: (error as any).response?.body,
        headers: (error as any).response?.headers
      });
    }
    
    return false;
  }
}
