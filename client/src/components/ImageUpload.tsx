import React, { useState, useCallback, useEffect } from "react";
import { useDropzone } from "react-dropzone";
import { Button } from "@/components/ui/button";
import { ImagePlus, X, Upload } from "lucide-react";
import { Spinner } from "@/components/ui/spinner"; 
import { useToast } from "@/hooks/use-toast";

// Utility function to compress images before storing them
const compressImage = (base64Image: string, maxWidth = 800, maxHeight = 600, quality = 0.7): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.src = base64Image;
    
    img.onload = () => {
      // Create a canvas to resize the image
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;
      
      // Calculate new dimensions while maintaining aspect ratio
      if (width > height) {
        if (width > maxWidth) {
          height *= maxWidth / width;
          width = maxWidth;
        }
      } else {
        if (height > maxHeight) {
          width *= maxHeight / height;
          height = maxHeight;
        }
      }
      
      // Set canvas dimensions and draw resized image
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Failed to get canvas context'));
        return;
      }
      
      ctx.drawImage(img, 0, 0, width, height);
      
      // Convert canvas to compressed base64 (using JPEG for best compression)
      const compressedBase64 = canvas.toDataURL('image/jpeg', quality);
      resolve(compressedBase64);
    };
    
    img.onerror = () => {
      reject(new Error('Failed to load image for compression'));
    };
  });
};

// Function to clean up old sessions from localStorage to prevent quota exceeded errors
const cleanupOldSessions = () => {
  try {
    // Get all keys in localStorage
    const keys = Object.keys(localStorage);
    const sessionKeys = keys.filter(key => key.startsWith('imagePreviewMap_'));
    
    // If we have more than 5 sessions, remove the oldest ones
    if (sessionKeys.length > 5) {
      // Sort by creation time (if we can extract it from the key) or just take the first ones
      sessionKeys.slice(0, sessionKeys.length - 5).forEach(key => {
        localStorage.removeItem(key);
        console.log(`Cleaned up old session data: ${key}`);
      });
    }
  } catch (error) {
    console.error('Error cleaning up localStorage:', error);
  }
};

export interface UploadedImage {
  file: File;
  preview: string;
  name: string;
  id: string;
  status: "uploading" | "uploaded" | "error";
}

interface ImageUploadProps {
  sessionId: string;
  onUploadComplete: (images: UploadedImage[]) => void;
}

