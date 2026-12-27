import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Drama, Video, Mic, Sparkles, Wand2, ArrowRight, Clapperboard, Film, Check } from 'lucide-react';

// Live demo: the real Cartoon Story Maker drawing engine running on the home page.
const MODELS = [
  { id: 'family', label: 'Family drama', bn: 'পারিবারিক গল্প', bg: 'living', light: 'day', particles: 'dust', lines: [['abba', 'পড়ালেখা শেষ কর, তারপর টিভি!', 'angry'], ['amma', 'থাক, পোলাপান মানুষ, একটু দেখুক।', 'happy']] },
  { id: 'horror', label: 'Horror story', bn: 'ভূতের গল্প', bg: 'graveyard', light: 'horror', particles: 'fog', lines: [['rafi', 'কে? কে ওইখানে দাঁড়াইয়া আছে?', 'scared'], ['ghost', 'আমারে চিনস নাই?', 'creepy']] },
  { id: 'explainer', label: 'Finance explainer', bn: 'ব্যবসা / টাকা শিক্ষা', bg: 'shop', light: 'day', particles: 'none', lines: [['abba', '৫০ হাজার টাকায় শুরু করা যায়!', 'happy'], ['rafi', 'মাসে লাভ কত হবে?', 'thinking']] },
];

function bubble(c, x, y, txt, u, dark) {
  c.font = `700 ${26 * u}px "Hind Siliguri", sans-serif`; const w = c.measureText(txt).width + 32 * u; const h = 50 * u; const bx = Math.max(8, Math.min(c.canvas.width - w - 8, x - w / 2)); const by = y - h - 24 * u;
  c.fillStyle = dark ? 'rgba(20,18,22,.92)' : '#fff'; c.strokeStyle = dark ? '#b11d2a' : '#1b1410'; c.lineWidth = 3 * u; c.beginPath(); c.roundRect(bx, by, w, h, 14 * u); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(x - 10 * u, by + h - 1); c.lineTo(x, by + h + 18 * u); c.lineTo(x + 10 * u, by + h - 1); c.fill(); c.stroke(); c.fillRect(x - 8 * u, by + h - 5 * u, 16 * u, 7 * u);
  c.fillStyle = dark ? '#f3f3f3' : '#1b1410'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, bx + w / 2, by + h / 2 + 2 * u);
}

