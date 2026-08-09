const TONES = {
  info: 'bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-900/20 dark:border-blue-900/40 dark:text-blue-300',
  warn: 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-900/20 dark:border-amber-900/40 dark:text-amber-300',
  error: 'bg-red-50 border-red-200 text-red-700 dark:bg-red-900/20 dark:border-red-900/40 dark:text-red-300',
};

export default function ReportBanner({ tone = 'info', icon, children }) {
  return (
    <div
      className={`rounded-lg border px-3 py-2 text-[11px] flex items-start gap-1.5 ${
        TONES[tone] || TONES.info
      }`}
    >
      <span className="shrink-0 mt-0.5">{icon}</span>
      <span>{children}</span>
    </div>
  );
}
