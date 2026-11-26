import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Wand2, Sparkles, Copy, Check, Trash2,
  Upload, X, Info, Loader2, RefreshCw, BookOpen, FileDown, Coins,
  ShieldCheck, ImagePlus, Search,
  Ruler, FileText, Layers, Image as ImageIcon, Plus,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import { useToolGate } from '../hooks/useToolGate';
import { compressImage } from '../services/aiApi';
import {
  ASPECT_RATIOS, IMAGE_TYPES,
  RASTER_TYPES, VECTOR_COLOR_FORMATS, VECTOR_TYPES, ICON_MODES,
  ICON_LAYOUTS, VECTOR_COLOR_COUNTS, SIZE_PRESETS,
  compileMicrostockPrompt, buildVariants,
  findIpRisks, researchKeywordsWithAi, describeReferenceImage,
  ipAuditWithAi, polishOneWithAi,
  conceptsFromCsv, buildPromptCsv, buildPromptTxt, downloadText,
  PROMPT_VARIANT_ANGLES, outputCardTags, formatElapsedMs,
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
  'api-onboarding-required': 'Finish your API setup first — add keys for every enabled provider to unlock AI tools.',
  'sign-in-required': 'Sign in to use the prompt generator.',
  'out-of-credits': 'Not enough credits — AI generation costs 1 credit.',
  'premium-required': 'AI generation requires a premium plan.',
  disabled: 'This tool is currently disabled.',
  blocked: 'Your account is blocked.',
};

// Max AI polish calls in flight at once. The prompt count can be set up to
// 100, but firing that many LLM calls at once would swamp the browser and
// the per-provider rate gate — 3 matches the default prompt count, so a
// normal 3-prompt run is fully parallel.
const PARALLEL_PROMPTS = 3;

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
    ratio: '1:1',
    ipCheck: true,
    minChars: '1500',
    maxChars: '2200',
    count: 3,
  };
}

