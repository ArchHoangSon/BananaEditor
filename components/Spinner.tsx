import React from 'react';

const Spinner: React.FC = () => {
  return (
    <div className="relative w-20 h-20 flex items-center justify-center">
      <div className="absolute w-full h-full rounded-full neu-out animate-spin-slow"></div>
      <div className="w-12 h-12 rounded-full neu-in flex items-center justify-center">
         <div className="w-4 h-4 rounded-full bg-banana-500 animate-pulse"></div>
      </div>
    </div>
  );
};

export default Spinner;