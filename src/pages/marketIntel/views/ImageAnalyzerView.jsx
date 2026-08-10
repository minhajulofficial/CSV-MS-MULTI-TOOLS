// Microstock Intelligence - Image Analyzer view (Phase 4).
// Upload an image -> vision AI returns labelled structure: subject,
// composition, style, colors, objects, concept, stock categories,
// commercial uses and stock-style keywords. Every item is an AI Insight
// (provenance tag) - never presented as marketplace data.
import React, { useRef, useState } from 'react';
import { Upload, Loader2, Copy, RefreshCw, ImageOff, Check } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useSiteSettings } from '../../../contexts/SettingsContext';
import { useToast } from '../../../contexts/ToastContext';
import { chargeIntelAction, MARKET_INTEL_CONFIG_DEFAULTS } from '../../../services/marketIntelService';
import { analyzeImage } from '../../../services/intelAi';
import { IntelCard, ProvenanceTag, NoteBanner, EmptyState } from '../IntelUi';

const MAX_MB = 10;

function fileToUrl(file) {
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.readAsDataURL(file);
  });
}

function Row({ label, children }) {
  return (
    <div className="py-2 border-b border-gray-100 dark:border-gray-800 last:border-0">
      <div className="text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400 mb-1">{label}</div>
      <div className="text-xs leading-relaxed text-gray-700 dark:text-gray-300">{children}</div>
    </div>
  );
}