function Card({ title, icon: Icon, subtitle, action, children }) {
  return (
    <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-5 sm:p-6 shadow-sm">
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
  const toast = useToast();
  const navigate = useNavigate();
  const gate = useToolGate('promptGenerator');

  const [s, setS] = useState(makeDefaultState);
  const [outputs, setOutputs] = useState([]);
  const [aiBusy, setAiBusy] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [bulkCopied, setBulkCopied] = useState(false);
  // Elapsed run timer (same pattern as the metadata generator's
  // stats.elapsedMs): ticks while a generation is in flight.
  const [elapsedMs, setElapsedMs] = useState(0);
  const runStartRef = useRef(null);
  // True while the page is mounted — a run that outlives navigation
  // must not charge for prompts the user never sees (runVisionAi
  // takes no AbortSignal, so in-flight calls finish; only the
  // charge is guarded).
  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; }, []);
  // Normalised prompts produced so far in this run (Map: normalised
  // key -> original text) — a polish result that duplicates one is
  // retried once with a different angle.
  const seenPromptsRef = useRef(new Map());

  useEffect(() => {
    if (aiBusy !== 'generate') return undefined;
    const startedAt = runStartRef.current || Date.now();
    const timer = setInterval(() => setElapsedMs(Date.now() - startedAt), 1000);
    return () => clearInterval(timer);
  }, [aiBusy]);

  const [refImages, setRefImages] = useState([]);
  const [refBase64s, setRefBase64s] = useState([]);
  const [refMimes, setRefMimes] = useState([]);

  const [ipLocal, setIpLocal] = useState([]);
  const [ipAi, setIpAi] = useState(null);

  const [showDocs, setShowDocs] = useState(false);

  const refInput = useRef(null);
  const csvInput = useRef(null);

  const upd = (k, v) => setS((prev) => ({ ...prev, [k]: v }));
  const setStr = (k) => (e) => upd(k, e.target.value);

  const subjectText = useMemo(
    () => [s.keywords, s.description, s.referenceNote].find((x) => String(x || '').trim()),
    [s.keywords, s.description, s.referenceNote],
  );

  const ipRisks = useMemo(
    () => findIpRisks(`${s.keywords} ${s.description} ${s.referenceNote}`),
    [s.keywords, s.description, s.referenceNote],
  );

  const busy = aiBusy !== null;
  const presetList = SIZE_PRESETS.filter((p) => p.kind === s.imageType);

  useEffect(() => { setIpLocal(ipRisks); }, [ipRisks]);

  useEffect(() => {
    function onKey(e) {
      if (!(e.metaKey || e.ctrlKey) || e.key !== 'Enter') return;
      e.preventDefault();
      generate();
    }
    function onEsc(e) { if (e.key === 'Escape') setShowDocs(false); }
    window.addEventListener('keydown', onKey);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keydown', onEsc);
    };
  }, [s, aiBusy, gate]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const count = clampNum(s.count, 3, 1, 100);

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => { resolve(String(reader.result || '').split(',')[1] || ''); };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  const fb = (f) => { if (f.from !== f.to) toast.warn(`Falling back from ${f.from} to ${f.to} (${f.reason})`); };

  async function doResearch() {
    const kw = String(s.keywords || '').trim();
    if (!kw) { toast.error('Type keywords first.'); return; }
    // AI helper action: blocked until API onboarding is complete, same
    // as generate() — it spends an LLM call (no credit charge here).
    const pre = gate.preflight();
    if (pre.loading) { toast.error('Still checking your access — please try again in a moment.'); return; }
    if (!pre.allowed && pre.reason === 'api-onboarding-required') {
      toast.error(REASON_TEXT['api-onboarding-required']);
      navigate('/api');
      return;
    }
    setAiBusy('keywords');
    try {
      const r = await researchKeywordsWithAi(kw, { onFallback: fb });
      if (!String(s.description || '').trim() && r.description) upd('description', r.description);
      if (Array.isArray(r.keywords) && r.keywords.length) upd('keywords', r.keywords.join(', '));
      toast.success('Keywords researched.');
    } catch (err) { toast.error(err.message || 'Research failed.'); }
    finally { setAiBusy(null); }
  }

  async function handleRefFiles(files) {
    if (!files || !files.length) return;
    const newImages = [];
    const newB64s = [];
    const newMimes = [];
    for (const file of Array.from(files)) {
      try {
        const { blob, mimeType } = await compressImage(file);
        const b64 = await blobToBase64(blob);
        newImages.push({ url: URL.createObjectURL(file), name: file.name });
        newB64s.push(b64);
        newMimes.push(mimeType || 'image/jpeg');
      } catch (err) {
        toast.error(`Could not read ${file.name}`);
      }
    }
    setRefImages((prev) => [...prev, ...newImages]);
    setRefBase64s((prev) => [...prev, ...newB64s]);
    setRefMimes((prev) => [...prev, ...newMimes]);
    if (newImages.length) toast.success(`${newImages.length} image(s) loaded.`);
    if (refInput.current) refInput.current.value = '';
  }

  function removeRefImage(idx) {
    URL.revokeObjectURL(refImages[idx]?.url);
    setRefImages((prev) => prev.filter((_, i) => i !== idx));
    setRefBase64s((prev) => prev.filter((_, i) => i !== idx));
    setRefMimes((prev) => prev.filter((_, i) => i !== idx));
  }

  function clearAllRefs() {
    refImages.forEach((r) => URL.revokeObjectURL(r.url));
    setRefImages([]);
    setRefBase64s([]);
    setRefMimes([]);
    if (s.referenceNote) upd('referenceNote', '');
  }

  async function analyzeRefs() {
    if (!refBase64s.length) { toast.error('Add reference images first.'); return; }
    const pre = gate.preflight();
    if (pre.loading) { toast.error('Still checking your access — please try again in a moment.'); return; }
    if (!pre.allowed && pre.reason === 'api-onboarding-required') {
      toast.error(REASON_TEXT['api-onboarding-required']);
      navigate('/api');
      return;
    }
    setAiBusy('image');
    try {
      let allKeywords = [];
      let allDesc = [];
      for (let i = 0; i < refBase64s.length; i++) {
        const r = await describeReferenceImage(refBase64s[i], refMimes[i], { onFallback: fb });
        if (r.description) allDesc.push(r.description);
        if (Array.isArray(r.keywords)) allKeywords.push(...r.keywords);
        if (r.subject && i === 0) upd('referenceNote', r.subject);
      }
      const uniqueKw = [...new Set(allKeywords)].slice(0, 40);
      if (uniqueKw.length) upd('keywords', uniqueKw.join(', '));
      if (allDesc.length) upd('description', allDesc.join('. '));
      toast.success(`${refBase64s.length} image(s) analyzed — fields filled.`);
    } catch (err) { toast.error(err.message || 'Analysis failed.'); }
    finally { setAiBusy(null); }
  }

  async function runIpAudit() {
    const text = `${s.keywords} ${s.description} ${s.referenceNote}`.trim();
    if (!text) { toast.error('Add keywords or description first.'); return; }
    const pre = gate.preflight();
    if (pre.loading) { toast.error('Still checking your access — please try again in a moment.'); return; }
    if (!pre.allowed && pre.reason === 'api-onboarding-required') {
      toast.error(REASON_TEXT['api-onboarding-required']);
      navigate('/api');
      return;
    }
    setAiBusy('ip');
    try {
      const r = await ipAuditWithAi(text, { onFallback: fb });
      setIpAi(r);
      toast[r.safe ? 'success' : 'error'](r.note || (r.safe ? 'No IP risks found.' : 'Review flagged risks.'));
    } catch (err) { toast.error(err.message || 'Audit failed.'); }
    finally { setAiBusy(null); }
  }

  async function generate() {
    if (busy) return;
    if (!subjectText) { toast.error('Start with keywords, description, or reference image.'); return; }
    const pre = gate.preflight();
    if (pre.loading) { toast.error('Still checking your access — please try again in a moment.'); return; }
    if (!pre.allowed) {
      // Onboarding gate: send the user to the API section (where the
      // task lives) instead of running — and never charge for a blocked run.
      if (pre.reason === 'api-onboarding-required') {
        toast.error(REASON_TEXT['api-onboarding-required']);
        navigate('/api');
        return;
      }
      toast.error(pre.reason === 'out-of-credits'
        ? `Not enough credits — each run costs ${gate.cost} credit${gate.cost > 1 ? 's' : ''}.`
        : (REASON_TEXT[pre.reason] || 'Cannot run this tool right now.'));
      return;
    }
    const n = count;
    const minChars = clampNum(s.minChars, 1500, 0, 999999);
    const maxChars = clampNum(s.maxChars, 2200, 0, 999999);
    seenPromptsRef.current = new Map();
    runStartRef.current = Date.now();
    setElapsedMs(0);
    setAiBusy('generate');
    // Charge exactly once per run — and only when AI actually
    // contributed. The old code charged at the top of generate(), so a
    // run where every provider failed still cost 1 credit for
    // local-only output. chargeOnce is called from the first
    // successful polish below; a fully-failed run is never charged.
    let chargeDone = false;
    const chargeOnce = async () => {
      if (chargeDone || !mountedRef.current) return;
      chargeDone = true;
      try {
        await gate.charge({ mode: 'pro', model: 'ai', platform: 'stock', ratio: s.ratio });
      } catch {
        // A charge failure must not lose the prompt just made.
      }
    };
    try {
      const sizeText = (() => {
        if (s.sizeId === 'custom' && (Number(s.customW) > 0 || Number(s.customH) > 0))
          return `${Number(s.customW) || '?'} × ${Number(s.customH) || '?'} px`;
        const p = SIZE_PRESETS.find((x) => x.id === s.sizeId);
        return p ? p.label : '—';
      })();
      const placeholders = Array.from({ length: n }, (_, i) => ({
        prompt: '',
        negativePrompt: '',
        variant: i + 1,
        subject: subjectText,
        imageType: s.imageType,
        rasterType: s.rasterType || '',
        vectorType: s.vectorType || '',
        size: sizeText,
        ratio: s.ratio || '1:1',
        pro: false,
        processing: true,
        ts: Date.now() + i,
      }));
      setOutputs((prev) => [...placeholders, ...prev].slice(0, 200));
      // Polish all variants in parallel (bounded to PARALLEL_PROMPTS
      // concurrent AI calls — the count can go up to 100, and firing that
      // many LLM calls at once would swamp the browser and the per-provider
      // rate gate). Each job updates its own placeholder as it finishes,
      // so the list still fills in prompt order, and one failure falls back
      // to the local compilation for that slot only.
      //
      // Variety: every variant gets its own creative angle + variant
      // number + the run's earlier prompts as a do-not-repeat list, so
      // the model cannot converge on one completion 35 times (live:
      // 35 identical ~560-char prompts). A result that still duplicates
      // an earlier variant is retried once with the next angle.
      const normalizePrompt = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      let successCount = 0;
      const polishOne = async (i) => {
        const angle = PROMPT_VARIANT_ANGLES[i % PROMPT_VARIANT_ANGLES.length];
        const priorPrompts = [...seenPromptsRef.current.values()].slice(-8);
        try {
          let res = await polishOneWithAi(s, null, { onFallback: fb, textMode: true },
            { index: i + 1, total: n, angle, priorPrompts });
          const key = normalizePrompt(res.prompt);
          if (key && seenPromptsRef.current.has(key)) {
            const retryAngle = PROMPT_VARIANT_ANGLES[(i + 1) % PROMPT_VARIANT_ANGLES.length];
            res = await polishOneWithAi(s, null, { onFallback: fb, textMode: true },
              { index: i + 1, total: n, angle: retryAngle, priorPrompts: [...priorPrompts, res.prompt] });
          }
          const finalKey = normalizePrompt(res.prompt);
          if (finalKey) seenPromptsRef.current.set(finalKey, res.prompt);
          setOutputs((prev) => prev.map((o) => o.ts === placeholders[i].ts ? {
            ...o,
            prompt: res.prompt,
            negativePrompt: res.negativePrompt,
            pro: true,
            processing: false,
            provider: res.provider,
            fallback: res.fallback,
            lengthOk: res.lengthOk !== false,
            charCount: res.prompt ? res.prompt.length : 0,
          } : o));
          // First AI success pays for the run — exactly once.
          await chargeOnce();
          return true;
        } catch {
          const local = buildVariants({ ...s, _variantSeed: i }, 1)[0];
          const localKey = normalizePrompt(local.prompt);
          if (localKey) seenPromptsRef.current.set(localKey, local.prompt);
          setOutputs((prev) => prev.map((o) => o.ts === placeholders[i].ts ? {
            ...o,
            prompt: local.prompt,
            negativePrompt: local.negativePrompt,
            pro: false,
            processing: false,
            lengthOk: local.prompt.length >= minChars && local.prompt.length <= maxChars,
            charCount: local.prompt.length,
          } : o));
          return false;
        }
      };
      for (let start = 0; start < n; start += PARALLEL_PROMPTS) {
        const batch = await Promise.allSettled(
          placeholders.slice(start, start + PARALLEL_PROMPTS).map((_, k) => polishOne(start + k)),
        );
        successCount += batch.filter((r) => r.status === 'fulfilled' && r.value).length;
      }
      if (successCount > 0) toast.success(`${successCount} prompt(s) generated with AI polish.`);
      else toast.warn('AI unavailable — using local compilation.');
    } catch (err) { toast.error(err.message || 'Generation failed.'); }
    finally {
      if (runStartRef.current) setElapsedMs(Date.now() - runStartRef.current);
      setAiBusy(null);
    }
  }

  async function copy(text, id) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch { toast.error('Copy failed.'); }
  }

  async function copyAll() {
    if (!outputs.length) return;
    const allText = outputs.map((o) => o.prompt).join('\n\n');
    try {
      await navigator.clipboard.writeText(allText);
      setBulkCopied(true);
      setTimeout(() => setBulkCopied(false), 2000);
      toast.success(`Copied ${outputs.length} prompt(s).`);
    } catch { toast.error('Copy failed.'); }
  }

  function surpriseMe() {
    upd('keywords', SAMPLE_KEYWORD_SETS[Math.floor(Math.random() * SAMPLE_KEYWORD_SETS.length)]);
  }

  function clearAll() {
    setS(makeDefaultState());
    setOutputs([]);
    setIpAi(null);
    setElapsedMs(0);
    runStartRef.current = null;
    refImages.forEach((r) => URL.revokeObjectURL(r.url));
    setRefImages([]);
    setRefBase64s([]);
    setRefMimes([]);
    toast.success('Form cleared.');
  }

  async function handleCsvFile(file) {
    if (!file) return;
    try {
      const { readFileAsText } = await import('../services/csvService');
      const text = await readFileAsText(file);
      const items = conceptsFromCsv(text);
      if (!items.length) { toast.error('No concepts found — add a "subject" column.'); return; }
      const built = items.map((c) => {
        const state = { ...s, keywords: c.subject || s.keywords };
        const t = compileMicrostockPrompt(state);
        return t ? { ...t, subject: c.subject, prompt: t.prompt, pro: false, ts: Date.now() } : null;
      }).filter(Boolean);
      if (built.length) {
        setOutputs((prev) => [...built, ...prev].slice(0, 200));
        toast.success(`Built ${built.length} prompts from CSV.`);
      } else { toast.warn('Nothing built — check subject column.'); }
    } catch (err) { toast.error(err.message || 'Could not read CSV.'); }
    finally { if (csvInput.current) csvInput.current.value = ''; }
  }

  function exportCsv() {
    if (!outputs.length) { toast.error('Nothing to export.'); return; }
    downloadText(buildPromptCsv(outputs), `prompts-${Date.now()}.csv`);
    toast.success(`Exported ${outputs.length} prompt(s) to CSV.`);
  }

  function exportTxt() {
    if (!outputs.length) { toast.error('Nothing to export.'); return; }
    downloadText(buildPromptTxt(outputs), `prompts-${Date.now()}.txt`, 'text/plain;charset=utf-8;');
    toast.success(`Exported ${outputs.length} prompt(s) to TXT.`);
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...meta} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1400px] mx-auto px-3 md:px-5 py-6">
          <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back
          </Link>

          <header className="flex items-start gap-4 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <Wand2 size={22} />
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">AI Microstock Prompt Generator</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Turn keywords + reference images into best, unique, 100% microstock-acceptable prompts.
                Pick raster or vector, tune filters, then export clean prompts to TXT or CSV.
              </p>
            </div>
            <div className="flex flex-col items-end gap-2 shrink-0">
              <button type="button" onClick={() => setShowDocs(true)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:border-green-400 transition-colors">
                <BookOpen size={13} /> Guide
              </button>
              <span className="hidden md:inline-flex items-center gap-1 text-[10px] text-gray-400">
                <Sparkles size={11} /> Ctrl/⌘ + Enter to generate
              </span>
            </div>
          </header>

          <div className="flex flex-wrap items-center gap-2 mb-5">
            <Link to="/tools/prompt-generator" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[11px] font-bold bg-green-500 text-white shadow-sm">
              <Wand2 size={12} /> Manual Engine
            </Link>
            <Link to="/tools/prompt-generator/auto" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[11px] font-bold border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-green-400 hover:text-green-600 transition-colors">
              <Sparkles size={12} /> Auto Engine
            </Link>
          </div>

          {gate.cost > 0 && (
            <div className="flex items-start gap-2 rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-900/10 px-3 py-2.5 mb-5 text-[11px] leading-relaxed text-amber-700 dark:text-amber-300">
              <Info size={13} className="shrink-0 mt-0.5" />
              <span>Each run costs <b>{gate.cost} credit{gate.cost > 1 ? 's' : ''}</b>. AI polish uses providers from <Link to="/api" className="underline">API Hub</Link>.</span>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-3">
            {/* Main column */}
            <div className="lg:col-span-2 space-y-4">
              <Card
                title="Concept & research"
                subtitle="Keywords are the core — description and reference images are optional"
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
                      <button type="button" onClick={doResearch} disabled={busy} className="inline-flex items-center gap-1 text-[11px] font-bold text-green-600 dark:text-green-400 hover:underline disabled:opacity-50">
                        {aiBusy === 'keywords' ? <Loader2 size={12} className="animate-spin" /> : <Search size={12} />}
                        Research with AI
                      </button>
                    </div>
                    <textarea value={s.keywords} onChange={setStr('keywords')} placeholder="e.g. minimalist desk setup, warm morning light, coffee, notebook" rows={2}
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-semibold text-gray-700 dark:text-gray-200 placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:border-green-400 transition-colors resize-y" />
                    <p className="text-[10px] text-gray-400 mt-1">AI research expands these into deeper, sales-optimized microstock keywords.</p>
                  </div>

                  <Area label="Describe the concept (optional)" value={s.description} onChange={setStr('description')}
                    placeholder="e.g. a clean, high-contrast workspace with laptop, warm sunlight, shallow depth of field" rows={2} />

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                      Reference images — optional (bulk upload)
                    </label>
                    {refImages.length > 0 ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-2">
                          {refImages.map((r, i) => (
                            <div key={i} className="relative group">
                              <img src={r.url} alt={`ref ${i}`} className="w-16 h-16 rounded-lg object-contain bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-700" />
                              <button type="button" onClick={() => removeRefImage(i)}
                                className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-500 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                <X size={10} />
                              </button>
                            </div>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => refInput.current?.click()}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-300 text-[10px] font-bold hover:border-green-400 transition-colors">
                            <Plus size={11} /> Add more
                          </button>
                          <button type="button" onClick={analyzeRefs} disabled={busy}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white text-[10px] font-bold transition-colors">
                            {aiBusy === 'image' ? <Loader2 size={11} className="animate-spin" /> : <ImagePlus size={11} />}
                            Analyze all with AI
                          </button>
                          <button type="button" onClick={clearAllRefs}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-300 text-[10px] font-bold hover:border-red-400 hover:text-red-500 transition-colors">
                            <Trash2 size={11} /> Clear all
                          </button>
                        </div>
                        {s.referenceNote && <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate">Detected: {s.referenceNote}</p>}
                      </div>
                    ) : (
                      <button type="button" onClick={() => refInput.current?.click()}
                        className="w-full px-3 py-5 rounded-lg border-2 border-dashed border-gray-300 dark:border-gray-600 text-[11px] font-bold text-gray-400 dark:text-gray-500 hover:border-green-400 hover:text-green-500 transition-colors">
                        <Upload size={14} className="mx-auto mb-1" />
                        Click to upload reference images (optional — multiple allowed)
                      </button>
                    )}
                    <input ref={refInput} type="file" accept="image/*" multiple className="hidden" onChange={(e) => handleRefFiles(e.target.files)} />
                  </div>

                  <Area label="Negative prompt (optional)" value={s.negativeWords} onChange={setStr('negativeWords')}
                    placeholder="comma-separated things to always avoid, e.g. blurry, low quality, watermark" rows={2} />
                </div>
              </Card>

              <Card title="IP / copyright check" subtitle="Protects against microstock rejections" icon={s.ipCheck ? ShieldCheck : ShieldCheck}>
                <div className="space-y-3">
                  <Toggle checked={s.ipCheck} onChange={(v) => upd('ipCheck', v)}
                    label="Protect from IP/copyright violations"
                    note="When enabled, prompt generation automatically avoids brands, trademarks, copyrighted characters, and celebrity likenesses." />

                  {ipLocal.length > 0 && (
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Live scan</p>
                      <div className="flex flex-wrap gap-1.5">
                        {ipLocal.map((t) => (
                          <span key={t} className="px-2 py-0.5 rounded bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-300 border border-red-200 dark:border-red-800 text-[10px] font-bold">
                            ⚠ {t}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button type="button" onClick={runIpAudit} disabled={busy}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:border-green-400 transition-colors disabled:opacity-50">
                      {aiBusy === 'ip' ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
                      Run AI IP audit
                    </button>
                    {ipAi && (
                      <span className={`px-2 py-1 rounded text-[10px] font-bold border ${ipAi.safe ? 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-300 border-green-200 dark:border-green-800' : 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-300 border-red-200 dark:border-red-800'}`}>
                        {ipAi.safe ? 'Safe' : 'Risky'}
                      </span>
                    )}
                  </div>
                </div>
              </Card>

              <Card title="Generate" subtitle="AI-polished prompts with all filters applied" icon={Sparkles}>
                <div className="space-y-2">
                  <button type="button" disabled={busy || !subjectText || gate.loading} onClick={generate}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold transition-colors shadow-lg shadow-green-500/20">
                    {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                    Generate {count} {count === 1 ? 'prompt' : 'prompts'} — AI polished
                    {gate.cost > 0 && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/20 text-[9px] font-bold">
                        <Coins size={9} /> {gate.cost}cr
                      </span>
                    )}
                  </button>
                  <p className="text-[10px] text-gray-400 leading-relaxed">
                    AI polish uses providers from <Link to="/api" className="text-green-600 underline">API Hub</Link> and
                    respects your min/max character bounds while keeping all filters intact.
                  </p>
                </div>
              </Card>
            </div>

            {/* Filters sidebar */}
            <div className="space-y-4 lg:sticky lg:top-[70px] self-start">
              <Card title="Filters" subtitle="Type, color, trace and size" icon={Layers}>
                <div className="space-y-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Image type</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {IMAGE_TYPES.map((t) => (
                        <button key={t.id} type="button" onClick={() => selectImageType(t.id)} title={t.note}
                          className={`px-3 py-2 rounded-lg text-[11px] font-bold transition-colors border flex items-center justify-center gap-1.5 ${
                            s.imageType === t.id
                              ? 'bg-green-500 text-white border-green-500 shadow-sm'
                              : 'bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:border-green-400'
                          }`}>
                          {t.id === 'raster' ? <ImageIcon size={12} /> : <Layers size={12} />}
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] text-gray-400 mt-1">{IMAGE_TYPES.find((t) => t.id === s.imageType)?.note}</p>
                  </div>

                  {s.imageType === 'raster' ? (
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Raster type</p>
                      <div className="flex flex-wrap gap-1.5">
                        {RASTER_TYPES.map((r) => (
                          <Chip key={r.id} active={s.rasterType === r.id} onClick={() => upd('rasterType', r.id)} title={r.phrase}>{r.label}</Chip>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Vector color format</p>
                        <div className="grid grid-cols-3 gap-1.5">
                          {VECTOR_COLOR_FORMATS.map((c) => (
                            <Chip key={c.id} active={s.vectorColorFormat === c.id} onClick={() => upd('vectorColorFormat', c.id)} title={c.phrase}>{c.label}</Chip>
                          ))}
                        </div>
                      </div>

                      {s.vectorColorFormat === 'color' && (
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Color count</p>
                          <div className="flex flex-wrap gap-1.5">
                            {VECTOR_COLOR_COUNTS.map((n) => (
                              <Chip key={n} active={String(s.vectorColorCount) === String(n)} onClick={() => upd('vectorColorCount', n)}>{n}</Chip>
                            ))}
                          </div>
                        </div>
                      )}

                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Vector type</p>
                        <div className="flex flex-wrap gap-1.5">
                          {VECTOR_TYPES.map((v) => (
                            <Chip key={v.id} active={s.vectorType === v.id} onClick={() => upd('vectorType', v.id)} title={v.phrase}>{v.label}</Chip>
                          ))}
                        </div>
                      </div>

                      {s.vectorType === 'icon' && (
                        <div className="space-y-3 rounded-lg bg-gray-50 dark:bg-gray-900/40 border border-gray-100 dark:border-gray-800 p-3">
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Icon mode</p>
                            <div className="grid grid-cols-2 gap-1.5">
                              {ICON_MODES.map((m) => (
                                <Chip key={m.id} active={s.iconMode === m.id} onClick={() => upd('iconMode', m.id)}>{m.label}</Chip>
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
                                    <Chip key={l.id} active={s.iconLayout === l.id} onClick={() => upd('iconLayout', l.id)}>{l.label}</Chip>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      <Toggle checked={s.traceFriendly} onChange={(v) => upd('traceFriendly', v)}
                        label="Trace-friendly output" note="Simple shapes, smooth closed paths, few anchor points." />
                      <p className="text-[10px] text-gray-400 flex items-center gap-1">
                        <ShieldCheck size={11} /> Vectors use flat colors — no gradient, no shading.
                      </p>
                    </>
                  )}

                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                      Size & aspect ratio
                    </p>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {presetList.map((p) => (
                        <Chip key={p.id} active={s.sizeId === p.id} onClick={() => upd('sizeId', p.id)} title={p.note}>{p.label}</Chip>
                      ))}
                      <Chip active={s.sizeId === 'custom'} onClick={() => upd('sizeId', 'custom')}>Custom</Chip>
                    </div>
                    {s.sizeId === 'custom' && (
                      <div className="grid grid-cols-2 gap-2 mb-2">
                        <Num label="Width (px)" value={s.customW} onChange={setStr('customW')} min={0} placeholder="e.g. 1024" />
                        <Num label="Height (px)" value={s.customH} onChange={setStr('customH')} min={0} placeholder="e.g. 1024" />
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      {ASPECT_RATIOS.map((r) => (
                        <Chip key={r.value} active={s.ratio === r.value} onClick={() => upd('ratio', r.value)} title={r.label}>{r.value}</Chip>
                      ))}
                    </div>
                  </div>
                </div>
              </Card>

              <Card title="Output settings" subtitle="How many prompts and character length" icon={Ruler}>
                <div className="space-y-3">
                  <Num label="Number of prompts" value={s.count} onChange={setStr('count')} min={1} max={100} placeholder="3" suffix="(1–100)" />
                  <Num label="Min prompt length (chars)" value={s.minChars} onChange={setStr('minChars')} min={0} max={999999} placeholder="1500" suffix="(optional)" />
                  <Num label="Max prompt length (chars)" value={s.maxChars} onChange={setStr('maxChars')} min={0} max={999999} placeholder="2200" suffix="(optional)" />
                </div>
              </Card>

              <Card title="Bulk actions" subtitle="Import CSV, clear form" icon={FileDown}>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => csvInput.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:border-green-400 transition-colors">
                    <Upload size={13} /> Import CSV
                  </button>
                  <button type="button" onClick={clearAll}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-500 dark:text-gray-400 hover:border-red-400 hover:text-red-500 transition-colors">
                    <RefreshCw size={13} /> Clear
                  </button>
                  <input ref={csvInput} type="file" accept=".csv,text/csv,text/plain" className="hidden" onChange={(e) => handleCsvFile(e.target.files?.[0])} />
                </div>
                <p className="text-[10px] text-gray-400 mt-2 leading-relaxed">
                  CSV needs a <b>subject</b> column. Each row compiles with current filters.
                </p>
              </Card>
            </div>
          </div>

          {/* Outputs */}
          <section className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Sparkles size={14} className="text-green-500" /> Generated prompts
                <span className="px-1.5 py-0.5 rounded bg-gray-200 dark:bg-gray-800 text-[10px] font-bold text-gray-500">{outputs.length}</span>
                {elapsedMs > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-green-50 dark:bg-green-900/20 text-[10px] font-bold text-green-600 dark:text-green-300">
                    Elapsed {formatElapsedMs(elapsedMs)}
                  </span>
                )}
              </h2>
              {outputs.length > 0 && (
                <div className="flex gap-2">
                  <button type="button" onClick={copyAll}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold transition-colors">
                    {bulkCopied ? <Check size={12} /> : <Copy size={12} />}
                    {bulkCopied ? 'Copied!' : `Copy all (${outputs.length})`}
                  </button>
                  <button type="button" onClick={exportTxt} disabled={!outputs.length}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-green-500 text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/20 disabled:opacity-40 text-[11px] font-bold transition-colors">
                    <FileText size={12} /> TXT
                  </button>
                  <button type="button" onClick={exportCsv} disabled={!outputs.length}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-green-500 text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/20 disabled:opacity-40 text-[11px] font-bold transition-colors">
                    <FileDown size={12} /> CSV
                  </button>
                </div>
              )}
            </div>
            {outputs.length ? (
              <div className="grid gap-3 md:grid-cols-2">
                {outputs.map((o, i) => (
                  <div key={`${o.ts}-${i}`} className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-4 shadow-sm">
                    {o.processing ? (
                      <div className="flex flex-col items-center justify-center py-4 gap-2">
                        <div className="w-5 h-5 border-2 border-green-500 border-t-transparent rounded-full animate-spin" />
                        <span className="text-[10px] font-bold text-green-600 dark:text-green-400">Generating prompt {o.variant}...</span>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between mb-1.5 gap-2">
                          <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400 truncate">
                            {o.variant}. {o.subject || 'Prompt'}
                          </span>
                          <button type="button" onClick={() => copy(o.prompt, `${o.ts}-${i}`)} className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 hover:underline shrink-0">
                            {copiedId === `${o.ts}-${i}` ? <Check size={11} /> : <Copy size={11} />} Copy
                          </button>
                        </div>
                        <p className="text-[11px] leading-relaxed text-gray-700 dark:text-gray-300">{o.prompt}</p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          <span className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500 capitalize">{outputCardTags(o, s).imageType}</span>
                          <span className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">{outputCardTags(o, s).size}</span>
                          <span className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">{outputCardTags(o, s).ratio}</span>
                          {o.pro && <span className="px-1.5 py-0.5 rounded bg-violet-50 dark:bg-violet-900/20 text-violet-600 dark:text-violet-300 border border-violet-200 dark:border-violet-800 text-[9px] font-bold">AI polished</span>}
                          {o.lengthOk === false && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[9px] font-bold">
                              Below min length ({o.charCount || o.prompt.length} chars)
                            </span>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 p-6 text-center">
                <Sparkles size={22} className="mx-auto mb-2 text-gray-300 dark:text-gray-600" />
                <p className="text-[11px] text-gray-400 leading-relaxed">
                  No prompts yet. Set keywords + filters, then hit <b>Generate</b> — or press <b>Ctrl/⌘ + Enter</b>.
                </p>
                <button type="button" onClick={generate} disabled={busy || !subjectText || gate.loading}
                  className="mt-3 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gray-900 text-white dark:bg-white dark:text-gray-900 hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold transition-colors">
                  <Sparkles size={13} /> Generate prompts
                </button>
              </div>
            )}
          </section>
        </div>
        <AdSlot slotId="tools-bottom" />
        <Footer />
      </main>

      {showDocs && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowDocs(false)} />
          <div className="relative w-full max-w-lg max-h-[80vh] overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-2xl">
            <div className="sticky top-0 bg-white dark:bg-gray-900 px-5 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2"><BookOpen size={15} className="text-green-500" /> How it works</h3>
              <button type="button" onClick={() => setShowDocs(false)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"><X size={16} /></button>
            </div>
            <div className="px-5 py-4 space-y-4 text-[11px] leading-relaxed text-gray-600 dark:text-gray-300">
              <div>
                <p className="font-bold text-gray-900 dark:text-white mb-1">1. Concept</p>
                <p>Type <b>keywords</b> or use <b>Research with AI</b>. Add a <b>description</b> or upload <b>reference images</b> (bulk) — AI analyzes them all and fills the fields.</p>
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white mb-1">2. IP / copyright check</p>
                <p>Enable the <b>protection toggle</b> and prompt generation automatically avoids brands, trademarks, copyrighted characters, and celebrities.</p>
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white mb-1">3. Filters</p>
                <p>Pick <b>Raster</b> or <b>Vector</b>. Vector adds color format, type, icon grids, and trace-friendly output. Size presets + aspect ratio in one place.</p>
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white mb-1">4. Generate & export</p>
                <p>Hit <b>Generate</b> — AI-polished prompts respect all filters and character bounds. <b>Copy all</b> to clipboard, or export to <b>TXT</b> / <b>CSV</b>. One prompt per line, no prefixes.</p>
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white mb-1">Keyboard shortcuts</p>
                <ul className="list-disc list-inside space-y-0.5">
                  <li><b>Ctrl/⌘ + Enter</b> — generate</li>
                  <li><b>Esc</b> — close this guide</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
