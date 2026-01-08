import React, { useRef, useState } from 'react';

interface UploadAreaProps {
  onImageSelected: (base64: string, mimeType: string) => void;
}

const UploadArea: React.FC<UploadAreaProps> = ({ onImageSelected }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    processFile(file);
  };

  const processFile = (file: File | undefined) => {
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Vui lòng chỉ tải lên file hình ảnh (PNG, JPEG, WEBP).');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      const [header, base64] = result.split(',');
      const mimeType = header.match(/:(.*?);/)?.[1] || 'image/png';
      onImageSelected(base64, mimeType);
    };
    reader.readAsDataURL(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    processFile(file);
  };

  return (
    <div
      className={`w-full max-w-xl mx-auto rounded-3xl p-12 text-center cursor-pointer transition-all duration-300 ${
        isDragging
          ? 'neu-in text-banana-500 scale-95'
          : 'neu-out hover:scale-[1.02]'
      }`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={() => fileInputRef.current?.click()}
    >
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/*"
        className="hidden"
      />
      
      <div className="flex flex-col items-center gap-6">
        <div className={`w-24 h-24 rounded-full flex items-center justify-center transition-all ${
            isDragging ? 'neu-out text-banana-500' : 'neu-in opacity-80'
        }`}>
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-10 h-10">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
          </svg>
        </div>
        <div>
          <h3 className="text-2xl font-bold mb-2">Tải ảnh lên</h3>
          <p className="opacity-60 text-sm">Nhấn để chọn, kéo thả hoặc <span className="text-banana-500 font-bold">dán (Ctrl+V)</span> ảnh</p>
          <p className="text-banana-500 text-xs mt-2 font-bold uppercase tracking-wider">Hỗ trợ PNG, JPG, WEBP</p>
        </div>
      </div>
    </div>
  );
};

export default UploadArea;