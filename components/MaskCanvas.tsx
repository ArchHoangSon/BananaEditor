import React, { useRef, useEffect, useState, useLayoutEffect } from 'react';
import { EditConfig } from '../types';

interface MaskCanvasProps {
  imageBase64: string;
  mimeType: string;
  brushSize: number;
  isDrawingEnabled: boolean;
  onMaskUpdate: (maskBase64: string | null) => void;
  config: EditConfig;
  onOffsetUpdate: (offset: {x: number, y: number}) => void;
  isDarkMode: boolean;
  isHdPreview: boolean;
  onCanvasInfoUpdate: (info: { w: number; h: number }) => void;
}

// Limit working canvas size for performance
const MAX_CANVAS_DIMENSION = 1280;

const MaskCanvas: React.FC<MaskCanvasProps> = ({
  imageBase64,
  mimeType,
  brushSize,
  isDrawingEnabled,
  onMaskUpdate,
  config,
  onOffsetUpdate,
  isDarkMode,
  isHdPreview,
  onCanvasInfoUpdate
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  
  // Interaction State
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasMask, setHasMask] = useState(false);
  
  // Dimensions State
  const [originalSize, setOriginalSize] = useState({ w: 0, h: 0 });
  const [workingSize, setWorkingSize] = useState({ w: 0, h: 0 }); 
  const [workingRatio, setWorkingRatio] = useState(1); 
  
  // Optimization State
  const [displayImageSrc, setDisplayImageSrc] = useState<string>("");
  const lastImageBase64Ref = useRef<string | null>(null);
  
  // Viewport Transform State
  const [viewportScale, setViewportScale] = useState(0.01); 
  const [viewportPos, setViewportPos] = useState({ x: 0, y: 0 });
  const [isFitCalculated, setIsFitCalculated] = useState(false);
  
  // Interaction Modes
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [isPanningViewport, setIsPanningViewport] = useState(false);
  const lastMousePos = useRef({ x: 0, y: 0 });
  const mouseInCanvas = useRef(false);

  // --- 1. Image Loading ---
  useEffect(() => {
    if (lastImageBase64Ref.current !== imageBase64) {
        lastImageBase64Ref.current = imageBase64;
        setOriginalSize({ w: 0, h: 0 });
        setWorkingSize({ w: 0, h: 0 });
        setIsFitCalculated(false);
        setViewportPos({ x: 0, y: 0 });
        
        const img = new Image();
        img.src = `data:${mimeType};base64,${imageBase64}`;
        img.onload = () => {
             setOriginalSize({ w: img.naturalWidth, h: img.naturalHeight });
        };
    }
  }, [imageBase64, mimeType]);

  // --- 2. Mode / Display Logic ---
  useLayoutEffect(() => {
    const img = new Image();
    img.src = `data:${mimeType};base64,${imageBase64}`;
    
    img.onload = () => {
      const natW = img.naturalWidth;
      const natH = img.naturalHeight;
      
      let scale = 1;
      const maxDim = Math.max(natW, natH);
      
      if (!isHdPreview && maxDim > MAX_CANVAS_DIMENSION) {
          scale = MAX_CANVAS_DIMENSION / maxDim;
      }
      
      const workW = Math.floor(natW * scale);
      const workH = Math.floor(natH * scale);
      
      // LOGIC FIX: Viewport Scale Compensation
      // When switching SD/HD, the workingSize changes drastically (e.g. 1280px -> 4000px).
      // Since CSS transforms scale the container, if the inner content grows 3x, the visual size grows 3x.
      // We must scale DOWN the viewportScale by the same ratio to keep the visual size constant.
      const oldW = workingSize.w;
      const newW = workW;
      
      // Only apply compensation if we have a previous size AND the image source hasn't changed (meaning it's just a mode switch)
      if (oldW > 0 && newW > 0 && lastImageBase64Ref.current === imageBase64) {
          const ratio = oldW / newW;
          setViewportScale(prev => prev * ratio);
          // Note: We don't need to adjust viewportPos because it translates the container origin (top-left),
          // which remains the visual anchor.
      }

      // Update state
      setWorkingSize({ w: workW, h: workH });
      setWorkingRatio(scale);

      // Generate display image
      if (scale < 1) {
         const canvas = document.createElement('canvas');
         canvas.width = workW;
         canvas.height = workH;
         const ctx = canvas.getContext('2d');
         if (ctx) {
             ctx.imageSmoothingEnabled = true;
             ctx.imageSmoothingQuality = 'high';
             ctx.drawImage(img, 0, 0, workW, workH);
             setDisplayImageSrc(canvas.toDataURL(mimeType));
         } else {
             setDisplayImageSrc(img.src);
         }
      } else {
         setDisplayImageSrc(img.src);
      }
    };
  }, [imageBase64, mimeType, isHdPreview]); 

  // --- 3. Report Info ---
  useEffect(() => {
      if (workingSize.w > 0 && workingSize.h > 0) {
          let outputW = originalSize.w;
          let outputH = originalSize.h;
          
          if (config.aspectRatio !== 'Original') {
             const [rw, rh] = config.aspectRatio.split(':').map(Number);
             const targetRatio = rw / rh;
             const currentRatio = originalSize.w / originalSize.h;
             
             if (targetRatio > currentRatio) {
                 outputH = originalSize.h;
                 outputW = originalSize.h * targetRatio;
             } else {
                 outputW = originalSize.w;
                 outputH = originalSize.w / targetRatio;
             }
          }
          onCanvasInfoUpdate({ w: Math.floor(outputW), h: Math.floor(outputH) });
      }
  }, [workingSize, originalSize, config.aspectRatio, onCanvasInfoUpdate]);

  // --- 4. Sync Mask Canvas ---
  useEffect(() => {
     if (canvasRef.current && workingSize.w > 0) {
        if (canvasRef.current.width !== workingSize.w || canvasRef.current.height !== workingSize.h) {
            canvasRef.current.width = workingSize.w;
            canvasRef.current.height = workingSize.h;

            if (config.maskData) {
                const ctx = canvasRef.current.getContext('2d');
                if (ctx) {
                    const img = new Image();
                    img.src = `data:image/png;base64,${config.maskData}`;
                    img.onload = () => {
                         ctx.clearRect(0, 0, workingSize.w, workingSize.h);
                         ctx.drawImage(img, 0, 0, workingSize.w, workingSize.h);
                         setHasMask(true);
                    };
                }
            }
        }
     }
  }, [workingSize, config.maskData]); 

  useEffect(() => {
      if (!config.maskData && hasMask) {
          clearMask();
      }
  }, [config.maskData]);


  // --- 5. Viewport & Fit Logic ---
  const getFrameDimensions = () => {
    if (workingSize.w === 0) return { w: 0, h: 0 };
    if (config.aspectRatio === 'Original') {
        return { w: workingSize.w, h: workingSize.h };
    }
    const [rw, rh] = config.aspectRatio.split(':').map(Number);
    const targetRatio = rw / rh;
    const currentRatio = workingSize.w / workingSize.h;
    if (targetRatio > currentRatio) {
        return { w: workingSize.h * targetRatio, h: workingSize.h };
    } else {
        return { w: workingSize.w, h: workingSize.w / targetRatio };
    }
  };

  const frameDim = getFrameDimensions();

  const calculateAndApplyFit = () => {
      if (frameDim.w > 0 && frameDim.h > 0 && containerRef.current) {
          const { clientWidth, clientHeight } = containerRef.current;
          if (clientWidth === 0 || clientHeight === 0) return;

          const padding = 60;
          const availW = clientWidth - padding;
          const availH = clientHeight - padding;
          
          if (availW <= 0 || availH <= 0) return;

          const scale = Math.min(availW / frameDim.w, availH / frameDim.h);
          const fitScale = Math.min(scale * 0.95, 20.0); 
          
          setViewportScale(fitScale);
          
          const centerX = (clientWidth - frameDim.w * fitScale) / 2;
          const centerY = (clientHeight - frameDim.h * fitScale) / 2;

          setViewportPos({ x: centerX, y: centerY });
          setIsFitCalculated(true);
      }
  };

  useEffect(() => {
    if (!isFitCalculated && frameDim.w > 0 && frameDim.h > 0) {
        calculateAndApplyFit();
    }
    const observer = new ResizeObserver(() => {
       if (!isFitCalculated) calculateAndApplyFit();
    });
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [frameDim.w, frameDim.h, isFitCalculated]); 

  // --- 6. Input Handling ---
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const isTrackpad = Math.abs(e.deltaY) < 40;
    const sensitivity = isTrackpad ? 0.01 : 0.15;
    const direction = isTrackpad ? -e.deltaY : -Math.sign(e.deltaY);
    
    // Calculate new scale
    let nextScale = isTrackpad 
        ? viewportScale * (1 + direction * sensitivity)
        : (direction > 0 ? viewportScale * 1.15 : viewportScale / 1.15);
    
    nextScale = Math.min(Math.max(0.01, nextScale), 20);
    
    // Zoom Pivot Logic
    const scaleRatio = nextScale / viewportScale;
    const newX = mouseX - (mouseX - viewportPos.x) * scaleRatio;
    const newY = mouseY - (mouseY - viewportPos.y) * scaleRatio;

    setViewportScale(nextScale);
    setViewportPos({ x: newX, y: newY });
  };

  const performButtonZoom = (direction: 'in' | 'out') => {
      if (!containerRef.current) return;
      const { clientWidth, clientHeight } = containerRef.current;
      const centerX = clientWidth / 2;
      const centerY = clientHeight / 2;
      const stepFactor = 1.2;
      const nextScaleRaw = direction === 'in' ? viewportScale * stepFactor : viewportScale / stepFactor;
      const nextScale = Math.min(Math.max(0.01, nextScaleRaw), 20);
      const scaleRatio = nextScale / viewportScale;
      const newX = centerX - (centerX - viewportPos.x) * scaleRatio;
      const newY = centerY - (centerY - viewportPos.y) * scaleRatio;
      setViewportScale(nextScale);
      setViewportPos({ x: newX, y: newY });
  };

  const zoomIn = () => performButtonZoom('in');
  const zoomOut = () => performButtonZoom('out');
  const resetZoom = () => calculateAndApplyFit();

  const handleMouseDown = (e: React.MouseEvent) => {
    lastMousePos.current = { x: e.clientX, y: e.clientY };

    if (e.button === 1) {
        e.preventDefault();
        setIsPanningViewport(true);
        return;
    }

    if (e.button === 0) {
        if (isDrawingEnabled) return; 
        
        // Allow dragging image only in Composition mode
        const canDragImage = config.mode === 'composition';
        if (canDragImage) {
            setIsDraggingImage(true);
            e.preventDefault();
        }
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const dx = e.clientX - lastMousePos.current.x;
    const dy = e.clientY - lastMousePos.current.y;
    lastMousePos.current = { x: e.clientX, y: e.clientY };

    if (isPanningViewport) {
        setViewportPos(prev => ({ x: prev.x + dx, y: prev.y + dy }));
        return;
    }

    if (isDraggingImage) {
        const deltaX = dx / viewportScale;
        const deltaY = dy / viewportScale;
        
        const adjustedDeltaX = deltaX;
        const adjustedDeltaY = deltaY;

        const originalDeltaX = adjustedDeltaX / workingRatio;
        const originalDeltaY = adjustedDeltaY / workingRatio;

        onOffsetUpdate({
            x: config.imageOffset.x + originalDeltaX,
            y: config.imageOffset.y + originalDeltaY
        });
    }
  };

  const handleMouseUp = () => {
    setIsDraggingImage(false);
    setIsPanningViewport(false);
  };

  // --- 7. Drawing Logic ---
  const getPointerPos = (e: React.MouseEvent | React.TouchEvent | MouseEvent) => {
      let clientX, clientY, target;
      if ('nativeEvent' in e) {
         if (e.nativeEvent instanceof MouseEvent) {
             return { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY };
         } else if (e.nativeEvent instanceof TouchEvent) {
             const touch = e.nativeEvent.touches[0] || e.nativeEvent.changedTouches[0];
             clientX = touch.clientX;
             clientY = touch.clientY;
             target = e.nativeEvent.target as HTMLElement;
         }
      } else {
         if (e instanceof MouseEvent) return { x: e.offsetX, y: e.offsetY };
      }
      if (!target && 'target' in e) target = e.target as HTMLElement;
      if (!target) return { x: 0, y: 0 };
      
      const rect = target.getBoundingClientRect();
      const x = (clientX! - rect.left) * (target['width'] / rect.width);
      const y = (clientY! - rect.top) * (target['height'] / rect.height);
      return { x, y };
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if ('button' in e && (e as React.MouseEvent).button !== 0) return;
    if (!isDrawingEnabled) return;
    e.stopPropagation(); 
    setIsDrawing(true);
    setHasMask(true);

    const { x, y } = getPointerPos(e);
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;

    if (config.maskTool === 'lasso') {
        // Start Lasso Path
        ctx.beginPath();
        ctx.moveTo(x, y);
        // Force visual style for lasso line (thin white line)
        ctx.lineWidth = 2 * workingRatio;
        ctx.strokeStyle = 'white'; 
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        // Note: We don't change composite operation here, we just draw on top
        ctx.globalCompositeOperation = 'source-over';
    } else {
        // Brush/Eraser Setup
        draw(e);
    }
  };

  const stopDrawing = () => {
    if (isDrawing) {
        setIsDrawing(false);
        
        // Lasso: Close path and fill on mouse up
        if (config.maskTool === 'lasso' && canvasRef.current) {
            const ctx = canvasRef.current.getContext('2d');
            if (ctx) {
                ctx.closePath();
                ctx.fillStyle = 'rgba(255, 255, 255, 1.0)';
                ctx.globalCompositeOperation = 'source-over';
                ctx.fill();
            }
        }
        
        exportMask();
    }
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !isDrawingEnabled || !canvasRef.current) return;
    const { x, y } = getPointerPos(e);
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;

    if (config.maskTool === 'lasso') {
        // Lasso: Just draw line to new point
        ctx.lineTo(x, y);
        ctx.stroke();
    } else {
        // Brush/Eraser Logic
        const effectiveBrushSize = brushSize * workingRatio;
        ctx.lineWidth = effectiveBrushSize; 
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        
        if (config.maskTool === 'eraser') {
            ctx.globalCompositeOperation = 'destination-out';
            ctx.strokeStyle = 'rgba(0,0,0,1)';
            ctx.fillStyle = 'rgba(0,0,0,1)';
        } else {
            ctx.globalCompositeOperation = 'source-over';
            ctx.strokeStyle = 'rgba(255, 255, 255, 1.0)';
            ctx.fillStyle = 'rgba(255, 255, 255, 1.0)';
        }
        ctx.beginPath();
        ctx.arc(x, y, effectiveBrushSize / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.stroke();
    }
  };

  const clearMask = () => {
      if (canvasRef.current) {
          const ctx = canvasRef.current.getContext('2d');
          if (ctx) ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
      onMaskUpdate(null);
      setHasMask(false);
  };

  const exportMask = () => {
    if (canvasRef.current) {
        const dataUrl = canvasRef.current.toDataURL('image/png');
        onMaskUpdate(dataUrl.split(',')[1]);
    }
  };

  useEffect(() => {
    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (!isDrawingEnabled || !cursorRef.current || !containerRef.current) return;
      if (mouseInCanvas.current) {
          const x = e.clientX;
          const y = e.clientY;
          cursorRef.current.style.transform = `translate(${x}px, ${y}px)`;
          cursorRef.current.style.opacity = '1';
          
          // Hide cursor for lasso as well, maybe change icon?
          // For now reusing the circle cursor but size might not be relevant for lasso
          if (config.maskTool === 'lasso') {
              cursorRef.current.style.width = '10px';
              cursorRef.current.style.height = '10px';
              cursorRef.current.style.marginLeft = '-5px';
              cursorRef.current.style.marginTop = '-5px';
          } else {
              // Reset size for brush
               const currentSize = brushSize * viewportScale * workingRatio;
               cursorRef.current.style.width = `${currentSize}px`;
               cursorRef.current.style.height = `${currentSize}px`;
               cursorRef.current.style.marginLeft = `-${currentSize / 2}px`;
               cursorRef.current.style.marginTop = `-${currentSize / 2}px`;
          }

      } else {
          cursorRef.current.style.opacity = '0';
      }
    };
    window.addEventListener('mousemove', handleGlobalMouseMove);
    return () => window.removeEventListener('mousemove', handleGlobalMouseMove);
  }, [isDrawingEnabled, config.maskTool, brushSize, viewportScale, workingRatio]);

  const checkerColors = isDarkMode ? { color1: '#374151', color2: '#1f2937' } : { color1: '#e5e7eb', color2: '#ffffff' };
  const checkerboardStyle = {
    backgroundImage: `linear-gradient(45deg, ${checkerColors.color1} 25%, transparent 25%), linear-gradient(-45deg, ${checkerColors.color1} 25%, transparent 25%), linear-gradient(45deg, transparent 75%, ${checkerColors.color1} 75%), linear-gradient(-45deg, transparent 75%, ${checkerColors.color1} 75%)`,
    backgroundColor: checkerColors.color2,
    backgroundSize: '20px 20px',
    backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px'
  };

  let cursorStyle = 'default';
  if (isPanningViewport) cursorStyle = 'grabbing';
  else if (isDrawingEnabled) {
      cursorStyle = config.maskTool === 'lasso' ? 'crosshair' : 'none';
  } 
  else if (config.mode === 'composition') cursorStyle = isDraggingImage ? 'grabbing' : 'grab';

  return (
    <div 
        className="relative w-full h-full overflow-hidden neu-in rounded-3xl select-none"
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
            handleMouseUp();
            stopDrawing();
            mouseInCanvas.current = false;
        }}
        onMouseEnter={() => {
            mouseInCanvas.current = true;
        }}
        ref={containerRef}
        style={{ cursor: cursorStyle }}
    >
      {isDrawingEnabled && config.maskTool !== 'lasso' && (
         <div 
            ref={cursorRef}
            className="pointer-events-none fixed top-0 left-0 z-50 rounded-full border border-white/80 shadow-[0_0_10px_rgba(0,0,0,0.5)] bg-white/10 backdrop-invert will-change-transform"
            style={{
                width: `${brushSize * viewportScale * workingRatio}px`,
                height: `${brushSize * viewportScale * workingRatio}px`,
                marginLeft: `-${(brushSize * viewportScale * workingRatio) / 2}px`,
                marginTop: `-${(brushSize * viewportScale * workingRatio) / 2}px`,
                opacity: 0, 
            }}
         />
      )}

      <div 
         style={{ 
             transform: `translate(${viewportPos.x}px, ${viewportPos.y}px) scale(${viewportScale})`,
             transformOrigin: '0 0',
             position: 'absolute',
             top: 0,
             left: 0,
             opacity: isFitCalculated ? 1 : 0
         }}
         className="will-change-transform"
      >
        <div 
            style={{ 
                width: frameDim.w, 
                height: frameDim.h,
                ...checkerboardStyle
            }}
            className="relative shadow-2xl overflow-hidden ring-1 ring-black/5"
        >
            <div
                style={{
                    width: workingSize.w,
                    height: workingSize.h,
                    position: 'absolute',
                    left: '50%',
                    top: '50%',
                    transform: `
                        translate(-50%, -50%) 
                        translate(${config.imageOffset.x * workingRatio}px, ${config.imageOffset.y * workingRatio}px) 
                        scale(${config.imageScale})
                    `,
                    cursor: isDrawingEnabled ? (config.maskTool === 'lasso' ? 'crosshair' : 'none') : (config.mode === 'composition' ? 'grab' : 'default'),
                    transition: isDraggingImage ? 'none' : 'transform 0.1s ease-out'
                }}
            >
                <div className="relative w-full h-full">
                    <img
                        src={displayImageSrc}
                        alt="Target"
                        className="w-full h-full object-contain pointer-events-none select-none"
                        draggable={false}
                    />
                    
                    <canvas
                        ref={canvasRef}
                        onMouseDown={startDrawing}
                        onMouseMove={draw}
                        onMouseUp={stopDrawing}
                        onMouseLeave={stopDrawing}
                        onTouchStart={startDrawing}
                        onTouchMove={draw}
                        onTouchEnd={stopDrawing}
                        className={`absolute top-0 left-0 w-full h-full touch-none ${
                            isDrawingEnabled ? 'pointer-events-auto' : 'pointer-events-none'
                        }`}
                        style={{ opacity: 0.6 }}
                    />
                </div>
            </div>
        </div>
      </div>
      
      <div 
        className="absolute bottom-6 left-1/2 -translate-x-1/2 flex gap-3 items-center neu-out-sm px-4 py-2 rounded-full z-10"
        onMouseDown={(e) => e.stopPropagation()} 
      >
         <button onClick={zoomOut} className="neu-icon-btn w-8 h-8 rounded-full opacity-70 hover:opacity-100" title="Zoom Out">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
              <path fillRule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM6.75 9.25a.75.75 0 0 0 0 1.5h6.5a.75.75 0 0 0 0-1.5h-6.5Z" clipRule="evenodd" />
            </svg>
         </button>
         <span className="text-xs font-mono w-12 text-center text-banana-500 font-bold">{Math.round(viewportScale * 100)}%</span>
         <button onClick={zoomIn} className="neu-icon-btn w-8 h-8 rounded-full opacity-70 hover:opacity-100" title="Zoom In">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
               <path fillRule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm.75-11.25a.75.75 0 0 0-1.5 0v2.5h-2.5a.75.75 0 0 0 0 1.5h2.5v2.5a.75.75 0 0 0 1.5 0v-2.5h2.5a.75.75 0 0 0 0-1.5h-2.5v-2.5Z" clipRule="evenodd" />
            </svg>
         </button>
         <div className="w-px h-4 bg-gray-500/20 mx-1"></div>
         <button onClick={resetZoom} className="text-xs opacity-60 hover:opacity-100 font-bold">
            Fit
         </button>
      </div>

      {isDrawingEnabled && (
        <div className="absolute top-4 right-4 flex gap-2 z-10" onMouseDown={(e) => e.stopPropagation()}>
            <button 
                onClick={clearMask}
                className="neu-btn px-3 py-2 rounded-full text-xs text-red-500 font-bold hover:text-red-600 flex items-center gap-1"
            >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3 h-3">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
                Xóa Mask
            </button>
        </div>
      )}
      
      {!isDrawingEnabled && config.mode === 'composition' && (
         <div className="absolute top-4 right-4 neu-out px-3 py-2 rounded-lg text-xs font-bold text-banana-500 opacity-80 pointer-events-none">
            Kéo để di chuyển ảnh (Chuột giữa để Pan)
         </div>
      )}
    </div>
  );
};

export default MaskCanvas;