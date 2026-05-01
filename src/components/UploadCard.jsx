import React, { useState, useRef, useCallback } from 'react';
import { Upload, X, Loader2, Copy, Check, Download, Lock, Image, Layers, Video } from 'lucide-react';
import { generateMetadata, generateCSV, downloadCSV, getApiKeys, getSelectedProvider } from '../services/aiApi';

export default function UploadCard({ options }) {
  const [files, setFiles] = useState([]);
  const [results, setResults] = useState([]);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [copied, setCopied] = useState('');
  const [error, setError] = useState('');
  const [fileType, setFileType] = useState('images');
  const fileInputRef = useRef(null);

  const accept = fileType === 'images'
    ? 'image/png,image/jpeg,image/webp,image/gif'
    : fileType === 'vectors'
    ? '.svg,.eps,.ai,image/svg+xml'
    : 'video/mp4,video/webm,video/mov';

  function handleFiles(newFiles) {
    setFiles((prev) => [...prev, ...Array.from(newFiles)]);
    setError('');
  }

  function removeFile(index) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }

  function handleDrop(e) {
    e.preventDefault();
    handleFiles(e.dataTransfer.files);
  }

  const copyToClipboard = useCallback((text, key) => {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(''), 2000);
  }, []);

  async function handleProcess() {
    const keys = getApiKeys();
    const provider = getSelectedProvider();
    if (!keys[provider]) {
      setError(`Please set your ${provider.charAt(0).toUpperCase() + provider.slice(1)} API key in Settings first.`);
      return;
    }
    if (files.length === 0) return;

    setProcessing(true);
    setResults([]);
    setProgress({ current: 0, total: files.length });
    setError('');

    const newResults = [];
    for (let i = 0; i < files.length; i++) {
      setProgress({ current: i + 1, total: files.length });
      try {
        const result = await generateMetadata(files[i], options);
        newResults.push({ filename: files[i].name, ...result });
      } catch (err) {
        newResults.push({
          filename: files[i].name,
          title: '',
          description: '',
          keywords: [],
          error: err.message,
        });
      }
    }

    setResults(newResults);
    setProcessing(false);
  }

  function handleDownloadCSV() {
    if (results.length > 0) {
      const csv = generateCSV(results);
      downloadCSV(csv, 'csvtree-metadata.csv');
    }
  }

  return (
    <div className="w-full max-w-3xl mx-auto px-4">
      <div className="rounded-2xl bg-dark-800/60 border border-red-500/20 p-8 relative overflow-hidden"
        style={{ background: 'linear-gradient(145deg, rgba(15,23,41,0.6) 0%, rgba(15,23,41,0.9) 100%)' }}
      >
        {/* Upload Area */}
        {results.length === 0 && (
          <div
            className="flex flex-col items-center"
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
          >
            {files.length === 0 ? (
              <>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-12 h-12 rounded-full bg-dark-700/80 flex items-center justify-center mb-4 hover:bg-dark-600/80 transition-colors"
                >
                  <Upload size={20} className="text-slate-400" />
                </button>
                <h3 className="text-lg font-bold text-white mb-4">Choose Files</h3>
                <div className="flex gap-3 mb-5">
                  <button
                    onClick={() => { setFileType('images'); fileInputRef.current?.click(); }}
                    className="px-5 py-2 rounded-full text-sm font-medium bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 hover:bg-cyan-500/30 transition-all"
                  >
                    Images
                  </button>
                  <button
                    onClick={() => { setFileType('vectors'); fileInputRef.current?.click(); }}
                    className="px-5 py-2 rounded-full text-sm font-medium bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 hover:bg-cyan-500/30 transition-all"
                  >
                    Vectors
                  </button>
                  <button
                    onClick={() => { setFileType('videos'); fileInputRef.current?.click(); }}
                    className="px-5 py-2 rounded-full text-sm font-medium bg-red-500/20 text-red-400 border border-red-500/40 hover:bg-red-500/30 transition-all"
                  >
                    Videos
                  </button>
                </div>
                <div className="flex items-center gap-1.5 text-sm text-slate-500 mb-2">
                  <Lock size={13} />
                  Privacy Statement
                </div>
                <p className="text-xs text-slate-600 text-center max-w-md">
                  We process your files directly on your device. All data is automatically removed after metadata extraction.
                </p>
              </>
            ) : (
              <>
                {/* File previews */}
                <div className="w-full grid grid-cols-4 sm:grid-cols-6 gap-2 mb-4">
                  {files.map((file, i) => (
                    <div key={i} className="relative group">
                      <div className="aspect-square rounded-lg overflow-hidden bg-dark-700/50 border border-dark-600/20">
                        {file.type.startsWith('image/') ? (
                          <img
                            src={URL.createObjectURL(file)}
                            alt={file.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            {file.type.startsWith('video/') ? <Video size={18} className="text-slate-500" /> : <Layers size={18} className="text-slate-500" />}
                          </div>
                        )}
                      </div>
                      <button
                        onClick={() => removeFile(i)}
                        className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X size={10} className="text-white" />
                      </button>
                    </div>
                  ))}
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="aspect-square rounded-lg border-2 border-dashed border-dark-600/30 flex items-center justify-center hover:border-cyan-500/30 transition-colors"
                  >
                    <span className="text-2xl text-slate-600">+</span>
                  </button>
                </div>
                <button
                  onClick={handleProcess}
                  disabled={processing}
                  className="w-full max-w-xs py-2.5 rounded-xl text-sm font-medium bg-gradient-to-r from-cyan-600 to-blue-600 text-white hover:opacity-90 disabled:opacity-40 flex items-center justify-center gap-2 transition-all"
                >
                  {processing ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      Processing {progress.current}/{progress.total}
                    </>
                  ) : (
                    <>
                      <Image size={14} />
                      Generate Metadata ({files.length} file{files.length > 1 ? 's' : ''})
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        )}

        {/* Results */}
        {results.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-white">Results ({results.length})</h3>
              <div className="flex gap-2">
                <button
                  onClick={handleDownloadCSV}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/25 transition-all"
                >
                  <Download size={12} />
                  Download CSV
                </button>
                <button
                  onClick={() => { setResults([]); setFiles([]); }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-dark-700/50 text-slate-400 border border-dark-600/30 hover:text-slate-300 transition-all"
                >
                  New Batch
                </button>
              </div>
            </div>

            {results.map((result, i) => (
              <div key={i} className="rounded-xl bg-dark-700/40 border border-dark-600/20 p-4">
                <p className="text-xs text-cyan-400 font-medium mb-2">{result.filename}</p>
                {result.error ? (
                  <p className="text-xs text-red-400">{result.error}</p>
                ) : (
                  <div className="space-y-2">
                    {/* Title */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] text-slate-500 uppercase tracking-wider">Title</span>
                        <button onClick={() => copyToClipboard(result.title, `title-${i}`)} className="text-slate-500 hover:text-cyan-400 transition-colors">
                          {copied === `title-${i}` ? <Check size={11} className="text-green-400" /> : <Copy size={11} />}
                        </button>
                      </div>
                      <p className="text-sm text-slate-300">{result.title}</p>
                    </div>
                    {/* Description */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] text-slate-500 uppercase tracking-wider">Description</span>
                        <button onClick={() => copyToClipboard(result.description, `desc-${i}`)} className="text-slate-500 hover:text-cyan-400 transition-colors">
                          {copied === `desc-${i}` ? <Check size={11} className="text-green-400" /> : <Copy size={11} />}
                        </button>
                      </div>
                      <p className="text-xs text-slate-400">{result.description}</p>
                    </div>
                    {/* Keywords */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] text-slate-500 uppercase tracking-wider">Keywords ({result.keywords?.length || 0})</span>
                        <button onClick={() => copyToClipboard(result.keywords?.join(', ') || '', `kw-${i}`)} className="text-slate-500 hover:text-cyan-400 transition-colors">
                          {copied === `kw-${i}` ? <Check size={11} className="text-green-400" /> : <Copy size={11} />}
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {result.keywords?.map((kw, j) => (
                          <span key={j} className="px-2 py-0.5 text-[10px] rounded bg-cyan-500/10 text-cyan-400/80 border border-cyan-500/20">
                            {kw}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {error && (
          <div className="mt-4 px-3 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs text-center">
            {error}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept={accept}
          multiple
          onChange={(e) => handleFiles(e.target.files)}
          className="hidden"
        />
      </div>
    </div>
  );
}
