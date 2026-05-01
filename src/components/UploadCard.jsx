import React, { useState, useCallback } from 'react';
import { Upload, Image, Pen, Video, Shield } from 'lucide-react';

export default function UploadCard() {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  return (
    <div className="flex flex-col items-center justify-center w-full max-w-[700px] mx-auto px-4">
      {/* Upload Card */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative w-full rounded-2xl overflow-hidden transition-all duration-300 ${
          isDragging ? 'scale-[1.02]' : ''
        }`}
      >
        {/* Gradient border */}
        <div className="absolute inset-0 rounded-2xl p-[1px] bg-gradient-to-br from-blue-500/60 via-purple-500/40 to-pink-500/60">
          <div className="w-full h-full rounded-2xl bg-dark-800/95 backdrop-blur-sm" />
        </div>

        {/* Content */}
        <div className="relative z-10 flex flex-col items-center justify-center py-16 px-8">
          {/* Upload Icon */}
          <div className={`mb-6 transition-all duration-300 ${isDragging ? 'scale-110' : ''}`}>
            <div className="relative">
              <Upload
                size={56}
                className="text-slate-600"
                strokeWidth={1.5}
              />
              <div className="absolute inset-0 blur-xl bg-blue-500/10 rounded-full" />
            </div>
          </div>

          {/* Title */}
          <h2 className="text-xl font-bold text-slate-200 mb-6">
            Choose Files
          </h2>

          {/* File Type Buttons */}
          <div className="flex items-center gap-3 mb-8">
            <button className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-medium bg-blue-500/15 text-blue-400 border border-blue-500/30 hover:bg-blue-500/25 hover:shadow-[0_0_20px_rgba(59,130,246,0.15)] transition-all duration-200">
              <Image size={16} />
              Images
            </button>
            <button className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-medium bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/25 hover:shadow-[0_0_20px_rgba(6,182,212,0.15)] transition-all duration-200">
              <Pen size={16} />
              Vectors
            </button>
            <button className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-medium bg-red-500/15 text-red-400 border border-red-500/30 hover:bg-red-500/25 hover:shadow-[0_0_20px_rgba(239,68,68,0.15)] transition-all duration-200">
              <Video size={16} />
              Videos
            </button>
          </div>

          {/* Privacy Note */}
          <div className="flex items-center gap-2 text-slate-500 text-xs text-center max-w-md">
            <Shield size={14} className="flex-shrink-0 text-slate-600" />
            <p>
              We process your files directly on your device. All data is
              automatically removed after metadata extraction.
            </p>
          </div>
        </div>
      </div>

      {/* Footer text */}
      <p className="mt-6 text-sm text-slate-500 text-center">
        Process unlimited images in a single action
      </p>
    </div>
  );
}
