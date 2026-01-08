import React, { useState, useEffect, useRef, useCallback } from 'react';
import { EditConfig, GeneratedImage, ProcessingState } from './types';
import { editImageWithGemini } from './services/gemini';
import UploadArea from './components/UploadArea';
import ControlPanel from './components/ControlPanel';
import HistoryStrip from './components/HistoryStrip';
import Spinner from './components/Spinner';
import MaskCanvas from './components/MaskCanvas';
import ApiKeyModal from './components/ApiKeyModal';

const App: React.FC = () => {
  // Theme State
  const [isDarkMode, setIsDarkMode] = useState(true);

  // App State
  const [history, setHistory] = useState<GeneratedImage[]>([]);
  const [currentImageId, setCurrentImageId] = useState<string | null>(null);
  
  // Key Management State
  const [apiKey, setApiKey] = useState<string>('');
  const [showKeyModal, setShowKeyModal] = useState(false);

  // Canvas View State
  const [isHdPreview, setIsHdPreview] = useState(false);
  const [canvasInfo, setCanvasInfo] = useState<{ w: number; h: number } | null>(null);

  const prevHdStateRef = useRef<boolean>(false);
  const hiddenInputRef = useRef<HTMLInputElement>(null);

  const [editConfig, setEditConfig] = useState<EditConfig>({
    mode: 'basic', // Default mode
    prompt: '',
    aspectRatio: 'Original',
    imageSize: '1K',
    brushSize: 40,
    maskTool: 'brush', 
    maskData: null,
    imageScale: 1.0,
    imageOffset: { x: 0, y: 0 },
  });
  
  const [processingState, setProcessingState] = useState<ProcessingState>({
    isProcessing: false,
    stage: 'idle',
    error: null,
  });

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const html = document.documentElement;
    if (isDarkMode) {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
  }, [isDarkMode]);

  // Initial Key Check & AI Studio Integration
  useEffect(() => {
    const initKey = async () => {
        // 1. Check AI Studio Environment first
        if (window.aistudio) {
            try {
                const hasSelected = await window.aistudio.hasSelectedApiKey();
                if (hasSelected && process.env.API_KEY) {
                    setApiKey(process.env.API_KEY);
                    return; // Found in AI Studio, skip local storage
                }
            } catch (e) {
                console.warn("AI Studio check failed", e);
            }
        }

        // 2. Fallback to Local Storage
        const storedKey = localStorage.getItem('gemini_api_key');
        if (storedKey) {
            setApiKey(storedKey);
        } else {
            // Only prompt if not in AI Studio (or let user trigger it manually)
            // But for UX, we delay showing the modal slightly
            const timer = setTimeout(() => setShowKeyModal(true), 1500);
            return () => clearTimeout(timer);
        }
    };
    initKey();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        const target = e.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
        
        if (!e.repeat) {
           e.preventDefault(); 
           prevHdStateRef.current = isHdPreview; 
           setIsHdPreview(prev => !prev); 
        } else {
           e.preventDefault(); 
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        const target = e.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
        e.preventDefault();
        setIsHdPreview(prevHdStateRef.current);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [isHdPreview]);

  const toggleTheme = () => setIsDarkMode(!isDarkMode);

  const handleSaveKey = (key: string) => {
    const cleanKey = key.replace(/[^\x00-\x7F]/g, "").trim();
    if (cleanKey) {
        localStorage.setItem('gemini_api_key', cleanKey);
        setApiKey(cleanKey);
        setShowKeyModal(false);
        if (processingState.error === 'PERMISSION_DENIED') {
            setProcessingState(prev => ({...prev, error: null}));
        }
    }
  };

  const handleOpenKeyModal = () => setShowKeyModal(true);

  const currentImage = history.find(img => img.id === currentImageId);

  const handleImageUpload = useCallback((base64: string, mimeType: string) => {
    const newImage: GeneratedImage = {
      id: crypto.randomUUID(),
      data: base64,
      mimeType,
      prompt: 'Original Upload',
      timestamp: Date.now(),
    };
    
    setHistory(prev => [...prev, newImage]);
    setCurrentImageId(newImage.id);
    setEditConfig(prev => ({ 
        ...prev, 
        mode: 'basic',
        prompt: '', 
        maskData: null,
        imageScale: 1.0,
        imageOffset: { x: 0, y: 0 }
    }));
    setIsHdPreview(false); 
    setProcessingState({ isProcessing: false, stage: 'idle', error: null });
  }, []);

  const handleHiddenInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      const clearInput = () => { e.target.value = ''; };

      if (!file) {
          clearInput();
          return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
          const result = event.target?.result as string;
          const [header, base64] = result.split(',');
          const mimeType = header.match(/:(.*?);/)?.[1] || 'image/png';
          handleImageUpload(base64, mimeType);
          clearInput();
      };
      reader.readAsDataURL(file);
  };

  const triggerUpload = () => {
      // Logic Fix: Check confirm BEFORE clicking input.
      // This ensures we don't rely on browser behavior during the file dialog sequence.
      if (currentImageId) {
          if (window.confirm("Tải ảnh mới sẽ thay thế không gian làm việc hiện tại?")) {
              hiddenInputRef.current?.click();
          }
      } else {
          hiddenInputRef.current?.click();
      }
  };

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
      if (showKeyModal) return;

      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const blob = items[i].getAsFile();
          if (blob) {
            e.preventDefault();
            const reader = new FileReader();
            reader.onload = (event) => {
              const result = event.target?.result as string;
              const [header, base64] = result.split(',');
              const mimeType = header.match(/:(.*?);/)?.[1] || 'image/png';
              
              if (currentImageId) {
                 if (window.confirm("Bạn có muốn thay thế ảnh hiện tại bằng ảnh từ Clipboard không?")) {
                    handleImageUpload(base64, mimeType);
                 }
              } else {
                 handleImageUpload(base64, mimeType);
              }
            };
            reader.readAsDataURL(blob);
          }
          break;
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handleImageUpload, currentImageId, showKeyModal]);

  const handleSelectHistory = (image: GeneratedImage) => {
    setCurrentImageId(image.id);
    setIsHdPreview(false);
    setProcessingState({ isProcessing: false, stage: 'idle', error: null });
    setEditConfig(prev => ({ 
        ...prev, 
        mode: 'basic',
        maskData: null, 
        imageScale: 1.0, 
        imageOffset: { x: 0, y: 0 } 
    })); 
  };

  const handleReset = (e?: React.MouseEvent) => {
    // Prevent event bubbling issues
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }

    if (window.confirm("Bạn có chắc muốn xóa toàn bộ lịch sử làm việc không?")) {
        setCurrentImageId(null);
        setHistory([]);
        setEditConfig({ 
            mode: 'basic',
            prompt: '', 
            aspectRatio: 'Original', 
            imageSize: '1K',
            brushSize: 40,
            maskTool: 'brush',
            maskData: null,
            imageScale: 1.0,
            imageOffset: { x: 0, y: 0 }
        });
        setCanvasInfo(null);
        setProcessingState({ isProcessing: false, stage: 'idle', error: null });
        
        if (hiddenInputRef.current) hiddenInputRef.current.value = '';
    }
  };

  const handleMaskUpdate = (maskBase64: string | null) => {
      setEditConfig(prev => ({ ...prev, maskData: maskBase64 }));
  };

  const handleOffsetUpdate = (offset: {x: number, y: number}) => {
      setEditConfig(prev => ({ ...prev, imageOffset: offset }));
  };

  const handleCanvasInfoUpdate = useCallback((info: { w: number; h: number }) => {
     setCanvasInfo(prev => {
        if (prev && prev.w === info.w && prev.h === info.h) return prev;
        return info;
     });
  }, []);

  const handleStop = () => {
      if (abortControllerRef.current) {
          abortControllerRef.current.abort();
          abortControllerRef.current = null;
          setProcessingState({
              isProcessing: false,
              stage: 'idle',
              error: "Đã dừng xử lý bởi người dùng.",
          });
      }
  };

  const handleGenerate = async () => {
    if (!currentImage) return;

    let effectiveKey = apiKey;

    // --- AI Studio Integration Start ---
    if (window.aistudio) {
        try {
            // Check if user has selected a key in AI Studio
            let hasKey = await window.aistudio.hasSelectedApiKey();
            
            // If not, prompt them
            if (!hasKey) {
                 await window.aistudio.openSelectKey();
                 // Assume success after dialog closes (race condition mitigation)
                 hasKey = true; 
            }

            // Sync with environment variable if available
            if (process.env.API_KEY) {
                effectiveKey = process.env.API_KEY;
                setApiKey(effectiveKey); // Sync to state for UI feedback
            }
        } catch (err) {
            console.error("AI Studio API Key Selection Error:", err);
        }
    }
    // --- AI Studio Integration End ---

    if (!effectiveKey) {
        setShowKeyModal(true);
        setProcessingState(prev => ({...prev, error: "Vui lòng nhập API Key để tiếp tục."}));
        return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setProcessingState({
      isProcessing: true,
      stage: 'generating',
      error: null,
    });

    try {
      // Force Aspect Ratio to Original if not in Composition Mode
      const finalConfig: EditConfig = {
          ...editConfig,
          aspectRatio: editConfig.mode === 'composition' ? editConfig.aspectRatio : 'Original'
      };

      const resultBase64 = await editImageWithGemini(
        currentImage.data,
        currentImage.mimeType,
        finalConfig,
        effectiveKey, 
        controller.signal
      );

      const newImage: GeneratedImage = {
        id: crypto.randomUUID(),
        data: resultBase64,
        mimeType: 'image/png', 
        prompt: editConfig.mode === 'composition' ? 'Composition Fix' : editConfig.prompt,
        timestamp: Date.now(),
      };

      setHistory(prev => [...prev, newImage]);
      setCurrentImageId(newImage.id);
      
      setEditConfig(prev => ({ 
          ...prev, 
          maskData: null, 
          // Reset geometry after generation to prevent confusion
          imageScale: 1.0,
          imageOffset: { x: 0, y: 0 }
      }));
      
      setProcessingState({
        isProcessing: false,
        stage: 'complete',
        error: null,
      });

    } catch (error: any) {
      if (error.message === 'ABORTED') {
          setProcessingState({
              isProcessing: false,
              stage: 'idle',
              error: null,
          });
      } else if (error.message === 'PERMISSION_DENIED') {
          // If permission denied, it might mean the key is bad or not selected properly.
          // Re-prompt might be useful.
          setShowKeyModal(true);
          setProcessingState({
            isProcessing: false,
            stage: 'idle',
            error: "API Key không hợp lệ hoặc không có quyền truy cập. Vui lòng kiểm tra lại.",
          });
      } else {
        setProcessingState({
            isProcessing: false,
            stage: 'idle',
            error: error.message || "Unknown error occurred",
        });
      }
    } finally {
        abortControllerRef.current = null;
    }
  };

  const downloadImage = () => {
    if (!currentImage) return;
    const link = document.createElement('a');
    link.href = `data:${currentImage.mimeType};base64,${currentImage.data}`;
    link.download = `banana-pro-edit-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const hasApiKey = !!apiKey;

  return (
    <div className="flex flex-col lg:flex-row h-screen w-screen overflow-hidden transition-colors duration-300">
      <ApiKeyModal 
         isOpen={showKeyModal} 
         onClose={() => setShowKeyModal(false)} 
         onSave={handleSaveKey} 
         savedKey={apiKey}
      />
      
      {/* Hidden File Input - Using safe style to prevent blocking */}
      <input 
         type="file" 
         ref={hiddenInputRef} 
         style={{ width: 0, height: 0, opacity: 0, position: 'absolute', top: -1000, left: -1000 }}
         accept="image/*"
         onChange={handleHiddenInputChange}
      />

      {/* Left Area: Canvas / Upload */}
      <div className="flex-1 flex flex-col h-[60vh] lg:h-full min-w-0 order-1 lg:order-1">
        
        <header className="flex-shrink-0 p-4 lg:p-6 z-10 flex justify-between items-center bg-[var(--neu-bg)]">
          <div className="flex items-center gap-3 neu-out p-2 lg:p-3 rounded-2xl scale-90 lg:scale-100 origin-top-left">
            <div className="w-10 h-10 rounded-xl neu-btn flex items-center justify-center text-banana-500">
               <span className="text-2xl">🍌</span>
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight hidden sm:block">Banana Pro Editor</h1>
              <div className="flex items-center gap-2">
                 <p className="text-xs opacity-60 font-mono">Design by Hoàng Sơn</p>
                 {!hasApiKey && (
                    <span className="flex h-2 w-2 rounded-full bg-red-500 animate-pulse" title="Disconnected"></span>
                 )}
                 {hasApiKey && (
                    <span className="flex h-2 w-2 rounded-full bg-green-500" title="Connected"></span>
                 )}
              </div>
            </div>
          </div>
          
          {canvasInfo && currentImage && (
             <div className="hidden md:flex items-center gap-4 animate-in fade-in duration-300">
                <div className="neu-in px-4 py-2 rounded-xl flex items-center gap-3">
                   <div className="flex flex-col items-end leading-tight">
                      <span className="text-[10px] opacity-60 font-bold uppercase tracking-wider">Output Size</span>
                      <span className="font-mono text-xs font-bold">{canvasInfo.w} x {canvasInfo.h}</span>
                   </div>
                   <div className="w-px h-6 bg-gray-500/20"></div>
                   <button 
                      onClick={() => setIsHdPreview(!isHdPreview)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                        isHdPreview 
                            ? 'neu-out text-banana-500' 
                            : 'neu-btn opacity-70 hover:opacity-100'
                      }`}
                      title="Chuyển chế độ hiển thị (Spacebar)"
                   >
                      {isHdPreview ? (
                         <>
                           <span className="relative flex h-2 w-2">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-banana-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-2 w-2 bg-banana-500"></span>
                            </span>
                           HD Mode
                         </>
                      ) : (
                         <>
                           <span className="h-2 w-2 rounded-full bg-gray-400"></span>
                           SD Mode
                         </>
                      )}
                   </button>
                </div>
             </div>
          )}
          
          <div className="flex items-center gap-2 lg:gap-4 scale-90 lg:scale-100 origin-top-right">
             <button 
                onClick={toggleTheme}
                className="neu-icon-btn w-10 h-10 text-banana-500"
                title="Chuyển chế độ Sáng/Tối"
             >
                {isDarkMode ? (
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z" />
                    </svg>
                ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z" />
                    </svg>
                )}
             </button>

             <button
                onClick={triggerUpload}
                className="px-3 lg:px-4 py-2 rounded-xl text-xs lg:text-sm font-bold transition-all flex items-center gap-2 neu-btn opacity-80 hover:opacity-100 hover:text-banana-500"
                title="Tải ảnh mới"
             >
                 <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                 </svg>
                 <span className="hidden sm:inline">Tải ảnh</span>
             </button>

             <button
                onClick={handleOpenKeyModal}
                className={`px-3 lg:px-4 py-2 rounded-xl text-xs lg:text-sm font-bold transition-all flex items-center gap-2 neu-btn ${
                    !hasApiKey ? 'text-red-500 animate-pulse' : 'text-green-600'
                }`}
             >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25a3 3 0 0 1 3 3m3 0a6 6 0 0 1-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1 1 21.75 8.25Z" />
                </svg>
                {hasApiKey ? 'Settings' : 'Set Key'}
             </button>

             {currentImage && (
                <button 
                  onClick={downloadImage}
                  className="neu-btn px-3 lg:px-4 py-2 rounded-xl text-xs lg:text-sm font-bold flex items-center gap-2 hover:text-banana-500"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
                    </svg>
                  Lưu
                </button>
             )}
          </div>
        </header>

        <div className="flex-1 flex items-center justify-center px-4 lg:px-6 relative min-h-0 min-w-0 transition-colors">
          {processingState.error && (
            <div className="absolute top-24 left-1/2 -translate-x-1/2 neu-out text-red-500 px-6 py-4 rounded-xl z-50 flex items-start gap-3 animate-bounce shadow-xl">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6 flex-shrink-0">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
              </svg>
              <div className="flex-1">
                <p className="font-bold">Lỗi</p>
                <p className="text-sm opacity-80">{processingState.error}</p>
              </div>
              <button onClick={() => setProcessingState(p => ({...p, error: null}))} className="hover:text-red-700">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          )}

          {processingState.isProcessing && (
            <div className="absolute inset-0 bg-black/10 backdrop-blur-sm z-40 flex flex-col items-center justify-center rounded-2xl m-4">
              <Spinner />
              <p className="mt-6 text-banana-500 font-bold animate-pulse text-lg tracking-widest">
                ĐANG XỬ LÝ...
              </p>
            </div>
          )}

          {!currentImage ? (
            <UploadArea onImageSelected={handleImageUpload} />
          ) : (
            <div className="relative w-full h-full flex items-center justify-center min-h-0 min-w-0">
                {/* Fixed: Removed isHdPreview from key to prevent remounting and losing viewport state */}
                <MaskCanvas 
                    key={currentImage.id}
                    imageBase64={currentImage.data}
                    mimeType={currentImage.mimeType}
                    brushSize={editConfig.brushSize}
                    isDrawingEnabled={editConfig.mode === 'inpaint'}
                    onMaskUpdate={handleMaskUpdate}
                    config={editConfig}
                    onOffsetUpdate={handleOffsetUpdate}
                    isDarkMode={isDarkMode}
                    isHdPreview={isHdPreview}
                    onCanvasInfoUpdate={handleCanvasInfoUpdate}
                />
            </div>
          )}
        </div>

        <div className="hidden lg:block flex-shrink-0 p-6 pt-2 pb-6">
            <HistoryStrip 
                history={history} 
                onSelect={handleSelectHistory} 
                currentId={currentImageId} 
            />
        </div>
      </div>

      <div className="order-2 lg:order-2 h-[40vh] lg:h-full w-full lg:w-auto relative z-20 shadow-[0_-5px_15px_rgba(0,0,0,0.1)] lg:shadow-none">
        <ControlPanel 
            config={editConfig}
            setConfig={setEditConfig}
            onGenerate={handleGenerate}
            onStop={handleStop}
            onReset={handleReset}
            processingState={processingState}
            hasImage={!!currentImage}
        />
      </div>
    </div>
  );
};

export default App;