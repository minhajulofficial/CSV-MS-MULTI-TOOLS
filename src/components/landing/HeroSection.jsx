import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Play } from 'lucide-react';
import Reveal, { CountUp, prefersReducedMotion } from './Reveal';
import { Wave } from './MiniMock';
import { marqueeWords } from './homepageData';

// Demo hero: gradient headline + Bangla sub-line, dual CTA, honest trust
// notes, 4 floating mini-interface cards (float + pointer parallax-lite),
// animated counters and the tool-name marquee. Counts are the real visible
// counts from settings, so a disabled tool never inflates the claim.
export default function HeroSection({ loggedIn, freeCredits, toolCount, studioCount, onDemo }) {
  const stageRef = useRef(null);

  // Parallax-lite: fine pointers only, transform/translate only, and never
  // under prefers-reduced-motion. The float animation runs on `transform`,
  // parallax on the separate `translate` property, so they compose.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || prefersReducedMotion()) return undefined;
    if (!window.matchMedia('(pointer: fine)').matches) return undefined;
    const cards = stage.querySelectorAll('[data-depth]');
    const onMove = (e) => {
      const r = stage.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      cards.forEach((c) => {
        const d = Number(c.dataset.depth) || 12;
        c.style.translate = `${x * d}px ${y * d}px`;
      });
    };
    const onLeave = () => cards.forEach((c) => { c.style.translate = ''; });
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerleave', onLeave);
    return () => {
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  const stats = [
    { target: toolCount, suffix: '+', label: 'Creator tools' },
    { target: studioCount, suffix: '', label: 'Stock Builder studios' },
    { target: 8, suffix: '', label: 'Stock platforms supported' },
    { target: freeCredits, suffix: '', label: 'Free credits on signup' },
  ];

  return (
    <section className="relative overflow-hidden pt-10 md:pt-14">
      <div className="lp-blob lp-blob-1" aria-hidden="true" />
      <div className="lp-blob lp-blob-2" aria-hidden="true" />
      <div className="relative grid lg:grid-cols-[1.05fr_.95fr] gap-10 items-center">
        <div>
          <span className="lp-pill">
            <i aria-hidden="true" /> {toolCount} creator tools · {studioCount} stock studios
          </span>
          <h1 className="text-4xl md:text-6xl font-black leading-[1.04] tracking-tight mt-5 mb-4">
            Every microstock tool you need,{' '}
            <span className="lp-grad-text">in one workspace.</span>
          </h1>
          <p className="text-base md:text-[17px] leading-relaxed text-gray-500 dark:text-gray-400 max-w-xl">
            Generate metadata, remove backgrounds, upscale, vectorize, build stock art and even
            make Bangla cartoon videos — right in your browser.{' '}
            <span lang="bn">সব টুল এক জায়গায়, ঝামেলা ছাড়াই।</span>
          </p>
          <div className="flex flex-wrap gap-3 mt-7 mb-5">
            <Link
              to={loggedIn ? '/tools/generator' : '/signup'}
              className="lp-btn lp-btn-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-th-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900"
            >
              {loggedIn ? 'Open your workspace' : 'Create free account'} <ArrowRight size={15} />
            </Link>
            <a
              href="#tools"
              className="lp-btn lp-btn-ghost focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-th-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900"
            >
              Explore all tools
            </a>
            <button
              type="button"
              onClick={onDemo}
              className="lp-btn lp-btn-ghost focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-th-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900"
            >
              <Play size={14} /> Watch demo
            </button>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-gray-500 dark:text-gray-400">
            {!loggedIn && (
              <span><b className="text-th-primary-dark dark:text-green-400">{freeCredits} free credits</b> on signup</span>
            )}
            <span>No card needed</span>
            <span>Most tools run <b className="text-th-primary-dark dark:text-green-400">in your browser</b></span>
          </div>
        </div>

        <div ref={stageRef} className="lp-stage" aria-hidden="true">
          <div className="lp-float-card lp-fc-meta" data-depth="14">
            <div className="lp-fc-title">Metadata Generator <em>AI ✓</em></div>
            <div className="lp-skel" style={{ width: '88%' }} />
            <div className="lp-skel" style={{ width: '64%' }} />
            <div className="lp-chips">
              <span className="lp-chip">sunset</span>
              <span className="lp-chip">beach</span>
              <span className="lp-chip">travel</span>
              <span className="lp-chip">+42 keywords</span>
            </div>
          </div>
          <div className="lp-float-card lp-fc-bg" data-depth="24">
            <div className="lp-fc-title">BG Remover <em>1 click</em></div>
            <div className="lp-checker lp-checker-hero"><div className="lp-checker-subject" /></div>
          </div>
          <div className="lp-float-card lp-fc-voice" data-depth="18">
            <div className="lp-fc-title">Cartoon Story · Bangla voice <em>নাবনিতা</em></div>
            <Wave bars={24} />
            <div className="lp-chips">
              <span className="lp-chip">🎙 Voice ready</span>
              <span className="lp-chip">MP4 export</span>
            </div>
          </div>
          <div className="lp-float-card lp-fc-stock" data-depth="30">
            <div className="lp-fc-title">Stock Builder</div>
            <div className="lp-mini-swatches">
              {['#f59e0b,#ef4444', '#10B981,#0ea5e9', '#8b5cf6,#ec4899', '#111827,#059669', '#facc15,#22c55e', '#38bdf8,#6366f1'].map((h) => (
                <i key={h} style={{ background: `linear-gradient(135deg,${h})` }} />
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="relative grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 pt-10 pb-2">
        {stats.map((s, i) => (
          <Reveal key={s.label} delay={i * 0.08} className="lp-stat">
            <div className="lp-stat-num"><CountUp target={s.target} suffix={s.suffix} /></div>
            <div className="lp-stat-lbl">{s.label}</div>
          </Reveal>
        ))}
      </div>

      <div className="lp-marquee" aria-hidden="true">
        <div className="lp-marquee-track">
          {[0, 1].map((copy) => (
            <React.Fragment key={copy}>
              {marqueeWords(studioCount).map((w) => (
                <span key={`${copy}-${w}`}>{w} <b>✦</b></span>
              ))}
            </React.Fragment>
          ))}
        </div>
      </div>
    </section>
  );
}
