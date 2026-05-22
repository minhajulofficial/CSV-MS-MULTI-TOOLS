import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Upload, Clipboard } from 'lucide-react';
import { MSG, sendToBackground } from '../../lib/messages.js';

/**
 * Drop / paste / file-pick image area. Used in the side panel for users
 * who want to feed a local image directly without going through the
 * content-script click flow.
 *
 * Pipeline: File → FileReader → base64 → background SW (which calls
 * the configured provider). The same job pipeline as the content-script
 * flow, so the result lands in the same prompt list.
 */
export default function DropTarget({ onError }) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  const submitFile = useCallback(async (file) => {
    if (!file || !file.type.startsWith('image/')) {
      onError?.('That doesn\u2019t look like an image file.');
      return;
    }
    try {
      const base64 = await fileToBase64(file);
      await sendToBackground(MSG.GENERATE_FROM_BASE64, {
        base64,
        mimeType: file.type || 'image/jpeg',
        sourceUrl: '',
        imageUrl: file.name || '',
      });
    } catch (e) {
      onError?.(e.message || 'Could not read that file.');
    }
  }, [onError]);

  // Listen for paste events anywhere in the side panel so Ctrl+V on an
  // image clipboard payload triggers a generation.
  useEffect(() => {
    const handler = (e) => {
      if (!e.clipboardData) return;
      const items = Array.from(e.clipboardData.items || []);
      const imgItem = items.find((it) => it.type && it.type.startsWith('image/'));
      if (!imgItem) return;
      const file = imgItem.getAsFile();
      if (file) {
        e.preventDefault();
        submitFile(file);
      }
    };
    window.addEventListener('paste', handler);
    return () => window.removeEventListener('paste', handler);
  }, [submitFile]);

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) submitFile(file);
  };

  const onPick = (e) => {
    const file = e.target.files?.[0];
    if (file) submitFile(file);
    // Reset so picking the same file twice fires onChange again.
    e.target.value = '';
  };

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={[
        'mt-4 rounded-lg border-2 border-dashed px-4 py-5 text-center transition cursor-pointer',
        dragging
          ? 'border-orange-500 bg-orange-500/5 text-orange-200'
          : 'border-zinc-700/80 hover:border-orange-500/60 hover:bg-zinc-900/40 text-zinc-400',
      ].join(' ')}
      onClick={() => inputRef.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click(); }}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={onPick}
      />
      <div className="flex justify-center mb-2">
        <Upload size={20} className="text-zinc-500" />
      </div>
      <div className="text-xs font-medium text-zinc-200">Drop an image here</div>
      <div className="mt-1 text-[10px] text-zinc-500 flex items-center justify-center gap-1.5">
        <span>or click to upload</span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-1">
          <Clipboard size={9} />
          paste with Ctrl+V
        </span>
      </div>
    </div>
  );
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader failed'));
    reader.readAsDataURL(file);
  });
}
