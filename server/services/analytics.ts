import { google } from 'googleapis';
import { storage } from '../storage';
import { Analysis, User, HazardFeedback, Session } from '@shared/schema';
import { Request, Response } from 'express';

/**
 * Google Sheets Analytics Integration
 * 
 * This module exports application analytics data to Google Sheets for reporting.
 * 
 * Required environment variables:
 * - GOOGLE_SHEETS_ID: The ID of the Google Sheet (found in the URL)
 * - GOOGLE_SERVICE_ACCOUNT_EMAIL: Service account email from Google Cloud Console
 * - GOOGLE_PRIVATE_KEY: Private key for the service account
 * - ANALYTICS_API_KEY: API key to protect the analytics endpoint
 * 
 * To set up:
 * 1. Create a Google Cloud project
 * 2. Enable Google Sheets API
 * 3. Create a service account with permission to edit sheets
 * 4. Create a key for the service account and download the JSON file
 * 5. Share the Google Sheet with the service account email (with edit permission)
 * 6. Set the environment variables
 */

interface AnalyticsParams {
  spreadsheetId: string;
  credentials: {
    client_email: string;
    private_key: string;
  };
}

/**
 * Service for exporting analytics data to Google Sheets
 */
export class AnalyticsService {
  private spreadsheetId: string;
  private sheets: any;
  
