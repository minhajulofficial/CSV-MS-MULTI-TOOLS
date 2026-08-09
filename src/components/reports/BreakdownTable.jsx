// Aggregate breakdown table — used for By tool / By model / By provider
// / By user. `rows` is an array of `[key, bucket]` pairs as produced by
// usageService.aggregateUsage (sorted by neurons desc).
export default function BreakdownTable({
  title,
  colKey,
  rows = [],
  totalNeurons = 0,
  maxRows = 12,
  footer,
}) {
  return (
    <div className="rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 overflow-hidden">
      <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-700">
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          {title}
        </h3>
      </div>
      {rows.length === 0 ? (
        <p className="text-[11px] text-gray-400 dark:text-gray-500 italic p-3">No data.</p>
      ) : (
        <table className="w-full text-[11px]">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-gray-500 dark:text-gray-400 bg-gray-50/60 dark:bg-gray-900/40">
              <th className="px-3 py-1.5 text-left font-bold">{colKey}</th>
              <th className="px-2 py-1.5 text-right font-bold">Gens</th>
              <th className="px-2 py-1.5 text-right font-bold">Fail</th>
              <th className="px-2 py-1.5 text-right font-bold">Credits</th>
              <th className="px-2 py-1.5 text-right font-bold">Neurons</th>
              <th className="px-3 py-1.5 text-right font-bold">Share</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
            {rows.slice(0, maxRows).map(([key, b]) => {
              const share = totalNeurons > 0 ? Math.round((b.neurons / totalNeurons) * 100) : 0;
              return (
                <tr key={key}>
                  <td className="px-3 py-1.5 font-mono text-gray-700 dark:text-gray-300 truncate max-w-[160px]" title={key}>
                    {key}
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-gray-700 dark:text-gray-300">{b.count.toLocaleString()}</td>
                  <td className={`px-2 py-1.5 text-right tabular-nums ${b.fail > 0 ? 'text-red-500' : 'text-gray-400'}`}>{b.fail}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-gray-700 dark:text-gray-300">{b.credits.toLocaleString()}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums font-bold text-gray-900 dark:text-white">{b.neurons.toLocaleString()}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums text-gray-500 dark:text-gray-400">{share}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {footer}
    </div>
  );
}
