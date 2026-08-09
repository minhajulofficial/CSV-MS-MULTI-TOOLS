import {
  Activity,
  BarChart3,
  CheckCircle2,
  Coins,
  Cpu,
  XCircle,
} from 'lucide-react';

const TONES = {
  indigo: 'from-indigo-400 to-indigo-600',
  green: 'from-green-400 to-emerald-600',
  red: 'from-red-400 to-rose-600',
  purple: 'from-purple-400 to-violet-600',
  amber: 'from-amber-400 to-orange-600',
  blue: 'from-sky-400 to-blue-600',
};

export function kpiItems(totals, successRate) {
  return [
    { label: 'Generations',  value: totals.count.toLocaleString(),  icon: <Activity size={14} />,     tone: 'indigo' },
    { label: 'Success',      value: totals.success.toLocaleString(),icon: <CheckCircle2 size={14} />, tone: 'green' },
    { label: 'Failed',       value: totals.fail.toLocaleString(),   icon: <XCircle size={14} />,      tone: 'red' },
    { label: 'Success rate', value: `${successRate}%`,              icon: <BarChart3 size={14} />,    tone: 'purple' },
    { label: 'Credits spent',value: totals.credits.toLocaleString(),icon: <Coins size={14} />,        tone: 'amber' },
    { label: 'AI neurons',   value: totals.neurons.toLocaleString(),icon: <Cpu size={14} />,          tone: 'blue' },
  ];
}

export default function KpiGrid({ totals, successRate }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
      {kpiItems(totals, successRate).map((it) => (
        <Kpi key={it.label} {...it} />
      ))}
    </div>
  );
}

function Kpi({ label, value, icon, tone }) {
  return (
    <div className="rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-3">
      <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-gray-500 dark:text-gray-400 font-bold">
        <span className={`w-5 h-5 rounded-md text-white bg-gradient-to-br ${TONES[tone]} flex items-center justify-center`}>
          {icon}
        </span>
        {label}
      </div>
      <div className="mt-1 text-lg font-extrabold tabular-nums text-gray-900 dark:text-white">
        {value}
      </div>
    </div>
  );
}