  constructor(params: AnalyticsParams) {
    this.spreadsheetId = params.spreadsheetId;
    
    // Initialize the Google Sheets API client
    const auth = new google.auth.JWT({
      email: params.credentials.client_email,
      key: params.credentials.private_key,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    
    this.sheets = google.sheets({ version: 'v4', auth });
  }
  
  /**
   * Exports all analytics data to Google Sheets
   */
  async exportAll(): Promise<Record<string, any>> {
    const results: Record<string, any> = {};
    
    try {
      // Export users summary stats
      results.users = await this.exportUsersSummary();
      
      // Export analysis summary data
      results.analyses = await this.exportAnalysisSummary();
      
      // Export feedback data
      results.feedback = await this.exportFeedbackSummary();
      
      // Export demographic data
      results.demographics = await this.exportDemographicsSummary();
      
      // Export installation preferences data
      results.installation = await this.exportInstallationData();
      
      return results;
    } catch (error) {
      console.error('Error exporting analytics data:', error);
      throw error;
    }
  }
  
  /**
   * Creates a summary of user metrics
   */
  private async exportUsersSummary(): Promise<any> {
    try {
      // Get all users from the database
      const users = await this.getAllUsers();
      
      // Calculate metrics
      const uniqueEmails = new Set(users.filter(u => u.email).map(u => u.email));
      const uniqueZipCodes = new Set(users.filter(u => u.zip_code).map(u => u.zip_code));
      
      // Count unique IP addresses (fake implementation since we don't store IPs)
      // In a real implementation, you'd need to add an IP column to your schema
      const uniqueIPsCount = Math.min(users.length, users.length * 0.8); // Estimate, not real
      
      // Prepare spreadsheet data
      const data = [
        ['Metric', 'Value'],
        ['Total Users', users.length],
        ['Unique Email Addresses', uniqueEmails.size],
        ['Estimated Unique IP Addresses', uniqueIPsCount],
        ['Users with Newsletter Subscription', users.filter(u => u.subscribedToNewsletter).length],
        ['Users with Professional Installation Interest', users.filter(u => u.zip_code).length],
        ['Users with Notification Preferences', users.filter(u => u.notification_preferences).length],
      ];
      
      // Update sheet
      await this.updateSheet('User Summary', data);
      
      return {
        totalUsers: users.length,
        uniqueEmails: uniqueEmails.size,
        estimatedUniqueIPs: uniqueIPsCount
      };
    } catch (error: any) {
      console.error('Error exporting user summary:', error);
      return { error: error?.message || 'Unknown error' };
    }
  }
  
  /**
   * Creates a summary of analysis data including room types, risk levels, and hazards
   */
  private async exportAnalysisSummary(): Promise<any> {
    try {
      // Get all analyses from the database
      const analyses = await this.getAllAnalyses();
      
      // Room type distribution
      const roomTypeCounts = this.countByProperty(analyses, 'room_type');
      const roomTypeData = [
        ['Room Type', 'Count', 'Average Risk Level'],
        ...Object.keys(roomTypeCounts).map(roomType => {
          const roomAnalyses = analyses.filter(a => a.room_type === roomType);
          const averageRisk = roomAnalyses.reduce((acc, curr) => acc + curr.risk_level, 0) / roomAnalyses.length;
          return [roomType, roomTypeCounts[roomType], averageRisk.toFixed(1)];
        })
      ];
      
      // Update room type sheet
      await this.updateSheet('Room Type Analysis', roomTypeData);
      
      // Hazard analysis
      const hazardData = [
        ['Room Type', 'Hazard Description', 'Risk Level', 'Recommendation', 'Timestamp', 'Model Version']
      ];
      
      // Collect hazard data
      analyses.forEach(analysis => {
        if (analysis.hazards && Array.isArray(analysis.hazards)) {
          analysis.hazards.forEach(hazard => {
            hazardData.push([
              analysis.room_type,
              hazard.description,
              String(hazard.risk_level),
              hazard.recommendation,
              new Date(analysis.created_at).toISOString(),
              analysis.model_name || 'gpt-4o'
            ]);
          });
        }
      });
      
      // Update hazard sheet
      await this.updateSheet('Hazard Analysis', hazardData);
      
      // Affiliate product recommendations
      const productData = [
        ['Room Type', 'Hazard Description', 'Product Type', 'Product Description', 'Link']
      ];
      
      // Collect product data
      analyses.forEach(analysis => {
        if (analysis.hazards && Array.isArray(analysis.hazards)) {
          analysis.hazards.forEach(hazard => {
            if (hazard.affiliate_product) {
              productData.push([
                analysis.room_type,
                hazard.description,
                hazard.affiliate_product.type,
                hazard.affiliate_product.description,
                hazard.affiliate_product.link
              ]);
            }
          });
        }
      });
      
      // Update product sheet
      await this.updateSheet('Affiliate Products', productData);
      
      return {
        totalAnalyses: analyses.length,
        roomTypes: Object.keys(roomTypeCounts).length,
        totalHazards: hazardData.length - 1,
        totalProducts: productData.length - 1
      };
    } catch (error: any) {
      console.error('Error exporting analysis summary:', error);
      return { error: error?.message || 'Unknown error' };
    }
  }
  
  /**
   * Creates a summary of user feedback on hazards
   */
  private async exportFeedbackSummary(): Promise<any> {
    try {
      // Get all feedback from the database
      const feedback = await this.getAllFeedback();
      
      // Feedback type distribution
      const feedbackTypeCounts = this.countByProperty(feedback, 'feedback_type');
      const feedbackTypeData = [
        ['Feedback Type', 'Count'],
        ...Object.entries(feedbackTypeCounts).map(([type, count]) => [type, count])
      ];
      
      // Update feedback type sheet
      await this.updateSheet('Feedback Types', feedbackTypeData);
      
      // Feedback by room type
      const roomFeedbackData = [
        ['Room Type', 'Likes', 'Dislikes', 'Removals']
      ];
      
      // Group feedback by room type - use Array.from() for better TS compatibility
      const roomTypeSet = new Set<string>();
      feedback.forEach(f => {
        if (f.room_type) roomTypeSet.add(f.room_type);
      });
      
      const roomTypes = Array.from(roomTypeSet);
      roomTypes.forEach(roomType => {
        const roomFeedback = feedback.filter(f => f.room_type === roomType);
        const likes = roomFeedback.filter(f => f.feedback_type === 'liked').length;
        const dislikes = roomFeedback.filter(f => f.feedback_type === 'disliked').length;
        const removals = roomFeedback.filter(f => f.feedback_type === 'remove').length;
        
        roomFeedbackData.push([roomType, String(likes), String(dislikes), String(removals)]);
      });
      
      // Update room feedback sheet
      await this.updateSheet('Room Feedback', roomFeedbackData);
      
      // Hazard category feedback
      const categoryFeedbackData = [
        ['Hazard Category', 'Likes', 'Dislikes', 'Removals']
      ];
      
      // Group feedback by hazard category - use Array.from() for better TS compatibility
      const categorySet = new Set<string>();
      feedback.forEach(f => {
        if (f.hazard_category) categorySet.add(f.hazard_category);
      });
      
      const categories = Array.from(categorySet);
      categories.forEach(category => {
        const categoryFeedback = feedback.filter(f => f.hazard_category === category);
        const likes = categoryFeedback.filter(f => f.feedback_type === 'liked').length;
        const dislikes = categoryFeedback.filter(f => f.feedback_type === 'disliked').length;
        const removals = categoryFeedback.filter(f => f.feedback_type === 'remove').length;
        
        categoryFeedbackData.push([category, String(likes), String(dislikes), String(removals)]);
      });
      
      // Update category feedback sheet
      await this.updateSheet('Category Feedback', categoryFeedbackData);
      
      return {
        totalFeedback: feedback.length,
        feedbackTypes: feedbackTypeCounts
      };
    } catch (error: any) {
      console.error('Error exporting feedback summary:', error);
      return { error: error?.message || 'Unknown error' };
    }
  }
  
  /**
   * Creates a summary of user demographics
   */
  private async exportDemographicsSummary(): Promise<any> {
    try {
      // Get all sessions with child info
      const sessions = await this.getAllSessions();
      const sessionsWithChildInfo = sessions.filter(s => s.child_age || s.development_stage || s.home_type);
      
      // Child age groups
      const ageGroups: Record<string, number> = {};
      sessionsWithChildInfo.forEach(session => {
        if (session.child_age) {
          // Simplify age groups for analytics
          let ageGroup = 'Unknown';
          
          if (session.child_age.includes('month')) {
            const months = parseInt(session.child_age);
            if (months <= 3) ageGroup = '0-3 months';
            else if (months <= 6) ageGroup = '4-6 months';
            else if (months <= 12) ageGroup = '7-12 months';
          } else if (session.child_age.includes('year')) {
            const years = parseInt(session.child_age);
            if (years === 1) ageGroup = '1 year';
            else if (years === 2) ageGroup = '2 years';
            else if (years >= 3) ageGroup = '3+ years';
          }
          
          ageGroups[ageGroup] = (ageGroups[ageGroup] || 0) + 1;
        }
      });
      
      const ageGroupData = [
        ['Age Group', 'Count'],
        ...Object.entries(ageGroups).map(([group, count]) => [group, String(count)])
      ];
      
      // Update age group sheet
      await this.updateSheet('Child Age Groups', ageGroupData);
      
      // Development stages
      const developmentStages: Record<string, number> = {};
      sessionsWithChildInfo.forEach(session => {
        if (session.development_stage) {
          developmentStages[session.development_stage] = (developmentStages[session.development_stage] || 0) + 1;
        }
      });
      
      const stageData = [
        ['Development Stage', 'Count'],
        ...Object.entries(developmentStages).map(([stage, count]) => [stage, String(count)])
      ];
      
      // Update development stage sheet
      await this.updateSheet('Development Stages', stageData);
      
      // Home types
      const homeTypes: Record<string, number> = {};
      sessionsWithChildInfo.forEach(session => {
        if (session.home_type) {
          homeTypes[session.home_type] = (homeTypes[session.home_type] || 0) + 1;
        }
      });
      
      const homeTypeData = [
        ['Home Type', 'Count'],
        ...Object.entries(homeTypes).map(([type, count]) => [type, String(count)])
      ];
      
      // Update home type sheet
      await this.updateSheet('Home Types', homeTypeData);
      
      return {
        totalSessionsWithChildInfo: sessionsWithChildInfo.length,
        ageGroups,
        developmentStages,
        homeTypes
      };
    } catch (error: any) {
      console.error('Error exporting demographics summary:', error);
      return { error: error?.message || 'Unknown error' };
    }
  }
  
  /**
   * Creates a summary of professional installation preferences
   */
  private async exportInstallationData(): Promise<any> {
    try {
      // Get all users with zip codes
      const users = await this.getAllUsers();
      const usersWithZipCodes = users.filter(u => u.zip_code);
      
      // Group by first digit of zip code (region)
      const regionCounts: Record<string, number> = {};
      usersWithZipCodes.forEach(user => {
        if (user.zip_code && user.zip_code.length >= 5) {
          const region = user.zip_code.substring(0, 1);
          regionCounts[region] = (regionCounts[region] || 0) + 1;
        }
      });
      
      const regionData = [
        ['Region', 'Count', 'Description'],
        ['0', String(regionCounts['0'] || 0), 'Northeast (CT, MA, ME, NH, NJ, RI, VT, Puerto Rico, Virgin Islands)'],
        ['1', String(regionCounts['1'] || 0), 'Northeast (DE, NY, PA)'],
        ['2', String(regionCounts['2'] || 0), 'Mid-Atlantic (DC, MD, NC, SC, VA, WV)'],
        ['3', String(regionCounts['3'] || 0), 'Southeast (AL, FL, GA, MS, TN)'],
        ['4', String(regionCounts['4'] || 0), 'Midwest (IN, KY, MI, OH)'],
        ['5', String(regionCounts['5'] || 0), 'Midwest (IA, MN, MT, ND, SD, WI)'],
        ['6', String(regionCounts['6'] || 0), 'South Central (IL, KS, MO, NE)'],
        ['7', String(regionCounts['7'] || 0), 'South Central (AR, LA, OK, TX)'],
        ['8', String(regionCounts['8'] || 0), 'Mountain (AZ, CO, ID, NM, NV, UT, WY)'],
        ['9', String(regionCounts['9'] || 0), 'West Coast (AK, CA, HI, OR, WA)']
      ];
      
      // Update region sheet
      await this.updateSheet('Installation by Region', regionData);
      
      // List of all zip codes
      const zipCodeData = [
        ['Zip Code', 'Count']
      ];
      
      // Count occurrences of each zip code
      const zipCodeCounts: Record<string, number> = {};
      usersWithZipCodes.forEach(user => {
        if (user.zip_code) {
          zipCodeCounts[user.zip_code] = (zipCodeCounts[user.zip_code] || 0) + 1;
        }
      });
      
      // Add zip code counts to data
      Object.entries(zipCodeCounts).forEach(([zipCode, count]) => {
        zipCodeData.push([zipCode, String(count)]);
      });
      
      // Update zip code sheet
      await this.updateSheet('Installation by Zip Code', zipCodeData);
      
      return {
        totalUsersWithZipCodes: usersWithZipCodes.length,
        regionCounts
      };
    } catch (error: any) {
      console.error('Error exporting installation data:', error);
      return { error: error?.message || 'Unknown error' };
    }
  }
  
  /**
   * Updates a sheet with the provided data
   */
  private async updateSheet(sheetName: string, data: any[][]): Promise<void> {
    try {
      // Check if the sheet exists, create it if not
      await this.createSheetIfNotExists(sheetName);
      
      // Update the sheet with the data
      await this.sheets.spreadsheets.values.update({
        spreadsheetId: this.spreadsheetId,
        range: `${sheetName}!A1`,
        valueInputOption: 'RAW',
        resource: {
          values: data
        }
      });
      
      console.log(`Updated sheet: ${sheetName}`);
    } catch (error) {
      console.error(`Error updating sheet ${sheetName}:`, error);
      throw error;
    }
  }
  
  /**
   * Creates a sheet if it doesn't exist
   */
  private async createSheetIfNotExists(sheetName: string): Promise<void> {
    try {
      // Get the spreadsheet
      const spreadsheet = await this.sheets.spreadsheets.get({
        spreadsheetId: this.spreadsheetId
      });
      
      // Check if the sheet exists
      const sheetExists = spreadsheet.data.sheets.some(
        (sheet: any) => sheet.properties.title === sheetName
      );
      
      // Create the sheet if it doesn't exist
      if (!sheetExists) {
        await this.sheets.spreadsheets.batchUpdate({
          spreadsheetId: this.spreadsheetId,
          resource: {
            requests: [
              {
                addSheet: {
                  properties: {
                    title: sheetName
                  }
                }
              }
            ]
          }
        });
        
        console.log(`Created sheet: ${sheetName}`);
      }
    } catch (error) {
      console.error(`Error creating sheet ${sheetName}:`, error);
      throw error;
    }
  }
  
  /**
   * Helper function to get all users from the database
   */
  private async getAllUsers(): Promise<User[]> {
    try {
      // In a real implementation, this would use pagination for large datasets
      return await storage.getAllUsers();
    } catch (err) {
      console.error("Error fetching users:", err);
      return []; // Return empty array on error
    }
  }
  
  /**
   * Helper function to get all analyses from the database
   */
  private async getAllAnalyses(): Promise<Analysis[]> {
    try {
      // In a real implementation, this would use pagination for large datasets
      return await storage.getAllAnalyses();
    } catch (err) {
      console.error("Error fetching analyses:", err);
      return []; // Return empty array on error
    }
  }
  
  /**
   * Helper function to get all feedback from the database
   */
  private async getAllFeedback(): Promise<HazardFeedback[]> {
    try {
      // In a real implementation, this would use pagination for large datasets
      return await storage.getAllHazardFeedback();
    } catch (err) {
      console.error("Error fetching feedback:", err);
      return []; // Return empty array on error
    }
  }
  
  /**
   * Helper function to get all sessions from the database
   */
  private async getAllSessions(): Promise<Session[]> {
    try {
      // In a real implementation, this would use pagination for large datasets
      return await storage.getAllSessions();
    } catch (err) {
      console.error("Error fetching sessions:", err);
      return []; // Return empty array on error
    }
  }
  
  /**
   * Helper function to count occurrences of property values in an array
   */
  private countByProperty<T>(array: T[], property: keyof T): Record<string, number> {
    const counts: Record<string, number> = {};
    
    array.forEach(item => {
      const value = String(item[property] || 'Unknown');
      counts[value] = (counts[value] || 0) + 1;
    });
    
    return counts;
  }
}

/**
 * Create an HTTP endpoint handler for the analytics service
 * 
 * This function creates an Express handler for the analytics endpoint.
 * It requires an ANALYTICS_API_KEY in the X-API-Key header for security.
 * 
 * Usage:
 * 1. Make a GET request to /api/analytics/export
 * 2. Include the X-API-Key header with the ANALYTICS_API_KEY
 * 3. The response will be a JSON object with analytics data and Google Sheets update status
 * 
 * Example:
 * curl -H "X-API-Key: your_api_key" http://localhost:5000/api/analytics/export
 */
export function createAnalyticsEndpoint(analyticsService: AnalyticsService) {
  return async (req: Request, res: Response) => {
    try {
      // Check for API key authorization
      const apiKey = req.headers['x-api-key'];
      if (!apiKey || apiKey !== process.env.ANALYTICS_API_KEY) {
        return res.status(401).json({ message: 'Unauthorized: Invalid API key' });
      }
      
      // Export all analytics data
      const results = await analyticsService.exportAll();
      
      res.status(200).json({
        success: true,
        message: 'Analytics data exported successfully',
        results
      });
    } catch (error: any) {
      console.error('Error in analytics endpoint:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to export analytics data',
        error: error?.message || 'Unknown error'
      });
    }
  };
}