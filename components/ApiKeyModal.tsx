import React, { useState, useEffect } from 'react';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (key: string) => void;
  savedKey: string;
}

const ApiKeyModal: React.FC<ApiKeyModalProps> = ({ isOpen, onClose, onSave, savedKey }) => {
  const [key, setKey] = useState('');
  const [isAiStudio, setIsAiStudio] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setKey(savedKey || '');
      setIsAiStudio(typeof window !== 'undefined' && !!window.aistudio);
    }
  }, [isOpen, savedKey]);

  const handleAiStudioSelect = async () => {
    if (window.aistudio) {
        try {
            await window.aistudio.openSelectKey();
            if (process.env.API_KEY) {
                onSave(process.env.API_KEY);
            }
        } catch (e) {
            console.error(e);
        }
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="w-full max-w-md bg-[var(--neu-bg)] text-[var(--neu-text)] rounded-3xl p-6 neu-out shadow-2xl transform transition-all scale-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-start mb-4">
            <div>
                <h2 className="text-xl font-bold flex items-center gap-2">
                    <span className="text-2xl">🔑</span>
                    Cấu hình API Key
                </h2>
                <p className="text-xs opacity-70 mt-1">
                    Nhập khóa Gemini API của bạn để sử dụng ứng dụng.
                </p>
            </div>
            <button onClick={onClose} className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
            </button>
        </div>

        <div className="mb-6 space-y-4">
            {isAiStudio && (
                <div className="neu-in p-4 rounded-xl text-center">
                    <p className="text-xs opacity-80 mb-3">Đang chạy trong Google AI Studio?</p>
                    <button
                        onClick={handleAiStudioSelect}
                        className="w-full py-2.5 rounded-lg text-sm font-bold neu-btn text-banana-500 hover:text-banana-600 flex items-center justify-center gap-2"
                    >
                         <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                            <path fillRule="evenodd" d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25ZM12.75 9a.75.75 0 0 0-1.5 0v2.25H9a.75.75 0 0 0 0 1.5h2.25V15a.75.75 0 0 0 1.5 0v-2.25H15a.75.75 0 0 0 0-1.5h-2.25V9Z" clipRule="evenodd" />
                         </svg>
                         Chọn từ Google Cloud Project
                    </button>
                    <div className="flex items-center gap-2 my-3 opacity-50">
                        <div className="h-px bg-current flex-1"></div>
                        <span className="text-[10px]">HOẶC</span>
                        <div className="h-px bg-current flex-1"></div>
                    </div>
                </div>
            )}

            <div className="relative">
                <input
                    type="password"
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                    placeholder="Nhập thủ công API Key (AIza...)"
                    className="w-full neu-in rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-banana-500/50 text-sm font-mono"
                />
            </div>
            
            <div className="text-xs space-y-2 opacity-80 bg-banana-500/10 p-3 rounded-lg border border-banana-500/20">
                <p>
                    <strong>An toàn:</strong> Key được lưu cục bộ trên trình duyệt của bạn (LocalStorage).
                </p>
                {!isAiStudio && (
                    <p>
                        Chưa có Key? <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" className="text-banana-500 font-bold hover:underline">Lấy Key miễn phí tại đây ↗</a>
                    </p>
                )}
            </div>
        </div>

        <div className="flex justify-end gap-3">
            <button 
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-sm font-bold opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            >
                Đóng
            </button>
            <button 
                onClick={() => onSave(key)}
                disabled={!key.trim()}
                className={`px-6 py-2 rounded-xl text-sm font-bold transition-all ${
                    key.trim() 
                    ? 'neu-btn text-banana-500 hover:text-banana-600 active:scale-95' 
                    : 'neu-out opacity-50 cursor-not-allowed'
                }`}
            >
                Lưu Key
            </button>
        </div>
      </div>
    </div>
  );
};

export default ApiKeyModal;