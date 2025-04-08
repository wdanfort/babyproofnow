import sgMail from '@sendgrid/mail';
import { Analysis } from '@shared/schema';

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

    // Create the email - use a valid sender email address
    // The from address must be a verified sender in your SendGrid account
    const msg = {
      to,
      from: 'safety@oopsproof.com', // This should be a verified sender in SendGrid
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
            
            <p>${firstName ? `Hello ${firstName}${lastName ? ' ' + lastName : ''}!` : 'Hello!'} Thank you for using OopsProof! Below is a detailed analysis of potential safety hazards in your home and our recommendations for making your space safer for your little one.</p>
            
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
            
            ${notificationPreferences || subscribedToNewsletter ? `
              <p style="background-color: #eff6ff; padding: 15px; border-radius: 5px; border-left: 4px solid #4f46e5;">
                ${notificationPreferences ? `
                <strong>Thank you for opting in to receive growth-based safety updates!</strong><br>
                We'll send you personalized safety recommendations as your child reaches new developmental milestones.<br><br>
                ` : ''}
                ${subscribedToNewsletter ? `
                <strong>Thank you for subscribing to our safety tips newsletter!</strong><br>
                You'll receive monthly updates on child safety and baby-proofing best practices.
                ` : ''}
              </p>
            ` : ''}
            
            <div class="footer">
              <p>© ${new Date().getFullYear()} OopsProof. All rights reserved.</p>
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
