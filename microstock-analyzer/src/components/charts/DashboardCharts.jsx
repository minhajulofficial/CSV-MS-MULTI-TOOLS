import React from 'react';
import { AreaChart, Area, BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';

const COLORS = ['#6366f1', '#8b5cf6', '#a78bfa', '#c4b5fd', '#3b82f6', '#60a5fa', '#93c5fd', '#22c55e', '#4ade80', '#86efac', '#f59e0b', '#fbbf24', '#fcd34d'];

export function StatsCard({ label, value, change, changeType, icon: Icon, color = 'brand' }) {
  const colorMap = {
    brand: 'from-brand-500 to-purple-600',
    green: 'from-green-500 to-emerald-600',
    blue: 'from-blue-500 to-cyan-600',
    amber: 'from-amber-500 to-orange-600',
    red: 'from-red-500 to-pink-600',
  };
  return (
    <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">{label}</span>
        {Icon && (
          <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${colorMap[color]} flex items-center justify-center`}>
            <Icon className="w-4 h-4 text-white" />
          </div>
        )}
      </div>
      <div className="text-2xl font-extrabold">{value}</div>
      {change !== undefined && (
        <div className={`text-xs font-medium mt-1 ${changeType === 'up' ? 'text-green-600' : changeType === 'down' ? 'text-red-600' : 'text-gray-500'}`}>
          {changeType === 'up' ? '↑' : changeType === 'down' ? '↓' : ''} {change}
        </div>
      )}
    </div>
  );
}

export function DownloadTrendChart({ data }) {
  return (
    <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
      <h3 className="text-sm font-bold mb-4">Download Trend</h3>
      <ResponsiveContainer width="100%" height={250}>
        <AreaChart data={data}>
          <defs>
            <linearGradient id="downloadGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity={0.3} />
              <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
          <XAxis dataKey="date" tick={{ fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} />
          <Tooltip />
          <Area type="monotone" dataKey="downloads" stroke="#6366f1" fill="url(#downloadGrad)" strokeWidth={2} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function RevenueChart({ data }) {
  return (
    <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
      <h3 className="text-sm font-bold mb-4">Revenue Trend</h3>
      <ResponsiveContainer width="100%" height={250}>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
          <XAxis dataKey="month" tick={{ fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} />
          <Tooltip />
          <Bar dataKey="revenue" fill="#22c55e" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryPieChart({ data }) {
  return (
    <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
      <h3 className="text-sm font-bold mb-4">Category Distribution</h3>
      <ResponsiveContainer width="100%" height={250}>
        <PieChart>
          <Pie data={data} cx="50%" cy="50%" outerRadius={90} innerRadius={50} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
            {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
          </Pie>
          <Tooltip />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function NicheHeatmap({ niches }) {
  return (
    <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
      <h3 className="text-sm font-bold mb-4">Niche Heatmap</h3>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
        {niches.map((n) => {
          const heat = n.demand >= 80 ? 'bg-green-500' : n.demand >= 60 ? 'bg-green-400' : n.demand >= 40 ? 'bg-yellow-400' : n.demand >= 20 ? 'bg-orange-400' : 'bg-red-400';
          return (
            <div key={n.name} className="p-2 rounded-lg border border-gray-200 dark:border-gray-700 text-center">
              <div className={`w-full h-2 rounded-full ${heat} mb-2`} />
              <p className="text-[10px] font-bold truncate">{n.name}</p>
              <p className="text-[9px] text-gray-500">{n.demand}% demand</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function KeywordCloud({ keywords }) {
  return (
    <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
      <h3 className="text-sm font-bold mb-4">Trending Keywords</h3>
      <div className="flex flex-wrap gap-2">
        {keywords.map((k) => {
          const size = k.count >= 100 ? 'text-sm px-3 py-1.5' : k.count >= 50 ? 'text-xs px-2.5 py-1' : 'text-[10px] px-2 py-0.5';
          const bg = k.trend === 'up' ? 'bg-green-100 dark:bg-green-900/20 text-green-700 dark:text-green-300' : k.trend === 'down' ? 'bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-300' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300';
          return (
            <span key={k.word} className={`${size} ${bg} rounded-full font-medium`}>
              {k.word} {k.trend === 'up' ? '↑' : k.trend === 'down' ? '↓' : ''}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function TopAssetsTable({ assets }) {
  return (
    <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
      <h3 className="text-sm font-bold mb-4">Top Performing Assets</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 dark:border-gray-800">
              <th className="text-left py-2 text-xs font-bold text-gray-400 uppercase">Asset</th>
              <th className="text-right py-2 text-xs font-bold text-gray-400 uppercase">Downloads</th>
              <th className="text-right py-2 text-xs font-bold text-gray-400 uppercase">Revenue</th>
              <th className="text-right py-2 text-xs font-bold text-gray-400 uppercase">Trend</th>
            </tr>
          </thead>
          <tbody>
            {assets.map((a, i) => (
              <tr key={i} className="border-b border-gray-100 dark:border-gray-800/50 hover:bg-gray-50 dark:hover:bg-gray-800/50">
                <td className="py-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded bg-gray-200 dark:bg-gray-700 flex-shrink-0" />
                    <span className="truncate max-w-[200px] text-xs font-medium">{a.title}</span>
                  </div>
                </td>
                <td className="py-2 text-right text-xs font-bold">{a.downloads.toLocaleString()}</td>
                <td className="py-2 text-right text-xs font-bold text-green-600">${a.revenue.toFixed(2)}</td>
                <td className="py-2 text-right">
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${a.trend === 'up' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {a.trend === 'up' ? '↑' : '↓'} {a.change}%
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CompetitorCard({ competitor }) {
  return (
    <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 hover:shadow-md transition-shadow">
      <div className="flex items-center gap-3 mb-3">
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-brand-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm">
          {competitor.name?.charAt(0)}
        </div>
        <div>
          <h4 className="text-sm font-bold">{competitor.name}</h4>
          <p className="text-[10px] text-gray-500">{competitor.specialty}</p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div>
          <p className="text-lg font-extrabold">{competitor.assets}</p>
          <p className="text-[9px] text-gray-500 uppercase">Assets</p>
        </div>
        <div>
          <p className="text-lg font-extrabold">{competitor.downloads.toLocaleString()}</p>
          <p className="text-[9px] text-gray-500 uppercase">Downloads</p>
        </div>
        <div>
          <p className="text-lg font-extrabold text-green-600">${competitor.revenue.toLocaleString()}</p>
          <p className="text-[9px] text-gray-500 uppercase">Revenue</p>
        </div>
      </div>
    </div>
  );
}

export function MiniLineChart({ data, dataKey, color = '#6366f1', height = 40 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data}>
        <Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={1.5} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function PlatformComparisonChart({ platforms }) {
  return (
    <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
      <h3 className="text-sm font-bold mb-4">Platform Comparison</h3>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={platforms} layout="vertical">
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
          <XAxis type="number" tick={{ fontSize: 11 }} />
          <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={100} />
          <Tooltip />
          <Legend />
          <Bar dataKey="downloads" fill="#6366f1" name="Downloads" />
          <Bar dataKey="revenue" fill="#22c55e" name="Revenue ($)" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
