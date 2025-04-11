import { spawn } from 'child_process';
import { RoomType, ROOM_TYPES, Hazard, HAZARD_CATEGORIES, HazardCategory } from "@shared/schema";
import { findAffiliateProductForText } from "@shared/affiliate-links";
import { ChildInfo, AnalysisResult } from './openai';

/**
 * Bridge function to call the DSPy Python module
 * This executes the Python script as a child process and communicates via stdin/stdout
 */
export async function callDspyAnalyzeImage(
  base64Image: string, 
  childInfo?: ChildInfo
): Promise<AnalysisResult> {
  return new Promise((resolve, reject) => {
    let pythonProcess: ReturnType<typeof spawn> | null = null;
    let timeoutId: NodeJS.Timeout | null = null;
    
    try {
      // Prepare input data for the Python script
      const inputData = {
        base64Image,
        roomTypes: ROOM_TYPES,
        hazardCategories: HAZARD_CATEGORIES,
        childInfo
      };
      
      // Set a timeout for the operation (90 seconds)
      const timeoutMs = 90000;
      timeoutId = setTimeout(() => {
        console.error(`DSPy analysis timed out after ${timeoutMs/1000} seconds`);
        // If we have a process, try to kill it
        if (pythonProcess) {
          try {
            pythonProcess.kill('SIGTERM');
          } catch (e) {
            console.error('Error killing pythonProcess:', e);
          }
        }
        reject(new Error('Image analysis timed out. Please try again.'));
      }, timeoutMs);
      
      // Spawn the Python process
      pythonProcess = spawn('python3', ['server/services/dspy_modules.py', JSON.stringify(inputData)]);
      
      let dataString = '';
      let errorString = '';
      
      // Collect data from stdout
      // TypeScript non-null assertion for stdout (will always be available for this spawn command)
      pythonProcess.stdout?.on('data', (data) => {
        dataString += data.toString();
      });
      
      // Collect any errors
      pythonProcess.stderr?.on('data', (data) => {
        errorString += data.toString();
        console.error(`Python stderr: ${data}`);
      });
      
      // Handle process completion
      pythonProcess.on('close', (code) => {
        // Clear the timeout since process has completed
        if (timeoutId !== null) {
          clearTimeout(timeoutId);
          timeoutId = null;
        }
        
        if (code !== 0) {
          console.error(`Python process exited with code ${code}`);
          console.error(`Error output: ${errorString}`);
          reject(new Error(`Python process failed with code ${code}: ${errorString}`));
          return;
        }
        
        try {
          // Parse the JSON output from the Python script
          const result = JSON.parse(dataString);
          
          if (result.error) {
            reject(new Error(result.error));
            return;
          }
          
          // Process hazards to add affiliate products
          const processedHazards = result.hazards.map((hazard: any) => {
            const description = String(hazard.description || "Unknown hazard");
            const recommendation = String(hazard.recommendation || "No recommendation provided");
            
            // Look for matching affiliate products
            const affiliateProduct = findAffiliateProductForText(description) || 
                                   findAffiliateProductForText(recommendation);
            
            return {
              description,
              risk_level: Number(hazard.risk_level || 0),
              recommendation,
              ...(affiliateProduct ? { affiliate_product: affiliateProduct } : {})
            };
          });
          
          // Create the final analysis result
          const analysisResult: AnalysisResult = {
            roomType: result.roomType as RoomType,
            hazards: processedHazards,
            overallRiskLevel: result.overallRiskLevel
          };
          
          resolve(analysisResult);
        } catch (parseError) {
          console.error('Error parsing Python output:', parseError);
          console.error('Raw output:', dataString);
          reject(parseError);
        }
      });
      
      // Handle process errors
      pythonProcess.on('error', (err) => {
        // Clear the timeout since we've encountered an error
        if (timeoutId !== null) {
          clearTimeout(timeoutId);
          timeoutId = null;
        }
        console.error('Failed to start Python process:', err);
        reject(err);
      });
      
    } catch (error) {
      console.error('Error in callDspyAnalyzeImage:', error);
      reject(error);
    }
  });
}