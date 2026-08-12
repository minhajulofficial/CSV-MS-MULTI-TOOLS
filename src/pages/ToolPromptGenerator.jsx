// AI Microstock Prompt Generator — standalone tool page.
//
// Bento-style builder: concept fields (left) feed a deterministic template
// compiler whose output is previewed live (right). Running "Generate"
// draws the tool's configured credits; the template itself is computed
// client-side (works even without AI keys), while "Generate + AI polish"
// sends the wording through the configured AI providers (BYOK). Supports
// save/load drafts, bulk CSV import/export, keyboard shortcuts and a
// docs modal.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Wand2, Sparkles, Copy, Check, Save, Trash2,
  Upload, X, Info, Loader2, RefreshCw, BookOpen, FileDown, Dices, Coins,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useToolGate } from '../hooks/useToolGate';
import { readFileAsText } from '../services/csvService';
import {
  TARGET_MODELS, STOCK_PLATFORMS, ASPECT_RATIOS, STYLE_CHIPS,
  MOOD_OPTIONS, LIGHTING_OPTIONS, CAMERA_BANK, CAPTION_BANK, LENGTH_OPTIONS,
  SAMPLE_CONCEPTS, buildTemplatePrompt, polishPromptWithAi,
  subscribeDrafts, saveDraft, deleteDraft,
  conceptsFromCsv, buildPromptCsv, downloadText,
} from '../services/promptGeneratorService';

const EMPTY_FIELDS = {
  subject: '', action: '', environment: '', props: '', colors: '',
  mood: '', lighting: '', camera: '', composition: '', negativeWords: '',
};

const REASON_TEXT = {
  'sign-in-required': 'Sign in to use the prompt generator.',
  'out-of-credits': 'Not enough credits — AI polish costs 1 credit.',
  'premium-required': 'AI polish requires a premium plan.',
  disabled: 'This tool is currently disabled.',
  blocked: 'Your account is blocked.',
};

