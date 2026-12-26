import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import Reveal, { prefersReducedMotion } from './Reveal';
import MiniMock from './MiniMock';

// Featured carousel (demo port): native scroll-snap, auto-advance 4.2s,
// drag/swipe, arrows + animated dots, keyboard arrows. Auto-advance
// pauses on hover, focus, touch/drag and under prefers-reduced-motion;
// manual interaction resets the timer to a slower 6.5s (demo behaviour).
export default function FeaturedCarousel({ slides }) {
  const trackRef = useRef(null);
  const pausedRef = useRef(false);
  const resumeAtRef = useRef(0);
  const dragRef = useRef(null);
  const draggedRef = useRef(false);
  const [index, setIndex] = useState(0);

  const slideWidth = useCallback(() => {
    const track = trackRef.current;
    const slide = track?.querySelector('[data-slide]');
    return slide ? slide.offsetWidth + 20 : 320;
  }, []);

  const goTo = useCallback((i) => {
    const track = trackRef.current;
    if (!track || !slides.length) return;
    const clamped = Math.max(0, Math.min(slides.length - 1, i));
    track.scrollTo({
      left: clamped * slideWidth(),
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
    setIndex(clamped);
  }, [slides.length, slideWidth]);

  const currentIndex = useCallback(() => {
    const track = trackRef.current;
    if (!track) return 0;
    return Math.max(0, Math.min(slides.length - 1, Math.round(track.scrollLeft / slideWidth())));
  }, [slides.length, slideWidth]);

  // Keep dots in sync with native scroll (swipe / drag / keyboard scroll).
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return undefined;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setIndex(currentIndex()));
    };
    track.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      track.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, [currentIndex]);

  // Auto-advance.
  useEffect(() => {
    if (slides.length < 2 || prefersReducedMotion()) return undefined;
    const id = setInterval(() => {
      if (pausedRef.current || document.hidden || Date.now() < resumeAtRef.current) return;
      const next = currentIndex() + 1;
      goTo(next >= slides.length ? 0 : next);
    }, 4200);
    return () => clearInterval(id);
  }, [slides.length, currentIndex, goTo]);

  const poke = useCallback(() => {
    // Manual interaction: hold auto-advance off for a while (demo: 6.5s).
    resumeAtRef.current = Date.now() + 6500;
  }, []);

  // Drag-to-scroll (pointer events; native touch swipe already works via
  // overflow scrolling, so only mouse/pen drags are intercepted).
  const onPointerDown = (e) => {
    poke();
    if (e.pointerType !== 'mouse') return;
    const track = trackRef.current;
    dragRef.current = { x: e.clientX, left: track.scrollLeft, moved: false };
    track.classList.add('lp-dragging');
  };
  const onPointerMove = (e) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 4) drag.moved = true;
    trackRef.current.scrollLeft = drag.left - dx;
  };
  const endDrag = () => {
    const drag = dragRef.current;
    if (!drag) return;
    draggedRef.current = drag.moved;
    dragRef.current = null;
    trackRef.current?.classList.remove('lp-dragging');
    goTo(currentIndex());
  };
  // A drag that ends on a slide link must not navigate.
  const onClickCapture = (e) => {
    if (draggedRef.current) {
      draggedRef.current = false;
      e.preventDefault();
      e.stopPropagation();
    }
  };

  if (!slides.length) return null;

  return (
    <section id="featured" className="scroll-mt-20 pt-14 md:pt-16">
      <Reveal className="max-w-2xl mb-7">
        <p className="lp-eyebrow">★ Featured</p>
        <h2 className="lp-h2">Start with the tools creators open every day.</h2>
        <p className="lp-sec-sub">
          Swipe, drag or use the arrows — the carousel also moves on its own and pauses when you touch it.
        </p>
      </Reveal>
      <Reveal>
        <div
          className="relative"
          onMouseEnter={() => { pausedRef.current = true; }}
          onMouseLeave={() => { pausedRef.current = false; }}
          onFocus={() => { pausedRef.current = true; }}
          onBlur={() => { pausedRef.current = false; }}
        >
          <button
            type="button"
            aria-label="Previous featured tool"
            onClick={() => { poke(); goTo(currentIndex() - 1); }}
            className="lp-car-btn lp-car-prev focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-th-primary"
          >
            <ChevronLeft size={20} />
          </button>
          <div
            ref={trackRef}
            role="region"
            aria-roledescription="carousel"
            aria-label="Featured tools"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') { poke(); goTo(currentIndex() + 1); }
              if (e.key === 'ArrowLeft') { poke(); goTo(currentIndex() - 1); }
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onClickCapture={onClickCapture}
            onWheel={poke}
            onTouchStart={poke}
            className="lp-carousel focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-th-primary rounded-3xl"
          >
            {slides.map((slide, i) => (
              <article
                key={slide.key}
                data-slide
                aria-roledescription="slide"
                aria-label={`${i + 1} of ${slides.length}: ${slide.label}`}
                className="lp-slide"
                style={{ background: slide.gradient }}
              >
                <span className="lp-slide-tag">{slide.tag}</span>
                <div className="lp-slide-art" aria-hidden="true">
                  <MiniMock mock={slide.mock} label={slide.label} />
                </div>
                <h3 className="relative text-[26px] md:text-[29px] font-black tracking-tight">{slide.label}</h3>
                <p className="relative text-sm leading-relaxed opacity-95 mt-2 mb-5 max-w-md sm:max-w-[19rem]">{slide.desc}</p>
                <Link
                  to={slide.route}
                  draggable={false}
                  className="lp-slide-go focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-700"
                >
                  Try it now <ArrowRight size={14} />
                </Link>
              </article>
            ))}
          </div>
          <button
            type="button"
            aria-label="Next featured tool"
            onClick={() => { poke(); goTo(currentIndex() + 1); }}
            className="lp-car-btn lp-car-next focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-th-primary"
          >
            <ChevronRight size={20} />
          </button>
          <div className="flex gap-2 justify-center pt-1">
            {slides.map((slide, i) => (
              <button
                key={slide.key}
                type="button"
                aria-label={`Go to slide ${i + 1}: ${slide.label}`}
                aria-current={i === index ? 'true' : undefined}
                onClick={() => { poke(); goTo(i); }}
                className={`lp-dot${i === index ? ' on' : ''} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-th-primary`}
              />
            ))}
          </div>
        </div>
      </Reveal>
    </section>
  );
}
