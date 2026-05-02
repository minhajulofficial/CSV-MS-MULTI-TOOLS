import React, { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from 'lucide-react';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import AdSlot from '../components/AdSlot';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_NAMES_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEK_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

// Curated international + content-creator-friendly events for 2026.
// Stock contributors plan their portfolio around these calendar moments.
const EVENTS_2026 = [
  // January
  { month: 0, day: 1,  name: 'New Year\'s Day' },
  { month: 0, day: 14, name: 'Makar Sankranti / Pongal' },
  { month: 0, day: 26, name: 'India Republic Day' },
  // February
  { month: 1, day: 2,  name: 'World Wetlands Day' },
  { month: 1, day: 14, name: 'Valentine\'s Day' },
  { month: 1, day: 17, name: 'Mardi Gras / Pancake Day' },
  { month: 1, day: 21, name: 'International Mother Language Day' },
  // March
  { month: 2, day: 8,  name: 'International Women\'s Day' },
  { month: 2, day: 17, name: 'St. Patrick\'s Day' },
  { month: 2, day: 20, name: 'Spring Equinox / Nowruz' },
  { month: 2, day: 20, name: 'Eid al-Fitr (2026, approx.)' },
  { month: 2, day: 22, name: 'World Water Day' },
  // April
  { month: 3, day: 1,  name: 'April Fool\'s Day' },
  { month: 3, day: 7,  name: 'World Health Day' },
  { month: 3, day: 22, name: 'Earth Day' },
  // May
  { month: 4, day: 1,  name: 'International Workers\' Day / Labour Day' },
  { month: 4, day: 3,  name: 'National Space Day' },
  { month: 4, day: 4,  name: 'Greenery Day (Japan)' },
  { month: 4, day: 7,  name: 'National Teacher Appreciation Day' },
  { month: 4, day: 10, name: 'Mother\'s Day (USA, 2026)' },
  { month: 4, day: 12, name: 'International Nurses Day' },
  { month: 4, day: 15, name: 'International Day of Families' },
  { month: 4, day: 17, name: 'World Telecommunication Day' },
  { month: 4, day: 22, name: 'International Day for Biological Diversity' },
  { month: 4, day: 25, name: 'Memorial Day (USA, 2026)' },
  { month: 4, day: 27, name: 'Eid al-Adha (2026, approx.)' },
  { month: 4, day: 31, name: 'World No-Tobacco Day' },
  // June
  { month: 5, day: 5,  name: 'World Environment Day' },
  { month: 5, day: 8,  name: 'World Oceans Day' },
  { month: 5, day: 21, name: 'Father\'s Day (2026)' },
  { month: 5, day: 21, name: 'International Yoga Day' },
  { month: 5, day: 30, name: 'Social Media Day' },
  // July
  { month: 6, day: 4,  name: 'US Independence Day' },
  { month: 6, day: 14, name: 'Bastille Day (France)' },
  { month: 6, day: 30, name: 'International Friendship Day' },
  // August
  { month: 7, day: 8,  name: 'International Cat Day' },
  { month: 7, day: 12, name: 'International Youth Day' },
  { month: 7, day: 15, name: 'India Independence Day' },
  { month: 7, day: 26, name: 'International Dog Day' },
  // September
  { month: 8, day: 5,  name: 'International Day of Charity' },
  { month: 8, day: 21, name: 'International Day of Peace' },
  { month: 8, day: 27, name: 'World Tourism Day' },
  // October
  { month: 9, day: 1,  name: 'International Day of Older Persons' },
  { month: 9, day: 5,  name: 'World Teacher\'s Day' },
  { month: 9, day: 10, name: 'World Mental Health Day' },
  { month: 9, day: 11, name: 'International Day of the Girl Child' },
  { month: 9, day: 16, name: 'World Food Day' },
  { month: 9, day: 31, name: 'Halloween' },
  // November
  { month: 10, day: 1, name: 'World Vegan Day' },
  { month: 10, day: 11, name: 'Veterans Day (USA) / Armistice Day' },
  { month: 10, day: 14, name: 'Children\'s Day' },
  { month: 10, day: 26, name: 'Thanksgiving (USA, 2026)' },
  { month: 10, day: 27, name: 'Black Friday' },
  { month: 10, day: 30, name: 'Cyber Monday' },
  // December
  { month: 11, day: 1,  name: 'World AIDS Day' },
  { month: 11, day: 10, name: 'Human Rights Day' },
  { month: 11, day: 24, name: 'Christmas Eve' },
  { month: 11, day: 25, name: 'Christmas Day' },
  { month: 11, day: 26, name: 'Kwanzaa Begins / Boxing Day' },
  { month: 11, day: 31, name: 'New Year\'s Eve' },
];

function buildCalendarGrid(year, month) {
  // Returns 6x7 grid of { day, currentMonth: bool } cells, Sun-first.
  const firstOfMonth = new Date(year, month, 1);
  const startWeekday = firstOfMonth.getDay(); // 0 = Sunday
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrev = new Date(year, month, 0).getDate();

  const cells = [];
  // Leading days from previous month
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

export default function Events() {
  const today = new Date();
  const [year] = useState(today.getFullYear() >= 2026 ? today.getFullYear() : 2026);
  const [month, setMonth] = useState(today.getMonth());

  const cells = useMemo(() => buildCalendarGrid(year, month), [year, month]);
  const monthEvents = useMemo(
    () => EVENTS_2026.filter((e) => e.month === month).sort((a, b) => a.day - b.day),
    [month]
  );
  const eventDays = useMemo(() => new Set(monthEvents.map((e) => e.day)), [monthEvents]);

  function nextMonth() { setMonth((m) => (m + 1) % 12); }
  function prevMonth() { setMonth((m) => (m + 11) % 12); }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta title="Event Calendar" />
      <Topbar hideSidebarToggle sidebarCollapsed onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px]">
        <div className="max-w-5xl mx-auto px-4 py-10">
          <div className="text-center mb-8">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300">
              <CalendarIcon size={12} /> Plan your content
            </span>
            <h1 className="text-3xl md:text-4xl font-bold mt-3">Event Calendar {year}</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 max-w-xl mx-auto mt-2">
              Discover important events, holidays, and celebrations to plan your content strategy.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Calendar */}
            <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-5">
              <div className="flex items-center justify-between mb-4">
                <button onClick={prevMonth} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
                  <ChevronLeft size={16} />
                </button>
                <p className="text-base font-bold">{MONTH_NAMES_FULL[month]} {year}</p>
                <button onClick={nextMonth} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
                  <ChevronRight size={16} />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 mb-1.5">
                {WEEK_DAYS.map((d) => (
                  <div key={d} className="text-[10px] font-bold text-gray-400 uppercase tracking-wider text-center py-1">{d}</div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {cells.map((cell, i) => {
                  const isEvent = cell.currentMonth && eventDays.has(cell.day);
                  return (
                    <div
                      key={i}
                      className={`aspect-square rounded-lg flex items-center justify-center text-xs font-semibold transition-colors ${
                        cell.dim
                          ? 'text-gray-300 dark:text-gray-700'
                          : isEvent
                            ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
                            : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800'
                      }`}
                    >
                      {cell.day}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Event list */}
            <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-5">
              <div className="mb-4">
                <p className="text-base font-bold">{MONTH_NAMES_FULL[month]} Events</p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">{monthEvents.length} events this month</p>
              </div>
              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                {monthEvents.length === 0 && (
                  <p className="text-xs text-gray-400 py-6 text-center">No events listed for this month.</p>
                )}
                {monthEvents.map((e, idx) => (
                  <div key={idx} className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                    <div className="flex-shrink-0 w-12 text-center">
                      <p className="text-base font-bold leading-none">{e.day}</p>
                      <p className="text-[9px] uppercase tracking-wider text-gray-400 mt-0.5">{MONTH_NAMES[e.month]}</p>
                    </div>
                    <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">{e.name}</p>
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

          <AdSlot slotId="events-bottom" />
        </div>
        <Footer />
      </main>
    </div>
  );
}