function LiveCartoon({ model }) {
  const ref = useRef(null);
  useEffect(() => {
    let raf = 0; let alive = true; let visible = true; let art = null; const cache = {};
    const cv = ref.current; if (!cv) return undefined; const c = cv.getContext('2d');
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(cv);
    const t0 = performance.now();
    const draw = () => {
      if (!alive) return; raf = requestAnimationFrame(draw); if (!visible || !art) return;
      const W = cv.width; const H = cv.height; const u = H / 900; const t = reduce ? 1.2 : (performance.now() - t0) / 1000;
      const m = MODELS.find((x) => x.id === model) || MODELS[0]; const night = m.light === 'horror';
      const key = `${m.bg}|${m.id}`; if (!cache[key]) { const b = document.createElement('canvas'); b.width = art.WW; b.height = art.WH; art.drawBg(b.getContext('2d'), m.bg, night && art.isOutdoor(m.bg), { style: m.id }); cache[key] = b; }
      const ch = art.DEMO_CHARS(); const rig = m.id === 'explainer' ? 'stick' : 'round';
      const cast = { abba: { ...ch[0], rig }, amma: { ...ch[1], rig }, rafi: { ...ch[2], rig }, ghost: art.newChar({ id: 'ghost', female: true, hair: 'ghost', outfit: 'sari', top: '#e9ecef', ghost: true }) };
      const who = m.lines.map((l) => l[0]); const turn = Math.floor(t / 2.8) % 2; const [spk, txt, ex] = m.lines[turn];
      const z = 1.04 + 0.04 * Math.sin(t * 0.3); const cw = art.WW / z; const chh = art.WH / z; const cx0 = (art.WW - cw) / 2 + Math.sin(t * 0.25) * 30; const cy0 = (art.WH - chh) * 0.8;
      c.setTransform(1, 0, 0, 1, 0, 0); c.save(); c.setTransform(W / cw, 0, 0, H / chh, -cx0 * (W / cw), -cy0 * (H / chh)); c.drawImage(cache[key], 0, 0);
      const heads = {};
      who.forEach((id, i) => { const x = art.WW * (i ? 0.64 : 0.36); const isSp = id === spk; const local = t % 2.8; const talk = isSp && local < 2.2 ? Math.max(0, Math.sin(t * 17) * 0.5 + Math.sin(t * 7.3) * 0.35 + 0.15) : 0; heads[id] = art.drawChar(c, cast[id], x, art.GROUND, 1.45, { expr: isSp ? ex : 'neutral', pose: isSp && Math.floor(t / 1.4) % 2 ? 'talk' : 'idle', talk, blink: ((t + i) % 3.4) < 0.12, dir: i ? -1 : 1, t, nod: isSp }); });
      c.restore();
      art.drawLight(c, W, H, m.light, t, null); art.drawParticles(c, W, H, m.particles, t, u);
      const h = heads[spk]; if (h) { const sx = (h.headX - cx0) * (W / cw); const sy = (h.top - cy0) * (H / chh); bubble(c, sx, sy, txt, u * 1.7, m.id === 'horror'); }
    };
    import('../../tools/studio/cartoon_art').then((mod) => { art = mod; }).catch(() => {});
    raf = requestAnimationFrame(draw);
    return () => { alive = false; cancelAnimationFrame(raf); io.disconnect(); };
  }, [model]);
  return <canvas ref={ref} width={960} height={540} className="w-full h-auto block rounded-2xl bg-gray-900" aria-label="Live cartoon story preview" />;
}

const STEPS = [
  { Icon: Sparkles, title: 'Type a story idea', text: 'One line is enough — or paste your own script / SRT.' },
  { Icon: Wand2, title: 'AI writes the full story', text: 'Characters, scenes, dialogue, emotions, info screens.' },
  { Icon: Mic, title: 'AI voices in Bangla', text: 'Every character speaks in their own voice, lips in sync.' },
  { Icon: Film, title: 'Export MP4', text: '16:9 for YouTube or 9:16 for Shorts, plus a thumbnail.' },
];
const VIDEO_TOOLS = [
  { to: '/tools/cartoon-story', Icon: Drama, title: 'Cartoon Story Maker', text: '2D Bangla story videos with AI script, AI voice and lip-sync.', badge: 'NEW · AI' },
  { to: '/tools/video-maker', Icon: Video, title: 'Video Maker', text: '22 animated templates for Reels, Shorts, quotes, captions and ads.', badge: 'NEW' },
  { to: '/tools/animation-studio', Icon: Clapperboard, title: 'Animation Studio', text: 'Keyframe your SVG art and export MP4, animated SVG or HTML5.' },
  { to: '/tools/video-upscaler', Icon: Film, title: 'Video Upscaler', text: 'Sharpen and upscale clips to HD / 4K right in the browser.' },
];

