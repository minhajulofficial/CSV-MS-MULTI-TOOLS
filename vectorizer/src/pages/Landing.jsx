import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Upload, Cpu, Download, ArrowRight, Check, Moon, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';

const FORMATS_IN = ['PNG', 'JPG', 'GIF', 'WebP', 'BMP'];
const FORMATS_OUT = ['SVG', 'PDF', 'EPS', 'DXF'];

const STEPS = [
  { t: 'Pick', d: 'Drag & drop, browse, or paste (Ctrl+V) a raster image. Logos, icons, sketches, illustrations.' },
  { t: 'Process', d: 'AI tracing converts pixels to clean geometric shapes — right in your browser.' },
  { t: 'Download', d: 'Compare pixels vs vectors on the slider, then export SVG, PNG, or ZIP in bulk.' },
];

const FEATURES = [
  { t: 'Full-color tracing', d: 'Up to 64 colors with smooth curves and clean corners.' },
  { t: 'B&W silhouettes', d: 'Crisp single-color traces for logos, stamps and cutters.' },
  { t: 'Bulk queue', d: 'Drop up to 100 images, trace in queue, download all as ZIP.' },
  { t: 'Compare slider', d: 'Drag to compare original pixels with the vector result.' },
  { t: 'Transparent BG', d: 'Keeps alpha transparency for logos and icons.' },
  { t: 'Credit synced', d: 'Same account as the main site — 1 credit per image.' },
];

export default function Landing() {
  const { isDark, toggleTheme } = useTheme();
  const { currentUser } = useAuth();

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100">
      <header className="sticky top-0 z-40 h-[56px] bg-white/90 dark:bg-gray-900/90 backdrop-blur border-b border-gray-100 dark:border-gray-800">
        <div className="max-w-6xl mx-auto px-4 h-full flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center shadow">
            <Sparkles size={16} />
          </span>
          <span className="text-sm font-extrabold tracking-tight">CSV Tree <span className="text-green-600">Vectorizer</span></span>
          <div className="flex-1" />
          <button type="button" onClick={toggleTheme} className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800" aria-label="Toggle theme">
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <Link to={currentUser ? '/' : '/login'} className="px-4 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-bold transition-colors">
            {currentUser ? 'Open App' : 'Sign In'}
          </Link>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-green-600 via-emerald-600 to-teal-700" />
          <div className="absolute inset-0 opacity-20">
            <div className="absolute -top-20 -left-20 w-72 h-72 rounded-full bg-white/20 blur-3xl" />
            <div className="absolute bottom-0 right-10 w-56 h-56 rounded-full bg-emerald-300/30 blur-3xl" />
          </div>
          <div className="relative max-w-6xl mx-auto px-4 py-14 md:py-20 text-center text-white">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur text-[11px] font-bold uppercase tracking-wider">
              <Cpu size={12} /> AI-powered tracing
            </span>
            <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight mt-4 leading-tight">Convert Images<br />to Vectors Online</h1>
            <p className="text-green-50/90 mt-3 text-sm md:text-base max-w-xl mx-auto">Vectorize PNG, JPG, GIF and WebP to clean SVG vectors. Free preview, credit-based export.</p>
            <div className="mt-6 flex items-center justify-center gap-2 flex-wrap">
              <Link to={currentUser ? '/' : '/login'} className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-white text-green-700 text-sm font-bold hover:bg-green-50 transition-colors shadow-lg">
                Start Vectorizing <ArrowRight size={14} />
              </Link>
              <span className="text-[11px] text-green-100/80">1 credit per image · same account as main site</span>
            </div>
            <div className="mt-6 flex items-center justify-center gap-1.5 flex-wrap text-[10px] font-bold">
              {FORMATS_IN.map((f) => (
                <span key={f} className="px-2 py-1 rounded-md bg-white/15 backdrop-blur">{f}</span>
              ))}
              <span className="mx-1">→</span>
              {FORMATS_OUT.map((f) => (
                <span key={f} className="px-2 py-1 rounded-md bg-white text-green-700">{f}</span>
              ))}
            </div>
          </div>
        </section>

        {/* Steps */}
        <section className="max-w-6xl mx-auto px-4 py-10">
          <div className="grid sm:grid-cols-3 gap-4">
            {STEPS.map((s, i) => (
              <div key={s.t} className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-5 shadow-sm">
                <span className="w-8 h-8 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 text-sm font-bold flex items-center justify-center">{i + 1}</span>
                <p className="text-base font-extrabold mt-3 flex items-center gap-1.5">
                  {i === 0 ? <Upload size={14} className="text-green-600" /> : i === 1 ? <Cpu size={14} className="text-green-600" /> : <Download size={14} className="text-green-600" />}
                  {s.t}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1.5 leading-relaxed">{s.d}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Features */}
        <section className="max-w-6xl mx-auto px-4 pb-10">
          <h2 className="text-xl md:text-2xl font-extrabold tracking-tight text-center">Built for contributors</h2>
          <p className="text-xs text-gray-500 text-center mt-1">Everything runs in your browser — no installs.</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-5">
            {FEATURES.map((f) => (
              <div key={f.t} className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4 flex items-start gap-3">
                <span className="w-8 h-8 rounded-lg bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 flex items-center justify-center shrink-0">
                  <Check size={14} />
                </span>
                <span>
                  <span className="block text-sm font-bold">{f.t}</span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed">{f.d}</span>
                </span>
              </div>
            ))}
          </div>
          <div className="text-center mt-8">
            <Link to={currentUser ? '/' : '/login'} className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-bold transition-colors shadow-lg shadow-green-600/25">
              Try it now <ArrowRight size={14} />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between text-[11px] text-gray-400">
          <span>© {new Date().getFullYear()} CSV Tree Vectorizer</span>
          <span>V1.0.0</span>
        </div>
      </footer>
    </div>
  );
}
