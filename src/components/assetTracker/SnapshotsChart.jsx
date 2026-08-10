// Asset Tracker - SVG line chart for download-history snapshots (observed
// data only). No dependencies, no canvas. Renders the series as a polyline
// with gradient fill and last-value dot.
import React, { useMemo } from 'react';

export default function SnapshotsChart({ points = [], height = 140, color = '#10b981' }) {
  const dims = useMemo(() => {
    if (!points || points.length < 2) return null;
    const W = 520;
    const H = height;
    const pad = 8;
    const min = Math.min(...points);
    const max = Math.max(...points);
    const range = max - min || 1;
    const stepX = (W - pad * 2) / (points.length - 1);
    const coords = points.map((v, i) => [
      Math.round(pad + i * stepX),
      Math.round(H - pad - ((v - min) / range) * (H - pad * 2)),
    ]);
    const pathLine = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c[0]},${c[1]}`).join(' ');
    const pathArea = `${pathLine} L${coords[coords.length - 1][0]},${H} L${coords[0][0]},${H} Z`;
    return { W, H, coords, pathLine, pathArea, min, max };
  }, [points, height]);

  if (!dims) {
    return (
      <p className="text-[10px] text-gray-400 italic py-6 text-center">
        Not enough observations for a trend line yet — add snapshots to build history.
      </p>
    );
  }

  const last = dims.coords[dims.coords.length - 1];

  return (
    <svg viewBox={`0 0 ${dims.W} ${dims.H}`} className="w-full" role="img" aria-label="Download history chart">
      <defs>
        <linearGradient id="atfill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((f) => (
        <line
          key={f}
          x1="8"
          x2={dims.W - 8}
          y1={Math.round((dims.H - 8) * f)}
          y2={Math.round((dims.H - 8) * f)}
          stroke="currentColor"
          strokeOpacity="0.06"
          strokeDasharray="3 3"
        />
      ))}
      <path d={dims.pathArea} fill="url(#atfill)" />
      <path d={dims.pathLine} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="3.5" fill={color} />
      <text x={last[0]} y={last[1] - 8} textAnchor="middle" fontSize="10" fontWeight="700" fill={color}>
        {String(dims.max).toLocaleString()}
      </text>
    </svg>
  );
}