function Chip({ children, tone }) {
  return (
    <span
      className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold mr-1.5 mb-1.5 border ${
        tone === 'blue'
          ? 'bg-blue-50 text-blue-600 border-blue-200 dark:bg-blue-900/20 dark:text-blue-300 dark:border-blue-800'
          : 'bg-gray-50 text-gray-600 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700'
      }`}
    >
      {children}
    </span>
  );
}

export default function ImageAnalyzerView() {
  const { currentUser } = useAuth();
  const { settings } = useSiteSettings();
  const toast = useToast();
  const inputRef = useRef(null);

  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  const cfg = settings?.marketIntel || MARKET_INTEL_CONFIG_DEFAULTS;
  const cost = Number(cfg.credits?.imageAnalysis) || 0;

  async function pick(f) {
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      toast.error('Please choose an image file.');
      return;
    }
    if (f.size > MAX_MB * 1024 * 1024) {
      toast.error(`Image is larger than ${MAX_MB}MB - please choose a smaller file.`);
      return;
    }
    setFile(f);
    setPreview(await fileToUrl(f));
    setResult(null);
    setCopied(false);
  }

  async function run() {
    if (!file || busy) return;
    const charge = await chargeIntelAction({ user: currentUser, settings, action: 'imageAnalysis', meta: { fileName: file.name, sizeBytes: file.size } });
    if (!charge.allowed) {
      toast.error(charge.reason === 'sign-in-required' ? 'Sign in to use AI analysis (costs credits).' : 'Not enough credits - this action costs ' + charge.cost + ' credit(s).');
      return;
    }
    setBusy(true);
    try {
      const res = await analyzeImage(file, {
        onFallback: (f) => toast.warn(`Falling back from ${f.from} to ${f.to} (${f.reason})`),
      });
      setResult(res);
      toast.success('Image analyzed - every finding is an AI Insight, not marketplace data.');
    } catch (err) {
      toast.error(err.message || 'Analysis failed.');
    } finally {
      setBusy(false);
    }
  }

  async function copyKeywords() {
    const kw = result?.analysis?.keywords || [];
    try {
      await navigator.clipboard.writeText(kw.join(', '));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Copy failed - select the keywords manually.');
    }
  }

  const a = result?.analysis;

  return (
    <div className="space-y-4">
      <NoteBanner tone="blue">
        The AI reads your image client-side (it stays on your device) and returns labelled <b>AI Insights</b>. It never
        claims real marketplace numbers. Provider fallback runs through your configured API keys.
      </NoteBanner>

      <div className="grid lg:grid-cols-2 gap-4">
        {/* Upload / preview */}
        <IntelCard title="Upload" subtitle={file ? file.name : `PNG / JPG up to ${MAX_MB}MB`} action={file ? <span className="text-[10px] font-bold text-green-600">Costs {cost} credit</span> : undefined}>
          {!preview ? (
            <button
              onClick={() => inputRef.current?.click()}
              className="w-full h-52 border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-xl flex flex-col items-center justify-center gap-2 text-gray-400 hover:border-green-400 hover:text-green-500 transition-colors"
            >
              <Upload size={24} />
              <span className="text-xs font-semibold">Click to choose an image</span>
              <span className="text-[10px]">Stays on your device - no storage upload</span>
            </button>
          ) : (
            <div className="space-y-3">
              <div className="relative rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800">
                <img src={preview} alt="Uploaded" className="w-full max-h-72 object-contain bg-gray-50 dark:bg-gray-950" />
                {busy && (
                  <div className="absolute inset-0 bg-white/70 dark:bg-gray-900/70 flex flex-col items-center justify-center gap-2">
                    <Loader2 size={22} className="animate-spin text-green-500" />
                    <span className="text-[10px] font-bold uppercase tracking-widest text-gray-500">Analyzing…</span>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  disabled={busy}
                  onClick={run}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white text-xs font-bold transition-colors"
                >
                  {busy ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                  {result ? 'Re-analyze' : 'Analyze'}
                </button>
                <button
                  onClick={() => inputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 text-xs font-bold hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                >
                  <Upload size={13} /> Change
                </button>
              </div>
            </div>
          )}
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </IntelCard>

        {/* Results */}
        <IntelCard
          title="Analysis"
          subtitle={result ? `via ${result.provider}${result.fallback ? ' (fallback)' : ''} - compressed ${result.compressed.originalSize} -> ${result.compressed.compressedSize}` : 'Results appear here'}
          action={
            result && (
              <div className="flex items-center gap-1.5">
                <button onClick={copyKeywords} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-[10px] font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
                  {copied ? <Check size={11} className="text-green-500" /> : <Copy size={11} />}
                  Copy keywords
                </button>
                <ProvenanceTag source="ai_insight" />
              </div>
            )
          }
        >
          {result ? (
            <div>
              {a.notCommerciallyUsable && (
                <div className="mb-3 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-700 dark:text-amber-300">
                  <b>Heads-up:</b> {a.reason || 'The AI flagged this image as unlikely to be commercially usable as stock.'}
                </div>
              )}
              <div className="flex flex-wrap gap-1.5 mb-2">
                <Chip tone="blue">{a.visualCategory || 'photo'}</Chip>
                <Chip>{a.style || '-'}</Chip>
              </div>
              <Row label="Subject">{a.subject || '-'}</Row>
              <Row label="Composition">{a.composition || '-'}</Row>
              <Row label="Concept">{a.concept || '-'}</Row>
              <Row label="Colors">
                {(a.colors || []).map((c) => (
                  <span key={c} className="inline-flex items-center gap-1 px-2 py-0.5 mr-1.5 mb-1.5 rounded-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[10px] font-medium">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: /^#[0-9a-fA-F]{6}$/.test(c) ? c : '#ccc' }} />
                    {c}
                  </span>
                ))}
                {!(a.colors || []).length && '-'}
              </Row>
              <Row label="Detected objects">
                {(a.objects || []).map((o) => <Chip key={o}>{o}</Chip>)}
                {!(a.objects || []).length && '-'}
              </Row>
              <Row label="Likely stock categories">
                {(a.possibleStockCategories || []).map((c) => <Chip key={c} tone="blue">{c}</Chip>)}
              </Row>
              <Row label="Commercial uses">
                {(a.commercialUses || []).map((c) => <Chip key={c}>{c}</Chip>)}
              </Row>
              <Row label="Similar concepts to explore">
                {(a.similarConcepts || []).map((c) => <Chip key={c} tone="blue">{c}</Chip>)}
              </Row>
              <Row label="Stock keywords">
                <div>
                  {(a.keywords || []).map((k) => <Chip key={k}>{k}</Chip>)}
                  {!(a.keywords || []).length && 'No keywords returned.'}
                </div>
                {(a.keywords || []).length > 0 && (
                  <button onClick={copyKeywords} className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-green-600 hover:underline">
                    {copied ? <Check size={11} /> : <Copy size={11} />} {copied ? 'Copied!' : 'Copy all keywords'}
                  </button>
                )}
              </Row>
            </div>
          ) : (
            <EmptyState icon={<ImageOff size={20} />} title="No analysis yet" note="Upload an image and press Analyze to get labelled AI insights - subject, style, colors, stock categories and keywords." />
          )}
        </IntelCard>
      </div>
    </div>
  );
}