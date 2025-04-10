import React, { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { Button } from "@/components/ui/button";
import { ImagePlus, X, Upload } from "lucide-react";
import { Spinner } from "@/components/ui/spinner"; 
import { useToast } from "@/hooks/use-toast";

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
  const { toast } = useToast();

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      // Filter only image files
      const imageFiles = acceptedFiles.filter((file) =>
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
    [toast]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "image/*": [".jpeg", ".jpg", ".png", ".heic"],
    },
    maxSize: 10 * 1024 * 1024, // 10MB
  });

  const removeImage = (id: string) => {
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

    setIsUploading(true);

    try {
      const uploadPromises = images
        .filter((img) => img.status !== "uploaded")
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

      // Check if all uploads were successful
      const allSuccessful = results.every((img) => img.status === "uploaded");
      if (allSuccessful) {
        toast({
          title: "Upload complete",
          description: `${results.length} image(s) uploaded successfully.`,
        });
        onUploadComplete(results);
      } else {
        const failedCount = results.filter((img) => img.status === "error").length;
        toast({
          title: "Some uploads failed",
          description: `${failedCount} of ${results.length} image(s) failed to upload.`,
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error uploading images:", error);
      toast({
        title: "Upload failed",
        description: "There was an error uploading your images. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div>
      <div className="mb-2">
        <p className="text-sm font-medium text-blue-600 mb-1">Recommendation: Upload 3-5 photos for a comprehensive safety analysis</p>
        <p className="text-xs text-gray-600 mb-2">Parents typically uncover 5+ hidden hazards in their first report!</p>
      </div>
      
      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer hover:border-primary ${
          isDragActive ? "border-primary bg-primary/5" : "border-gray-300"
        }`}
      >
        <input {...getInputProps()} />
        <ImagePlus className="h-12 w-12 mx-auto text-gray-400" />
        <p className="mt-4 text-gray-700">Drag and drop your photos here</p>
        <p className="text-sm text-gray-500 mt-1">or</p>
        <Button className="mt-4">Select Photos</Button>
        <p className="text-xs text-gray-500 mt-4">
          Supports JPG, PNG, HEIC - Max 10MB per image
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
          {isUploading ? (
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
          <h3 className="text-xl font-bold text-gray-900 mb-3 flex items-center">
            <span className="bg-blue-100 text-blue-800 text-sm py-1 px-2 rounded mr-2">Step 2</span>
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
