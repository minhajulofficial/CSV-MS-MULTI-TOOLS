// Shared filter options + controls for the Adobe Analytics tool family.

export const SORT_OPTIONS = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'newest', label: 'Newest' },
  { value: 'featured', label: 'Featured' },
  { value: 'downloads', label: 'Most Downloads' },
];

export const TYPE_OPTIONS = [
  { value: 'all', label: 'All Asset Types' },
  { value: 'photo', label: 'Photos' },
  { value: 'illustration', label: 'Illustrations' },
  { value: 'vector', label: 'Vectors' },
  { value: 'video', label: 'Videos' },
  { value: '3d', label: '3D' },
  { value: 'template', label: 'Templates' },
];

export const AI_OPTIONS = [
  { value: 'all', label: 'All Content (Include AI)' },
  { value: 'exclude', label: 'Exclude AI' },
  { value: 'only', label: 'Only AI' },
];

const selectCls = 'rounded-xl bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-green-500/40';
const labelCls = 'text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500';

export function FilterSelects({ type, ai, onType, onAi }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px]">
      <label className={labelCls}>Type</label>
      <select value={type} onChange={(e) => onType(e.target.value)} className={selectCls}>
        {TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <label className={labelCls}>Generative AI</label>
      <select value={ai} onChange={(e) => onAi(e.target.value)} className={selectCls}>
        {AI_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}