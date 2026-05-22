import React, { useState, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Flame,
  TrendingUp,
  AlertTriangle,
  Ban,
  Upload,
  Sparkles,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import AdSlot from '../components/AdSlot';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_NAMES_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEK_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

// Microstock contributors plan their portfolios 2–4 months ahead so content
// can rank on the platform before the event peak. These are the recommended
// upload windows per event-month (when to start designing & uploading).
const UPLOAD_WINDOWS = [
  'Sep 01 – Oct 15', // Jan
  'Oct 15 – Nov 15', // Feb
  'Nov 16 – Dec 20', // Mar
  'Dec 21 – Jan 20', // Apr
  'Jan 21 – Feb 20', // May
  'Feb 21 – Mar 20', // Jun
  'Mar 21 – Apr 20', // Jul
  'Apr 21 – May 20', // Aug
  'May 21 – Jun 20', // Sep
  'Jun 21 – Jul 20', // Oct
  'Jul 21 – Aug 20', // Nov
  'Aug 21 – Sep 20', // Dec
];

// ISO 3166-1 alpha-2 country codes used in event entries. `WW` = worldwide.
const COUNTRY_FLAG = {
  US: '🇺🇸',
  GB: '🇬🇧', // United Kingdom
  CA: '🇨🇦',
  IN: '🇮🇳',
  CN: '🇨🇳',
  FR: '🇫🇷',
  JP: '🇯🇵',
  WW: '🌍',
};
const COUNTRY_LABEL = {
  US: 'USA',
  GB: 'UK',
  CA: 'Canada',
  IN: 'India',
  CN: 'China',
  FR: 'France',
  JP: 'Japan',
  WW: 'Worldwide',
};

// Halal-friendliness flags from the Muslim guideline included with the
// microstock event calendar. Values: undefined / 'safe' (default — no badge),
// 'caution' (commercial / abstract design only), 'avoid' (religious or
// otherwise off-limits per Islamic guidelines).
const HALAL_LABEL = {
  caution: 'Caution',
  avoid: 'Avoid',
};

// Curated 2026 event calendar for microstock contributors. Each entry can
// carry: country (or array), demand (0–100), halal flag, and an optional
// uploadWindow override (defaults to the month-level window above).
//
// Floating dates are pre-computed for 2026 (e.g. Mother's Day = 2nd Sun of
// May → May 10; Thanksgiving Canada = 2nd Mon of Oct → Oct 12; etc.).
const EVENTS_2026 = [
  // ────────────────────────── January ──────────────────────────
  { month: 0, day: 1,  name: "New Year's Day", country: 'WW', demand: 100 },
  { month: 0, day: 4,  name: 'World Braille Day', country: 'WW', demand: 40 },
  { month: 0, day: 14, name: 'Makar Sankranti / Pongal', country: 'IN' },
  { month: 0, day: 19, name: 'Martin Luther King Jr. Day', country: 'US', demand: 70 },
  { month: 0, day: 24, name: 'International Education Day', country: 'WW', demand: 90 },
  { month: 0, day: 26, name: 'India Republic Day', country: 'IN', demand: 100 },

  // ────────────────────────── February ─────────────────────────
  { month: 1, day: 1,  name: 'National Freedom Day', country: 'US', demand: 100 },
  { month: 1, day: 2,  name: 'World Wetlands Day' },
  { month: 1, day: 14, name: "Valentine's Day", country: 'WW', demand: 100, halal: 'caution' },
  { month: 1, day: 16, name: 'Family Day', country: 'CA', demand: 60, halal: 'caution' },
  { month: 1, day: 16, name: "Presidents' Day", country: 'US', demand: 60 },
  { month: 1, day: 17, name: 'Chinese New Year', country: 'CN', demand: 70, halal: 'avoid' },
  { month: 1, day: 17, name: 'Mardi Gras / Pancake Day' },
  { month: 1, day: 20, name: 'World Day of Social Justice', country: 'WW', demand: 60 },
  { month: 1, day: 21, name: 'International Mother Language Day' },

  // ──────────────────────────── March ──────────────────────────
  { month: 2, day: 1,  name: "St David's Day", country: 'GB', demand: 50 },
  { month: 2, day: 4,  name: 'Holi', country: 'IN', demand: 100, halal: 'avoid' },
  { month: 2, day: 8,  name: "International Women's Day", country: 'WW', demand: 100 },
  { month: 2, day: 15, name: "Mother's Day (UK / Mothering Sunday)", country: 'GB', demand: 100 },
  { month: 2, day: 17, name: "St. Patrick's Day", country: ['US', 'GB', 'CA'], demand: 60 },
  { month: 2, day: 20, name: 'Spring Equinox / Nowruz' },
  { month: 2, day: 20, name: 'Eid al-Fitr (2026, approx.)' },
  { month: 2, day: 22, name: 'World Water Day', country: 'WW', demand: 70 },

  // ──────────────────────────── April ──────────────────────────
  { month: 3, day: 1,  name: "April Fool's Day", country: 'WW', demand: 40 },
  { month: 3, day: 5,  name: 'Easter Sunday', country: ['US', 'GB', 'CA'], demand: 100, halal: 'avoid' },
  { month: 3, day: 7,  name: 'World Health Day', country: 'WW', demand: 80 },
  { month: 3, day: 22, name: 'Earth Day', country: 'WW', demand: 80 },
  { month: 3, day: 23, name: 'World Book Day', country: 'GB', demand: 40 },

  // ───────────────────────────── May ───────────────────────────
  { month: 4, day: 1,  name: 'May Day / Labor Day', country: ['IN', 'CN'], demand: 100 },
  { month: 4, day: 3,  name: 'National Space Day' },
  { month: 4, day: 4,  name: 'Greenery Day', country: 'JP' },
  { month: 4, day: 7,  name: 'National Teacher Appreciation Day' },
  { month: 4, day: 10, name: "Mother's Day", country: ['US', 'CA'], demand: 100 },
  { month: 4, day: 12, name: 'International Nurses Day' },
  { month: 4, day: 15, name: 'International Day of Families' },
  { month: 4, day: 17, name: 'World Telecommunication Day' },
  { month: 4, day: 22, name: 'International Day for Biological Diversity' },
  { month: 4, day: 25, name: 'Memorial Day', country: 'US', demand: 100 },
  { month: 4, day: 27, name: 'Eid al-Adha (2026, approx.)' },
  { month: 4, day: 31, name: 'World No-Tobacco Day' },

  // ───────────────────────────── June ──────────────────────────
  { month: 5, day: 5,  name: 'World Environment Day', country: 'WW', demand: 60 },
  { month: 5, day: 8,  name: 'World Oceans Day' },
  { month: 5, day: 14, name: 'Flag Day', country: 'US', demand: 100 },
  { month: 5, day: 21, name: "Father's Day", country: ['US', 'GB', 'CA'], demand: 100 },
  { month: 5, day: 21, name: 'International Yoga Day', country: 'IN', demand: 60 },
  { month: 5, day: 30, name: 'Social Media Day' },

  // ───────────────────────────── July ──────────────────────────
  { month: 6, day: 1,  name: 'Canada Day', country: 'CA', demand: 90 },
  { month: 6, day: 4,  name: 'US Independence Day', country: 'US', demand: 100 },
  { month: 6, day: 14, name: 'Bastille Day', country: 'FR' },
  { month: 6, day: 30, name: 'International Friendship Day', country: 'WW', demand: 80, halal: 'caution' },

  // ──────────────────────────── August ─────────────────────────
  { month: 7, day: 8,  name: 'International Cat Day' },
  { month: 7, day: 12, name: 'International Youth Day' },
  { month: 7, day: 15, name: 'India Independence Day', country: 'IN', demand: 100 },
  { month: 7, day: 19, name: 'World Photography Day', country: 'WW', demand: 60 },
  { month: 7, day: 26, name: 'International Dog Day' },

  // ─────────────────────────── September ───────────────────────
  { month: 8, day: 5,  name: 'International Day of Charity' },
  { month: 8, day: 7,  name: 'Labor Day', country: ['US', 'CA'], demand: 100 },
  { month: 8, day: 10, name: "Teachers' Day", country: 'CN', demand: 80 },
  { month: 8, day: 21, name: 'International Day of Peace', country: 'WW', demand: 60 },
  { month: 8, day: 25, name: 'Mid-Autumn Festival', country: 'CN', demand: 40, halal: 'avoid' },
  { month: 8, day: 27, name: 'World Tourism Day' },

  // ──────────────────────────── October ────────────────────────
  { month: 9, day: 1,  name: 'Breast Cancer Awareness Month (begins)', country: 'WW', demand: 90 },
  { month: 9, day: 1,  name: 'National Day', country: 'CN', demand: 90 },
  { month: 9, day: 1,  name: 'International Day of Older Persons' },
  { month: 9, day: 5,  name: "World Teacher's Day" },
  { month: 9, day: 10, name: 'World Mental Health Day', country: 'WW', demand: 100 },
  { month: 9, day: 11, name: 'International Day of the Girl Child' },
  { month: 9, day: 12, name: 'Thanksgiving', country: 'CA', demand: 100 },
  { month: 9, day: 16, name: 'World Food Day' },
  { month: 9, day: 31, name: 'Halloween', country: 'US', demand: 100, halal: 'avoid' },

  // ─────────────────────────── November ────────────────────────
  { month: 10, day: 1,  name: 'World Vegan Day' },
  { month: 10, day: 8,  name: 'Diwali', country: ['IN', 'GB'], demand: 100, halal: 'avoid' },
  { month: 10, day: 11, name: 'Veterans Day', country: 'US', demand: 100 },
  { month: 10, day: 11, name: 'Remembrance Day', country: ['GB', 'CA'], demand: 70 },
  { month: 10, day: 14, name: "Children's Day" },
  { month: 10, day: 26, name: 'Thanksgiving', country: 'US', demand: 100 },
  { month: 10, day: 27, name: 'Black Friday', country: ['US', 'GB', 'CA'], demand: 100, halal: 'caution' },
  { month: 10, day: 30, name: 'Cyber Monday', country: 'WW', demand: 70, halal: 'caution' },

  // ─────────────────────────── December ────────────────────────
  { month: 11, day: 1,  name: 'World AIDS Day', country: 'WW', demand: 100 },
  { month: 11, day: 10, name: 'Human Rights Day' },
  { month: 11, day: 21, name: 'First Day of Winter', country: ['US', 'CA'], demand: 100 },
  { month: 11, day: 24, name: 'Christmas Eve' },
  { month: 11, day: 25, name: 'Christmas Day', country: 'WW', demand: 100, halal: 'avoid' },
  { month: 11, day: 26, name: 'Kwanzaa Begins / Boxing Day' },
  { month: 11, day: 31, name: "New Year's Eve" },
];

function buildCalendarGrid(year, month) {
  // Returns 6x7 grid of { day, currentMonth: bool } cells, Sun-first.
  const firstOfMonth = new Date(year, month, 1);
  const startWeekday = firstOfMonth.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrev = new Date(year, month, 0).getDate();

  const cells = [];
  for (let i = startWeekday - 1; i >= 0; i--) {
    cells.push({ day: daysInPrev - i, currentMonth: false, dim: true });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, currentMonth: true });
  }
  while (cells.length < 42) {
    cells.push({ day: cells.length - daysInMonth - startWeekday + 1, currentMonth: false, dim: true });
  }
  return cells;
}

