export interface GeneratedImage {
  id: string;
  data: string; // Base64 string
  mimeType: string;
  prompt: string;
  timestamp: number;
}

export type AspectRatio = 'Original' | '1:1' | '2:3' | '3:2' | '3:4' | '4:3' | '9:16' | '16:9';
export type ImageSize = '1K' | '2K' | '4K';
export type MaskTool = 'brush' | 'eraser' | 'lasso';
export type EditMode = 'basic' | 'inpaint' | 'composition';

export interface EditConfig {
  mode: EditMode; // Replaces isInpaintMode
  prompt: string;
  aspectRatio: AspectRatio;
  imageSize: ImageSize;
  maskData?: string | null; // Base64 of the mask
  brushSize: number;
  maskTool: MaskTool; 
  imageScale: number; // Only active in 'composition' mode
  imageOffset: { x: number; y: number }; // Only active in 'composition' mode
}

export interface ProcessingState {
  isProcessing: boolean;
  stage: 'idle' | 'uploading' | 'thinking' | 'generating' | 'complete';
  error: string | null;
}

declare global {
  interface AIStudio {
    hasSelectedApiKey: () => Promise<boolean>;
    openSelectKey: () => Promise<void>;
  }
  
  interface Window {
    aistudio?: AIStudio;
  }
}