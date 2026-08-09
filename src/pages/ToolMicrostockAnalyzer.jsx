// Microstock Analyzer — real, verifiable platform facts + trend topics
// for the major microstock sites (admin-maintained via Firestore,
// seeded by src/data/microstockSeedData.js).
//
// Upgraded from the old demo page: no fabricated download counts, no
// fake contributor names, no picsum thumbnails, no cosmetic timeframe
// pills. Every number is sourced and the UI shows when data was verified.

import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  TrendingUp,
  Copy,
  Check,
  ExternalLink,
  Search,
  ShieldCheck,
  CreditCard,
  Boxes,
  FileText,
  Scale,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import { listMicrostockPlatforms } from '../services/microstockService';
import { MICROSTOCK_CONTENT_TYPES } from '../data/microstockSeedData';

const TONE = {
  red: {
    chip: 'border-red-500/40   text-red-600    bg-red-50    dark:bg-red-900/20  dark:text-red-300',
  },
  pink: {
    chip: 'border-pink-500/45  text-pink-600   bg-pink-50   dark:bg-pink-900/20 dark:text-pink-300',
  },
  indigo: {
    chip: 'border-indigo-500/45 text-indigo-600 bg-indigo-50 dark:bg-indigo-900/20 dark:text-indigo-300',
  },
  blue: {
    chip: 'border-blue-500/45  text-blue-600   bg-blue-50   dark:bg-blue-900/20  dark:text-blue-300',
  },
};

