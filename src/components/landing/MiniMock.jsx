import React from 'react';

// Mini interface previews for the homepage cards / carousel / hero — pure
// CSS/SVG, no images, no libraries (demo port). Purely decorative: the
// whole mock is aria-hidden and the card's real label sits beside it.

const SWATCHES = ['#f59e0b,#ef4444', '#10B981,#0ea5e9', '#8b5cf6,#ec4899', '#111827,#059669', '#facc15,#22c55e', '#38bdf8,#6366f1'];

function Field({ label, value, valueClassName = '' }) {
  return (
    <div className="lp-m-field">
      <span>{label}</span>
      <b className={valueClassName}>{value}</b>
    </div>
  );
}

function Chips({ items }) {
  return (
    <div className="lp-chips">
      {items.map((c) => <span key={c} className="lp-chip">{c}</span>)}
    </div>
  );
}

export function Wave({ bars = 26, className = '' }) {
  return (
    <div className={`lp-wave ${className}`} aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => (
        <i
          key={i}
          style={{
            height: `${26 + Math.abs(Math.sin(i * 1.7)) * 62}%`,
            animationDelay: `${i * 0.06}s`,
          }}
        />
      ))}
    </div>
  );
}

function MockBody({ mock, hue }) {
  const g = `linear-gradient(135deg,${hue})`;
  switch (mock) {
    case 'meta':
      return (
        <>
          <Field label="Title" value="Golden sunset over…" />
          <Field label="Keywords" value="49 ✓" />
          <Chips items={['sunset', 'beach', 'travel']} />
        </>
      );
    case 'prompt':
      return (
        <>
          <Field label="Subject" value="cozy café interior" />
          <div className="lp-m-line" style={{ width: '92%' }} />
          <div className="lp-m-line" style={{ width: '74%' }} />
          <span className="lp-m-btn">✨ Generate prompt</span>
        </>
      );
    case 'checker':
      return <div className="lp-checker lp-fill"><div className="lp-checker-subject" /></div>;
    case 'ba':
      return (
        <>
          <div className="lp-m-split">
            <div className="lp-m-img" data-l="Before" style={{ background: 'linear-gradient(140deg,#94a3b8,#cbd5e1)' }} />
            <div className="lp-m-img" data-l="After ✨" style={{ background: g }} />
          </div>
          <div className="lp-m-slider" />
        </>
      );
    case 'icons':
      return (
        <div className="lp-m-grid" style={{ gridTemplateColumns: 'repeat(4,1fr)' }}>
          {['★', '♥', '⚑', '☀', '✿', '⬢', '♪', '✚'].map((s) => (
            <div key={s} className="lp-m-icon" style={{ background: g }}>{s}</div>
          ))}
        </div>
      );
    case 'vector':
      return (
        <svg viewBox="0 0 200 96" className="lp-fill" aria-hidden="true">
          <path d="M14 78 C60 10,120 96,186 22" fill="none" stroke="#db2777" strokeWidth="3" />
          <circle cx="14" cy="78" r="5" fill="#fff" stroke="#db2777" strokeWidth="3" />
          <circle cx="186" cy="22" r="5" fill="#fff" stroke="#db2777" strokeWidth="3" />
          <rect x="86" y="34" width="10" height="10" fill="#fff" stroke="#db2777" strokeWidth="3" />
          <path d="M30 88 L70 40 L104 74 L140 30 L176 66" fill="none" stroke="#f472b6" strokeWidth="2" strokeDasharray="5 5" />
        </svg>
      );
    case 'flow':
      return (
        <>
          <Field label="Google AI Pro" value="৳ plans" />
          <Field label="Extensions" value="Premium" />
          <span className="lp-m-btn">👑 Explore</span>
        </>
      );
    case 'swatches':
      return (
        <div className="lp-m-grid" style={{ gridTemplateColumns: 'repeat(3,1fr)' }}>
          {SWATCHES.map((h) => (
            <i key={h} className="lp-m-swatch" style={{ background: `linear-gradient(135deg,${h})` }} />
          ))}
        </div>
      );
    case 'bento':
      return (
        <div className="lp-m-grid" style={{ gridTemplateColumns: '2fr 1fr', gridTemplateRows: '1fr 1fr' }}>
          <i className="lp-m-swatch" style={{ gridRow: 'span 2', background: g }} />
          <i className="lp-m-swatch" style={{ background: 'linear-gradient(135deg,#f59e0b,#ef4444)' }} />
          <i className="lp-m-swatch" style={{ background: 'linear-gradient(135deg,#10B981,#0ea5e9)' }} />
        </div>
      );
    case 'palette':
      return (
        <div className="lp-m-palette">
          {['#ef4444', '#f97316', '#facc15', '#22c55e', '#0ea5e9', '#8b5cf6'].map((c) => (
            <i key={c} style={{ background: c }} />
          ))}
        </div>
      );
    case 'ascii':
      return (
        <div className="lp-m-ascii">{'  .:-=+*#%@\n .:-=+*#%@#*+=-:.\n:-=+*#%@  @%#*+=-:\n .:-=+*#%@#*+=-:.\n  .:-=+*#%@'}</div>
      );
    case 'dots':
      return <div className="lp-m-dots" />;
    case 'dots2':
      return <div className="lp-m-dots" style={{ backgroundSize: '7px 7px', opacity: 0.85 }} />;
    case 'mesh':
      return (
        <div
          className="lp-m-tile"
          style={{ background: 'radial-gradient(circle at 20% 25%,#c084fc,transparent 55%),radial-gradient(circle at 82% 20%,#38bdf8,transparent 55%),radial-gradient(circle at 55% 88%,#34d399,transparent 58%),linear-gradient(135deg,#ede9fe,#dbeafe)' }}
        />
      );
    case 'knit':
      return (
        <div className="lp-m-grid" style={{ gridTemplateColumns: 'repeat(8,1fr)', gap: 3 }}>
          {Array.from({ length: 32 }, (_, i) => (
            <i
              key={i}
              style={{
                borderRadius: 3,
                background: (i * 7) % 5 < 2 ? '#be185d' : (i * 3) % 4 < 2 ? '#fda4af' : '#fff1f2',
              }}
            />
          ))}
        </div>
      );
    case 'shader':
      return (
        <div
          className="lp-m-tile"
          style={{ background: 'conic-gradient(from 210deg at 60% 40%,#312e81,#db2777,#f59e0b,#10B981,#312e81)' }}
        />
      );
    case 'cube':
      return (
        <svg viewBox="0 0 200 96" className="lp-fill" aria-hidden="true">
          <g fill="none" stroke="#0369a1" strokeWidth="2.5">
            <path d="M100 12 L150 40 L150 76 L100 92 L50 76 L50 40 Z" fill="rgba(56,189,248,.16)" />
            <path d="M50 40 L100 58 L150 40 M100 58 L100 92" />
          </g>
        </svg>
      );
    case 'voice':
      return (
        <>
          <Wave bars={26} className="lp-wave-lg" />
          <Chips items={['🎙 নাবনিতা', 'দৃশ্য ৩/৬', 'MP4']} />
        </>
      );
    case 'frames':
      return (
        <div className="lp-m-frames">
          <i style={{ background: g }} />
          <i style={{ background: 'linear-gradient(150deg,#f59e0b,#ef4444)' }} />
          <i style={{ background: 'linear-gradient(150deg,#0ea5e9,#6366f1)' }} />
        </div>
      );
    case 'map':
      return <div className="lp-m-map" />;
    case 'convert':
      return (
        <div className="lp-m-convert">
          <span className="lp-chip lp-chip-lg">PNG</span>
          <b className="lp-m-convert-arrow">⇄</b>
          <span className="lp-chip lp-chip-lg">JPG</span>
          <span className="lp-chip lp-chip-lg">WebP</span>
        </div>
      );
    case 'label':
      return (
        <>
          <Field label="C2PA manifest" value="removed ✓" valueClassName="lp-m-ok" />
          <Field label="EXIF / XMP" value="stripped ✓" valueClassName="lp-m-ok" />
          <Field label="Pixels" value="lossless" />
        </>
      );
    case 'layers':
      return (
        <div className="lp-m-layers">
          <i style={{ background: 'linear-gradient(90deg,#60a5fa,#93c5fd)', width: '88%' }} />
          <i style={{ background: 'linear-gradient(90deg,#34d399,#6ee7b7)', width: '72%' }} />
          <i style={{ background: 'linear-gradient(90deg,#fbbf24,#fde68a)', width: '56%' }} />
        </div>
      );
    case 'doc':
      return (
        <div className="lp-m-doc">
          <div className="lp-m-line" style={{ width: '55%', background: '#f87171' }} />
          <div className="lp-m-line" />
          <div className="lp-m-line" style={{ width: '82%' }} />
          <div className="lp-m-line" style={{ width: '64%' }} />
          <span className="lp-m-btn" style={{ background: 'linear-gradient(135deg,#b91c1c,#ef4444)' }}>Merge PDF</span>
        </div>
      );
    case 'bars':
      return (
        <div className="lp-m-bars">
          {[38, 55, 44, 70, 62, 88, 100].map((h) => <i key={h} style={{ height: `${h}%` }} />)}
        </div>
      );
    case 'links':
      return (
        <>
          <Field label="🔗 Adobe Stock" value="↗" />
          <Field label="🔗 Shutterstock" value="↗" />
          <Field label="🔗 Freepik" value="↗" />
        </>
      );
    default:
      return <div className="lp-m-tile" style={{ background: g }} />;
  }
}

export default function MiniMock({ mock, hue = '#059669,#34d399', label = '' }) {
  return (
    <div className="lp-mock" aria-hidden="true">
      <div className="lp-mock-bar">
        <i style={{ background: '#f87171' }} />
        <i style={{ background: '#fbbf24' }} />
        <i style={{ background: '#34d399' }} />
        <span>{label}</span>
      </div>
      <div className="lp-mock-body">
        <MockBody mock={mock} hue={hue} />
      </div>
    </div>
  );
}
