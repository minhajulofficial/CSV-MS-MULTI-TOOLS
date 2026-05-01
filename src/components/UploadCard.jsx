import React, { useState, useCallback, useRef } from 'react';
import { Upload, Image, Pen, Video, Shield, X, Loader2, Wand2 } from 'lucide-react';

const ACCEPTED_TYPES = {
  images: { accept: 'image/jpeg,image/png,image/webp,image/svg+xml,image/tiff', label: 'Images' },
  vectors: { accept: '.ai,.eps,.svg,.pdf', label: 'Vectors' },
  videos: { accept: 'video/mp4,video/quicktime,video/avi', label: 'Videos' },
};

function FilePreview({ file, onRemove }) {
  const [preview, setPreview] = useState(null);

  React.useEffect(() => {
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      setPreview(url);
      return () => URL.revokeObjectURL(url);
    }
  }, [file]);

  return (
    <div className="relative group">
      <div className="w-20 h-20 rounded-xl overflow-hidden border border-slate-700/50 bg-slate-800 flex items-center justify-center">
        {preview ? (
          <img src={preview} alt={file.name} className="w-full h-full object-cover" />
        ) : (
          <div className="text-center">
            <Image size={20} className="text-slate-600 mx-auto" />
            <p className="text-[8px] text-slate-600 mt-1 truncate max-w-[60px] px-1">
              {file.name.split('.').pop()?.toUpperCase()}
            </p>
          </div>
        )}
      </div>
      <button
        onClick={() => onRemove(file)}
        className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-red-500/80 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
      >
        <X size={10} className="text-white" />
      </button>
      <p className="text-[10px] text-slate-500 text-center mt-1 truncate max-w-[80px]">{file.name}</p>
    </div>
  );
}

export default function UploadCard({ onFilesSelected, files = [], onRemoveFile, onGenerate, generating }) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);
  const [fileType, setFileType] = useState('images');

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e) => {
      e.preventDefault();
      setIsDragging(false);
      const droppedFiles = Array.from(e.dataTransfer.files);
      if (droppedFiles.length > 0 && onFilesSelected) {
        onFilesSelected(droppedFiles);
      }
    },
    [onFilesSelected]
  );

  function handleFileInputChange(e) {
    const selected = Array.from(e.target.files);
    if (selected.length > 0 && onFilesSelected) {
      onFilesSelected(selected);
    }
    e.target.value = '';
  }

  function handleTypeClick(type) {
    setFileType(type);
    if (fileInputRef.current) {
      fileInputRef.current.accept = ACCEPTED_TYPES[type].accept;
      fileInputRef.current.click();
    }
  }

  return (
    <div className="flex flex-col items-center justify-center w-full max-w-[700px] mx-auto px-4">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={handleFileInputChange}
        className="hidden"
        accept={ACCEPTED_TYPES[fileType].accept}
      />

      {/* Upload Card */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => {
          if (fileInputRef.current) {
            fileInputRef.current.accept = ACCEPTED_TYPES[fileType].accept;
            fileInputRef.current.click();
          }
        }}
        className={`relative w-full rounded-2xl overflow-hidden transition-all duration-300 cursor-pointer ${
          isDragging ? 'scale-[1.02]' : 'hover:scale-[1.005]'
        }`}
      >
        {/* Gradient border */}
        <div className={`absolute inset-0 rounded-2xl p-[1px] bg-gradient-to-br transition-all duration-300 ${
          isDragging
            ? 'from-blue-400/80 via-purple-400/60 to-pink-400/80'
            : 'from-blue-500/60 via-purple-500/40 to-pink-500/60'
        }`}>
          <div className="w-full h-full rounded-2xl bg-dark-800/95 backdrop-blur-sm" />
        </div>

        {/* Content */}
        <div className="relative z-10 flex flex-col items-center justify-center py-16 px-8">
          {/* Upload Icon */}
          <div className={`mb-6 transition-all duration-300 ${isDragging ? 'scale-110' : ''}`}>
            <div className="relative">
              <Upload
                size={56}
                className={`transition-colors duration-300 ${isDragging ? 'text-blue-400' : 'text-slate-600'}`}
                strokeWidth={1.5}
              />
              <div className="absolute inset-0 blur-xl bg-blue-500/10 rounded-full" />
            </div>
          </div>

          {/* Title */}
          <h2 className="text-xl font-bold text-slate-200 mb-2">
            {isDragging ? 'Drop Files Here' : 'Choose Files'}
          </h2>
          <p className="text-sm text-slate-500 mb-6">or drag and drop your files</p>

          {/* File Type Buttons */}
          <div className="flex items-center gap-3 mb-8" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => handleTypeClick('images')}
              className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                fileType === 'images'
                  ? 'bg-blue-500/20 text-blue-400 border border-blue-500/40 shadow-[0_0_20px_rgba(59,130,246,0.15)]'
                  : 'bg-blue-500/15 text-blue-400 border border-blue-500/30 hover:bg-blue-500/25'
              }`}
            >
              <Image size={16} />
              Images
            </button>
            <button
              onClick={() => handleTypeClick('vectors')}
              className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                fileType === 'vectors'
                  ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 shadow-[0_0_20px_rgba(6,182,212,0.15)]'
                  : 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/25'
              }`}
            >
              <Pen size={16} />
              Vectors
            </button>
            <button
              onClick={() => handleTypeClick('videos')}
              className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                fileType === 'videos'
                  ? 'bg-red-500/20 text-red-400 border border-red-500/40 shadow-[0_0_20px_rgba(239,68,68,0.15)]'
                  : 'bg-red-500/15 text-red-400 border border-red-500/30 hover:bg-red-500/25'
              }`}
            >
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

      {/* File Previews */}
      {files.length > 0 && (
        <div className="mt-6 w-full">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm text-slate-400">
              <span className="text-white font-medium">{files.length}</span> file{files.length !== 1 ? 's' : ''} selected
            </p>
            <button
              onClick={onGenerate}
              disabled={generating}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-medium bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:opacity-90 disabled:opacity-40 transition-all shadow-[0_0_20px_rgba(59,130,246,0.2)]"
            >
              {generating ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Wand2 size={16} />
                  Generate Metadata
                </>
              )}
            </button>
          </div>
          <div className="flex flex-wrap gap-3">
            {files.map((file, i) => (
              <FilePreview key={`${file.name}-${i}`} file={file} onRemove={onRemoveFile} />
            ))}
          </div>
        </div>
      )}

      {/* Footer text */}
      <p className="mt-6 text-sm text-slate-500 text-center">
        Process unlimited images in a single action
      </p>
    </div>
  );
}
