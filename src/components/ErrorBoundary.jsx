// Tiny error boundary so a crash in any section shows a readable error
// card instead of unmounting the whole page (black screen). With
// `fullPage`, the fallback fills the viewport so a top-level crash (no
// ancestor tree to render) still shows a recoverable screen.
import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, isChunkError: false };
  }

  static getDerivedStateFromError(error) {
    const msg = error?.message || '';
    const isChunk = msg.includes('ChunkLoadError') || msg.includes('Loading chunk') || msg.includes('Unexpected token');
    return { error, isChunkError: isChunk };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info);
    // Auto-recover from chunk load errors (stale cache after deploy)
    if (this.state.isChunkError) {
      setTimeout(() => window.location.reload(), 1500);
    }
  }

  render() {
    if (!this.state.error) return this.props.children || null;
    const msg = this.state.error?.message || String(this.state.error);
    const isChunk = this.state.isChunkError;
    const inner = (
      <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-900/20 p-4">
        <div className="flex items-center gap-2 text-red-600 dark:text-red-400 text-sm font-bold">
          <AlertTriangle size={16} /> {isChunk ? 'Updating...' : 'Something went wrong'}
        </div>
        {isChunk ? (
          <p className="mt-2 text-xs text-red-700 dark:text-red-300">
            New version detected. Reloading automatically...
          </p>
        ) : (
          <pre className="mt-2 text-[11px] text-red-700 dark:text-red-300 font-mono whitespace-pre-wrap break-words max-h-40 overflow-auto">
            {msg}
          </pre>
        )}
        <button
          onClick={() => {
            this.setState({ error: null });
            window.location.reload();
          }}
          className="mt-3 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
        >
          <RefreshCw size={11} /> Reload now
        </button>
      </div>
    );
    if (this.props.fullPage) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 p-4">
          <div className="w-full max-w-lg">{inner}</div>
        </div>
      );
    }
    return inner;
  }
}