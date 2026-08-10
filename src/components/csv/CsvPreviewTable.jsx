// CSV Preview Table — renders the imported rows before/after save.
//
// Props:
//   rows       array of flat objects
//   max        max rows to render (default 50)
//   limitCols  max columns to render (default 10)

import React from 'react';

function cellClass(v) {
  const s = String(v ?? '');
  if (s === true || s === 'true') return 'text-emerald-600 dark:text-emerald-400 font-semibold';
  if (s === false || s === 'false') return 'text-red-500 font-semibold';
  return 'text-gray-600 dark:text-gray-300';
}

export default function CsvPreviewTable({ rows = [], max = 50, limitCols = 10 }) {
  if (!rows.length) {
    return (
      <div className="rounded-lg border border-dashed border-gray-200 dark:border-gray-700 p-6 text-center text-[11px] text-gray-400 dark:text-gray-500">
        Nothing to preview yet — load a source first, then hit Import.
      </div>
    );
  }

  const headers = Array.from(new Set(rows.flatMap((r) => Object.keys(r)))).slice(0, limitCols);
  const shown = rows.slice(0, max);
  const hidden = rows.length - shown.length;

  return (
    <div>
      <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
        <table className="w-full text-[10px]">
          <thead>
            <tr className="bg-gray-50 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-700">
              {headers.map((h) => (
                <th
                  key={h}
                  className="px-2.5 py-1.5 text-left font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wide whitespace-nowrap"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr
                key={i}
                className="border-b border-gray-100 dark:border-gray-800 last:border-0 hover:bg-gray-50 dark:hover:bg-gray-800/40"
              >
                {headers.map((h) => (
                  <td key={h} className="px-2.5 py-1.5 whitespace-nowrap max-w-[260px] overflow-hidden text-ellipsis">
                    <span className={cellClass(r[h])}>{String(r[h] ?? '')}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hidden > 0 && (
        <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1.5">
          +{hidden} more row{hidden === 1 ? '' : 's'} loaded (showing first {shown.length}).
        </p>
      )}
    </div>
  );
}