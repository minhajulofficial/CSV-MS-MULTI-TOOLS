import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Crown, Search } from 'lucide-react';
import Reveal from './Reveal';
import MiniMock from './MiniMock';
import { SHOWCASE_CATEGORIES } from './homepageData';

// All-tools grid (demo port): category filter tabs + a card per tool with
// a mini interface preview, honest access badge and the real route.
// `tools` arrives pre-built from homepageData.buildShowcase, so admin
// visibility / order / cost / login settings already applied. The search
// box is kept from the previous homepage grid.
export default function ToolShowcaseGrid({ tools }) {
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');

  const counts = useMemo(() => {
    const map = { all: tools.length };
    tools.forEach((t) => { map[t.cat] = (map[t.cat] || 0) + 1; });
    return map;
  }, [tools]);

  const needle = q.trim().toLowerCase();
  const items = tools.filter((t) => (cat === 'all' || t.cat === cat)
    && (!needle || `${t.label} ${t.tagline}`.toLowerCase().includes(needle)));

  if (!tools.length) return null;

  return (
    <section id="tools" className="scroll-mt-20 pt-14 md:pt-16">
      <Reveal className="max-w-2xl mb-7">
        <p className="lp-eyebrow">🧰 Full toolkit</p>
        <h2 className="lp-h2">Every tool, with a peek inside.</h2>
        <p className="lp-sec-sub">
          Each card shows a mini preview of the real interface. Tools marked <b>Sign in</b> need a
          free account; <b>Open tool</b> starts instantly. Credit tools show their per-run cost.
        </p>
      </Reveal>

      <Reveal className="flex flex-col md:flex-row md:items-center gap-3 mb-6">
        <div className="flex flex-wrap gap-2 flex-1" role="group" aria-label="Filter tools by category">
          {SHOWCASE_CATEGORIES.filter((c) => counts[c.id]).map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={cat === c.id}
              onClick={() => setCat(c.id)}
              className={`lp-filter${cat === c.id ? ' on' : ''} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-th-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900`}
            >
              {c.label} ({counts[c.id]})
            </button>
          ))}
        </div>
        <label className="relative md:w-56 shrink-0">
          <span className="sr-only">Search tools</span>
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search tools…"
            className="w-full pl-9 pr-3 py-2.5 rounded-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-[13px] outline-none focus:border-th-primary focus-visible:ring-2 focus-visible:ring-th-primary"
          />
        </label>
      </Reveal>

      {!items.length && (
        <p className="text-center text-sm text-gray-500 dark:text-gray-400 py-10">
          No tool matches “{q}”.
        </p>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {items.map((tool, i) => (
          <Reveal key={`${cat}-${tool.key}`} delay={(i % 3) * 0.07} className="lp-pop">
            <Link
              to={tool.route}
              className="lp-card group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-th-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900"
            >
              <MiniMock mock={tool.mock} hue={tool.hue} label={tool.label} />
              <div className="p-[18px] flex flex-col flex-1">
                <div className="flex items-center gap-2 mb-1.5">
                  <h3 className="text-base font-extrabold tracking-tight">{tool.label}</h3>
                  {tool.premium && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-[9px] font-bold uppercase tracking-wider">
                      <Crown size={9} /> Pro
                    </span>
                  )}
                  <span className={`lp-badge lp-badge-${tool.badge.kind}`}>{tool.badge.label}</span>
                </div>
                <p className="text-[13px] leading-relaxed text-gray-500 dark:text-gray-400 flex-1">{tool.tagline}</p>
                <span className="lp-open-link">
                  Open tool <ArrowRight size={13} className="lp-open-arrow" />
                </span>
              </div>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
