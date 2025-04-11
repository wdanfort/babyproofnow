/**
 * Utility functions for handling images
 */

/**
 * Compresses a base64 image by reducing its quality and optionally resizing it
 * @param base64Image Base64 encoded image string (with data URL prefix)
 * @param quality Quality level (0-1), default 0.7
 * @param maxWidth Maximum width in pixels, default 1200
 * @returns Promise with compressed base64 image string
 */
export async function compressBase64Image(
  base64Image: string,
  quality = 0.7,
  maxWidth = 1200
): Promise<string> {
  return new Promise((resolve, reject) => {
    try {
      // Create an image to load the base64 data
      const img = new Image();
      img.onload = () => {
        // Calculate new dimensions keeping aspect ratio
        let width = img.width;
        let height = img.height;
        
        if (width > maxWidth) {
          const ratio = maxWidth / width;
          width = maxWidth;
          height = Math.floor(height * ratio);
        }
        
        // Create a canvas for the resized image
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        
        // Draw the image on the canvas
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not get canvas context'));
          return;
        }
        
        ctx.drawImage(img, 0, 0, width, height);
        
        // Get the compressed image as base64
        const compressedBase64 = canvas.toDataURL('image/jpeg', quality);
        resolve(compressedBase64);
      };
      
      img.onerror = () => {
        reject(new Error('Failed to load image for compression'));
      };
      
      // Set the source to the base64 data
      img.src = base64Image;
    } catch (error) {
      console.error('Error compressing image:', error);
      // Return original if compression fails
      resolve(base64Image);
    }
  });
}

/**
 * Safely stores a string in localStorage with fallback for quota exceeded errors
 * @param key localStorage key
 * @param value string value to store
 * @returns boolean indicating success
 */
export function safeLocalStorageSetItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (error) {
    console.warn(`localStorage quota exceeded for key ${key}:`, error);
    return false;
  }
}

/**
 * Stores a map of images in localStorage, with compression if needed
 * @param sessionId Session ID to use in the key
 * @param imageMap Map of analysis IDs to image URLs
 * @param attemptCompression Whether to try compressing if initial save fails
 * @returns Promise resolving to a boolean indicating success
 */
export async function storeImageMapInLocalStorage(
  sessionId: string,
  imageMap: Record<string, string>,
  attemptCompression = true
): Promise<boolean> {
  const key = `imagePreviewMap_${sessionId}`;
  
  // First try to store without compression
  try {
    const serialized = JSON.stringify(imageMap);
    localStorage.setItem(key, serialized);
    return true;
  } catch (error) {
    console.warn('localStorage quota exceeded, attempting compression...');
    
    if (!attemptCompression) {
      console.error('Could not store images in localStorage, compression disabled');
      return false;
    }
    
    // Try compressing each image
    try {
      const compressedMap: Record<string, string> = {};
      let compressedAny = false;
      
      for (const [imageKey, imageUrl] of Object.entries(imageMap)) {
        // Only compress data URLs
        if (imageUrl.startsWith('data:image')) {
          compressedMap[imageKey] = await compressBase64Image(imageUrl, 0.5, 800);
          compressedAny = true;
        } else {
          compressedMap[imageKey] = imageUrl;
        }
      }
      
      if (compressedAny) {
        try {
          const serialized = JSON.stringify(compressedMap);
          localStorage.setItem(key, serialized);
          console.log('Successfully stored compressed images in localStorage');
          return true;
        } catch (compressionError) {
          console.error('Failed to store even with compression:', compressionError);
          return false;
        }
      }
      
      return false;
    } catch (compressionError) {
      console.error('Error during image compression:', compressionError);
      return false;
    }
  }
}