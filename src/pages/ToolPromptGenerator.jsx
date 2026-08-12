import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Wand2, Sparkles, Copy, Check, Save, Trash2,
  Upload, X, Info, Loader2, RefreshCw, BookOpen, FileDown, Coins,
  ShieldAlert, ShieldCheck, ImagePlus, Search, Palette, Grid3x3,
  Ruler, FileText, Layers, Image as ImageIcon,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useToolGate } from '../hooks/useToolGate';
import { compressImage } from '../services/aiApi';
import { readFileAsText } from '../services/csvService';
import {
  TARGET_MODELS, STOCK_PLATFORMS, ASPECT_RATIOS, IMAGE_TYPES,
  RASTER_TYPES, VECTOR_COLOR_FORMATS, VECTOR_TYPES, ICON_MODES,
  ICON_LAYOUTS, VECTOR_COLOR_COUNTS, SIZE_PRESETS, CAPTION_BANK,
  LENGTH_OPTIONS, compileMicrostockPrompt, buildVariants,
  findIpRisks, researchKeywordsWithAi, describeReferenceImage,
  ipAuditWithAi, polishNWithAi, subscribeDrafts, saveDraft, deleteDraft,
  conceptsFromCsv, buildPromptCsv, buildPromptTxt, downloadText,
} from '../services/promptGeneratorService';

const SAMPLE_KEYWORD_SETS = [
  'minimalist desk setup, warm morning light',
  'aerial drone view of a tropical coastline, turquoise water',
  'flat lay workspace with coffee and notebook, top light',
  'abstract flowing silk fabric, soft studio lighting',
  'cozy autumn forest trail, golden hour',
  'focused barista pouring latte art, warm cafe light',
  'jogger on a bridge at dawn, fog, city skyline',
  'stacked smooth river stones, balanced bokeh background',
];

const REASON_TEXT = {
  'sign-in-required': 'Sign in to use the prompt generator.',
  'out-of-credits': 'Not enough credits — AI generation costs 1 credit.',
  'premium-required': 'AI generation requires a premium plan.',
  disabled: 'This tool is currently disabled.',
  blocked: 'Your account is blocked.',
};

function makeDefaultState() {
  return {
    keywords: '',
    description: '',
    referenceNote: '',
    negativeWords: '',
    imageType: 'raster',
    rasterType: 'background',
    vectorColorFormat: 'color',
    vectorType: 'icon',
    iconMode: 'single',
    iconLayout: 'row',
    iconColCount: 4,
    iconCount: 4,
    vectorColorCount: 2,
    traceFriendly: true,
    sizeId: SIZE_PRESETS.find((p) => p.kind === 'raster')?.id || 'raster-2k',
    customW: '',
    customH: '',
    model: 'flux',
    platform: 'adobe',
    ratio: '1:1',
    length: 'medium',
    captionBankId: 'default',
    autoAugment: true,
    ipCheck: true,
    minChars: '',
    maxChars: '',
    count: 3,
  };
}

