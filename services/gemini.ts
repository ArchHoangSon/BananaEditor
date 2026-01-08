import { GoogleGenAI } from "@google/genai";
import { EditConfig } from "../types";

// The specific model requested: Nano Banana Pro / Gemini 3 Pro Image Preview
const MODEL_NAME = 'gemini-3-pro-image-preview';
// Safe limit for API input to avoid 413 Payload Too Large. 
// 1536px is high enough quality for AI edits but keeps base64 size manageable.
const MAX_INPUT_DIMENSION = 1536; 

/**
 * Helper to determine target dimensions and prepare image/mask
 * for Outpainting (Expand) or Cropping.
 * Resizes output to avoid 413 errors.
 */
async function prepareImageAndMask(
  base64Image: string, 
  userMaskBase64: string | null | undefined, 
  config: EditConfig
): Promise<{ processedImage: string; processedMask: string | null }> {
  
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.src = `data:image/png;base64,${base64Image}`;
    img.onload = () => {
      // 1. Determine Logical Target Dimensions (Unscaled)
      let logicalWidth = img.width;
      let logicalHeight = img.height;

      // Handle Aspect Ratio logic on the logical dimensions
      if (config.aspectRatio !== 'Original') {
        const [w, h] = config.aspectRatio.split(':').map(Number);
        const targetRatio = w / h;
        const currentRatio = img.width / img.height;
        
        if (targetRatio > currentRatio) {
           // Target is wider than Source. 
           logicalHeight = img.height;
           logicalWidth = img.height * targetRatio;
        } else {
           // Target is taller than Source.
           logicalWidth = img.width;
           logicalHeight = img.width / targetRatio;
        }
      }

      // 2. Calculate Downscale Factor to prevent 413 Errors
      // If the logical dimensions exceed MAX_INPUT_DIMENSION, we scale everything down.
      let scaleFactor = 1.0;
      const maxDimension = Math.max(logicalWidth, logicalHeight);
      if (maxDimension > MAX_INPUT_DIMENSION) {
          scaleFactor = MAX_INPUT_DIMENSION / maxDimension;
      }

      // 3. Create Canvas with PHYSICAL dimensions (Scaled)
      const canvasWidth = Math.floor(logicalWidth * scaleFactor);
      const canvasHeight = Math.floor(logicalHeight * scaleFactor);

      const canvas = document.createElement('canvas');
      canvas.width = canvasWidth;
      canvas.height = canvasHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error("Cannot create canvas context"));
        return;
      }

      // 4. Draw Image with User Transforms applied relative to the new Scale
      // LOGIC FIX: Force scale/offset to default if NOT in composition mode.
      // This ensures Basic/Inpaint modes always stay centered and full scale relative to target.
      
      let effectiveScale = config.imageScale;
      let effectiveOffsetX = config.imageOffset.x;
      let effectiveOffsetY = config.imageOffset.y;

      if (config.mode !== 'composition') {
          effectiveScale = 1.0;
          effectiveOffsetX = 0;
          effectiveOffsetY = 0;
      }

      const drawWidth = img.width * effectiveScale * scaleFactor;
      const drawHeight = img.height * effectiveScale * scaleFactor;
      
      const centerX = canvasWidth / 2;
      const centerY = canvasHeight / 2;
      
      // Calculate position
      const x = centerX - (drawWidth / 2) + (effectiveOffsetX * scaleFactor);
      const y = centerY - (drawHeight / 2) + (effectiveOffsetY * scaleFactor);

      // FILL BACKGROUND BLACK FIX:
      // When outpainting, we might have transparent empty space or transparent edges.
      // Filling with Black ensures clean edges for the AI and avoids "dark halo" artifacts.
      ctx.fillStyle = 'black';
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
      
      // Draw the image
      // Enable high quality smoothing for downscaling
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, x, y, drawWidth, drawHeight);

      const finalImageBase64 = canvas.toDataURL('image/png').split(',')[1];

      // 5. Generate Auto-Mask for Empty Areas (Same sizing logic)
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = canvasWidth;
      maskCanvas.height = canvasHeight;
      const mCtx = maskCanvas.getContext('2d');
      if (!mCtx) {
         reject(new Error("Cannot create mask context"));
         return;
      }

      // Default: White (Generate everything / Fill empty space)
      mCtx.fillStyle = 'white'; 
      mCtx.fillRect(0, 0, canvasWidth, canvasHeight);

      // Mask the actual image area as Black (Preserve)
      // We add a tiny buffer (+1 px scaled) to ensure we don't have hard edges
      // Note: We don't scale the buffer excessively, just enough to cover aliasing
      mCtx.fillStyle = 'black';
      mCtx.fillRect(x + 1, y + 1, drawWidth - 2, drawHeight - 2); 

      // 6. Merge with User Mask if exists
      if (userMaskBase64) {
        const userMaskImg = new Image();
        userMaskImg.src = `data:image/png;base64,${userMaskBase64}`;
        userMaskImg.onload = () => {
             // Draw user mask with same transforms
             mCtx.drawImage(userMaskImg, x, y, drawWidth, drawHeight);
             
             const finalMaskBase64 = maskCanvas.toDataURL('image/png').split(',')[1];
             resolve({ processedImage: finalImageBase64, processedMask: finalMaskBase64 });
        };
        userMaskImg.onerror = () => reject(new Error("Failed to load user mask"));
      } else {
        // OPTIMIZATION: Check if we actually need a mask for geometry changes
        // If there is NO user mask AND NO geometry change (Scale 1, Offset 0, Ratio Original)
        // Then the mask is essentially "All Black" (Keep Everything). 
        // Sending this to Gemini sometimes confuses it or restricts it to only editing the 1px border.
        // In this case, we send NO MASK to allow global editing/style transfer.
        
        // We consider geometry changed if mode is Composition (since user might have moved things)
        // OR if aspect ratio is not original.
        const isGeometryChanged = config.mode === 'composition' || config.aspectRatio !== 'Original';

        if (isGeometryChanged) {
            const finalMaskBase64 = maskCanvas.toDataURL('image/png').split(',')[1];
            resolve({ processedImage: finalImageBase64, processedMask: finalMaskBase64 });
        } else {
            resolve({ processedImage: finalImageBase64, processedMask: null });
        }
      }
    };
    img.onerror = () => reject(new Error("Failed to load original image"));
  });
}

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export const editImageWithGemini = async (
  base64Image: string,
  mimeType: string,
  config: EditConfig,
  apiKey: string,
  signal?: AbortSignal
): Promise<string> => {
  let processedImage, processedMask;

  try {
    // Only pass maskData if we are in Inpaint Mode
    const userMask = config.mode === 'inpaint' ? config.maskData : null;
    
    // Pre-process image (Handle Resizing, Cropping, Outpainting Mask)
    const result = await prepareImageAndMask(base64Image, userMask, config);
    processedImage = result.processedImage;
    processedMask = result.processedMask;
  } catch (error: any) {
    throw new Error("Lỗi chuẩn bị hình ảnh: " + error.message);
  }

  if (signal?.aborted) throw new Error("ABORTED");

  // SANITIZATION FIX: Remove non-ASCII characters from API Key to prevent Header errors
  const cleanApiKey = apiKey.replace(/[^\x00-\x7F]/g, "").trim();
  
  if (!cleanApiKey) {
     throw new Error("API Key không hợp lệ (Chứa ký tự không hỗ trợ). Vui lòng kiểm tra lại.");
  }

  // Use the provided API Key
  const ai = new GoogleGenAI({ apiKey: cleanApiKey });

  // 1. Prepare the parts
  const parts: any[] = [
    {
      inlineData: {
        data: processedImage,
        mimeType: "image/png", 
      },
    },
  ];

  if (processedMask) {
    parts.push({
      inlineData: {
        data: processedMask,
        mimeType: "image/png",
      },
    });
  }

  // Determine prompt
  // If Composition Mode: Force the Preservation Prompt.
  // Else: Use User Prompt or Smart Default.
  
  let finalPrompt = "";
  
  if (config.mode === 'composition') {
      finalPrompt = "Strictly preserve the original image style, colors, lighting, and details in the black unmasked areas. Only generate content for the white masked areas to seamlessly extend the image context. Do not alter the subject.";
  } else {
      finalPrompt = config.prompt.trim();
      if (!finalPrompt) {
          if (processedMask) {
               finalPrompt = "Strictly preserve the original image style, colors, lighting, and details in the black unmasked areas. Only generate content for the white masked areas to blend seamlessly.";
          } else {
               // Just processing (resize/quality/crop/style)
               finalPrompt = "Strictly preserve the original image style, colors, and details. Do not apply filters or change the artistic direction.";
          }
      }
  }

  parts.push({
    text: finalPrompt,
  });

  const imageConfig: any = {
    imageSize: config.imageSize,
  };

  // SYSTEM INSTRUCTION FIX: Explicitly tell model how to handle the mask
  // This prevents the model from returning the mask itself or getting confused by the black background.
  // Added CRITICAL instructions for preservation.
  const systemInstruction = "You are an expert AI image editor. " +
        "Input includes an image and a mask. " +
        "The mask uses WHITE for areas to generate/inpaint, and BLACK for areas to preserve. " +
        "CRITICAL: The preserved black areas MUST remain pixel-perfect identical to the original image in terms of color, lighting, texture, and noise. " +
        "Do not apply global filters, color grading, or beautification. " +
        "Do not return the mask itself. Return the final edited image.";

  const MAX_RETRIES = 3;
  let lastError: any = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (signal?.aborted) throw new Error("ABORTED");

    try {
      // Create a promise that rejects when signal aborts
      const abortPromise = new Promise((_, reject) => {
         if (signal) {
             signal.addEventListener("abort", () => reject(new Error("ABORTED")));
         }
      });

      // Race the API call against the abort signal
      const response: any = await Promise.race([
          ai.models.generateContent({
            model: MODEL_NAME,
            contents: {
              parts: parts,
            },
            config: {
              imageConfig: imageConfig,
              systemInstruction: systemInstruction, // Add System Instruction
            },
          }),
          abortPromise
      ]);

      if (response.candidates && response.candidates.length > 0) {
        const content = response.candidates[0].content;
        for (const part of content.parts) {
          if (part.inlineData && part.inlineData.data) {
             return part.inlineData.data;
          }
        }
      }
      
      throw new Error("Không tìm thấy dữ liệu ảnh trong phản hồi của AI.");

    } catch (error: any) {
      if (error.message === 'ABORTED') {
          throw error;
      }

      lastError = error;
      const errStr = JSON.stringify(error);
      
      // Check for retryable errors
      const isRetryable = 
        errStr.includes("503") || 
        errStr.includes("UNAVAILABLE") || 
        errStr.includes("Deadline expired") ||
        errStr.includes("500") ||
        errStr.includes("INTERNAL") ||
        errStr.includes("429") ||
        errStr.includes("RESOURCE_EXHAUSTED");

      if (isRetryable && attempt < MAX_RETRIES) {
        const backoffTime = 2000 * Math.pow(2, attempt);
        console.warn(`Attempt ${attempt + 1} failed. Retrying in ${backoffTime}ms...`);
        
        // Wait with abort check
        await new Promise((resolve, reject) => {
            const timer = setTimeout(resolve, backoffTime);
            signal?.addEventListener('abort', () => {
                clearTimeout(timer);
                reject(new Error("ABORTED"));
            });
        });
        
        continue;
      }
      
      break;
    }
  }

  if (lastError?.message === 'ABORTED') throw new Error("ABORTED");

  console.error("Gemini API Final Error:", lastError);
  
  let errorMessage = "Đã xảy ra lỗi khi xử lý hình ảnh.";
  const errStr = JSON.stringify(lastError);

  if (errStr.includes("403") || errStr.includes("PERMISSION_DENIED") || (lastError?.message && lastError.message.includes("API key"))) {
      errorMessage = "PERMISSION_DENIED";
  } else if (errStr.includes("429") || errStr.includes("RESOURCE_EXHAUSTED")) {
      errorMessage = "Hệ thống đang quá tải (Rate Limit), vui lòng thử lại sau.";
  } else if (errStr.includes("413") || errStr.includes("Too Large")) {
      errorMessage = "Ảnh quá lớn, vui lòng thử lại với ảnh nhỏ hơn."; // Fallback message if local resize fails
  } else if (errStr.includes("503") || errStr.includes("UNAVAILABLE") || errStr.includes("Deadline expired")) {
      errorMessage = "Dịch vụ AI đang bận (Timeout). Vui lòng thử lại.";
  } else if (lastError?.message) {
      errorMessage = lastError.message;
  }
  
  throw new Error(errorMessage);
};