export default function AiVideoShowcase() {
  const [model, setModel] = useState('family');
  useEffect(() => { const id = setInterval(() => setModel((m) => MODELS[(MODELS.findIndex((x) => x.id === m) + 1) % MODELS.length].id), 8400); return () => clearInterval(id); }, []);
  return (
    <section className="my-12 rounded-3xl overflow-hidden border border-gray-100 dark:border-gray-800 bg-gradient-to-br from-gray-950 via-[#10231a] to-gray-950 text-white">
      <div className="grid lg:grid-cols-[1fr_1.15fr] gap-8 items-center p-6 md:p-10">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[10px] font-bold uppercase tracking-[0.18em]">
            <span className="px-1.5 py-0.5 rounded-full bg-th-primary text-white text-[9px]">New</span> AI Video Studio
          </div>
          <h2 className="text-3xl md:text-4xl font-extrabold leading-tight mt-4">Write a story.<br /><span className="text-th-primary-light">AI makes the cartoon.</span></h2>
          <p className="text-[15px] text-white/70 mt-1 font-semibold">Type a story idea — AI builds the full cartoon video. <span lang="bn">গল্পের আইডিয়া লিখুন, AI বানাবে পুরো ভিডিও।</span></p>
          <p className="text-sm text-white/60 leading-relaxed mt-3 max-w-lg">Family dramas, ghost stories and money explainers — the three formats Bangla YouTube channels grow with. Pick a style, type an idea, and get characters, scenes, Bangla voices and an MP4, all in your browser.</p>
          <div className="flex flex-wrap gap-2 mt-5">
            {MODELS.map((m) => (
              <button key={m.id} type="button" onClick={() => setModel(m.id)} className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${model === m.id ? 'bg-th-primary border-th-primary text-white' : 'bg-white/5 border-white/15 text-white/80 hover:border-white/40'}`}>
                {m.label} <span className="opacity-70 font-semibold">· {m.bn}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-6">
            <Link to="/tools/cartoon-story" className="px-5 py-3 rounded-xl bg-th-primary hover:bg-th-primary-dark text-white text-xs font-bold uppercase tracking-wider shadow-lg inline-flex items-center gap-1.5">Make a cartoon video <ArrowRight size={13} /></Link>
            <Link to="/tools/video-maker" className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5">22 Reels templates</Link>
          </div>
          <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12px] text-white/70">
            {['Character builder', 'Lip-sync to voice', 'Speech bubbles & captions', 'Night, lantern & horror light', 'Info & cost screens', 'Thumbnail + SEO text'].map((f) => (
              <li key={f} className="inline-flex items-center gap-1.5"><Check size={12} className="text-th-primary-light" /> {f}</li>
            ))}
          </ul>
        </div>
        <div className="relative">
          <div className="absolute -inset-4 bg-th-primary/20 blur-3xl rounded-full" aria-hidden="true" />
          <div className="relative rounded-2xl p-2 bg-white/5 border border-white/10 shadow-2xl">
            <LiveCartoon model={model} />
            <div className="flex items-center justify-between px-2 pt-2 text-[11px] text-white/60"><span>● Live preview — rendered by the same engine you export with</span><span className="font-bold text-white/80">{MODELS.find((m) => m.id === model).label}</span></div>
          </div>
        </div>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 px-6 md:px-10 pb-6">
        {STEPS.map(({ Icon, title, text }, i) => (
          <div key={title} className="rounded-2xl bg-white/5 border border-white/10 p-4">
            <div className="flex items-center gap-2"><span className="w-8 h-8 rounded-lg bg-th-primary/25 text-th-primary-light flex items-center justify-center"><Icon size={16} /></span><span className="text-[10px] font-bold text-white/40">STEP {i + 1}</span></div>
            <p className="font-bold text-sm mt-2">{title}</p><p className="text-[12px] text-white/60 mt-0.5">{text}</p>
          </div>
        ))}
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 px-6 md:px-10 pb-8">
        {VIDEO_TOOLS.map(({ to, Icon, title, text, badge }) => (
          <Link key={to} to={to} className="group rounded-2xl bg-white text-gray-900 dark:bg-gray-900 dark:text-gray-100 p-4 hover:-translate-y-0.5 transition-transform">
            <div className="flex items-center justify-between"><span className="w-9 h-9 rounded-xl bg-th-soft text-th-primary flex items-center justify-center"><Icon size={18} /></span>{badge && <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-th-primary text-white">{badge}</span>}</div>
            <p className="font-extrabold text-sm mt-3">{title}</p><p className="text-[12px] text-gray-500 dark:text-gray-400 mt-1">{text}</p>
            <span className="text-[11px] font-bold text-th-primary inline-flex items-center gap-1 mt-2 group-hover:gap-2 transition-all">Open <ArrowRight size={11} /></span>
          </Link>
        ))}
      </div>
    </section>
  );
}
