import { Download } from 'lucide-react';
import { usageRowsToCsv, downloadCsv } from '../../services/usageService';

// CSV export button for the reports UIs. Exports whatever rows are
// currently loaded in the page (already respecting the active time
// window / search filter / user scope).
export default function ExportCsvButton({ rows = [], filename = 'usage-log.csv', label }) {
  const count = rows.length;
  const disabled = count === 0;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => downloadCsv(filename, usageRowsToCsv(rows))}
      title={disabled ? 'No rows to export' : `Export ${count} rows to CSV`}
      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
    >
      <Download size={11} />
      {label || (count > 0 ? `Export CSV (${count})` : 'Export CSV')}
    </button>
  );
}
