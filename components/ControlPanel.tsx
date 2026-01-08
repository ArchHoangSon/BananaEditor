import React, { useState, useRef, useEffect } from 'react';
import { AspectRatio, EditConfig, ImageSize, ProcessingState, EditMode } from '../types';

interface ControlPanelProps {
  config: EditConfig;
  setConfig: React.Dispatch<React.SetStateAction<EditConfig>>;
  onGenerate: () => void;
  onStop: () => void;
  onReset: () => void;
  processingState: ProcessingState;
  hasImage: boolean;
}

// Custom Dropdown Component internal to ControlPanel
interface NeuSelectProps {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: any) => void;
  disabled?: boolean;
}

const NeuSelect: React.FC<NeuSelectProps> = ({ label, value, options, onChange, disabled }) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isOpen]);

  const selectedLabel = options.find((o) => o.value === value)?.label || value;

  return (
    <div className="relative" ref={containerRef}>
      <label className="block text-xs font-bold mb-2 opacity-70 uppercase">{label}</label>
      <button
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-bold transition-all duration-200 outline-none ${
          disabled ? 'opacity-50 cursor-not-allowed neu-out' : 
          isOpen 
            ? 'neu-in text-banana-500' 
            : 'neu-out hover:text-banana-500'
        }`}
      >
        <span className="truncate mr-2">{selectedLabel}</span>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          className={`w-4 h-4 flex-shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        >
          <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
        </svg>
      </button>

      {/* Dropdown Menu */}
      <div 
        className={`absolute left-0 right-0 bottom-full lg:bottom-auto lg:top-full mb-2 lg:mb-0 lg:mt-4 p-2 neu-out rounded-xl z-50 overflow-hidden transition-all duration-200 origin-bottom lg:origin-top transform ${
          isOpen 
            ? 'opacity-100 scale-100 visible translate-y-0' 
            : 'opacity-0 scale-95 invisible translate-y-2 lg:-translate-y-2 pointer-events-none'
        }`}
      >
        <div className="flex flex-col gap-1 max-h-48 overflow-y-auto pr-1 scrollbar-hide">
          {options.map((opt) => (
            <button
              key={opt.value}
              onClick={() => {
                onChange(opt.value);
                setIsOpen(false);
              }}
              className={`w-full text-left px-3 py-3 rounded-lg text-sm font-bold transition-all flex items-center justify-between ${
                value === opt.value
                  ? 'neu-in text-banana-500'
                  : 'hover:bg-black/5 dark:hover:bg-white/5 opacity-70 hover:opacity-100'
              }`}
            >
              <span>{opt.label}</span>
              {value === opt.value && (
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                  <path fillRule="evenodd" d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z" clipRule="evenodd" />
                </svg>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

const ControlPanel: React.FC<ControlPanelProps> = ({
  config,
  setConfig,
  onGenerate,
  onStop,
  onReset,
  processingState,
  hasImage
}) => {
  const resetTransform = () => {
      setConfig({ ...config, imageScale: 1.0, imageOffset: { x: 0, y: 0 } });
  };

  const handleModeChange = (newMode: EditMode) => {
      // When switching modes, we might want to reset certain things for UX
      // For now, we just switch the mode. 
      // The MaskCanvas uses 'mode' to determine interactivity.
      setConfig(prev => ({ ...prev, mode: newMode }));
  };

  // Data for Dropdowns
  const ratioOptions: { value: AspectRatio; label: string }[] = [
    { value: 'Original', label: 'Gốc (Original)' },
    { value: '1:1', label: '1:1 (Vuông)' },
    { value: '2:3', label: '2:3 (Chân dung)' },
    { value: '3:2', label: '3:2 (Phong cảnh)' },
    { value: '3:4', label: '3:4 (Insta)' },
    { value: '4:3', label: '4:3 (TV)' },
    { value: '9:16', label: '9:16 (Story/TikTok)' },
    { value: '16:9', label: '16:9 (Youtube)' },
  ];

  const sizeOptions: { value: ImageSize; label: string }[] = [
    { value: '1K', label: '1K (Nhanh)' },
    { value: '2K', label: '2K (Chi tiết)' },
    { value: '4K', label: '4K (Siêu nét)' },
  ];

  return (
    <div className="w-full lg:w-80 flex-shrink-0 z-20 h-full overflow-y-auto p-6 flex flex-col gap-6 neu-out rounded-t-3xl lg:rounded-none border-t lg:border-t-0 lg:border-l border-white/10">
      
      <div className="flex items-center justify-between lg:block">
        <h2 className="text-lg font-bold mb-0 lg:mb-4 flex items-center gap-2 text-banana-500">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6h9.75M10.5 6a1.5 1.5 0 1 1-3 0m3 0a1.5 1.5 0 1 0-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-9.75 0h9.75" />
          </svg>
          Điều khiển
        </h2>
        {/* Mobile Reset Button */}
        <button onClick={onReset} className="lg:hidden text-xs text-red-500 font-bold">
            Xóa tất cả
        </button>
      </div>

      {/* Mode Toggle - 3 Ways */}
      <div className="flex gap-2 p-1 neu-in rounded-2xl">
          <button
            onClick={() => handleModeChange('basic')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all ${
                config.mode === 'basic' ? 'neu-out text-banana-500' : 'opacity-60 hover:opacity-100'
            }`}
          >
            Cơ bản
          </button>
          <button
            onClick={() => handleModeChange('inpaint')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all ${
                config.mode === 'inpaint' ? 'neu-out text-banana-500' : 'opacity-60 hover:opacity-100'
            }`}
          >
            Inpaint
          </button>
          <button
            onClick={() => handleModeChange('composition')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all ${
                config.mode === 'composition' ? 'neu-out text-banana-500' : 'opacity-60 hover:opacity-100'
            }`}
          >
            Bố cục
          </button>
      </div>

      {/* Brush Settings (Only in Inpaint Mode) */}
      {config.mode === 'inpaint' && (
          <div className="neu-out p-4 rounded-xl space-y-4 animate-in fade-in zoom-in-95 duration-200">
             {/* Tool Select */}
             <div className="flex gap-2">
                 <button 
                    onClick={() => setConfig({...config, maskTool: 'brush'})}
                    className={`flex-1 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 ${
                        config.maskTool === 'brush' ? 'neu-in text-banana-500' : 'neu-out opacity-60 hover:opacity-100'
                    }`}
                    title="Bút vẽ tự do"
                 >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125" />
                    </svg>
                 </button>
                 <button 
                    onClick={() => setConfig({...config, maskTool: 'lasso'})}
                    className={`flex-1 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 ${
                        config.maskTool === 'lasso' ? 'neu-in text-banana-500' : 'neu-out opacity-60 hover:opacity-100'
                    }`}
                    title="Vùng chọn Lasso (Vẽ quanh vùng cần chọn)"
                 >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9.53 16.122a3 3 0 0 0-5.78 1.128 2.25 2.25 0 0 1-2.4 2.245 4.5 4.5 0 0 0 8.4-2.245c0-.399-.078-.78-.22-1.128Zm0 0a15.998 15.998 0 0 0 3.388-1.62m-5.043-.025a15.994 15.994 0 0 1 1.622-3.395m3.42 3.42a15.995 15.995 0 0 0 4.764-4.648l3.876-5.814a1.151 1.151 0 0 0-1.597-1.597L14.146 6.32a15.996 15.996 0 0 0-4.649 4.763m3.42 3.42a6.776 6.776 0 0 0-3.42-3.42" />
                    </svg>
                 </button>
                 <button 
                    onClick={() => setConfig({...config, maskTool: 'eraser'})}
                    className={`flex-1 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 ${
                        config.maskTool === 'eraser' ? 'neu-in text-banana-500' : 'neu-out opacity-60 hover:opacity-100'
                    }`}
                    title="Tẩy Mask"
                 >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9.75 14.25 12m0 0 2.25 2.25M14.25 12l2.25-2.25M14.25 12 12 14.25m-2.58 4.92-6.374-6.375a1.125 1.125 0 0 1 0-1.59L9.42 4.83c.21-.211.497-.33.795-.33H19.5a2.25 2.25 0 0 1 2.25 2.25v10.5a2.25 2.25 0 0 1-2.25 2.25h-9.284c-.298 0-.585-.119-.795-.33Z" />
                    </svg>
                 </button>
             </div>

             {config.maskTool !== 'lasso' && (
                 <div className="animate-in fade-in duration-200">
                    <div className="flex justify-between items-center mb-2">
                        <label className="text-xs font-bold uppercase opacity-70">Kích thước cọ</label>
                        <span className="text-xs text-banana-500 font-mono font-bold">{config.brushSize}px</span>
                    </div>
                    <input 
                        type="range" 
                        min="5" 
                        max="150" 
                        value={config.brushSize}
                        onChange={(e) => setConfig({...config, brushSize: Number(e.target.value)})}
                        className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-transparent neu-in-sm accent-banana-500"
                    />
                 </div>
             )}
             <p className="text-[10px] mt-2 opacity-60 text-center">
                {config.maskTool === 'brush' ? 'Tô vào vùng cần chỉnh sửa' : config.maskTool === 'lasso' ? 'Vẽ đường bao quanh vùng cần chỉnh sửa' : 'Xóa vùng đã tô'}
             </p>
          </div>
      )}

      {/* Prompt Input / Mode Description */}
      <div>
        <label className="block text-sm font-bold mb-3 opacity-80">
            {config.mode === 'inpaint' ? 'Mô tả thay đổi' : 'Yêu cầu (Prompt)'}
        </label>
        
        {config.mode === 'composition' ? (
           <div className="neu-in rounded-xl p-4 min-h-[120px] flex flex-col items-center justify-center text-center opacity-70 gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8 text-banana-500">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z" />
                </svg>
                <p className="text-xs font-bold">Chế độ tự động</p>
                <p className="text-[10px]">Hệ thống sẽ tự động vẽ thêm chi tiết vào vùng trống để hoàn thiện bố cục, giữ nguyên chi tiết ảnh gốc.</p>
           </div>
        ) : (
           <textarea
             value={config.prompt}
             onChange={(e) => setConfig({ ...config, prompt: e.target.value })}
             disabled={processingState.isProcessing}
             placeholder={config.mode === 'inpaint'
                ? "VD: Đổi thành màu đỏ..." 
                : "VD: Thêm kính râm..."
             }
             className="w-full neu-in rounded-xl p-4 placeholder-opacity-40 focus:outline-none focus:ring-2 focus:ring-banana-500/50 min-h-[80px] lg:min-h-[120px] resize-none text-sm bg-transparent"
           />
        )}
      </div>

      {/* Custom Dropdowns using NeuSelect */}
      <div className={`grid gap-4 ${config.mode === 'composition' ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {config.mode === 'composition' && (
            <NeuSelect 
            label="Tỉ lệ"
            value={config.aspectRatio}
            options={ratioOptions}
            onChange={(val) => setConfig({ ...config, aspectRatio: val as AspectRatio })}
            />
        )}
        <NeuSelect 
           label="Chất lượng"
           value={config.imageSize}
           options={sizeOptions}
           onChange={(val) => setConfig({ ...config, imageSize: val as ImageSize })}
        />
      </div>

      {/* Scale / Crop / Outpaint Slider - ONLY IN COMPOSITION MODE */}
      {config.mode === 'composition' && (
        <div className="neu-out p-4 rounded-xl animate-in fade-in zoom-in-95 duration-200">
             <div className="flex justify-between items-center mb-3">
                <div className="flex items-center gap-2">
                    <label className="block text-xs font-bold opacity-70 uppercase">Zoom / Expand</label>
                    {(config.imageScale !== 1.0 || config.imageOffset.x !== 0 || config.imageOffset.y !== 0) && (
                        <button onClick={resetTransform} className="text-[9px] neu-btn px-2 py-1 rounded font-bold text-red-400">RESET</button>
                    )}
                </div>
                <span className={`text-xs font-mono font-bold ${config.imageScale < 1 ? 'text-blue-500' : config.imageScale > 1 ? 'text-red-500' : 'opacity-50'}`}>
                    {Math.round(config.imageScale * 100)}%
                </span>
             </div>
             <div className="flex items-center gap-3">
                 <span className="text-[10px] opacity-60">Out</span>
                 <input 
                    type="range" 
                    min="0.5" 
                    max="1.5" 
                    step="0.05"
                    value={config.imageScale}
                    onChange={(e) => setConfig({...config, imageScale: Number(e.target.value)})}
                    className="flex-1 h-2 rounded-lg appearance-none cursor-pointer bg-transparent neu-in-sm accent-banana-500"
                 />
                 <span className="text-[10px] opacity-60">In</span>
             </div>
             <p className="text-[10px] mt-2 opacity-60 text-center">
                Kéo thả ảnh trong khung Canvas để thay đổi vị trí
             </p>
        </div>
      )}

      <div className="mt-auto flex flex-col gap-4 pb-4 lg:pb-0">
        {processingState.isProcessing ? (
            <button
                onClick={onStop}
                className="w-full py-4 rounded-xl font-bold text-lg text-red-500 neu-btn active:scale-95 transition-transform flex items-center justify-center gap-2"
            >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6 animate-pulse">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 7.5A2.25 2.25 0 0 1 7.5 5.25h9a2.25 2.25 0 0 1 2.25 2.25v9a2.25 2.25 0 0 1-2.25 2.25h-9a2.25 2.25 0 0 1-2.25-2.25v-9Z" />
                </svg>
                DỪNG XỬ LÝ
            </button>
        ) : (
            <button
              onClick={onGenerate}
              disabled={!hasImage}
              className={`w-full py-4 rounded-xl font-bold text-lg transition-all flex items-center justify-center gap-2 ${
                !hasImage
                  ? 'neu-out opacity-50 cursor-not-allowed'
                  : 'neu-btn text-banana-500 hover:text-banana-600 active:scale-95'
              }`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                 <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z" />
              </svg>
              TẠO ẢNH
            </button>
        )}

        <button
          onClick={onReset}
          className="hidden lg:block w-full py-3 neu-btn rounded-xl text-sm font-bold opacity-60 hover:opacity-100 hover:text-red-500 transition-all"
        >
          Xóa tất cả
        </button>
      </div>
    </div>
  );
};

export default ControlPanel;