function Card({ title, subtitle, action, children }) {
  return (
    <section className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-4">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-sm font-bold">{title}</h2>
          {subtitle && <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">{subtitle}</p>}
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

export default function ToolPromptGenerator() {
  const meta = getToolSeo('promptGenerator') || {};
  const { currentUser } = useAuth();
  const toast = useToast();
  const gate = useToolGate('promptGenerator');

  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [ratio, setRatio] = useState('1:1');
  const [model, setModel] = useState('flux');
  const [platform, setPlatform] = useState('adobe');
  const [length, setLength] = useState('medium');
  const [styles, setStyles] = useState([]);
  const [captionBankId, setCaptionBankId] = useState('default');
  const [autoAugment, setAutoAugment] = useState(true);
  const [negativeWords, setNegativeWords] = useState('');

  const [busy, setBusy] = useState(false);
  const [outputs, setOutputs] = useState([]);
  const [copiedId, setCopiedId] = useState(null);

  const [draftName, setDraftName] = useState('');
  const [drafts, setDrafts] = useState([]);
  const [showDocs, setShowDocs] = useState(false);
  const fileRef = useRef(null);

  const uid = currentUser?.uid;

  useEffect(() => {
    const unsub = subscribeDrafts(uid, (list) => setDrafts(list));
    return unsub;
  }, [uid]);

  const set = (key) => (e) => setFields((f) => ({ ...f, [key]: e.target.value }));

  const opts = useMemo(
    () => ({ ratio, model, platform, length, styles, captionBankId, autoAugment }),
    [ratio, model, platform, length, styles, captionBankId, autoAugment],
  );
  const template = useMemo(
    () => buildTemplatePrompt(fields, opts),
    [fields, opts],
  );

  const toggleStyle = (id) => setStyles((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const subjectOk = Boolean(String(fields.subject || '').trim());

  // Keyboard shortcuts: Cmd/Ctrl+Enter → generate template; the same +
  // Shift runs the AI polish pass. Escape closes the docs modal.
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
  }, [fields, opts, busy, gate]);

  async function generate(polish) {
    if (busy) return;
    if (!subjectOk) {
      toast.error('Describe a subject first — everything else is optional.');
      return;
    }
    const pre = gate.preflight();
    if (!pre.allowed) {
      toast.error(
        pre.reason === 'out-of-credits'
          ? `Not enough credits — each generation costs ${gate.cost} credit${gate.cost > 1 ? 's' : ''}.`
          : (REASON_TEXT[pre.reason] || 'You cannot run this tool right now.'),
      );
      return;
    }
    setBusy(true);
    try {
      await gate.charge({ mode: polish ? 'pro' : 'template', model: template.model, platform: template.platform, ratio: template.ratio });
      if (polish) {
        const ai = await polishPromptWithAi(template, fields, {
          onFallback: (f) => toast.warn(`Falling back from ${f.from} to ${f.to} (${f.reason})`),
        });
        const result = {
          ...ai, subject: fields.subject, modelName: template.modelName,
          platformName: template.platformName, pro: true, ts: Date.now(),
        };
        setOutputs((prev) => [result, ...prev].slice(0, 24));
        toast.success('AI polish complete (AI Insight).');
      } else {
        const result = { ...template, subject: fields.subject, pro: false, ts: Date.now() };
        setOutputs((prev) => [result, ...prev].slice(0, 24));
        toast.success('Template prompt ready — computed locally.');
      }
    } catch (err) {
      toast.error(err.message || 'Generation failed.');
    } finally {
      setBusy(false);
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
    const c = SAMPLE_CONCEPTS[Math.floor(Math.random() * SAMPLE_CONCEPTS.length)];
    setFields({ ...c, negativeWords });
  }

  function clearAll() {
    setFields(EMPTY_FIELDS);
    setOutputs([]);
    setStyles([]);
    toast.success('Form cleared.');
  }

  async function handleSaveDraft() {
    if (!subjectOk) {
      toast.error('Add a subject before saving the draft.');
      return;
    }
    try {
      const id = await saveDraft(uid, { name: draftName || `Draft ${new Date().toLocaleDateString()}`, fields, opts });
      toast.success('Draft saved.');
      setDraftName('');
      void id;
    } catch (err) {
      toast.error(err.message || 'Could not save draft.');
    }
  }

  function loadDraft(d) {
    setFields({ ...EMPTY_FIELDS, ...(d.fields || {}) });
    setRatio(d.opts?.ratio || '1:1');
    setModel(d.opts?.model || 'flux');
    setPlatform(d.opts?.platform || 'adobe');
    setLength(d.opts?.length || 'medium');
    setStyles(d.opts?.styles || []);
    setCaptionBankId(d.opts?.captionBankId || 'default');
    setAutoAugment(d.opts?.autoAugment !== false);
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
          const f = {
            subject: c.subject,
            action: c.action || fields.action,
            environment: c.environment || fields.environment,
            props: c.props || fields.props,
            colors: c.colors || fields.colors,
            mood: c.mood || fields.mood,
            lighting: c.lighting || fields.lighting,
            camera: c.camera || fields.camera,
            composition: c.composition || fields.composition,
            negativeWords: c.negativeWords || negativeWords,
          };
          const t = buildTemplatePrompt(f, opts);
          return t ? { ...t, subject: c.subject, pro: false, ts: Date.now() } : null;
        })
        .filter(Boolean);
      setOutputs((prev) => [...built, ...prev].slice(0, 50));
      toast.success(`Built ${built.length} prompts from ${items.length} concepts.`);
    } catch (err) {
      toast.error(err.message || 'Could not read CSV.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function exportCsv() {
    if (!outputs.length) {
      toast.error('Nothing to export yet.');
      return;
    }
    downloadText(buildPromptCsv(outputs), `prompts-${Date.now()}.csv`);
    toast.success(`Exported ${outputs.length} prompt(s).`);
  }

  const proCost = gate.cost;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...meta} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="max-w-[1200px] mx-auto px-3 md:px-5 py-6">
          <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back to Generator
          </Link>

          <header className="flex items-start gap-4 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <Wand2 size={22} />
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl md:text-3xl font-bold">AI Microstock Prompt Generator</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Describe a concept, pick a model, ratio and platform, and get a production-grade image prompt —
                plus a negative prompt. The template is computed live in your browser; the optional AI polish pass
                rewrites the wording with your configured providers.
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

          {proCost > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-900/10 px-3 py-2.5 mb-5 text-[11px] leading-relaxed text-amber-700 dark:text-amber-300">
              <Info size={13} className="shrink-0 mt-0.5" />
              <span>
                Each generation costs <b>{proCost} credit{proCost > 1 ? 's' : ''}</b> (admin-configurable). The
                template is computed locally in your browser; the <b>AI polish</b> pass rewrites the wording using your
                configured providers from <Link to="/settings" className="underline">API Settings</Link>
                {' '}for the cleanest fallback coverage.
              </span>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-3">
            {/* ---------------- Builder (left) ---------------- */}
            <div className="lg:col-span-2 space-y-4">
              <Card
                title="Concept"
                subtitle="Subject is the only required field"
                action={
                  <button type="button" onClick={surpriseMe} className="inline-flex items-center gap-1 text-[11px] font-bold text-green-600 hover:underline">
                    <Dices size={12} /> Surprise me
                  </button>
                }
              >
                <div className="grid md:grid-cols-2 gap-3">
                  <div className="md:col-span-2">
                    <Field
                      label="Subject *"
                      value={fields.subject}
                      onChange={set('subject')}
                      placeholder="e.g. a young professional hosting a remote team call from a balcony office"
                    />
                  </div>
                  <Field
                    label="Action"
                    value={fields.action}
                    onChange={set('action')}
                    placeholder="what is happening (optional)"
                  />
                  <Field
                    label="Environment"
                    value={fields.environment}
                    onChange={set('environment')}
                    placeholder="where is the scene set (optional)"
                  />
                  <Field
                    label="Props"
                    value={fields.props}
                    onChange={set('props')}
                    placeholder="key objects, comma separated (optional)"
                  />
                  <Field
                    label="Colors"
                    value={fields.colors}
                    onChange={set('colors')}
                    placeholder="palette / dominant colors (optional)"
                  />
                </div>
              </Card>

              <Card title="Look & feel" subtitle="Mood, light, camera and style-fusion chips blend into the prompt">
                <div className="space-y-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Mood</p>
                    <div className="flex flex-wrap gap-1.5">
                      {MOOD_OPTIONS.map((m) => (
                        <Chip key={m} active={fields.mood === m} onClick={() => setFields((f) => ({ ...f, mood: fields.mood === m ? '' : m }))}>
                          {m}
                        </Chip>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Lighting</p>
                    <div className="flex flex-wrap gap-1.5">
                      {LIGHTING_OPTIONS.map((l) => (
                        <Chip key={l} active={fields.lighting === l} onClick={() => setFields((f) => ({ ...f, lighting: fields.lighting === l ? '' : l }))}>
                          {l}
                        </Chip>
                      ))}
                    </div>
                  </div>
                  <div className="grid md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Camera</label>
                      <select
                        value={fields.camera}
                        onChange={set('camera')}
                        className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-semibold text-gray-700 dark:text-gray-200 focus:outline-none focus:border-green-400 transition-colors"
                      >
                        {CAMERA_BANK.map((c) => (
                          <option key={c.id} value={c.id}>{c.phrase || 'No camera preset'}{c.hint ? ` — ${c.hint}` : ''}</option>
                        ))}
                      </select>
                    </div>
                    <Field
                      label="Composition"
                      value={fields.composition}
                      onChange={set('composition')}
                      placeholder="e.g. rule of thirds, top-down"
                    />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                      Style fusion <span className="normal-case font-semibold text-gray-400">(multi-select)</span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {STYLE_CHIPS.map((s) => (
                        <Chip key={s.id} active={styles.includes(s.id)} onClick={() => toggleStyle(s.id)} title={s.phrase}>
                          {s.label}
                        </Chip>
                      ))}
                    </div>
                  </div>
                </div>
              </Card>

              <Card title="Output settings" subtitle="Target model, microstock platform, ratio and length">
                <div className="grid md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Target AI model</label>
                    <select
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-semibold text-gray-700 dark:text-gray-200 focus:outline-none focus:border-green-400 transition-colors"
                    >
                      {TARGET_MODELS.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                    <p className="text-[10px] text-gray-400 mt-1">{(TARGET_MODELS.find((m) => m.id === model) || {}).note}</p>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Microstock platform</label>
                    <select
                      value={platform}
                      onChange={(e) => setPlatform(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-semibold text-gray-700 dark:text-gray-200 focus:outline-none focus:border-green-400 transition-colors"
                    >
                      {STOCK_PLATFORMS.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                    <p className="text-[10px] text-gray-400 mt-1">{(STOCK_PLATFORMS.find((p) => p.id === platform) || {}).ratioHint}</p>
                  </div>
                </div>

                <div className="mt-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Aspect ratio</p>
                  <div className="flex flex-wrap gap-1.5">
                    {ASPECT_RATIOS.map((r) => (
                      <Chip key={r.value} active={ratio === r.value} onClick={() => setRatio(r.value)} title={r.label}>
                        {r.value}
                      </Chip>
                    ))}
                  </div>
                </div>

                <div className="mt-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Prompt length</p>
                  <div className="flex gap-1.5">
                    {LENGTH_OPTIONS.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => setLength(l.id)}
                        title={l.hint}
                        className={`flex-1 px-3 py-2 rounded-lg text-[11px] font-bold transition-colors border ${
                          length === l.id
                            ? 'bg-green-500 text-white border-green-500 shadow-sm'
                            : 'bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:border-green-400'
                        }`}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-3 mt-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">Negative caption bank</label>
                    <select
                      value={captionBankId}
                      onChange={(e) => setCaptionBankId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-semibold text-gray-700 dark:text-gray-200 focus:outline-none focus:border-green-400 transition-colors"
                    >
                      {CAPTION_BANK.map((b) => (
                        <option key={b.id} value={b.id}>{b.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <label className="flex items-center gap-2 text-[11px] font-bold text-gray-600 dark:text-gray-300 cursor-pointer pb-2">
                      <input type="checkbox" checked={autoAugment} onChange={(e) => setAutoAugment(e.target.checked)} className="accent-green-500" />
                      Auto-safety negatives
                      <span className="text-[9px] font-semibold text-gray-400 normal-case">(brands, trademarks, celebrities)</span>
                    </label>
                  </div>
                </div>

                <div className="mt-3">
                  <Area
                    label="Extra negative words"
                    value={negativeWords}
                    onChange={(e) => setNegativeWords(e.target.value)}
                    placeholder="comma separated words to always exclude (optional)"
                    rows={2}
                  />
                </div>
              </Card>

              <Card title="Save & bulk" subtitle="Drafts persist to your account; CSV import builds prompts from a subject column">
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
                    <Save size={13} /> Save draft
                  </button>
                </div>

                {drafts.length > 0 && (
                  <div className="space-y-1.5 mb-3 max-h-40 overflow-y-auto">
                    {drafts.slice(0, 12).map((d) => (
                      <div key={d.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-800">
                        <button type="button" onClick={() => loadDraft(d)} className="text-left min-w-0">
                          <p className="text-[11px] font-bold text-gray-700 dark:text-gray-200 truncate">{d.name}</p>
                          <p className="text-[10px] text-gray-400 truncate">{(d.fields?.subject || '').slice(0, 60) || 'Empty subject'}</p>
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
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:border-green-400 transition-colors"
                  >
                    <Upload size={13} /> Import concepts (CSV)
                  </button>
                  <button
                    type="button"
                    onClick={exportCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:border-green-400 transition-colors"
                  >
                    <FileDown size={13} /> Export prompts (CSV)
                  </button>
                  <button
                    type="button"
                    onClick={clearAll}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-500 dark:text-gray-400 hover:border-red-400 hover:text-red-500 transition-colors"
                  >
                    <RefreshCw size={13} /> Clear
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".csv,text/csv,text/plain"
                    className="hidden"
                    onChange={(e) => handleCsvFile(e.target.files?.[0])}
                  />
                </div>
                <p className="text-[10px] text-gray-400 mt-2 leading-relaxed">
                  CSV needs a <b>subject</b> column (first column works too). Optional columns: action, environment,
                  props, colors, mood, lighting, camera, composition, negativeWords. Imported rows build
                  templates locally — AI polish is single-concept only.
                </p>
              </Card>
            </div>

            {/* ---------------- Preview & output (right) ---------------- */}
            <div className="space-y-4">
              <Card title="Live preview" subtitle="Computed locally as you type">
                {template ? (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-green-200 dark:border-green-900 bg-green-50/40 dark:bg-green-900/10 p-3">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-green-600 dark:text-green-400">Prompt</span>
                        <button
                          type="button"
                          onClick={() => copy(template.prompt, 'preview')}
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 hover:underline"
                        >
                          {copiedId === 'preview' ? <Check size={11} /> : <Copy size={11} />} Copy
                        </button>
                      </div>
                      <p className="text-[11px] leading-relaxed text-gray-700 dark:text-gray-300">{template.prompt}</p>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        <span className="px-1.5 py-0.5 rounded bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">Ratio {template.ratio}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">{template.modelName}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">{template.platformName}</span>
                      </div>
                    </div>
                    <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-900/10 p-3">
                      <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400">Negative prompt</span>
                      <p className="text-[11px] leading-relaxed text-gray-700 dark:text-gray-300 mt-1.5">{template.negativePrompt}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-gray-400 leading-relaxed">
                    Type a <b>subject</b> in the Concept card and the prompt appears here instantly.
                  </p>
                )}
              </Card>

              <Card title="Generate" subtitle="Template is computed locally; AI polish rewrites the wording">
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={busy || !subjectOk}
                    onClick={() => generate(false)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 disabled:opacity-40 text-white text-xs font-bold transition-colors"
                  >
                    {busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                    Generate template
                    {proCost > 0 && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/20 text-[9px] font-bold">
                        <Coins size={9} /> {proCost}cr
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busy || !subjectOk}
                    onClick={() => generate(true)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 hover:from-violet-600 hover:to-indigo-600 disabled:opacity-40 text-white text-xs font-bold transition-colors"
                  >
                    {busy ? <Loader2 size={13} className="animate-spin" /> : <Wand2 size={13} />}
                    Generate + AI polish
                    {proCost > 0 && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/20 text-[9px] font-bold">
                        <Coins size={9} /> {proCost}cr
                      </span>
                    )}
                  </button>
                  <p className="text-[10px] text-gray-400 leading-relaxed">
                    AI polish uses your configured providers under{' '}
                    <Link to="/settings" className="text-green-600 underline">API Settings</Link> — it rewrites the
                    wording (AI Insight) and keeps your fields intact.
                  </p>
                </div>
              </Card>

              <Card
                title={`Recent output${outputs.length === 1 ? '' : 's'}`}
                subtitle={outputs.length ? `${outputs.length} in this session` : 'Generated prompts appear here'}
              >
                {outputs.length ? (
                  <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
                    {outputs.map((o, i) => (
                      <div key={`${o.ts}-${i}`} className="rounded-xl border border-gray-100 dark:border-gray-800 p-3">
                        <div className="flex items-center justify-between mb-1.5 gap-2">
                          <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400 truncate">{o.subject}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {o.pro ? (
                              <span className="px-1.5 py-0.5 rounded bg-violet-50 dark:bg-violet-900/20 text-violet-600 dark:text-violet-300 border border-violet-200 dark:border-violet-800 text-[9px] font-bold">AI polished</span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-900/20 text-teal-600 dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-[9px] font-bold">Template</span>
                            )}
                            <button
                              type="button"
                              onClick={() => copy(o.prompt, `${o.ts}-${i}`)}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 hover:underline"
                            >
                              {copiedId === `${o.ts}-${i}` ? <Check size={11} /> : <Copy size={11} />} Copy
                            </button>
                          </div>
                        </div>
                        <p className="text-[11px] leading-relaxed text-gray-700 dark:text-gray-300">{o.prompt}</p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          <span className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">Ratio {o.ratio}</span>
                          <span className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">{o.modelName}</span>
                          <span className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">{o.platformName}</span>
                          {o.pro && o.provider && (
                            <span className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-400">via {o.provider}{o.fallback ? ' · fallback' : ''}</span>
                          )}
                        </div>
                        {o.negativePrompt && (
                          <p className="text-[10px] text-gray-400 leading-relaxed mt-1.5">Neg: {o.negativePrompt}</p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-gray-400 leading-relaxed">
                    No prompts yet. Fill the Concept card and hit <b>Generate template</b> — or press{' '}
                    <b>Ctrl/⌘ + Enter</b>.
                  </p>
                )}
              </Card>
            </div>
          </div>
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
                <p className="font-bold text-gray-900 dark:text-white mb-1">1. Build a concept</p>
                <p>
                  Only the <b>subject</b> is required. Everything else — action, environment, props, colors, mood,
                  light, camera, composition — is appended to the prompt in a deterministic order, so the preview
                  is exactly what you will copy.
                </p>
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white mb-1">2. Target your output</p>
                <p>
                  Pick the <b>AI model</b> (Midjourney adds an <code className="px-1 rounded bg-gray-100 dark:bg-gray-800">--ar</code> flag),
                  the <b>platform</b> you upload to (its ratio hint is shown under the selector), an{' '}
                  <b>aspect ratio</b> and a <b>length</b>.
                </p>
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white mb-1">3. Style fusion</p>
                <p>
                  Style chips blend into the positive prompt (e.g. photo-real + cinematic). Vector or line-art chips
                  switch the base line to a vector illustration.
                </p>
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white mb-1">4. Negative prompt</p>
                <p>
                  The <b>caption bank</b> seeds the negative prompt with quality fixes. <b>Auto-safety</b> appends
                  trademark/brand exclusions. Your own negative words are always appended.
                </p>
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white mb-1">5. Credits & AI polish</p>
                <p>
                  Every run deducts the tool's configured credit cost (admin-tunable in the admin panel; each button
                  shows the price). The polish pass additionally sends your fields + template to the AI providers
                  configured in <Link to="/settings" className="text-green-600 underline">API Settings</Link> and
                  rewrites the wording — the template itself is computed locally, so it works even if no AI key is set.
                </p>
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white mb-1">6. Bulk</p>
                <p>
                  Import a CSV with a <b>subject</b> column to build many templates at once (computed locally),
                  then export everything to a new CSV (Prompt, Negative Prompt, Ratio, Model, Platform columns).
                </p>
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white mb-1">Keyboard shortcuts</p>
                <ul className="list-disc list-inside space-y-0.5">
                  <li><b>Ctrl/⌘ + Enter</b> — generate the local template</li>
                  <li><b>Ctrl/⌘ + Shift + Enter</b> — run the AI polish pass</li>
                  <li><b>Esc</b> — close this guide</li>
                </ul>
              </div>
              <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-900/10 p-3">
                <p className="text-amber-700 dark:text-amber-300">
                  Keep your image generator's license rules in mind — the prompt is production help, not a substitute
                  for checking what each platform accepts.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}