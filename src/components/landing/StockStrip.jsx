import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import Reveal from './Reveal';
import { STOCK_SWATCH_HUES } from './homepageData';

// Stock Builder studio rail (demo port): every enabled studio as a
// scroll-snap swatch linking straight to that studio in the hub
// (/tools/stock-builder#<id> — the same hash links LiveGallery uses).
// `studios` comes from getStockBuilderSubTools(settings), so admin
// enable/disable, rename and reorder all apply here too.
export default function StockStrip({ studios }) {
  if (!studios.length) return null;
  return (
    <section id="stock" className="scroll-mt-20 pt-14 md:pt-16">
      <Reveal className="max-w-2xl mb-7">
        <p className="lp-eyebrow">🎨 Stock Image Builder</p>
        <h2 className="lp-h2">{studios.length} studios. Endless sellable art.</h2>
        <p className="lp-sec-sub">
          Neon, patterns, posters, textures, occasions and more — every Generate makes a
          brand-new image, never a repeat. Scroll sideways to browse the studios.
        </p>
      </Reveal>
      <Reveal>
        <div className="lp-stock-strip" aria-label="Stock Builder studios">
          {studios.map((studio, i) => (
            <Link
              key={studio.id}
              to={`/tools/stock-builder#${studio.id}`}
              className="lp-swatch focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-th-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900"
              style={{ background: `linear-gradient(145deg,${STOCK_SWATCH_HUES[i % STOCK_SWATCH_HUES.length]})` }}
            >
              <small>Studio {String(i + 1).padStart(2, '0')}</small>
              {studio.label}
            </Link>
          ))}
        </div>
        <Link
          to="/tools/stock-builder"
          className="lp-btn lp-btn-primary mt-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-th-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900"
        >
          Open Stock Builder <ArrowRight size={15} />
        </Link>
      </Reveal>
    </section>
  );
}
