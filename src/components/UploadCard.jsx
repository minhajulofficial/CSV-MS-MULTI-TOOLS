import React, { useState, useCallback, useRef } from 'react';
import { Upload, Image, Pen, Video, Shield, Loader2, Download, Copy, Check, X, AlertCircle } from 'lucide-react';
import { generateMetadata, generateCSV, downloadCSV, getSelectedProvider } from '../services/aiApi';

export default function UploadCard({ options }) {
  const [isDragging, setIsDragging] = useState(false);
  const [files, setFiles] = useState([]);
  const [results, setResults] = useState([]);
  const [processing, setProcessing] = useState(false);
  const [currentFile, setCurrentFile] = useState('');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(null);
  const fileInputRef = useRef(null);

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
    const dropped = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'));
    if (dropped.length > 0) {
      setFiles(dropped);
      setResults([]);
      setError('');
    }
  }, []);

  function handleFileSelect(accept) {
    fileInputRef.current.accept = accept;
    fileInputRef.current.click();
  }

  function handleFilesChosen(e) {
    const chosen = Array.from(e.target.files);
    if (chosen.length > 0) {
      setFiles(chosen);
      setResults([]);
      setError('');
    }
  }

  async function handleGenerate() {
    if (files.length === 0) return;
    setProcessing(true);
    setError('');
    setResults([]);
    setProgress({ done: 0, total: files.length });

    const newResults = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setCurrentFile(file.name);
      setProgress({ done: i, total: files.length });
      try {
        const metadata = await generateMetadata(file, options || {});
        newResults.push({
          filename: file.name,
          title: metadata.title || '',
          description: metadata.description || '',
          keywords: metadata.keywords || [],
          prompt: metadata.prompt || '',
          status: 'success',
        });
      } catch (err) {
        newResults.push({
          filename: file.name,
          title: '',
          description: '',
          keywords: [],
          prompt: '',
          status: 'error',
          error: err.message,
        });
        if (err.message.includes('No API key')) {
          setError(err.message);
          break;
        }
      }
    }

    setResults(newResults);
    setProgress({ done: files.length, total: files.length });
    setCurrentFile('');
    setProcessing(false);
  }

  function handleDownloadCSV() {
    const successResults = results.filter((r) => r.status === 'success');
    if (successResults.length === 0) return;
    const csv = generateCSV(successResults);
    downloadCSV(csv, 'csvtree-metadata.csv');
  }

  function handleCopy(text, id) {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  }

  function handleClear() {
    setFiles([]);
    setResults([]);
    setError('');
  }

  const provider = getSelectedProvider();

  return (
    <div className="flex flex-col items-center justify-center w-full max-w-[700px] mx-auto px-4">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFilesChosen}
        multiple
        className="hidden"
      />

      {/* Upload Card */}
      {files.length === 0 ? (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`relative w-full rounded-2xl overflow-hidden transition-all duration-300 ${
            isDragging ? 'scale-[1.02]' : ''
          }`}
        >
          <div className="absolute inset-0 rounded-2xl p-[1px] bg-gradient-to-br from-blue-500/60 via-purple-500/40 to-pink-500/60">
            <div className="w-full h-full rounded-2xl bg-dark-800/95 backdrop-blur-sm" />
          </div>

          <div className="relative z-10 flex flex-col items-center justify-center py-16 px-8">
            <div className={`mb-6 transition-all duration-300 ${isDragging ? 'scale-110' : ''}`}>
              <div className="relative">
                <Upload size={56} className="text-slate-600" strokeWidth={1.5} />
                <div className="absolute inset-0 blur-xl bg-blue-500/10 rounded-full" />
              </div>
            </div>

            <h2 className="text-xl font-bold text-slate-200 mb-2">Choose Files</h2>
            <p className="text-sm text-slate-500 mb-6">Drag & drop or click to select</p>

            <div className="flex items-center gap-3 mb-8">
              <button
                onClick={() => handleFileSelect('image/*')}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-medium bg-blue-500/15 text-blue-400 border border-blue-500/30 hover:bg-blue-500/25 hover:shadow-[0_0_20px_rgba(59,130,246,0.15)] transition-all duration-200"
              >
                <Image size={16} />
                Images
              </button>
              <button
                onClick={() => handleFileSelect('.svg,.eps,.ai')}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-medium bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/25 hover:shadow-[0_0_20px_rgba(6,182,212,0.15)] transition-all duration-200"
              >
                <Pen size={16} />
                Vectors
              </button>
              <button
                onClick={() => handleFileSelect('video/*')}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-medium bg-red-500/15 text-red-400 border border-red-500/30 hover:bg-red-500/25 hover:shadow-[0_0_20px_rgba(239,68,68,0.15)] transition-all duration-200"
              >
                <Video size={16} />
                Videos
              </button>
            </div>

            <div className="flex items-center gap-2 text-slate-500 text-xs text-center max-w-md">
              <Shield size={14} className="flex-shrink-0 text-slate-600" />
              <p>
                Files are processed via AI API calls. Your images are sent securely to
                the selected AI provider ({provider}) for analysis.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Files Selected */}
          <div className="relative w-full rounded-2xl overflow-hidden">
            <div className="absolute inset-0 rounded-2xl p-[1px] bg-gradient-to-br from-blue-500/60 via-purple-500/40 to-pink-500/60">
              <div className="w-full h-full rounded-2xl bg-dark-800/95 backdrop-blur-sm" />
            </div>

            <div className="relative z-10 p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-white">
                  {files.length} file{files.length > 1 ? 's' : ''} selected
                </h3>
                <button
                  onClick={handleClear}
                  className="p-1.5 rounded-lg hover:bg-slate-700/50 text-slate-400 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              {/* File Preview Grid */}
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 mb-6 max-h-[200px] overflow-y-auto">
                {files.map((file, idx) => (
                  <div
                    key={idx}
                    className="aspect-square rounded-lg overflow-hidden bg-dark-700/50 border border-slate-700/30"
                  >
                    <img
                      src={URL.createObjectURL(file)}
                      alt={file.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ))}
              </div>

              {error && (
                <div className="mb-4 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm flex items-start gap-2">
                  <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Progress */}
              {processing && (
                <div className="mb-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Loader2 size={14} className="text-blue-400 animate-spin" />
                    <span className="text-sm text-slate-400">
                      Processing {currentFile} ({progress.done + 1}/{progress.total})
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-dark-700 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-blue-500 to-purple-500 rounded-full transition-all duration-500"
                      style={{ width: `${((progress.done + 1) / progress.total) * 100}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex gap-3">
                <button
                  onClick={handleGenerate}
                  disabled={processing}
                  className="flex-1 flex items-center justify-center gap-2 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl font-medium text-sm hover:opacity-90 disabled:opacity-40 transition-all shadow-[0_0_20px_rgba(59,130,246,0.2)]"
                >
                  {processing ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Upload size={16} />
                      Generate Metadata
                    </>
                  )}
                </button>
                {results.length > 0 && (
                  <button
                    onClick={handleDownloadCSV}
                    className="flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 transition-all"
                  >
                    <Download size={16} />
                    CSV
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Results */}
          {results.length > 0 && (
            <div className="w-full mt-6 space-y-4">
              {results.map((result, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl border p-4 ${
                    result.status === 'error'
                      ? 'bg-red-500/5 border-red-500/20'
                      : 'bg-dark-800/50 border-slate-700/30'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-sm font-medium text-slate-300 truncate flex-1">
                      {result.filename}
                    </span>
                    {result.status === 'error' && (
                      <span className="text-xs text-red-400">{result.error}</span>
                    )}
                  </div>

                  {result.status === 'success' && (
                    <>
                      {result.prompt ? (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-slate-500 uppercase">Generated Prompt</span>
                            <button
                              onClick={() => handleCopy(result.prompt, `prompt-${idx}`)}
                              className="p-1 rounded hover:bg-slate-700/50 transition-colors"
                            >
                              {copied === `prompt-${idx}` ? (
                                <Check size={12} className="text-emerald-400" />
                              ) : (
                                <Copy size={12} className="text-slate-500" />
                              )}
                            </button>
                          </div>
                          <p className="text-sm text-slate-300 bg-dark-700/50 rounded-lg p-3">
                            {result.prompt}
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {/* Title */}
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-xs text-slate-500 uppercase">Title</span>
                              <button
                                onClick={() => handleCopy(result.title, `title-${idx}`)}
                                className="p-1 rounded hover:bg-slate-700/50 transition-colors"
                              >
                                {copied === `title-${idx}` ? (
                                  <Check size={12} className="text-emerald-400" />
                                ) : (
                                  <Copy size={12} className="text-slate-500" />
                                )}
                              </button>
                            </div>
                            <p className="text-sm text-white">{result.title}</p>
                          </div>

                          {/* Description */}
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-xs text-slate-500 uppercase">Description</span>
                              <button
                                onClick={() => handleCopy(result.description, `desc-${idx}`)}
                                className="p-1 rounded hover:bg-slate-700/50 transition-colors"
                              >
                                {copied === `desc-${idx}` ? (
                                  <Check size={12} className="text-emerald-400" />
                                ) : (
                                  <Copy size={12} className="text-slate-500" />
                                )}
                              </button>
                            </div>
                            <p className="text-sm text-slate-300">{result.description}</p>
                          </div>

                          {/* Keywords */}
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-xs text-slate-500 uppercase">
                                Keywords ({result.keywords.length})
                              </span>
                              <button
                                onClick={() => handleCopy(result.keywords.join(', '), `kw-${idx}`)}
                                className="p-1 rounded hover:bg-slate-700/50 transition-colors"
                              >
                                {copied === `kw-${idx}` ? (
                                  <Check size={12} className="text-emerald-400" />
                                ) : (
                                  <Copy size={12} className="text-slate-500" />
                                )}
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {result.keywords.map((kw, ki) => (
                                <span
                                  key={ki}
                                  className="px-2 py-0.5 text-xs rounded-md bg-blue-500/10 text-blue-400 border border-blue-500/20"
                                >
                                  {kw}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <p className="mt-6 text-sm text-slate-500 text-center">
        Powered by {provider.charAt(0).toUpperCase() + provider.slice(1)} AI
      </p>
    </div>
  );
}