function Card({ title, icon: Icon, subtitle, action, children }) {
  return (
    <section className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-4">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          {Icon && <Icon size={14} className="text-green-500 shrink-0" />}
          <div>
            <h2 className="text-sm font-bold leading-tight">{title}</h2>
            {subtitle && <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">{subtitle}</p>}
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Field({ label, value, onChange, placeholder, hint }) {
  return (
    <div>
      <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">{label}</label>
      <input
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-semibold text-gray-700 dark:text-gray-200 placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:border-green-400 transition-colors"
      />
      {hint && <p className="text-[10px] text-gray-400 mt-1">{hint}</p>}
    </div>
  );
}

function Num({ label, value, onChange, placeholder, min, max, suffix }) {
  return (
    <div>
      <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
        {label} {suffix && <span className="normal-case font-semibold text-gray-400">{suffix}</span>}
      </label>
      <input
        type="number"
        inputMode="numeric"
        value={value}
        min={min}
        max={max}
        onChange={onChange}
        placeholder={placeholder}
        className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-semibold text-gray-700 dark:text-gray-200 placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:border-green-400 transition-colors"
      />
    </div>
  );
}

function Area({ label, value, onChange, placeholder, rows = 2 }) {
  return (
    <div>
      <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">{label}</label>
      <textarea
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        rows={rows}
        className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-semibold text-gray-700 dark:text-gray-200 placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:border-green-400 transition-colors resize-y"
      />
    </div>
  );
}

function Chip({ active, onClick, children, title }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors border ${
        active
          ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 border-green-300 dark:border-green-800'
          : 'bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:border-green-400'
      }`}
    >
      {children}
    </button>
  );
}

function Toggle({ checked, onChange, label, note }) {
  return (
    <label className="flex items-start gap-2 text-[11px] font-bold text-gray-600 dark:text-gray-300 cursor-pointer select-none">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-green-500 mt-0.5" />
      <span>
        {label}
        {note && <span className="block text-[10px] font-semibold text-gray-400 normal-case mt-0.5">{note}</span>}
      </span>
    </label>
  );
}

export default function ToolPromptGenerator() {
  const meta = getToolSeo('promptGenerator') || {};
  const { currentUser } = useAuth();
  const toast = useToast();
  const gate = useToolGate('promptGenerator');

  const [s, setS] = useState(makeDefaultState);
  const [outputs, setOutputs] = useState([]);
  const [aiBusy, setAiBusy] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const [refImageUrl, setRefImageUrl] = useState('');
  const [refImageName, setRefImageName] = useState('');
  const [refBase64, setRefBase64] = useState('');
  const [refMime, setRefMime] = useState('image/jpeg');

  const [ipLocal, setIpLocal] = useState([]);
  const [ipAi, setIpAi] = useState(null);

  const [draftName, setDraftName] = useState('');
  const [drafts, setDrafts] = useState([]);
  const [showDocs, setShowDocs] = useState(false);

  const refInput = useRef(null);
  const csvInput = useRef(null);
  const uid = currentUser?.uid;

  useEffect(() => {
    const unsub = subscribeDrafts(uid, (list) => setDrafts(list));
    return unsub;
  }, [uid]);

  const upd = (k, v) => setS((prev) => ({ ...prev, [k]: v }));
  const setStr = (k) => (e) => upd(k, e.target.value);

  const subjectText = useMemo(
    () => [s.keywords, s.description, s.referenceNote].find((x) => String(x || '').trim()),
    [s.keywords, s.description, s.referenceNote],
  );

  const preview = useMemo(() => compileMicrostockPrompt(s), [s]);

  const ipRisks = useMemo(
    () => findIpRisks(`${s.keywords} ${s.description} ${s.referenceNote}`),
    [s.keywords, s.description, s.referenceNote],
  );

  const busy = aiBusy !== null;
  const presetList = SIZE_PRESETS.filter((p) => p.kind === s.imageType);

  useEffect(() => {
    setIpLocal(ipRisks);
  }, [ipRisks]);

  useEffect(() => {
    function onKey(e) {
      if (!(e.metaKey || e.ctrlKey) || e.key !== 'Enter') return;
      e.preventDefault();
      if (e.shiftKey) generate(true);
      else generate(false);
    }
    function onEsc(e) {
      if (e.key === 'Escape') setShowDocs(false);
    }
    window.addEventListener('keydown', onKey);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keydown', onEsc);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, aiBusy, gate]);

  function selectImageType(t) {
    const preset = SIZE_PRESETS.find((p) => p.kind === t);
    upd('imageType', t);
    if (preset) upd('sizeId', preset.id);
  }

  function clampNum(v, dflt, min, max) {
    const n = parseInt(v, 10);
    if (Number.isNaN(n)) return dflt;
    return Math.max(min, Math.min(max, n));
  }

  const count = clampNum(s.count, 3, 1, 25);

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const src = String(reader.result || '');
        resolve(src.split(',')[1] || '');
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  const fb = (f) => toast.warn(`Falling back from ${f.from} to ${f.to} (${f.reason})`);

  async function doResearch() {
    const kw = String(s.keywords || '').trim();
    if (!kw) {
      toast.error('Type keywords first — research expands them with AI.');
      return;
    }
    setAiBusy('keywords');
    try {
      const r = await researchKeywordsWithAi(kw, { onFallback: fb });
      if (!String(s.description || '').trim() && r.description) upd('description', r.description);
      if (Array.isArray(r.keywords) && r.keywords.length) upd('keywords', r.keywords.join(', '));
      toast.success('Keywords researched — description + rich keywords filled.');
    } catch (err) {
      toast.error(err.message || 'Research failed.');
    } finally {
      setAiBusy(null);
    }
  }

  async function handleRefFile(file) {
    if (!file) return;
    try {
      const { blob, mimeType } = await compressImage(file);
      const b64 = await blobToBase64(blob);
      if (refImageUrl) URL.revokeObjectURL(refImageUrl);
      setRefImageUrl(URL.createObjectURL(file));
      setRefImageName(file.name);
      setRefBase64(b64);
      setRefMime(mimeType || 'image/jpeg');
      toast.success('Reference image loaded — run "Analyze with AI" to auto-fill the concept.');
    } catch (err) {
      toast.error(err.message || 'Could not read that image.');
    } finally {
      if (refInput.current) refInput.current.value = '';
    }
  }

  function clearRef() {
    if (refImageUrl) URL.revokeObjectURL(refImageUrl);
    setRefImageUrl('');
    setRefImageName('');
    setRefBase64('');
    if (s.referenceNote) upd('referenceNote', '');
  }

  async function analyzeRef() {
    if (!refBase64) {
      toast.error('Add a reference image first.');
      return;
    }
    setAiBusy('image');
    try {
      const r = await describeReferenceImage(refBase64, refMime, { onFallback: fb });
      if (!String(s.description || '').trim() && r.description) upd('description', r.description);
      if (!String(s.keywords || '').trim() && Array.isArray(r.keywords) && r.keywords.length) {
        upd('keywords', r.keywords.join(', '));
      }
      if (r.subject) upd('referenceNote', r.subject);
      toast.success('Reference analyzed — concept fields filled.');
    } catch (err) {
      toast.error(err.message || 'Analysis failed.');
    } finally {
      setAiBusy(null);
    }
  }

  async function runIpAudit() {
    const text = `${s.keywords} ${s.description} ${s.referenceNote}`.trim();
    if (!text) {
      toast.error('Add keywords or a description before auditing IP.');
      return;
    }
    setAiBusy('ip');
    try {
      const r = await ipAuditWithAi(text, { onFallback: fb });
      setIpAi(r);
      toast[r.safe ? 'success' : 'error'](r.note || (r.safe ? 'No IP/copyright risks found.' : 'Review the flagged risks below.'));
    } catch (err) {
      toast.error(err.message || 'Audit failed.');
    } finally {
      setAiBusy(null);
    }
  }

  async function generate(polish) {
    if (busy) return;
    if (!subjectText) {
      toast.error('Start with keywords, a description or a reference image.');
      return;
    }
    const pre = gate.preflight();
    if (!pre.allowed) {
      toast.error(
        pre.reason === 'out-of-credits'
          ? `Not enough credits — each run costs ${gate.cost} credit${gate.cost > 1 ? 's' : ''}.`
          : (REASON_TEXT[pre.reason] || 'You cannot run this tool right now.'),
      );
      return;
    }
    const n = count;
    setAiBusy('generate');
    try {
      await gate.charge({ mode: polish ? 'pro' : 'template', model: s.model, platform: s.platform, ratio: s.ratio });
      let items = [];
      if (polish) {
        const res = await polishNWithAi(s, preview, n, { onFallback: fb });
        items = res.prompts.map((p, i) => ({
          ...preview,
          subject: subjectText,
          prompt: p.prompt,
          negativePrompt: p.negativePrompt,
          variant: i + 1,
          pro: true,
          provider: res.provider,
          fallback: res.fallback,
          ts: Date.now() + i,
        }));
      } else {
        items = buildVariants(s, n).map((v) => ({ ...v, subject: subjectText }));
      }
      items = items.filter((it, idx, arr) => !arr.slice(0, idx).some((x) => x.prompt === it.prompt));
      if (!items.length) {
        toast.warn('Nothing generated — the min/max character bounds may be too tight.');
      } else {
        setOutputs((prev) => [...items, ...prev].slice(0, 60));
        toast.success(polish ? 'AI polish complete — unique variants ready to burn-in.' : 'Prompts compiled locally — unique variants ready.');
      }
    } catch (err) {
      toast.error(err.message || 'Generation failed.');
    } finally {
      setAiBusy(null);
    }
  }

  async function copy(text, id) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      toast.error('Copy failed.');
    }
  }

  function surpriseMe() {
    const kw = SAMPLE_KEYWORD_SETS[Math.floor(Math.random() * SAMPLE_KEYWORD_SETS.length)];
    upd('keywords', kw);
  }

  function clearAll() {
    setS(makeDefaultState());
    setOutputs([]);
    setIpAi(null);
    if (refImageUrl) URL.revokeObjectURL(refImageUrl);
    setRefImageUrl('');
    setRefImageName('');
    setRefBase64('');
    toast.success('Form cleared.');
  }

  async function handleSaveDraft() {
    if (!subjectText) {
      toast.error('Add a concept before saving the draft.');
      return;
    }
    try {
      await saveDraft(uid, { name: draftName || `Draft ${new Date().toLocaleDateString()}`, state: s });
      toast.success('Draft saved.');
      setDraftName('');
    } catch (err) {
      toast.error(err.message || 'Could not save draft.');
    }
  }

  function loadDraft(d) {
    setS((prev) => ({ ...prev, ...makeDefaultState(), ...(d.state || {}) }));
    setDraftName(d.name || '');
    toast.success('Draft loaded.');
  }

  async function removeDraft(d) {
    try {
      await deleteDraft(uid, d.id);
      toast.success('Draft deleted.');
    } catch {
      toast.error('Could not delete draft.');
    }
  }

  async function handleCsvFile(file) {
    if (!file) return;
    try {
      const text = await readFileAsText(file);
      const items = conceptsFromCsv(text);
      if (!items.length) {
        toast.error('No concepts found — add a "subject" column to your CSV.');
        return;
      }
      const built = items
        .map((c) => {
          const state = { ...s, keywords: c.subject || s.keywords };
          const t = compileMicrostockPrompt(state);
          return t ? { ...t, subject: c.subject, pro: false, ts: Date.now() } : null;
        })
        .filter(Boolean);
      if (built.length) {
        setOutputs((prev) => [...built, ...prev].slice(0, 60));
        toast.success(`Built ${built.length} prompts from ${items.length} concepts.`);
      } else {
        toast.warn('Nothing built — check the subject column.');
      }
    } catch (err) {
      toast.error(err.message || 'Could not read CSV.');
    } finally {
      if (csvInput.current) csvInput.current.value = '';
    }
  }

  function exportCsv() {
    if (!outputs.length) {
      toast.error('Nothing to export yet.');
      return;
    }
    downloadText(buildPromptCsv(outputs), `microstock-prompts-${Date.now()}.csv`);
    toast.success(`Exported ${outputs.length} prompt(s) to CSV.`);
  }

  function exportTxt() {
    if (!outputs.length) {
      toast.error('Nothing to export yet.');
      return;
    }
    downloadText(buildPromptTxt(outputs), `microstock-prompts-${Date.now()}.txt`, 'text/plain;charset=utf-8;');
    toast.success(`Exported ${outputs.length} prompt(s) to TXT.`);
  }

  const previewLen = preview ? String(preview.prompt).length : 0;
  const minChars = clampNum(s.minChars, 0, 0, 999999);
  const maxChars = clampNum(s.maxChars, 0, 0, 999999);
  const lenOk = (!maxChars || previewLen <= maxChars) && (!minChars || previewLen >= minChars);

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...meta} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="max-w-[1400px] mx-auto px-3 md:px-5 py-6">
          <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back
          </Link>

          <header className="flex items-start gap-4 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <Wand2 size={22} />
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl md:text-3xl font-bold">AI Microstock Prompt Generator</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Turn keywords (+ optional reference image) into best, unique, 100% microstock-acceptable prompts.
                Pick raster or vector, tune type, color, size and character length, then export to TXT or CSV.
              </p>
            </div>
            <div className="flex flex-col items-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowDocs(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:border-green-400 transition-colors"
              >
                <BookOpen size={13} /> Guide
              </button>
              <span className="hidden md:inline-flex items-center gap-1 text-[10px] text-gray-400">
                <Sparkles size={11} /> Ctrl/⌘ + Enter to generate
              </span>
            </div>
          </header>

          {gate.cost > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-900/10 px-3 py-2.5 mb-5 text-[11px] leading-relaxed text-amber-700 dark:text-amber-300">
              <Info size={13} className="shrink-0 mt-0.5" />
              <span>
                Each run costs <b>{gate.cost} credit{gate.cost > 1 ? 's' : ''}</b> (admin-configurable). The template is
                compiled locally in your browser; <b>AI polish</b> rewrites the wording using your providers from{' '}
                <Link to="/settings" className="underline">API Settings</Link>.
              </span>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-3">
            {/* ------------------------------ Main column ------------------------------ */}
            <div className="lg:col-span-2 space-y-4">
              <Card
                title="Concept & research"
                subtitle="Keywords are the core — description and reference image are optional"
                icon={Search}
                action={
                  <button type="button" onClick={surpriseMe} className="inline-flex items-center gap-1 text-[11px] font-bold text-green-600 hover:underline">
                    <Sparkles size={12} /> Surprise me
                  </button>
                }
              >
                <div className="space-y-3">
                  <div>
                    <div className="flex items-end justify-between gap-2 mb-1.5">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Keywords *</label>
                      <button
                        type="button"
                        onClick={doResearch}
                        disabled={busy}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-green-600 dark:text-green-400 hover:underline disabled:opacity-50"
                      >
                        {aiBusy === 'keywords' ? <Loader2 size={12} className="animate-spin" /> : <Search size={12} />}
                        Research with AI
                      </button>
                    </div>
                    <textarea
                      value={s.keywords}
                      onChange={setStr('keywords')}
                      placeholder="e.g. minimalist desk setup, warm morning light, coffee, notebook"
                      rows={2}
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-semibold text-gray-700 dark:text-gray-200 placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:border-green-400 transition-colors resize-y"
                    />
                    <p className="text-[10px] text-gray-400 mt-1">
                      AI research expands these into deeper, sales-optimized microstock keywords (no brands, no celebrities).
                    </p>
                  </div>

                  <Area
                    label="Describe the concept (optional)"
                    value={s.description}
                    onChange={setStr('description')}
                    placeholder="e.g. a clean, high-contrast workspace with laptop, warm sunlight from a window, shallow depth of field"
                    rows={2}
                  />

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                      Reference image — optional
                    </label>
                    {refImageUrl ? (
                      <div className="flex items-center gap-3 rounded-lg border border-gray-200 dark:border-gray-700 p-2">
                        <img src={refImageUrl} alt="reference" className="w-16 h-16 rounded-lg object-contain bg-gray-100 dark:bg-gray-900 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-bold text-gray-700 dark:text-gray-200 truncate">{refImageName}</p>
                          {s.referenceNote && (
                            <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5 truncate">Detected: {s.referenceNote}</p>
                          )}
                          <div className="flex gap-2 mt-1.5">
                            <button
                              type="button"
                              onClick={analyzeRef}
                              disabled={busy}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white text-[10px] font-bold transition-colors"
                            >
                              {aiBusy === 'image' ? <Loader2 size={11} className="animate-spin" /> : <ImagePlus size={11} />}
                              Analyze with AI
                            </button>
                            <button
                              type="button"
                              onClick={clearRef}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-300 text-[10px] font-bold hover:border-red-400 hover:text-red-500 transition-colors"
                            >
                              <Trash2 size={11} /> Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => refInput.current?.click()}
                        className="w-full px-3 py-5 rounded-lg border-2 border-dashed border-gray-300 dark:border-gray-600 text-[11px] font-bold text-gray-400 dark:text-gray-500 hover:border-green-400 hover:text-green-500 transition-colors"
                      >
                        <Upload size={14} className="mx-auto mb-1" />
                        Click to upload a reference image (optional)
                      </button>
                    )}
                    <input ref={refInput} type="file" accept="image/*,.svg,.ai,.eps" className="hidden" onChange={(e) => handleRefFile(e.target.files?.[0])} />
                  </div>

                  <Area
                    label="Negative prompt (optional)"
                    value={s.negativeWords}
                    onChange={setStr('negativeWords')}
                    placeholder="comma-separated things to always avoid, e.g. blurry, low quality, watermark"
                    rows={2}
                  />
                </div>
              </Card>

              <Card
                title="IP / copyright check"
                subtitle="Critical for microstock acceptance — brands, celebrities and characters get rejected"
                icon={s.ipCheck ? ShieldCheck : ShieldAlert}
              >
                <div className="space-y-3">
                  <Toggle
                    checked={s.ipCheck}
                    onChange={(v) => upd('ipCheck', v)}
                    label="Auto-inject stock-safety negatives"
                    note="Appends trademarks, brand logos, copyrighted characters, celebrity likenesses, real faces to the negative prompt."
                  />

                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Live local scan</p>
                    {ipLocal.length ? (
                      <div className="space-y-1">
                        <div className="flex flex-wrap gap-1.5">
                          {ipLocal.map((t) => (
                            <span key={t} className="px-2 py-0.5 rounded bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-300 border border-red-200 dark:border-red-800 text-[10px] font-bold">
                              ⚠ {t}
                            </span>
                          ))}
                        </div>
                        <p className="text-[10px] text-red-500 leading-relaxed">
                          These terms are risky on microstock sites. Rephrase to keep the prompt 100% acceptable.
                        </p>
                      </div>
                    ) : (
                      <p className="text-[11px] text-green-600 dark:text-green-400 font-semibold flex items-center gap-1.5">
                        <ShieldCheck size={13} /> No obvious IP/copyright risks detected.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={runIpAudit}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:border-green-400 transition-colors disabled:opacity-50"
                    >
                      {aiBusy === 'ip' ? <Loader2 size={13} className="animate-spin" /> : <ShieldAlert size={13} />}
                      Run deep AI IP audit (AI Insight)
                    </button>
                    {ipAi && (
                      <span className={`px-2 py-1 rounded text-[10px] font-bold border ${ipAi.safe ? 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-300 border-green-200 dark:border-green-800' : 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-300 border-red-200 dark:border-red-800'}`}>
                        {ipAi.safe ? 'Safe to submit' : 'Risky'}
                      </span>
                    )}
                  </div>

                  {ipAi && (
                    <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 p-3">
                      {ipAi.risks && ipAi.risks.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-1.5">
                          {ipAi.risks.map((r) => (
                            <span key={r} className="px-2 py-0.5 rounded bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-300 border border-red-200 dark:border-red-800 text-[10px] font-bold">{r}</span>
                          ))}
                        </div>
                      )}
                      {ipAi.note && <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">{ipAi.note}</p>}
                      {ipAi.provider && <p className="text-[10px] text-gray-400 mt-1">via {ipAi.provider}{ipAi.fallback ? ' · fallback' : ''}</p>}
                    </div>
                  )}
                </div>
              </Card>

              <Card title="Output settings" subtitle="How many prompts, how long, and where they are going" icon={Wand2}>
                <div className="grid md:grid-cols-2 gap-3">
                  <Num
                    label="Number of prompts"
                    value={s.count}
                    onChange={setStr('count')}
                    min={1}
                    max={25}
                    placeholder="3"
                    suffix="(1–25)"
                  />
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Length tier (detail richness)</label>
                    <select
                      value={s.length}
                      onChange={setStr('length')}
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-semibold text-gray-700 dark:text-gray-200 focus:outline-none focus:border-green-400 transition-colors"
                    >
                      {LENGTH_OPTIONS.map((l) => (
                        <option key={l.id} value={l.id}>{l.label} — {l.hint}</option>
                      ))}
                    </select>
                  </div>

                  <Num
                    label="Min prompt length (chars)"
                    value={s.minChars}
                    onChange={setStr('minChars')}
                    min={0}
                    max={999999}
                    placeholder="e.g. 500"
                    suffix="(optional)"
                  />
                  <Num
                    label="Max prompt length (chars)"
                    value={s.maxChars}
                    onChange={setStr('maxChars')}
                    min={0}
                    max={999999}
                    placeholder="e.g. 900"
                    suffix="(optional)"
                  />

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Target AI model</label>
                    <select
                      value={s.model}
                      onChange={setStr('model')}
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-semibold text-gray-700 dark:text-gray-200 focus:outline-none focus:border-green-400 transition-colors"
                    >
                      {TARGET_MODELS.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                    <p className="text-[10px] text-gray-400 mt-1">{(TARGET_MODELS.find((m) => m.id === s.model) || {}).note}</p>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Microstock platform</label>
                    <select
                      value={s.platform}
                      onChange={setStr('platform')}
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-semibold text-gray-700 dark:text-gray-200 focus:outline-none focus:border-green-400 transition-colors"
                    >
                      {STOCK_PLATFORMS.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                    <p className="text-[10px] text-gray-400 mt-1">{(STOCK_PLATFORMS.find((p) => p.id === s.platform) || {}).ratioHint}</p>
                  </div>
                </div>

                <div className="mt-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Aspect ratio</p>
                  <div className="flex flex-wrap gap-1.5">
                    {ASPECT_RATIOS.map((r) => (
                      <Chip key={r.value} active={s.ratio === r.value} onClick={() => upd('ratio', r.value)} title={r.label}>
                        {r.value}
                      </Chip>
                    ))}
                  </div>
                </div>
              </Card>

              <Card title="Live preview" subtitle="Compiled in your browser as you type — the exact text you will copy" icon={FileText}>
                {preview ? (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-green-200 dark:border-green-900 bg-green-50/40 dark:bg-green-900/10 p-3">
                      <div className="flex items-center justify-between mb-1.5 gap-2">
                        <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-green-600 dark:text-green-400">Prompt</span>
                        <div className="flex items-center gap-2">
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${lenOk ? 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-500' : 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 text-red-600 dark:text-red-300'}`}>
                            {previewLen} chars {(minChars || maxChars) ? `(target ${minChars ? `≥${minChars}` : ''}${minChars && maxChars ? ' · ' : ''}${maxChars ? `≤${maxChars}` : ''})` : ''}
                          </span>
                          <button type="button" onClick={() => copy(preview.prompt, 'preview')} className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 hover:underline">
                            {copiedId === 'preview' ? <Check size={11} /> : <Copy size={11} />} Copy
                          </button>
                        </div>
                      </div>
                      <p className="text-[11px] leading-relaxed text-gray-700 dark:text-gray-300">{preview.prompt}</p>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        <span className="px-1.5 py-0.5 rounded bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500 capitalize">{preview.imageType}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500 capitalize">{preview.vectorType || preview.rasterType || ''}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">Size {preview.size}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">Ratio {preview.ratio}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">{preview.modelName}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">{preview.platformName}</span>
                      </div>
                    </div>
                    <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-900/10 p-3">
                      <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400">Negative prompt</span>
                      <p className="text-[11px] leading-relaxed text-gray-700 dark:text-gray-300 mt-1.5">{preview.negativePrompt}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-gray-400 leading-relaxed">
                    Add keywords, a description or a reference image and the prompt appears here instantly.
                  </p>
                )}
              </Card>

              <Card title="Generate" subtitle="Template is compiled locally; AI polish rewrites unique wording" icon={Sparkles}>
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={busy || !subjectText}
                    onClick={() => generate(false)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 disabled:opacity-40 text-white text-xs font-bold transition-colors"
                  >
                    {busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                    Generate {count} {count === 1 ? 'prompt' : 'prompts'} (compiled locally)
                    {gate.cost > 0 && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/20 text-[9px] font-bold">
                        <Coins size={9} /> {gate.cost}cr
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busy || !subjectText}
                    onClick={() => generate(true)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 hover:from-violet-600 hover:to-indigo-600 disabled:opacity-40 text-white text-xs font-bold transition-colors"
                  >
                    {busy ? <Loader2 size={13} className="animate-spin" /> : <Wand2 size={13} />}
                    Generate {count} {count === 1 ? 'prompt' : 'prompts'} + AI polish
                    {gate.cost > 0 && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/20 text-[9px] font-bold">
                        <Coins size={9} /> {gate.cost}cr
                      </span>
                    )}
                  </button>
                  <p className="text-[10px] text-gray-400 leading-relaxed">
                    AI polish uses providers from <Link to="/settings" className="text-green-600 underline">API Settings</Link> and
                    respects your min/max character bounds while keeping your filters intact.
                  </p>
                </div>
              </Card>
            </div>

            {/* ------------------------------ Filters sidebar ------------------------------ */}
            <div className="space-y-4 lg:sticky lg:top-[70px] self-start">
              <Card title="Filters" subtitle="Type, color, trace and size — what the image should be" icon={Layers}>
                <div className="space-y-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Image type</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {IMAGE_TYPES.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => selectImageType(t.id)}
                          title={t.note}
                          className={`px-3 py-2 rounded-lg text-[11px] font-bold transition-colors border flex items-center justify-center gap-1.5 ${
                            s.imageType === t.id
                              ? 'bg-green-500 text-white border-green-500 shadow-sm'
                              : 'bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:border-green-400'
                          }`}
                        >
                          {t.id === 'raster' ? <ImageIcon size={12} /> : <Layers size={12} />}
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] text-gray-400 mt-1">{IMAGE_TYPES.find((t) => t.id === s.imageType)?.note}</p>
                  </div>

                  {s.imageType === 'raster' ? (
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                        Raster type <span className="normal-case font-semibold text-gray-400">(background, showcase, mockup…)</span>
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {RASTER_TYPES.map((r) => (
                          <Chip key={r.id} active={s.rasterType === r.id} onClick={() => upd('rasterType', r.id)} title={r.phrase}>
                            {r.label}
                          </Chip>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Vector color format</p>
                        <div className="grid grid-cols-3 gap-1.5">
                          {VECTOR_COLOR_FORMATS.map((c) => (
                            <Chip key={c.id} active={s.vectorColorFormat === c.id} onClick={() => upd('vectorColorFormat', c.id)} title={c.phrase}>
                              {c.label}
                            </Chip>
                          ))}
                        </div>
                      </div>

                      {s.vectorColorFormat === 'color' && (
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                            Vector color count <span className="normal-case font-semibold text-gray-400">(1, 2, 3…)</span>
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {VECTOR_COLOR_COUNTS.map((n) => (
                              <Chip key={n} active={String(s.vectorColorCount) === String(n)} onClick={() => upd('vectorColorCount', n)}>
                                {n}
                              </Chip>
                            ))}
                          </div>
                        </div>
                      )}

                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Vector type</p>
                        <div className="flex flex-wrap gap-1.5">
                          {VECTOR_TYPES.map((v) => (
                            <Chip key={v.id} active={s.vectorType === v.id} onClick={() => upd('vectorType', v.id)} title={v.phrase}>
                              {v.label}
                            </Chip>
                          ))}
                        </div>
                      </div>

                      {s.vectorType === 'icon' && (
                        <div className="space-y-3 rounded-lg bg-gray-50 dark:bg-gray-900/40 border border-gray-100 dark:border-gray-800 p-3">
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Icon mode</p>
                            <div className="grid grid-cols-2 gap-1.5">
                              {ICON_MODES.map((m) => (
                                <Chip key={m.id} active={s.iconMode === m.id} onClick={() => upd('iconMode', m.id)}>
                                  {m.label}
                                </Chip>
                              ))}
                            </div>
                          </div>
                          {s.iconMode === 'multi' && (
                            <div className="grid grid-cols-2 gap-2">
                              <Num label="Icon count" value={s.iconCount} onChange={setStr('iconCount')} min={2} max={32} placeholder="4" />
                              <Num label="Columns" value={s.iconColCount} onChange={setStr('iconColCount')} min={1} max={8} placeholder="4" />
                              <div className="col-span-2">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Layout</p>
                                <div className="grid grid-cols-3 gap-1.5">
                                  {ICON_LAYOUTS.map((l) => (
                                    <Chip key={l.id} active={s.iconLayout === l.id} onClick={() => upd('iconLayout', l.id)}>
                                      {l.label}
                                    </Chip>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      <Toggle
                        checked={s.traceFriendly}
                        onChange={(v) => upd('traceFriendly', v)}
                        label="Trace-friendly output"
                        note="Simple shapes, smooth closed paths, few anchor points, uniform stroke, crisp edges."
                      />
                      <p className="text-[10px] text-gray-400 flex items-center gap-1">
                        <ShieldCheck size={11} /> Vectors use flat colors — no gradient, no shading, no texture.
                      </p>
                    </>
                  )}

                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Size</p>
                    <div className="flex flex-wrap gap-1.5">
                      {presetList.map((p) => (
                        <Chip key={p.id} active={s.sizeId === p.id} onClick={() => upd('sizeId', p.id)} title={p.note}>
                          {p.label}
                        </Chip>
                      ))}
                      <Chip active={s.sizeId === 'custom'} onClick={() => upd('sizeId', 'custom')}>
                        Custom
                      </Chip>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-2">
                      <Num label="Width (px)" value={s.customW} onChange={setStr('customW')} min={0} placeholder="e.g. 1024" />
                      <Num label="Height (px)" value={s.customH} onChange={setStr('customH')} min={0} placeholder="e.g. 1024" />
                    </div>
                  </div>

                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Negative seed (quality fixes)</p>
                    <select
                      value={s.captionBankId}
                      onChange={setStr('captionBankId')}
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-semibold text-gray-700 dark:text-gray-200 focus:outline-none focus:border-green-400 transition-colors"
                    >
                      {CAPTION_BANK.map((b) => (
                        <option key={b.id} value={b.id}>{b.label}</option>
                      ))}
                    </select>
                    <div className="mt-2">
                      <Toggle
                        checked={s.autoAugment}
                        onChange={(v) => upd('autoAugment', v)}
                        label="Auto-safety negatives"
                        note="Brands, trademarks, celebrities always excluded."
                      />
                    </div>
                  </div>

                  <div className="rounded-lg border border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/40 p-3 space-y-1 text-[10px] text-gray-400 leading-relaxed">
                    <p className="flex items-center gap-1.5"><Grid3x3 size={11} className="text-green-500" /> Raster = photo/render. Vector = flat, trace-ready artwork.</p>
                    <p className="flex items-center gap-1.5"><Palette size={11} className="text-green-500" /> Vector color format + count control the exact palette.</p>
                    <p className="flex items-center gap-1.5"><Ruler size={11} className="text-green-500" /> Preset or custom size is embedded in the prompt.</p>
                  </div>
                </div>
              </Card>

              <Card title="Save & bulk" subtitle="Drafts on your account; CSV import builds prompts per row" icon={Save}>
                <div className="flex gap-2 mb-3">
                  <input
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="Draft name (optional)"
                    className="flex-1 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-semibold text-gray-700 dark:text-gray-200 placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:border-green-400 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-xs font-bold transition-colors"
                  >
                    <Save size={13} /> Save
                  </button>
                </div>

                {drafts.length > 0 && (
                  <div className="space-y-1.5 mb-3 max-h-40 overflow-y-auto">
                    {drafts.slice(0, 12).map((d) => (
                      <div key={d.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-800">
                        <button type="button" onClick={() => loadDraft(d)} className="text-left min-w-0">
                          <p className="text-[11px] font-bold text-gray-700 dark:text-gray-200 truncate">{d.name}</p>
                          <p className="text-[10px] text-gray-400 truncate">{(d.state?.keywords || d.state?.description || 'Empty concept').slice(0, 60)}</p>
                        </button>
                        <button type="button" onClick={() => removeDraft(d)} className="text-gray-400 hover:text-red-500 transition-colors shrink-0" title="Delete draft">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => csvInput.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:border-green-400 transition-colors"
                  >
                    <Upload size={13} /> Import CSV
                  </button>
                  <button
                    type="button"
                    onClick={clearAll}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-500 dark:text-gray-400 hover:border-red-400 hover:text-red-500 transition-colors"
                  >
                    <RefreshCw size={13} /> Clear
                  </button>
                  <input ref={csvInput} type="file" accept=".csv,text/csv,text/plain" className="hidden" onChange={(e) => handleCsvFile(e.target.files?.[0])} />
                </div>
                <p className="text-[10px] text-gray-400 mt-2 leading-relaxed">
                  CSV needs a <b>subject</b> column (first column works too). Each row compiles with the current filters.
                </p>
              </Card>

              <Card title="Export" subtitle="Built prompts go to TXT or CSV" icon={FileDown}>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={exportTxt}
                    disabled={!outputs.length}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-green-500 hover:bg-green-600 disabled:opacity-40 text-white text-xs font-bold transition-colors"
                  >
                    <FileText size={13} /> Export TXT
                  </button>
                  <button
                    type="button"
                    onClick={exportCsv}
                    disabled={!outputs.length}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-green-500 text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/20 disabled:opacity-40 text-xs font-bold transition-colors"
                  >
                    <FileDown size={13} /> Export CSV
                  </button>
                </div>
                <p className="text-[10px] text-gray-400 mt-2 leading-relaxed">
                  TXT is ready to paste per prompt; CSV includes Subject, Image Type, Type, Size, Ratio, Model, Platform, Prompt, Negative Prompt, Variant.
                </p>
              </Card>
            </div>
          </div>

          {/* ------------------------------ Outputs ------------------------------ */}
          <section className="mt-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Sparkles size={14} className="text-green-500" /> Generated prompts
                <span className="px-1.5 py-0.5 rounded bg-gray-200 dark:bg-gray-800 text-[10px] font-bold text-gray-500">{outputs.length}</span>
              </h2>
            </div>
            {outputs.length ? (
              <div className="grid gap-3 md:grid-cols-2">
                {outputs.map((o, i) => (
                  <div key={`${o.ts}-${i}`} className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-3">
                    <div className="flex items-center justify-between mb-1.5 gap-2">
                      <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400 truncate">
                        {i + 1}. {o.subject}
                        {o.variant ? ` — variant ${o.variant}` : ''}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {o.pro ? (
                          <span className="px-1.5 py-0.5 rounded bg-violet-50 dark:bg-violet-900/20 text-violet-600 dark:text-violet-300 border border-violet-200 dark:border-violet-800 text-[9px] font-bold">AI polished</span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-900/20 text-teal-600 dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-[9px] font-bold">Compiled</span>
                        )}
                        <button type="button" onClick={() => copy(o.prompt, `${o.ts}-${i}`)} className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 hover:underline">
                          {copiedId === `${o.ts}-${i}` ? <Check size={11} /> : <Copy size={11} />} Copy
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] leading-relaxed text-gray-700 dark:text-gray-300">{o.prompt}</p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      <span className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500 capitalize">{o.imageType}</span>
                      <span className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">{o.vectorType || o.rasterType || ''}</span>
                      <span className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">Size {o.size}</span>
                      <span className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">Ratio {o.ratio}</span>
                      <span className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">{o.modelName}</span>
                      <span className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">{o.platformName}</span>
                      {o.pro && o.provider && (
                        <span className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-400">via {o.provider}{o.fallback ? ' · fallback' : ''}</span>
                      )}
                    </div>
                    {o.negativePrompt && <p className="text-[10px] text-gray-400 leading-relaxed mt-1.5">Neg: {o.negativePrompt}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-gray-300 dark:border-gray-700 p-6 text-center">
                <p className="text-[11px] text-gray-400 leading-relaxed">
                  No prompts yet. Set keywords + filters, then hit <b>Generate</b> — or press <b>Ctrl/⌘ + Enter</b>.
                </p>
              </div>
            )}
          </section>
        </div>
        <Footer />
      </main>

      {/* Docs modal */}
      {showDocs && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setShowDocs(false)} />
          <div className="relative w-full max-w-lg max-h-[80vh] overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-2xl">
            <div className="sticky top-0 bg-white dark:bg-gray-900 px-5 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2"><BookOpen size={15} className="text-green-500" /> How the Prompt Generator works</h3>
              <button type="button" onClick={() => setShowDocs(false)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors">
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4 space-y-4 text-[11px] leading-relaxed text-gray-600 dark:text-gray-300">
              <div>
                <p className="font-bold text-gray-900 dark:text-white mb-1">1. Concept</p>
                <p>
                  Type <b>keywords</b> or use <b>Research with AI</b> to expand them into deeper, sales-optimized terms.
                  A <b>description</b> or a <b>reference image</b> (analyzed by AI) can add more direction. All are optional
                  except at least one concept source.
                </p>
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white mb-1">2. IP / copyright check</p>
                <p>
                  Brands, celebrities and copyrighted characters are rejected on microstock sites. A live scan flags known
                  risky terms as you type; the deeper <b>AI audit</b> reviews your whole concept and the 
                  <b> stock-safety negatives</b> toggle injects exclusions into the negative prompt automatically.
                </p>
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white mb-1">3. Output settings</p>
                <p>
                  Choose how many <b>prompts</b> (1–25), a <b>min/max character length</b> (like any img-to-prompt tool),
                  the target AI <b>model</b>, <b>microstock platform</b> and <b>aspect ratio</b>. Midjourney and Ideogram
                  get a <code className="px-1 rounded bg-gray-100 dark:bg-gray-800">--ar</code> suffix automatically.
                </p>
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white mb-1">4. Filters</p>
                <p>
                  Pick <b>Raster</b> (photo/render) or <b>Vector</b>. Raster adds a type — background, showcase, mockup,
                  product, lifestyle and more. Vector adds color format (<b>color / black &amp; white / silhouette</b>),
                  a type (<b>icon, symbol, graphic…</b>), icon grids (single or multi-set with count, layout and columns),
                  color count, a <b>trace-friendly</b> toggle — vectors stay flat, no gradient.
                </p>
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white mb-1">5. Size</p>
                <p>
                  Use a <b>preset</b> (per image type) or set a <b>custom</b> width × height. The size is written into the
                  prompt so the generator produces an agency-compatible resolution.
                </p>
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white mb-1">6. Generate & export</p>
                <p>
                  <b>Generate</b> compiles unique variants locally (free). <b>+ AI polish</b> rewrites unique, production-grade
                  wording with your configured providers and respects your character bounds. Everything lands in the output
                  list and can be exported to <b>TXT</b> or <b>CSV</b>.
                </p>
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white mb-1">Keyboard shortcuts</p>
                <ul className="list-disc list-inside space-y-0.5">
                  <li><b>Ctrl/⌘ + Enter</b> — generate locally</li>
                  <li><b>Ctrl/⌘ + Shift + Enter</b> — run AI polish</li>
                  <li><b>Esc</b> — close this guide</li>
                </ul>
              </div>
              <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-900/10 p-3">
                <p className="text-amber-700 dark:text-amber-300">
                  A prompt is production help, not a guarantee. Always respect each platform's contributor
                  guidelines for AI content before uploading.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}