const ImageUpload: React.FC<ImageUploadProps> = ({ sessionId, onUploadComplete }) => {
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isLoadingPrevImages, setIsLoadingPrevImages] = useState(false);
  const { toast } = useToast();
  
  // Fetch previously uploaded images for this session when component mounts
  // Only run this once when the component mounts
  useEffect(() => {
    const fetchPreviousImages = async () => {
      if (!sessionId) return;
      
      setIsLoadingPrevImages(true);
      try {
        // Clean up old sessions first to prevent localStorage quota issues
        cleanupOldSessions();
        
        // Check for deleted analyses to exclude them - always refresh from localStorage on each load
        const deletedAnalysesStr = localStorage.getItem(`deletedAnalyses_${sessionId}`);
        let deletedAnalyses: number[] = [];
        
        if (deletedAnalysesStr) {
          try {
            deletedAnalyses = JSON.parse(deletedAnalysesStr);
            console.log(`Found ${deletedAnalyses.length} deleted analyses to exclude:`, deletedAnalyses);
          } catch (e) {
            console.error("Error parsing deleted analyses:", e);
          }
        }
        
        // Reset images array and refetch every time to ensure consistency
        // This ensures images that were deleted elsewhere are properly removed
        
        // Fetch the analysis metadata from the server
        const response = await fetch(`/api/analyses/${sessionId}`);
        if (!response.ok) {
          throw new Error("Failed to fetch previous images");
        }
        
        const analyses = await response.json();
        console.log(`Fetched ${analyses.length} analyses from server`);
        
        // Filter out any deleted analyses
        const filteredAnalyses = analyses.filter((analysis: any) => 
          !deletedAnalyses.includes(analysis.id)
        );
        
        console.log(`After filtering deleted analyses: ${filteredAnalyses.length} of ${analyses.length} remain`);
        
        // Process server analyses if there are any
        if (filteredAnalyses.length > 0) {
          // Try to load image previews from localStorage
          const savedImagePreviews = localStorage.getItem(`imagePreviewMap_${sessionId}`);
          let savedImages: Record<string, string> = {};
          
          if (savedImagePreviews) {
            try {
              savedImages = JSON.parse(savedImagePreviews);
              console.log("Loaded saved image previews from localStorage:", Object.keys(savedImages).length);
              
              // Clean up deleted previews
              for (const key of Object.keys(savedImages)) {
                if (key.startsWith('analysis_')) {
                  const analysisId = parseInt(key.replace('analysis_', ''), 10);
                  if (deletedAnalyses.includes(analysisId)) {
                    console.log(`Removing deleted analysis preview from localStorage: ${key}`);
                    delete savedImages[key];
                  }
                }
              }
              
              // Save cleaned version
              localStorage.setItem(`imagePreviewMap_${sessionId}`, JSON.stringify(savedImages));
            } catch (e) {
              console.error("Error parsing localStorage image previews:", e);
            }
          }
          
          // Convert the analyses to our UploadedImage format (with placeholder files)
          const previousImages = await Promise.all(filteredAnalyses.map(async (analysis: any) => {
            // Check for images from API first (server memory), then fall back to localStorage
            let preview = analysis.imageUrl || savedImages[`analysis_${analysis.id}`] || "";
            
            // If no preview exists, skip this image
            if (!preview) {
              console.log(`No preview found for analysis ${analysis.id}`);
              return null;
            }
            
            // Save the server image to localStorage if it exists but is not yet in localStorage
            if (analysis.imageUrl && !savedImages[`analysis_${analysis.id}`]) {
              try {
                // Compress the image before storing it
                const compressedImage = await compressImage(analysis.imageUrl);
                savedImages[`analysis_${analysis.id}`] = compressedImage;
                localStorage.setItem(`imagePreviewMap_${sessionId}`, JSON.stringify(savedImages));
                console.log(`Saved compressed server image for analysis ${analysis.id} to localStorage`);
              } catch (compressionError) {
                console.error(`Error compressing server image for analysis ${analysis.id}:`, compressionError);
                // Fall back to original image if compression fails
                savedImages[`analysis_${analysis.id}`] = analysis.imageUrl;
                localStorage.setItem(`imagePreviewMap_${sessionId}`, JSON.stringify(savedImages));
              }
            }
            
            // Create a file object from the preview if possible
            let file: File;
            try {
              // Create a placeholder file first
              file = new File([], analysis.filename, { type: 'image/jpeg' });
              
              // Try to fetch the actual file asynchronously if we have a preview
              if (preview.startsWith('data:')) {
                // For data URLs, we can extract directly
                const matches = preview.match(/^data:([^;]+);base64,(.+)$/);
                if (matches && matches.length >= 3) {
                  const type = matches[1];
                  const base64 = matches[2];
                  const binary = atob(base64);
                  const array = new Uint8Array(binary.length);
                  for (let i = 0; i < binary.length; i++) {
                    array[i] = binary.charCodeAt(i);
                  }
                  file = new File([array], analysis.filename, { type });
                }
              }
            } catch (error) {
              console.error(`Error creating file from preview for analysis ${analysis.id}:`, error);
              file = new File([], analysis.filename, { type: 'image/jpeg' });
            }
            
            return {
              file,
              preview,
              name: analysis.filename,
              id: `prev-image-${analysis.id}`,
              status: "uploaded" as const,
              analysisId: analysis.id,
            };
          }));
          
          // Filter out any null entries (skipped images) or images without previews
          const validImages = previousImages.filter((img): img is UploadedImage => 
            img !== null && !!img.preview
          );
          
          if (validImages.length > 0) {
            setImages(validImages);
            console.log(`Loaded ${validImages.length} previously uploaded images`);
          } else {
            // If no valid images but we previously had images, clear them
            if (images.length > 0) {
              setImages([]);
              console.log("Cleared images as no valid images found");
            } else {
              console.log("No valid images found in analyses");
            }
          }
        } else {
          // No filtered analyses left, clear images
          if (images.length > 0) {
            setImages([]);
            console.log("Cleared images as no analyses remain after filtering");
          }
        }
      } catch (error) {
        console.error("Error fetching previous images:", error);
        // Don't show error toast to avoid confusion, just log it
      } finally {
        setIsLoadingPrevImages(false);
      }
    };
    
    fetchPreviousImages();
  }, [sessionId, images.length]); // Depend on both sessionId and images.length to refresh when appropriate

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      // Filter only image files
      let imageFiles = acceptedFiles.filter((file) =>
        file.type.startsWith("image/")
      );

      if (imageFiles.length === 0) {
        toast({
          title: "No valid images found",
          description: "Please upload only image files (JPG, PNG, HEIC).",
          variant: "destructive",
        });
        return;
      }

      // Check if adding these images would exceed the 30-image batch limit
      if (images.length + imageFiles.length > 30) {
        toast({
          title: "Too many images",
          description: "Maximum 30 images can be uploaded at once. Please remove some images or upload in smaller batches.",
          variant: "destructive",
        });
        
        // If there's still room for some images, only add up to the limit
        if (images.length < 30) {
          const remainingSlots = 30 - images.length;
          imageFiles = imageFiles.slice(0, remainingSlots);
          
          toast({
            title: "Batch limit reached",
            description: `Added ${remainingSlots} images. You've reached the maximum of 30 images per batch.`,
            variant: "default",
          });
        } else {
          return;
        }
      }

      // Create preview for each image
      const newImages = imageFiles.map((file) => ({
        file,
        preview: URL.createObjectURL(file),
        name: file.name,
        id: `image-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        status: "uploading" as const,
      }));

      setImages((prevImages) => [...prevImages, ...newImages]);
    },
    [toast, images]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "image/*": [".jpeg", ".jpg", ".png", ".heic"],
    },
    maxSize: 10 * 1024 * 1024, // 10MB
    // Using separate buttons for camera/gallery access instead of dropzone for better mobile support
  });

  const removeImage = async (id: string) => {
    // First check if this is a previously uploaded image (analyzed image)
    const imageToRemove = images.find(img => img.id === id);
    
    if (imageToRemove && imageToRemove.status === "uploaded" && (imageToRemove as any).analysisId) {
      // This is a previously analyzed image - handle both server and localStorage removal
      try {
        const analysisId = (imageToRemove as any).analysisId;
        const imageKey = `analysis_${analysisId}`;
        
        // 1. First add a "deleted" flag to localStorage to mark this image as deleted
        // This helps during page refresh/navigation before the actual server deletion completes
        const savedImagePreviews = localStorage.getItem(`imagePreviewMap_${sessionId}`);
        if (savedImagePreviews) {
          try {
            const savedImages = JSON.parse(savedImagePreviews);
            
            // Remove this specific image from local storage
            if (savedImages[imageKey]) {
              delete savedImages[imageKey];
              
              // Add a deletion marker to track this image was deleted
              savedImages[`deleted_${imageKey}`] = "true";
              
              localStorage.setItem(`imagePreviewMap_${sessionId}`, JSON.stringify(savedImages));
              console.log(`Marked image for analysis ${analysisId} as deleted in localStorage`);
            }
          } catch (e) {
            console.error("Error parsing localStorage during image removal:", e);
          }
        }
        
        // 2. Send deletion request to server
        try {
          console.log(`Tracking deletion for analysis ${analysisId}`);
          
          // Add the deleted analysis ID to localStorage for consistent tracking
          const deletedAnalysesKey = `deletedAnalyses_${sessionId}`;
          let deletedAnalyses: number[] = [];
          
          try {
            const existingDeleted = localStorage.getItem(deletedAnalysesKey);
            if (existingDeleted) {
              deletedAnalyses = JSON.parse(existingDeleted);
            }
          } catch (e) {
            console.error("Error parsing deleted analyses list:", e);
          }
          
          // Add this analysis ID to the deleted list if not already there
          if (!deletedAnalyses.includes(analysisId)) {
            deletedAnalyses.push(analysisId);
            localStorage.setItem(deletedAnalysesKey, JSON.stringify(deletedAnalyses));
            console.log(`Added analysis ${analysisId} to deleted analyses list: ${deletedAnalysesKey}`);
            console.log(`Current deleted analyses:`, deletedAnalyses);
          }
          
        } catch (serverError) {
          console.error(`Error tracking deleted analysis ${analysisId}:`, serverError);
        }
      } catch (error) {
        console.error("Error removing image from localStorage:", error);
      }
    }
    
    // Now remove from the UI state
    setImages((prevImages) => {
      const updatedImages = prevImages.filter((image) => image.id !== id);
      return updatedImages;
    });
  };

  const uploadImages = async () => {
    if (images.length === 0) {
      toast({
        title: "No images to upload",
        description: "Please add at least one image to analyze.",
        variant: "destructive",
      });
      return;
    }

    // Count previously uploaded images vs. new ones
    const newImagesToUpload = images.filter(img => img.status !== "uploaded");
    const previouslyUploadedImages = images.filter(img => img.status === "uploaded");
    
    // If we have no new images to upload but have previously uploaded ones, just proceed
    if (newImagesToUpload.length === 0 && previouslyUploadedImages.length > 0) {
      toast({
        title: "Using previously uploaded images",
        description: `Proceeding with ${previouslyUploadedImages.length} previously uploaded image(s).`,
      });
      onUploadComplete(images);
      return;
    }
    
    setIsUploading(true);

    try {
      const uploadPromises = newImagesToUpload
        .map(async (image) => {
          const formData = new FormData();
          formData.append("image", image.file);
          formData.append("sessionId", sessionId);

          try {
            const response = await fetch("/api/upload", {
              method: "POST",
              body: formData,
            });

            if (!response.ok) {
              throw new Error(`Upload failed: ${response.statusText}`);
            }
            
            // Parse the response and save image to localStorage
            const result = await response.json();
            
            // If there's an imageUrl and analysisId in the response, compress and save it to localStorage
            if (result.imageUrl && result.analysisId && sessionId) {
              try {
                // Compress the image before storing it
                const compressedImage = await compressImage(result.imageUrl);
                
                // Create a map key for this analysis
                const imageKey = `analysis_${result.analysisId}`;
                
                // Try to get existing map from localStorage
                const existingMap = localStorage.getItem(`imagePreviewMap_${sessionId}`);
                let imageMap: Record<string, string> = {};
                
                if (existingMap) {
                  try {
                    imageMap = JSON.parse(existingMap) as Record<string, string>;
                  } catch (e) {
                    console.error("Error parsing existing image map:", e);
                  }
                }
                
                // Add the new image to the map
                const typedMap: Record<string, string> = imageMap as Record<string, string>;
                typedMap[imageKey] = compressedImage;
                
                // Save the updated map back to localStorage
                localStorage.setItem(`imagePreviewMap_${sessionId}`, JSON.stringify(typedMap));
                console.log(`Saved compressed image for analysis ${result.analysisId} to localStorage`);
                
                // Clean up old session data to prevent localStorage quota issues
                cleanupOldSessions();
              } catch (compressionError) {
                console.error(`Error compressing image for analysis ${result.analysisId}:`, compressionError);
                // Fall back to original image if compression fails
                const imageKey = `analysis_${result.analysisId}`;
                const existingMap = localStorage.getItem(`imagePreviewMap_${sessionId}`);
                let imageMap: Record<string, string> = existingMap ? JSON.parse(existingMap) : {};
                imageMap[imageKey] = result.imageUrl;
                localStorage.setItem(`imagePreviewMap_${sessionId}`, JSON.stringify(imageMap));
              }
            }

            return {
              ...image,
              status: "uploaded" as const,
            };
          } catch (error) {
            console.error(`Error uploading ${image.name}:`, error);
            return {
              ...image,
              status: "error" as const,
            };
          }
        });

      const results = await Promise.all(uploadPromises);

      // Update status of uploaded images
      setImages((prevImages) => {
        const updatedImages = [...prevImages];
        results.forEach((result) => {
          const index = updatedImages.findIndex((img) => img.id === result.id);
          if (index !== -1) {
            updatedImages[index] = result;
          }
        });
        return updatedImages;
      });

      // Combine newly uploaded images with previously uploaded ones
      const allImages = [...previouslyUploadedImages, ...results];
      
      // Check if all uploads were successful
      const allNewUploadsSuccessful = results.every((img) => img.status === "uploaded");
      if (allNewUploadsSuccessful) {
        toast({
          title: "Upload complete",
          description: `${results.length} new image(s) uploaded successfully.`,
        });
        onUploadComplete(allImages);
      } else {
        const failedCount = results.filter((img) => img.status === "error").length;
        
        if (previouslyUploadedImages.length > 0 && failedCount < results.length) {
          // Some uploads failed but we have some previous images + some successful new ones
          toast({
            title: "Some uploads failed",
            description: `${failedCount} of ${results.length} new image(s) failed to upload. Continuing with ${allImages.length - failedCount} total images.`,
            variant: "default",
          });
          // Continue with whatever succeeded
          onUploadComplete(allImages.filter(img => img.status === "uploaded"));
        } else {
          // All new uploads failed and no previous images
          toast({
            title: "Some uploads failed",
            description: `${failedCount} of ${results.length} image(s) failed to upload.`,
            variant: "destructive",
          });
        }
      }
    } catch (error) {
      console.error("Error uploading images:", error);
      
      // If we have previously uploaded images, we can still proceed
      if (previouslyUploadedImages.length > 0) {
        toast({
          title: "Error with new uploads",
          description: `Error uploading new images, but continuing with ${previouslyUploadedImages.length} previously uploaded images.`,
          variant: "default",
        });
        onUploadComplete(previouslyUploadedImages);
      } else {
        toast({
          title: "Upload failed",
          description: "There was an error uploading your images. Please try again.",
          variant: "destructive",
        });
      }
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div>
      <div className="mb-2">
        <p className="text-sm font-medium text-blue-600 mb-1"> 4 to 6 full-room view photos are a good starting point. You can always add more.</p>
      </div>
      
      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer hover:border-primary ${
          isDragActive ? "border-primary bg-primary/5" : "border-gray-300"
        }`}
      >
        <input 
          {...getInputProps()} 
          id="camera-input"
          // Remove the fixed 'environment' capture to allow device's default camera choice
          // This fixes black camera issues on some devices
          accept="image/*" 
        />
        <ImagePlus className="h-12 w-12 mx-auto text-gray-400" />
        <p className="mt-4 text-gray-700">Drag and drop your photos here</p>
        <p className="text-sm text-gray-500 mt-1">or</p>
        
        <div className="flex flex-col sm:flex-row gap-2 justify-center mt-4">
          <Button 
            type="button" 
            className="bg-blue-500 hover:bg-blue-600"
            onClick={(e) => {
              e.stopPropagation();
              // Create a temporary input for camera access with environment capture (rear camera)
              // This gives better results on most devices
              const tempInput = document.createElement('input');
              tempInput.type = 'file';
              tempInput.accept = 'image/*';
              tempInput.capture = 'environment'; // Use rear camera by default 
              tempInput.onchange = (event) => {
                const files = (event.target as HTMLInputElement).files;
                if (files && files.length > 0) {
                  const fileArray = Array.from(files);
                  onDrop(fileArray);
                }
              };
              tempInput.click();
            }}
          >
            Take Photo
          </Button>
          
          <Button 
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              // Create a temporary input specifically for file selection
              const tempInput = document.createElement('input');
              tempInput.type = 'file';
              tempInput.accept = 'image/*';
              tempInput.multiple = true;
              tempInput.onchange = (event) => {
                const files = (event.target as HTMLInputElement).files;
                if (files && files.length > 0) {
                  const fileArray = Array.from(files);
                  onDrop(fileArray);
                }
              };
              tempInput.click();
            }}
          >
            Select from Gallery
          </Button>
        </div>
        <p className="text-xs text-gray-500 mt-4">
          Supports JPG, PNG, HEIC - Max 10MB per image
        </p>
        <p className="text-xs text-gray-500 mt-1">
          Maximum 30 images per batch, 50 images per hour
        </p>
      </div>
      
      {/* Analyze button moved up, appears right after the upload section */}
      <div className="flex flex-col items-center mt-5">
        <Button 
          onClick={uploadImages} 
          disabled={isUploading || images.length === 0} 
          size="lg"
          className="bg-orange-500 hover:bg-orange-600 font-semibold px-8"
        >
          {isLoadingPrevImages ? (
            <>
              <Spinner className="mr-2 h-4 w-4" />
              Loading previous photos...
            </>
          ) : isUploading ? (
            <>
              <Spinner className="mr-2 h-4 w-4" />
              Uploading...
            </>
          ) : (
            <>
              Scan My Photos for Safety Risks
              <Upload className="ml-2 h-4 w-4" />
            </>
          )}
        </Button>
        <p className="text-xs text-gray-600 mt-2 text-center max-w-md">
          We'll identify hazards and recommend solutions personalized to your space.
        </p>
      </div>

      {images.length > 0 && (
        <div className="mt-8 border-t pt-6">
          <h3 className="text-xl font-bold text-gray-900 mb-3">
            Spaces Queued for Safety Review
          </h3>
          {images.length === 1 && (
            <p className="text-sm text-blue-600 mb-4 p-2 bg-blue-50 rounded-md">
              Want a more complete report? Add more photos of the rest of your space!
            </p>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {images.map((image) => (
              <div
                key={image.id}
                className="relative bg-gray-100 rounded-lg overflow-hidden aspect-square"
              >
                <img
                  src={image.preview}
                  alt={image.name}
                  className="object-cover h-full w-full"
                />
                <button
                  className="absolute top-2 right-2 bg-white rounded-full p-1 shadow-md hover:bg-gray-100"
                  onClick={() => removeImage(image.id)}
                  disabled={isUploading}
                >
                  <X className="h-5 w-5 text-gray-700" />
                </button>
                <div className="absolute bottom-0 left-0 right-0 bg-white bg-opacity-90 py-2 px-3">
                  <p className="text-xs font-medium truncate">{image.name}</p>
                  {image.status === "uploading" && (
                    <p className="text-xs text-gray-500">Queued</p>
                  )}
                  {image.status === "error" && (
                    <p className="text-xs text-red-500">Failed to upload</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ImageUpload;
