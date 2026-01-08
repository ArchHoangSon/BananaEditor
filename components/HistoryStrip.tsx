import React from 'react';
import { GeneratedImage } from '../types';

interface HistoryStripProps {
  history: GeneratedImage[];
  onSelect: (image: GeneratedImage) => void;
  currentId: string | null;
}

const HistoryStrip: React.FC<HistoryStripProps> = ({ history, onSelect, currentId }) => {
  if (history.length === 0) return null;

  return (
    <div className="neu-out rounded-2xl p-4 overflow-x-auto max-w-4xl mx-auto w-full">
      <div className="flex space-x-4 justify-center min-w-max px-2">
          {history.map((img) => (
          <button
              key={img.id}
              onClick={() => onSelect(img)}
              className={`relative flex-shrink-0 group w-16 h-16 rounded-xl overflow-hidden transition-all duration-300 ${
              currentId === img.id 
                  ? 'neu-in scale-110 ring-2 ring-banana-500 ring-offset-2 ring-offset-transparent' 
                  : 'neu-out hover:scale-105'
              }`}
          >
              <img
              src={`data:${img.mimeType};base64,${img.data}`}
              alt={img.prompt}
              className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-[8px] text-white text-center p-1">
               <span className="line-clamp-2">{img.prompt || 'Original'}</span>
              </div>
          </button>
          ))}
      </div>
    </div>
  );
};

export default HistoryStrip;