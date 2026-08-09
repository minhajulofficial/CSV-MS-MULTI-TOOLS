// Horizontal bar chart over aggregate buckets. Works for both daily
// (YYYY-MM-DD) and monthly (YYYY-MM) buckets — the UI picks `maxBars`
// (30 for daily, 12 for monthly).
export default function TrendChart({
  title,
  buckets = [],
  metric = 'neurons',
  maxBars = 30,
}) {
  if (!buckets || !buckets.length) return null;
  const last = buckets.slice(-maxBars);
  const max = Math.max(1, ...last.map(([, b]) => b[metric] || 0));
  return (
    <div className="rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-3">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          {title}
        </h3>
        <span className="text-[10px] text-gray-400 dark:text-gray-500 tabular-nums">
          peak {max.toLocaleString()}
        </span>
      </div>
      <div className="flex items-end gap-1 h-32">
        {last.map(([key, b]) => {
          const h = Math.max(2, Math.round(((b[metric] || 0) / max) * 100));
          return (
            <div
              key={key}
              className="flex-1 group relative"
              title={`${key} — ${(b.neurons || 0).toLocaleString()} neurons, ${(b.count || 0).toLocaleString()} gens, ${b.fail || 0} fail`}
            >
              <div
                className="w-full bg-gradient-to-t from-indigo-500 to-purple-500 rounded-t-sm transition-opacity group-hover:opacity-80"
                style={{ height: `${h}%` }}
              />
              <div className="hidden group-hover:block absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 rounded-md bg-gray-900 text-white text-[10px] whitespace-nowrap shadow-lg z-10">
                <strong>{key}</strong> · {(b.neurons || 0).toLocaleString()} neurons ·{' '}
                {(b.count || 0).toLocaleString()} gens
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between mt-2 text-[10px] text-gray-400 dark:text-gray-500 tabular-nums">
        <span>{last[0]?.[0]}</span>
        <span>{last[last.length - 1]?.[0]}</span>
      </div>
    </div>
  );
}
