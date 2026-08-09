import { CheckCircle2, XCircle } from 'lucide-react';

// Flat, latest-first list of individual runs. `showEmail` adds the
// user column (used in the admin tab); the Reason column shows the
// error message for failed runs.
export default function RecentActivityTable({
  rows = [],
  limit = 20,
  showEmail = false,
  title = 'Recent activity',
}) {
  const recent = rows.slice(0, limit);
  function fmtTime(row) {
    const ts = row?.createdAt;
    if (!ts) return row?.day || '';
    const d = typeof ts?.toDate === 'function' ? ts.toDate() : new Date(ts);
    if (Number.isNaN(d.getTime())) return row?.day || '';
    return d.toLocaleString();
  }
  return (
    <div className="rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 overflow-hidden">
      <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-700">
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          {title}
        </h3>
      </div>
      {recent.length === 0 ? (
        <p className="text-[11px] text-gray-400 dark:text-gray-500 italic p-3">No recent runs.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[11px]">
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-gray-500 dark:text-gray-400 bg-gray-50/60 dark:bg-gray-900/40">
                <th className="px-3 py-1.5 text-left font-bold">When</th>
                <th className="px-2 py-1.5 text-left font-bold">Tool</th>
                <th className="px-2 py-1.5 text-left font-bold">Model</th>
                {showEmail && <th className="px-2 py-1.5 text-left font-bold">User</th>}
                <th className="px-2 py-1.5 text-right font-bold">Credits</th>
                <th className="px-2 py-1.5 text-right font-bold">Neurons</th>
                <th className="px-2 py-1.5 text-center font-bold">Status</th>
                <th className="px-3 py-1.5 text-left font-bold">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {recent.map((row) => (
                <tr key={row.id} className="align-top">
                  <td className="px-3 py-1.5 tabular-nums text-gray-700 dark:text-gray-300 whitespace-nowrap">
                    {fmtTime(row)}
                  </td>
                  <td className="px-2 py-1.5 font-mono text-gray-700 dark:text-gray-300">{row.tool || '—'}</td>
                  <td className="px-2 py-1.5 font-mono text-gray-700 dark:text-gray-300 truncate max-w-[130px]" title={row.model || ''}>
                    {row.model || '—'}
                  </td>
                  {showEmail && (
                    <td className="px-2 py-1.5 text-gray-600 dark:text-gray-400 truncate max-w-[160px]" title={row.email || ''}>
                      {row.email || '—'}
                    </td>
                  )}
                  <td className="px-2 py-1.5 text-right tabular-nums text-gray-700 dark:text-gray-300">{(Number(row.credits) || 0).toLocaleString()}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums font-bold text-gray-900 dark:text-white">{(Number(row.neurons) || 0).toLocaleString()}</td>
                  <td className="px-2 py-1.5 text-center">
                    {row.status === 'fail' ? (
                      <XCircle size={11} className="inline text-red-500" />
                    ) : (
                      <CheckCircle2 size={11} className="inline text-emerald-500" />
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-red-500 max-w-[220px]">
                    {row.status === 'fail' && row.errorReason ? (
                      <span className="block truncate" title={row.errorReason}>
                        {row.errorReason}
                      </span>
                    ) : (
                      <span className="text-gray-400 dark:text-gray-500">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