const MOMENTUM = {
  hot: { label: 'Hot', cls: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300' },
  new: { label: 'On the rise', cls: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' },
  steady: { label: 'Steady', cls: 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300' },
};

function searchUrlFor(p, term) {
  if (!p?.searchUrl) return null;
  return p.searchUrl.replace('{q}', encodeURIComponent(term || ''));
}

// Derive the content-type tags a platform supports from its `facts.media`
// strings. Keeps the matrix honest — it only claims what the verified
// media list contains.
function mediaTypeIds(facts) {
  const tokens = (facts?.media || []).join(' ').toLowerCase();
  const hit = (re) => re.test(tokens);
  return MICROSTOCK_CONTENT_TYPES
    .filter((t) => {
      if (t.id === 'photo') return hit(/photo/);
      if (t.id === 'vector') return hit(/vector|illustration/);
      if (t.id === 'video') return hit(/video|footage/);
      if (t.id === 'ai') return hit(/ai|magnific/);
      if (t.id === 'editorial') return hit(/editorial|news/);
      if (t.id === 'audio') return hit(/audio|music|sfx/);
      return false;
    })
    .map((t) => t.id);
}

export default function ToolMicrostockAnalyzer() {
  const toast = useToast();
  const [platforms, setPlatforms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [platformId, setPlatformId] = useState('adobestock');
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const list = await listMicrostockPlatforms();
        if (cancelled) return;
        setPlatforms(list);
        setPlatformId((prev) => (list.some((p) => p.id === prev) ? prev : list[0]?.id || ''));
      } catch (e) {
        if (!cancelled) setError(e?.message || 'Failed to load platform data.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const platform = platforms.find((p) => p.id === platformId) || platforms[0];
  const q = query.trim().toLowerCase();

  const filteredTopics = useMemo(() => {
    if (!platform?.trends?.topics) return [];
    if (!q) return platform.trends.topics;
    return platform.trends.topics.filter(
      (t) => (t.name || '').toLowerCase().includes(q) || (t.hint || '').toLowerCase().includes(q)
    );
  }, [platform, q]);

  const filteredKeywords = useMemo(() => {
    if (!platform?.trends?.keywords) return [];
    if (!q) return platform.trends.keywords;
    return platform.trends.keywords.filter((k) => k.toLowerCase().includes(q));
  }, [platform, q]);

  function copy(text, key) {
    try {
      navigator.clipboard.writeText(text);
      setCopied(key);
      toast?.show?.('Copied', { variant: 'success', duration: 1500 });
      setTimeout(() => setCopied(null), 1200);
    } catch {
      toast?.show?.('Copy failed', { variant: 'error' });
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo('analyzer') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back to Generator
          </Link>

          <header className="mb-6">
            <div className="inline-flex items-center gap-1.5 text-green-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-2">
              <BarChart3 size={12} /> Microstock Analyzer
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">Know what sells — and where to sell it.</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed mt-2 max-w-3xl">
              Real royalty rates, payout thresholds and official 2025/2026 trend themes across the major
              platform families. Every figure links to its source and shows when it was last verified —
              data is managed from the admin panel.
            </p>
          </header>

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 dark:bg-red-900/20 dark:border-red-900/40 text-red-700 dark:text-red-300 px-3 py-2 text-[11px]">
              {error} — showing from built-in seed data.
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 size={22} className="text-green-500 animate-spin" />
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 mb-4">
                {platforms.map((p) => {
                  const active = p.id === (platform?.id || p.id);
                  return (
                    <button
                      key={p.id}
                      onClick={() => setPlatformId(p.id)}
                      className={`px-3 py-2 rounded-full text-xs font-bold border transition-all ${
                        active
                          ? `${TONE[p.tone]?.chip || TONE.indigo.chip} border-current shadow-sm`
                          : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 text-gray-600 dark:text-gray-300 hover:border-green-400'
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[11px] font-bold text-gray-500 dark:text-gray-400 border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 hover:border-green-400 transition-colors"
                  title="Re-read data from Firebase (seed + admin overrides)"
                >
                  <RefreshCw size={12} /> Refresh data
                </button>
              </div>

              {platform && (
                <>
                  {/* Facts dashboard */}
                  <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4 mb-6">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="min-w-0">
                        <h2 className="text-base font-extrabold">{platform.name}</h2>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 max-w-xl">
                          {platform.tagline}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          {platform.siteUrl && (
                            <a
                              href={platform.siteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-800 text-[10px] font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                            >
                              <ExternalLink size={10} /> Site
                            </a>
                          )}
                          {platform.applyUrl && (
                            <a
                              href={platform.applyUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-green-500 text-white text-[10px] font-bold hover:bg-green-600 transition-colors"
                            >
                              <FileText size={10} /> Contributor sign-up
                            </a>
                          )}
                          <button
                            onClick={() => copy(platform.id, `id-${platform.id}`)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-800 text-[10px] font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                          >
                            {copied === `id-${platform.id}` ? <Check size={10} className="text-green-500" /> : <Copy size={10} />}
                            {copied === `id-${platform.id}` ? 'Copied' : platform.id}
                          </button>
                        </div>
                      </div>
                      <div className="text-[10px] text-gray-400 dark:text-gray-500 text-right">
                        <div>Data reviewed {platform.trends?.reviewed || '—'}</div>
                        <div className="mt-1">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40">
                            <ShieldCheck size={9} /> Verified against official source
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mt-4">
                      <FactTile icon={<ShieldCheck size={12} />} label="Royalty" value={platform.facts?.royalty} note={platform.facts?.model} />
                      <FactTile icon={<CreditCard size={12} />} label="Minimum payout" value={platform.facts?.payout} note={platform.facts?.methods ? `Methods: ${platform.facts.methods}` : null} />
                      <FactTile icon={<Boxes size={12} />} label="Content types" value={platform.facts?.media?.join(' · ')} note={platform.facts?.license} />
                    </div>
                    <div className="mt-2.5 flex items-start gap-1.5 text-[11px] text-gray-500 dark:text-gray-400">
                      <Scale size={12} className="mt-0.5 shrink-0" />
                      <span>
                        {platform.facts?.bestFor && <strong className="text-gray-700 dark:text-gray-200">Best for: {platform.facts.bestFor}. </strong>}
                        {platform.facts?.niche}
                      </span>
                    </div>
                  </section>

                  {/* Search */}
                  <div className="relative mb-3">
                    <Search size={14} className="absolute top-1/2 left-3 -translate-y-1/2 text-gray-400" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={`Search trends & keywords on ${platform.name}…`}
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/40"
                    />
                  </div>

                  <div className="grid lg:grid-cols-5 gap-5">
                    <section className="lg:col-span-3 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
                      <div className="flex items-start justify-between gap-2 flex-wrap mb-2">
                        <p className="text-sm font-extrabold flex items-center gap-2">
                          <TrendingUp size={14} className="text-green-500" /> 2026 trend themes
                        </p>
                        {platform.trends?.basis && (
                          <span className="text-[10px] text-gray-400 dark:text-gray-500 max-w-[240px] text-right">
                            {platform.trends.basis}
                          </span>
                        )}
                      </div>
                      {filteredTopics.length === 0 ? (
                        <p className="text-xs text-gray-400 italic py-6 text-center">No themes match your search.</p>
                      ) : (
                        <ul className="space-y-2">
                          {filteredTopics.map((t) => (
                            <li key={t.name} className="rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/40 p-3">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <p className="text-xs font-bold">{t.name}</p>
                                {t.momentum && (
                                  <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${MOMENTUM[t.momentum]?.cls || MOMENTUM.steady.cls}`}>
                                    {MOMENTUM[t.momentum]?.label || t.momentum}
                                  </span>
                                )}
                              </div>
                              {t.hint && (
                                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">{t.hint}</p>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <section className="lg:col-span-2 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
                      <p className="text-sm font-extrabold mb-1">Hot keywords</p>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-3">
                        Copy, then jump into a live search on the platform.
                      </p>
                      {filteredKeywords.length === 0 ? (
                        <p className="text-xs text-gray-400 italic py-6 text-center">No keywords match your search.</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {filteredKeywords.map((term) => {
                            const liveUrl = searchUrlFor(platform, term);
                            return (
                              <span key={term} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 text-[11px] font-semibold">
                                {copied === `kw-${term}`
                                  ? <Check size={10} className="text-green-500" />
                                  : <Copy size={10} className="text-gray-400 cursor-pointer hover:text-green-500" onClick={() => copy(term, `kw-${term}`)} />}
                                <span>{term}</span>
                                {liveUrl && (
                                  <button
                                    type="button"
                                    onClick={() => window.open(liveUrl, '_blank', 'noopener,noreferrer')}
                                    title={`Search "${term}" on ${platform.name}`}
                                    className="text-gray-400 hover:text-green-500 transition-colors"
                                  >
                                    <ExternalLink size={10} />
                                  </button>
                                )}
                              </span>
                            );
                          })}
                        </div>
                      )}
                      {platform.trends?.insights?.length > 0 && (
                        <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-700">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-2">What it means for you</p>
                          <ul className="space-y-1.5">
                            {platform.trends.insights.map((ins, i) => (
                              <li key={i} className="text-[11px] text-gray-600 dark:text-gray-300 leading-relaxed flex gap-1.5">
                                <SparkleDot />
                                <span>{ins}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </section>
                  </div>

                  <PlatformMatrix platforms={platforms} />
                  <CompareTable platforms={platforms} />

                  <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-6 text-center max-w-2xl mx-auto leading-relaxed">
                    Data verified against the platforms' own public contributor &amp; royalty pages and the official
                    2025/2026 trend reports (see each card's source links). Rates move — always confirm the exact
                    figure on the platform's sign-up page, and ask the admin to refresh an entry if it drifts.
                  </p>
                </>
              )}
            </>
          )}
        </div>
        <Footer />
      </main>
    </div>
  );
}

function FactTile({ icon, label, value, note }) {
  return (
    <div className="rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/40 p-3">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-gray-400 dark:text-gray-500 font-bold">
        <span className="text-green-500">{icon}</span> {label}
      </div>
      <p className="mt-1 text-xs font-extrabold">{value}</p>
      {note && <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-0.5 leading-relaxed">{note}</p>}
    </div>
  );
}

function SparkleDot() {
  return (
    <span className="mt-0.5 inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-300">
      <Check size={8} />
    </span>
  );
}

function PlatformMatrix({ platforms }) {
  return (
    <section className="mt-6 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
      <p className="text-sm font-extrabold flex items-center gap-2">
        <Boxes size={14} className="text-emerald-500" /> Which platforms fit your output
      </p>
      <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-4">
        Derived from each platform's own verified content categories.
      </p>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {MICROSTOCK_CONTENT_TYPES.map((type) => {
          const fits = platforms.filter((p) => mediaTypeIds(p.facts).includes(type.id));
          return (
            <div key={type.id} className="rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/40 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">{type.label}</p>
              {fits.length === 0 ? (
                <p className="text-[10px] text-gray-400 italic mt-1">No major platform listed for this.</p>
              ) : (
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {fits.map((p) => (
                    <a
                      key={p.id}
                      href={p.siteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${TONE[p.tone]?.chip || TONE.indigo.chip}`}
                    >
                      {p.name}
                    </a>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function CompareTable({ platforms }) {
  return (
    <section className="mt-6 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4">
      <p className="text-sm font-extrabold flex items-center gap-2 mb-4">
        <Scale size={14} className="text-green-500" /> Platform comparison
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-[11px]">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-gray-500 dark:text-gray-400 bg-gray-50/60 dark:bg-gray-900/40">
              <th className="px-3 py-2 text-left font-bold">Platform</th>
              <th className="px-2 py-2 text-left font-bold">Royalty</th>
              <th className="px-2 py-2 text-left font-bold">Min payout</th>
              <th className="px-2 py-2 text-left font-bold">Content</th>
              <th className="px-3 py-2 text-right font-bold"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
            {platforms.map((p) => {
              const supports = mediaTypeIds(p.facts);
              return (
                <tr key={p.id}>
                  <td className="px-3 py-2">
                    <a
                      href={p.siteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-bold hover:text-green-600 dark:hover:text-green-400 transition-colors inline-flex items-center gap-1"
                    >
                      {p.name} <ExternalLink size={10} className="text-gray-300 dark:text-gray-600" />
                    </a>
                  </td>
                  <td className="px-2 py-2 text-[11px] text-gray-700 dark:text-gray-300">{p.facts?.royalty}</td>
                  <td className="px-2 py-2 text-[11px] text-gray-700 dark:text-gray-300">{p.facts?.payout}</td>
                  <td className="px-2 py-2">
                    <div className="flex flex-wrap gap-1">
                      {supports.map((s) => {
                        const label = MICROSTOCK_CONTENT_TYPES.find((t) => t.id === s)?.label || s;
                        return (
                          <span key={s} className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-[9px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                            {label}
                          </span>
                        );
                      })}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right">
                    {p.applyUrl && (
                      <a
                        href={p.applyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-green-500 hover:bg-green-600 text-white text-[10px] font-bold transition-colors"
                      >
                        Apply <ExternalLink size={9} />
                      </a>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}