function asArray(v) {
  if (v == null) return [];
  return Array.isArray(v) ? v : [v];
}

function demandLevel(demand) {
  if (demand == null) return null;
  if (demand >= 100) return 'hot';
  if (demand >= 70) return 'high';
  if (demand >= 40) return 'mid';
  return 'low';
}

function CountryBadges({ country }) {
  const codes = asArray(country);
  if (codes.length === 0) return null;
  return (
    <span className="inline-flex items-center gap-0.5 text-[11px]" title={codes.map((c) => COUNTRY_LABEL[c] || c).join(' · ')}>
      {codes.map((c) => (
        <span key={c} aria-label={COUNTRY_LABEL[c] || c}>
          {COUNTRY_FLAG[c] || c}
        </span>
      ))}
    </span>
  );
}

function DemandBadge({ demand }) {
  if (demand == null) return null;
  const level = demandLevel(demand);
  const styles = {
    hot: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30',
    high: 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/30',
    mid: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30',
    low: 'bg-gray-500/10 text-gray-500 dark:text-gray-400 border-gray-400/30',
  };
  const Icon = level === 'hot' ? Flame : TrendingUp;
  return (
    <span
      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full border text-[10px] font-bold ${styles[level]}`}
      title={`Microstock demand: ${demand}%`}
    >
      <Icon size={9} />
      {demand}%
    </span>
  );
}

function HalalBadge({ halal }) {
  if (!halal || halal === 'safe') return null;
  if (halal === 'avoid') {
    return (
      <span
        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full border border-red-500/30 bg-red-500/5 text-red-600 dark:text-red-400 text-[10px] font-bold"
        title="Religious / off-limits per the Muslim guideline included with this calendar"
      >
        <Ban size={9} /> {HALAL_LABEL.avoid}
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full border border-amber-500/30 bg-amber-500/5 text-amber-600 dark:text-amber-400 text-[10px] font-bold"
      title="Use only commercial / abstract designs, avoid religious or off-limits content"
    >
      <AlertTriangle size={9} /> {HALAL_LABEL.caution}
    </span>
  );
}

export default function Events() {
  const today = new Date();
  const [year] = useState(today.getFullYear() >= 2026 ? today.getFullYear() : 2026);
  const [month, setMonth] = useState(today.getMonth());
  const [halalOnly, setHalalOnly] = useState(false);

  const cells = useMemo(() => buildCalendarGrid(year, month), [year, month]);
  const monthEvents = useMemo(
    () =>
      EVENTS_2026.filter((e) => e.month === month)
        .filter((e) => (halalOnly ? e.halal !== 'avoid' && e.halal !== 'caution' : true))
        .sort((a, b) => a.day - b.day || (b.demand || 0) - (a.demand || 0)),
    [month, halalOnly]
  );
  // Build a map of day -> highest demand level for that day so we can colour
  // calendar cells by intensity instead of a single neutral green.
  const dayLevels = useMemo(() => {
    const map = new Map();
    for (const e of monthEvents) {
      const lvl = demandLevel(e.demand);
      if (!lvl) {
        if (!map.has(e.day)) map.set(e.day, 'plain');
        continue;
      }
      const order = ['plain', 'low', 'mid', 'high', 'hot'];
      const cur = map.get(e.day);
      if (!cur || order.indexOf(lvl) > order.indexOf(cur)) map.set(e.day, lvl);
    }
    return map;
  }, [monthEvents]);

  function nextMonth() { setMonth((m) => (m + 1) % 12); }
  function prevMonth() { setMonth((m) => (m + 11) % 12); }

  const cellStyle = {
    hot: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300',
    high: 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300',
    mid: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300',
    low: 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200',
    plain: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300',
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta title="Microstock Event Calendar" />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="max-w-5xl mx-auto px-4 py-10">
          <div className="text-center mb-8">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300">
              <CalendarIcon size={12} /> Plan your portfolio
            </span>
            <h1 className="text-3xl md:text-4xl font-bold mt-3">Microstock Event Calendar {year}</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 max-w-2xl mx-auto mt-2">
              Demand-ranked events across USA, UK, Canada, India and China — with the recommended
              upload window for each month so your designs rank before the peak.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Calendar */}
            <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-5">
              <div className="flex items-center justify-between mb-4">
                <button onClick={prevMonth} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors" aria-label="Previous month">
                  <ChevronLeft size={16} />
                </button>
                <p className="text-base font-bold">{MONTH_NAMES_FULL[month]} {year}</p>
                <button onClick={nextMonth} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors" aria-label="Next month">
                  <ChevronRight size={16} />
                </button>
              </div>

              <div className="mb-3 flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/40">
                <Upload size={12} className="text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300 leading-snug">
                  <span className="font-bold">Upload window:</span> {UPLOAD_WINDOWS[month]}
                  <span className="block text-[10px] text-emerald-600/70 dark:text-emerald-400/70 mt-0.5">
                    Start designing &amp; uploading inside this window so content has time to rank for the {MONTH_NAMES_FULL[month]} peak.
                  </span>
                </p>
              </div>

              <div className="grid grid-cols-7 gap-1 mb-1.5">
                {WEEK_DAYS.map((d) => (
                  <div key={d} className="text-[10px] font-bold text-gray-400 uppercase tracking-wider text-center py-1">{d}</div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {cells.map((cell, i) => {
                  const lvl = cell.currentMonth ? dayLevels.get(cell.day) : null;
                  const klass = cell.dim
                    ? 'text-gray-300 dark:text-gray-700'
                    : lvl
                      ? cellStyle[lvl]
                      : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800';
                  return (
                    <div
                      key={i}
                      className={`aspect-square rounded-lg flex items-center justify-center text-xs font-semibold transition-colors ${klass}`}
                    >
                      {cell.day}
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-[10px] text-gray-500 dark:text-gray-400">
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-red-200 dark:bg-red-900/50" /> 100%</span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-orange-200 dark:bg-orange-900/50" /> 70–90%</span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-amber-200 dark:bg-amber-900/50" /> 40–60%</span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-green-200 dark:bg-green-900/50" /> Other</span>
              </div>
            </div>

            {/* Event list */}
            <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-base font-bold">{MONTH_NAMES_FULL[month]} Events</p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {monthEvents.length} event{monthEvents.length === 1 ? '' : 's'} this month
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-gray-600 dark:text-gray-300" title="Hide events flagged as religious / off-limits per the Muslim guideline">
                  <input
                    type="checkbox"
                    checked={halalOnly}
                    onChange={(e) => setHalalOnly(e.target.checked)}
                    className="accent-green-500 w-3.5 h-3.5"
                  />
                  <Sparkles size={11} className="text-green-500" /> Halal-friendly
                </label>
              </div>
              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                {monthEvents.length === 0 && (
                  <p className="text-xs text-gray-400 py-6 text-center">No events listed for this month.</p>
                )}
                {monthEvents.map((e, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-3 px-3 py-2.5 rounded-xl border border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                  >
                    <div className="flex-shrink-0 w-12 text-center">
                      <p className="text-base font-bold leading-none">{e.day}</p>
                      <p className="text-[9px] uppercase tracking-wider text-gray-400 mt-0.5">{MONTH_NAMES[e.month]}</p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-gray-700 dark:text-gray-200 leading-tight">{e.name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <CountryBadges country={e.country} />
                        <DemandBadge demand={e.demand} />
                        <HalalBadge halal={e.halal} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-1.5 p-1.5 rounded-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 max-w-fit mx-auto">
            {MONTH_NAMES.map((m, i) => (
              <button
                key={m}
                onClick={() => setMonth(i)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider transition-all ${
                  month === i ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900 shadow' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <details className="mt-8 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 px-5 py-4 text-sm text-gray-600 dark:text-gray-300">
            <summary className="cursor-pointer font-bold text-gray-900 dark:text-white">How to use this calendar</summary>
            <div className="mt-3 space-y-2 leading-relaxed text-[13px]">
              <p>
                <span className="font-semibold">Upload window</span> – the recommended window above
                each month is when to start <em>uploading</em>, not when to ship the design. Stock
                platforms reward content that has been live for a few weeks before the peak.
              </p>
              <p>
                <span className="font-semibold">Demand %</span> – relative microstock demand for that
                event. <span className="text-red-500 font-semibold">100%</span> events deserve
                multiple variations; 40–60% events are one-and-done.
              </p>
              <p>
                <span className="font-semibold">Country flags</span> – primary buyer markets for that
                event. Use them to pick props, signage and seasonal cues that feel right for the
                target audience.
              </p>
              <p>
                <span className="font-semibold">Halal-friendly toggle</span> – hides events flagged
                as religious or off-limits under the Muslim guideline (Christmas, Easter, Diwali,
                Halloween, Chinese New Year and the like). Caution-flagged events (Valentine's,
                Black Friday, Cyber Monday, Family Day, Friendship Day) stay visible — design them
                as commercial / abstract pieces only.
              </p>
            </div>
          </details>

          <AdSlot slotId="events-bottom" />
        </div>
        <Footer />
      </main>
    </div>
  );
}
