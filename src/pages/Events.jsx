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
 Download,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import AdSlot from '../components/AdSlot';
import { EVENTS_2026 } from '../data/occasionEvents';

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

 // Download the shown month's events as calendar reminders (.ics) set
 // `leadDays` before each event, so the upload deadline pops up in
 // Google Calendar / Outlook / Apple Calendar.
 const [leadDays, setLeadDays] = useState(60);
 function downloadIcs() {
  const pad = (n) => String(n).padStart(2, '0');
  const fmt = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const esc = (t) => String(t).replace(/[\\;,]/g, (c) => `\\${c}`);
  const items = monthEvents.map((e, i) => {
   const date = new Date(year, e.month, e.day);
   const due = new Date(date.getTime() - leadDays * 86400000);
   return ['BEGIN:VEVENT', `UID:csvtree-${year}-${e.month}-${e.day}-${i}@csvtree`, `DTSTAMP:${fmt(new Date())}T000000Z`,
    `DTSTART;VALUE=DATE:${fmt(due)}`, `SUMMARY:${esc(`Upload deadline: ${e.name}`)}`,
    `DESCRIPTION:${esc(`${e.name} is on ${date.toDateString()}. Upload related content now so it ranks before the peak.`)}`, 'END:VEVENT'].join('\r\n');
  });
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CSV Tree//Events//EN', ...items, 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = `upload-deadlines-${MONTH_NAMES[month].toLowerCase()}-${year}.ics`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
 }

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
    <SiteMeta
      title="Microstock Event Calendar 2026 — What to Shoot & Upload"
      description="2026 microstock event calendar for contributors. Seasonal trends, holidays and upload windows — plan your portfolio 2–4 months ahead so content ranks before the peak."
      keywords={['microstock event calendar', 'stock photo trends 2026', 'what to shoot shutterstock', 'seasonal stock photography', 'holiday stock photos upload']}
    />
    <Topbar />

    <main className="flex-1 pt-[56px]">
      <AdSlot slotId="site-top" />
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

     <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs">
      <label className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
       Remind me
       <select value={leadDays} onChange={(e) => setLeadDays(Number(e.target.value))} className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1">
        {[30, 45, 60, 75, 90, 120].map((d) => <option key={d} value={d}>{d} days</option>)}
       </select>
       before each event
      </label>
      <button onClick={downloadIcs} disabled={!monthEvents.length} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gray-900 dark:bg-white text-white dark:text-gray-900 font-semibold disabled:opacity-40">
       <Download size={12} /> Add {MONTH_NAMES_FULL[month]} deadlines to my calendar (.ics)
      </button>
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
