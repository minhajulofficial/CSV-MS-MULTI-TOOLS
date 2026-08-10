// Microstock Intelligence - Metadata Generator view (Phase 7).
// Build metadata rows from research context (idea keywords / custom text).
// Template route is Computed (free); AI pass is AI Insight (metadataGeneration, 1 credit).
// Export to CSV / JSON client-side; PDF uses the browser print dialog. Rows
// accumulate in a working set and can be cleared or exported together.
import React, { useMemo, useState } from 'react';
import { Download, Copy, Check, Trash2, Loader2, Sparkles, Plus, FileJson, FileText } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useSiteSettings } from '../../../contexts/SettingsContext';
import { useToast } from '../../../contexts/ToastContext';
import { chargeIntelAction, addExportRecord, MARKET_INTEL_CONFIG_DEFAULTS, allNiches } from '../../../services/marketIntelService';
import { generateAssetMetadata } from '../../../services/intelAi';
import { IntelCard, ProvenanceTag, NoteBanner, EmptyState } from '../IntelUi';

function buildTemplateTitle(keywords) {
  const kw = keywords || [];
  return kw.length ? kw[0] + ' concept - ' + kw.slice(1, 3).join(' and ') : 'Untitled asset';
}

function buildTemplateDescription(context) {
  const tag = context.clip || context.ideaTitle || '';
  return 'A high-quality, commercially usable ' + (context.style || 'versatile') + ' asset. ' + (tag ? 'Focussed on ' + tag + ', ' : '') + 'clean composition with natural lighting, sharp focus and space for overlays. Suitable for editorial and commercial projects.';
}

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function MetadataGeneratorView() {
  const { currentUser } = useAuth();
  const { settings } = useSiteSettings();
  const toast = useToast();

  const cfg = settings?.marketIntel || MARKET_INTEL_CONFIG_DEFAULTS;
  const cost = Number(cfg.credits?.metadataGeneration) || 0;
  const niches = useMemo(() => allNiches(cfg), [cfg]);

  const [mode, setMode] = useState('idea');
  const [nicheId, setNicheId] = useState(niches[0]?.id || '');
  const [ideaTitle, setIdeaTitle] = useState('');
  const [styleHint, setStyleHint] = useState('');
  const [custom, setCustom] = useState('');
  const [viaAi, setViaAi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState([]);
  const [copiedId, setCopiedId] = useState(null);

  const niche = niches.find((m) => m.id === nicheId) || niches[0] || null;

  const context = useMemo(() => {
    if (mode === 'idea') {
      return { ideaTitle: ideaTitle || 'Selected concept', style: styleHint || undefined, clip: ideaTitle };
    }
    return { clip: custom.slice(0, 120) || 'Custom concept', style: undefined };
  }, [mode, ideaTitle, styleHint, custom]);

  async function copy(text, id) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      toast.error('Copy failed.');
    }
  }

  function rowFrom(meta, label) {
    return {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      title: meta.title,
      description: meta.description,
      keywords: meta.keywords,
      label,
      provider: meta.provider || null,
    };
  }

  async function generate() {
    if (busy) return;
    if (mode === 'idea' && !ideaTitle.trim()) {
      toast.error('Enter an idea / concept name first.');
      return;
    }
    if (mode === 'custom' && !custom.trim()) {
      toast.error('Describe the asset first.');
      return;
    }
    const charge = await chargeIntelAction({ user: currentUser, settings, action: 'metadataGeneration', meta: { viaAi, niche: niche?.name || null } });
    if (!charge.allowed) {
      toast.error(charge.reason === 'sign-in-required' ? 'Sign in to generate metadata (costs credits).' : 'Not enough credits - this action costs ' + charge.cost + ' credit(s).');
      return;
    }
    setBusy(true);
    try {
      if (viaAi) {
        const ctx =
          'Niche: ' + (niche?.name || 'general') + '\nConcept: ' + context.clip + '\nStyle: ' + (context.style || 'not specified');
        const res = await generateAssetMetadata(ctx, {
          onFallback: (f) => toast.warn('Falling back from ' + f.from + ' to ' + f.to + ' (' + f.reason + ')'),
        });
        setRows((prev) => [...prev, rowFrom({ title: res.title, description: res.description, keywords: res.keywords }, 'AI Insight via ' + res.provider)]);
        toast.success('AI metadata added (AI Insight).');
      } else {
        const kw = context.clip.split(/[^a-z0-9]+/).filter((w) => w.length > 3).slice(0, 12);
        setRows((prev) => [...prev, rowFrom({ title: buildTemplateTitle(kw), description: buildTemplateDescription(context), keywords: kw }, 'Computed template')]);
        toast.success('Computed template metadata added (free).');
      }
    } catch (err) {
      toast.error(err.message || 'Generation failed.');
    } finally {
      setBusy(false);
    }
  }

  function exportCSV() {
    if (!rows.length) return;
    const head = 'Title,Description,Keywords,Provenance';
    const body = rows
      .map((r) => ['"' + r.title.replace(/"/g, '""') + '"', '"' + r.description.replace(/"/g, '""') + '"', '"' + r.keywords.join(', ').replace(/"/g, '""') + '"', '"' + r.label + '"'].join(','))
      .join('\n');
    const content = head + '\n' + body;
    download('microstock-metadata.csv', content, 'text/csv');
    if (currentUser?.uid) {
      addExportRecord(currentUser.uid, { type: 'metadata', format: 'csv', summary: rows.length + ' metadata row(s)', fileName: 'microstock-metadata.csv', content })
        .then(() => toast.success('CSV downloaded and recorded in Workspace.'))
        .catch(() => toast.info('Downloaded (record save failed).'));
    }
  }

  function exportJSON() {
    if (!rows.length) return;
    const content = JSON.stringify(rows.map((r) => ({ title: r.title, description: r.description, keywords: r.keywords, provenance: r.label })), null, 2);
    download('microstock-metadata.json', content, 'application/json');
    if (currentUser?.uid) {
      addExportRecord(currentUser.uid, { type: 'metadata', format: 'json', summary: rows.length + ' metadata row(s)', fileName: 'microstock-metadata.json', content })
        .then(() => toast.success('JSON downloaded and recorded in Workspace.'))
        .catch(() => toast.info('Downloaded (record save failed).'));
    }
  }

  function printPDF() {
    if (!rows.length) return;
    window.print();
    if (currentUser?.uid) {
      addExportRecord(currentUser.uid, { type: 'metadata', format: 'pdf', summary: rows.length + ' metadata row(s) - printed via browser dialog', fileName: 'microstock-metadata', content: null })
        .then(() => toast.success('PDF export recorded (browser print).'))
        .catch(() => {});
    }
  }

  return (
    <div className="space-y-4">
      <NoteBanner tone="blue">
        Template rows are <b>Computed</b> (free) and follow best-practice structure. The <b>AI pass</b> rewrites them
        (AI Insight, {cost} credit). Export CSV/JSON client-side; PDF opens the browser print dialog. No server involved.
      </NoteBanner>

      <div className="grid lg:grid-cols-2 gap-4">
        <IntelCard title="Input" subtitle="Describe the asset - one row is added per run">
          <div className="flex gap-1.5 mb-3">
            {[
              { key: 'idea', label: 'From niche + idea' },
              { key: 'custom', label: 'Custom concept' },
            ].map((m) => (
              <button
                key={m.key}
                onClick={() => setMode(m.key)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                  mode === m.key ? 'bg-green-50 dark:bg-green-900/20 text-green-600 border border-green-300 dark:border-green-800' : 'text-gray-500 border border-gray-200 dark:border-gray-700 hover:border-gray-300'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {mode === 'idea' ? (
            <div className="space-y-3">
              <select
                value={nicheId}
                onChange={(e) => setNicheId(e.target.value)}
                className="w-full text-xs font-semibold px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200"
              >
                {niches.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
              <input
                value={ideaTitle}
                onChange={(e) => setIdeaTitle(e.target.value)}
                placeholder="Idea / concept name, e.g. Doctor reviewing AI scan on a tablet"
                className="w-full text-xs font-semibold px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 focus:border-green-400 outline-none"
              />
              <input
                value={styleHint}
                onChange={(e) => setStyleHint(e.target.value)}
                placeholder="Style hint (optional) - e.g. clean photo-real, soft clinical light"
                className="w-full text-xs font-semibold px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 focus:border-green-400 outline-none"
              />
            </div>
          ) : (
            <textarea
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="Describe the asset, e.g. Overhead flat-lay of a freelance designer's spring-morning desk: laptop, coffee, sneakers"
              rows={3}
              className="w-full text-xs font-semibold px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 focus:border-green-400 outline-none"
            />
          )}

          <label className="flex items-center gap-1.5 mt-3 text-[11px] font-bold text-gray-600 dark:text-gray-300 cursor-pointer">
            <input type="checkbox" checked={viaAi} onChange={(e) => setViaAi(e.target.checked)} className="accent-green-500" />
            AI pass
            <span className="text-[9px] font-semibold text-gray-400">(costs {cost} credit - marked AI Insight)</span>
          </label>

          <button
            disabled={busy}
            onClick={generate}
            className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white text-xs font-bold transition-colors"
          >
            {busy ? <Loader2 size={13} className="animate-spin" /> : viaAi ? <Sparkles size={13} /> : <Plus size={13} />}
            {busy ? 'Generating...' : 'Add metadata row'}
          </button>
        </IntelCard>

        <IntelCard
          title="Working set"
          subtitle={rows.length + ' row(s) - export below'}
          action={
            rows.length
              ? undefined
              : <ProvenanceTag source="computed" />
          }
        >
          {rows.length ? (
            <div className="space-y-2.5 max-h-[24rem] overflow-y-auto pr-1">
              {rows.map((r) => (
                <div key={r.id} className="rounded-xl border border-gray-100 dark:border-gray-800 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold">{r.title}</span>
                    <div className="flex items-center gap-1">
                      <button onClick={() => copy(r.title, r.id + 't')} title="Copy title" className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800">
                        {copiedId === r.id + 't' ? <Check size={12} className="text-green-500" /> : <Copy size={12} />}
                      </button>
                      <button onClick={() => copy(r.description, r.id + 'd')} title="Copy description" className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800">
                        {copiedId === r.id + 'd' ? <Check size={12} className="text-green-500" /> : <Copy size={12} />}
                      </button>
                      <button onClick={() => setRows((prev) => prev.filter((x) => x.id !== r.id))} title="Remove" className="p-1 rounded hover:bg-red-50 hover:text-red-500">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                  <p className="text-[10px] text-gray-500 mt-1 leading-relaxed">{r.description}</p>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {r.keywords.map((k) => (
                      <span key={k} className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500">{k}</span>
                    ))}
                  </div>
                  <p className="text-[9px] text-gray-400 mt-1.5">{r.label}</p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No rows yet" note="Add a metadata row (template is free, AI pass costs credits), then export CSV, JSON or PDF." />
          )}

          {rows.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-3">
              <button onClick={exportCSV} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 text-[11px] font-bold hover:opacity-90 transition-opacity">
                <Download size={12} /> CSV
              </button>
              <button onClick={exportJSON} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 text-[11px] font-bold hover:opacity-90 transition-opacity">
                <FileJson size={12} /> JSON
              </button>
              <button onClick={printPDF} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 text-[11px] font-bold hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                <FileText size={12} /> Print / PDF
              </button>
              <button onClick={() => setRows([])} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-500 dark:text-red-400 text-[11px] font-bold hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors">
                <Trash2 size={12} /> Clear
              </button>
            </div>
          )}
        </IntelCard>
      </div>
    </div>
  );
}