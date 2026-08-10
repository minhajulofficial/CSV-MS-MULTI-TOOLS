// Shared UI primitives for the Microstock Intelligence module.
import { Loader2, Info, AlertTriangle, Inbox } from 'lucide-react';
import { SOURCE_TONES, provenanceFor } from '../../services/intelProviders';
import { momentumInfo } from '../../services/intelScoring';

export function IntelCard({ children, className = '', title, subtitle, action }) {
  return (
    <section className={`rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4 ${className}`}>
      {(title || action) && (
        <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
          <div>
            {title && <h3 className="text-sm font-extrabold">{title}</h3>}
            {subtitle && <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function ProvenanceTag({ source, className = '' }) {
  const meta = provenanceFor(source);
  const tone = SOURCE_TONES[meta.tone] || SOURCE_TONES.amber;
  return (
    <span
      title={meta.tooltip}
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[9px] font-bold uppercase tracking-wide cursor-help ${tone} ${className}`}
    >
      <Info size={9} />
      {meta.short}
    </span>
  );
}

export function ScoreMeter({ value, tone = 'green', label, suffix = '' }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  const bar = {
    green: 'bg-green-500',
    emerald: 'bg-emerald-500',
    amber: 'bg-amber-500',
    red: 'bg-rose-500',
    violet: 'bg-violet-500',
    sky: 'bg-sky-500',
    gray: 'bg-gray-400',
  }[tone] || 'bg-green-500';
  return (
    <div>
      <div className="flex items-center justify-between text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1">
        <span>{label}</span>
        <span className="tabular-nums text-gray-800 dark:text-gray-200">{v}{suffix}</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
        <div className={`h-full rounded-full transition-all ${bar}`} style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}

export function BandBadge({ band, tone, hint }) {
  const cls = {
    gray: 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700',
    amber: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/20 dark:text-amber-300 dark:border-amber-900/40',
    green: 'bg-green-50 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-300 dark:border-green-900/40',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-300 dark:border-emerald-900/40',
    violet: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-900/20 dark:text-violet-300 dark:border-violet-900/40',
    red: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/20 dark:text-red-300 dark:border-red-900/40',
  }[tone] || 'bg-gray-100 text-gray-700 border-gray-200';
  return (
    <span title={hint} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-extrabold cursor-help ${cls}`}>
      {band}
    </span>
  );
}

export function MomentumBadge({ m }) {
  const info = momentumInfo(m);
  const cls = {
    emerald: 'text-emerald-600 dark:text-emerald-400',
    gray: 'text-gray-500 dark:text-gray-400',
    red: 'text-rose-600 dark:text-rose-400',
  }[info.tone];
  const arrow = m === 'rising' ? '↑' : m === 'declining' ? '↓' : '→';
  return <span className={`inline-flex items-center gap-0.5 text-[10px] font-extrabold uppercase ${cls}`}>{arrow} {info.label}</span>;
}

export function InfoTip({ text }) {
  return (
    <span title={text} className="inline-flex text-gray-400 cursor-help">
      <Info size={11} />
    </span>
  );
}

export function SkeletonCard({ h = 'h-24' }) {
  return (
    <div className={`rounded-2xl bg-gray-50 dark:bg-gray-900 border border-gray-100 dark:border-gray-800 animate-pulse ${h}`} />
  );
}

export function EmptyState({ icon = <Inbox size={20} />, title = 'Nothing here yet', note }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-4">
      <div className="text-gray-300 dark:text-gray-600 mb-2">{icon}</div>
      <p className="text-sm font-bold text-gray-600 dark:text-gray-300">{title}</p>
      {note && <p className="text-xs text-gray-400 dark:text-gray-500 mt-1 max-w-sm">{note}</p>}
    </div>
  );
}

export function LoadingBlock({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-xs text-gray-400 dark:text-gray-500">
      <Loader2 size={14} className="animate-spin text-green-500" /> {label}
    </div>
  );
}

export function NoteBanner({ tone = 'amber', children }) {
  const cls = {
    amber: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/40 dark:bg-amber-900/20 dark:text-amber-300',
    sky: 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900/40 dark:bg-sky-900/20 dark:text-sky-300',
    gray: 'border-gray-200 bg-gray-50 text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300',
    red: 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/40 dark:bg-red-900/20 dark:text-red-300',
    green: 'border-green-200 bg-green-50 text-green-800 dark:border-green-900/40 dark:bg-green-900/20 dark:text-green-300',
  }[tone] || 'border-gray-200 bg-gray-50 text-gray-600';
  return (
    <div className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px] leading-relaxed ${cls}`}>
      <AlertTriangle size={13} className="shrink-0 mt-0.5" />
      <div>{children}</div>
    </div>
  );
}

// Provenance legend explaining every source label (used in Overview).
export const PROVENANCE_LEGEND = [
  { source: 'verified', text: 'Confirmed against an official, attributable source we can reach and re-check.' },
  { source: 'observed', text: 'Visible from a public/legally-accessed signal (e.g. official trend themes). Not a download count.' },
  { source: 'imported', text: 'From a licensed / admin-uploaded dataset the app is permitted to use.' },
  { source: 'estimated', text: 'Directional model from the curated signal library. NOT real download/search data.' },
  { source: 'ai_insight', text: 'Produced by an AI model reasoning over labelled research data.' },
  { source: 'user_provided', text: 'Created from information you supplied.' },
  { source: 'computed', text: 'Result of this module\'s own scoring engine over the labelled inputs.' },
];

export function SourceLegend() {
  return (
    <div className="flex flex-wrap gap-2">
      {PROVENANCE_LEGEND.map((p) => (
        <ProvenanceTag key={p.source} source={p.source} />
      ))}
    </div>
  );
}