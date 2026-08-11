// Asset Tracker - Asset Detail (deep-linked via #asset-<id>).
// Large preview + info + performance + download-history chart + recorded
// snapshots + similar assets + AI performance analysis (real asset -> real
// observed data -> AI reasoning, clearly labelled).
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, CreditCard, TrendingUp, Activity, Bookmark, Eye, Sparkles,
  Camera, PenTool, Video, Box, LayoutTemplate, Loader2, Trophy, User,
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useSiteSettings } from '../../../contexts/SettingsContext';
import { useToast } from '../../../contexts/ToastContext';
import { placeholderThumb, statusFor } from '../../../services/assetTracker';
import useAssetTracker from '../useAssetTracker';
import SnapshotsChart from '../../../components/assetTracker/SnapshotsChart';
import { IntelCard, NoteBanner, EmptyState, ProvenanceTag, MomentumBadge, InfoTip } from '../../marketIntel/IntelUi';

// eslint-disable-next-line import/first
import { addSnapshot, subscribeSnapshots, deleteSnapshot, chargeTrackerAction } from '../../../services/assetTracker';
// eslint-disable-next-line import/first
import { askMarketAnalyst } from '../../../services/intelAi';

const CONTENT_ICONS = {
  photo: Camera,
  vector: PenTool,
  video: Video,
  '3d': Box,
  template: LayoutTemplate,
};

function PromptList({ icon: Icon, title, items, tone }) {
  const cls = {
    green: 'border-green-200/70 dark:border-green-900/40 bg-green-50/60 dark:bg-green-900/10',
    amber: 'border-amber-200/70 dark:border-amber-900/40 bg-amber-50/60 dark:bg-amber-900/10',
    sky: 'border-sky-200/70 dark:border-sky-900/40 bg-sky-50/60 dark:bg-sky-900/10',
    red: 'border-red-200/70 dark:border-red-900/40 bg-red-50/60 dark:bg-red-900/10',
  }[tone];
  const dotMap = {
    green: 'text-emerald-500',
    amber: 'text-amber-500',
    sky: 'text-sky-500',
    red: 'text-red-500',
  }[tone];
  return (
    <div className={`rounded-xl border p-3 ${cls}`}>
      <p className="text-[9px] font-bold uppercase tracking-[0.18em] flex items-center gap-1 text-gray-500">{title}</p>
      {items?.length ? (
        <ul className="mt-1.5 space-y-1">
          {items.map((it, i) => (
            <li key={i} className="text-[10px] leading-relaxed text-gray-600 dark:text-gray-300 flex gap-1.5">
              <span className={`mt-0.5 shrink-0 ${dotMap}`}>●</span>
              <span>{it}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[10px] text-gray-400 italic mt-1">None stated</p>
      )}
    </div>
  );
}

function fmtDate(d) {
  if (!d) return '—';
  try {
    const ms = d?.seconds ? d.seconds * 1000 : new Date(d).getTime();
    if (!Number.isFinite(ms)) return '—';
    return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '—';
  }
}

export default function AssetDetailView({ assetId, onBack, aiOff = false }) {
  const { currentUser } = useAuth();
  const { settings } = useSiteSettings();
  const toast = useToast();
  const tracker = useAssetTracker();

  const [snaps, setSnaps] = useState([]);
  const [snapVal, setSnapVal] = useState('');
  const [ai, setAi] = useState(null);
  const [aiBusy, setAiBusy] = useState(false);

  const asset = useMemo(
    () => tracker.assets.find((a) => a.id === assetId) || null,
    [tracker.assets, assetId],
  );

  useEffect(() => {
    if (!asset) return undefined;
    setSnaps([]);
    if (!currentUser?.uid) return undefined;
    const unsub = subscribeSnapshots(currentUser.uid, (snap) => {
      const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setSnaps(all.filter((s) => s.assetId === asset.id));
    });
    return unsub;
  }, [asset, currentUser?.uid]);

  const perf = asset ? statusFor(asset) : null;

  // Chart points = built-in series + the user's own recorded observations.
  const chartPoints = useMemo(() => {
    if (!asset) return [];
    const base = Array.isArray(asset.perf?.series) ? asset.perf.series.slice() : [];
    const userObs = snaps
      .filter((s) => s.assetId === asset.id && Number(s.downloads) >= 0)
      .sort((a, b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0))
      .map((s) => Number(s.downloads) || 0);
    return [...base, ...userObs];
  }, [asset, snaps]);

  const similar = useMemo(() => {
    if (!asset) return [];
    const kw = new Set((asset.keywords || []).map((k) => k.toLowerCase()));
    return tracker.assets
      .filter((a) => a.id !== asset.id)
      .map((a) => ({
        asset: a,
        hits:
          (a.category === asset.category ? 1 : 0) +
          (a.contributor === asset.contributor ? 1 : 0) +
          (a.keywords || []).filter((k) => kw.has(k.toLowerCase())).length * 2,
      }))
      .filter((s) => s.hits > 0)
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 4);
  }, [asset, tracker.assets]);

  if (!asset) {
    return (
      <div className="space-y-4">
        <IntelCard>
          <EmptyState title="Asset not found" note="It may have been removed or this link is stale." />
          <button onClick={onBack} className="mt-2 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold transition-colors">
            <ArrowLeft size={12} /> Back to gallery
          </button>
        </IntelCard>
      </div>
    );
  }

  const thumb = asset.thumbUrl || placeholderThumb(asset);
  const TypeIcon = CONTENT_ICONS[asset.contentType] || Camera;

  async function recordSnapshot() {
    const val = Number(snapVal);
    if (!Number.isFinite(val) || val < 0 || !currentUser?.uid) {
      toast.info('Sign in and enter a positive download count.');
      return;
    }
    try {
      await addSnapshot(currentUser.uid, {
        assetId: asset.id,
        assetTitle: asset.title,
        contributor: asset.contributor,
        downloads: Math.round(val),
        note: 'manual observation',
      });
      toast.success('Snapshot recorded (Observed, from you).');
      setSnapVal('');
    } catch {
      toast.error('Could not record snapshot.');
    }
  }

  async function removeSnap(id) {
    try {
      await deleteSnapshot(currentUser.uid, id);
      toast.success('Observation removed.');
    } catch {
      toast.error('Delete failed.');
    }
  }

  async function runAi() {
    const charge = await chargeTrackerAction({
      user: currentUser,
      settings,
      action: 'perfAnalysis',
      meta: { assetId: asset.id, title: asset.title },
    });
    if (!charge.allowed) {
      toast.error(charge.reason === 'sign-in-required' ? 'Sign in to run AI analysis (costs credits).' : 'Not enough credits — this costs ' + charge.cost + ' credit(s).');
      return;
    }
    setAiBusy(true);
    setAi(null);
    const context = [
      'ASSET: ' + asset.title,
      'ID: ' + asset.id,
      'CONTRIBUTOR: ' + asset.contributor,
      'CATEGORY: ' + asset.category,
      'CONTENT TYPE: ' + asset.contentType,
      'AI-GENERATED: ' + (asset.ai === 'ai' ? 'yes' : asset.ai === 'non-ai' ? 'no' : 'unknown'),
      'KEYWORDS: ' + (asset.keywords || []).join(', '),
      'DATA PROVENANCE: ' + (asset.sample ? 'sample demo data (confidence 50% — NOT real marketplace numbers)' : 'observed/imported from the user\'s own portfolio'),
      'DOWNLOADS: ' + perf.downloads,
      'LAST 7D: ' + perf.d7,
      'LAST 30D: ' + perf.d30,
      'GROWTH: ' + (perf.growth >= 0 ? '+' : '') + perf.growth,
      'VELOCITY: ' + perf.velocity + '% of recent downloads vs total',
    ].join('\n');
    try {
      const res = await askMarketAnalyst(
        'Analyze this microstock asset\'s performance honestly. Base every claim on the DATA above. If the data is sample/demo, say so clearly. Give: answer, dataDriven, inferences, recommendations, avoid.',
        context,
        { onFallback: (f) => toast.warn('Falling back from ' + f.from + ' to ' + f.to + ' (' + f.reason + ')') },
      );
      setAi(res);
    } catch (err) {
      toast.error(err.message || 'Analysis failed.');
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-[11px] font-bold text-gray-600 dark:text-gray-300 hover:border-green-400 transition-colors"
        >
          <ArrowLeft size={12} /> Back to gallery
        </button>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => tracker.handleTrack(asset)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[11px] font-bold transition-colors ${
              tracker.isTracked(asset)
                ? 'bg-green-50 dark:bg-green-900/20 text-green-600'
                : 'bg-gray-100 dark:bg-gray-800 text-gray-500 hover:text-green-600'
            }`}
          >
            <Eye size={12} /> {tracker.isTracked(asset) ? 'Tracked' : 'Track'}
          </button>
          <button
            onClick={() => tracker.handleSave(asset)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[11px] font-bold transition-colors ${
              tracker.isSaved(asset)
                ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-600'
                : 'bg-gray-100 dark:bg-gray-800 text-gray-500 hover:text-amber-600'
            }`}
          >
            <Bookmark size={12} /> {tracker.isSaved(asset) ? 'Saved' : 'Save'}
          </button>
        </div>
      </div>

      {asset.sample && (
        <NoteBanner tone="amber">
          This is a <b>sample/demo row</b>. Its numbers are illustrative with provenance Sample (confidence 50%) — not
          real marketplace figures. Import your own portfolio to replace demo rows with observed data.
        </NoteBanner>
      )}

      <div className="grid lg:grid-cols-5 gap-4">
        {/* Preview */}
        <div className="lg:col-span-3 rounded-2xl overflow-hidden bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
          <div className="relative">
            <img src={thumb} alt={asset.title} className="w-full max-h-[22rem] object-cover" />
            <div className="absolute top-2 left-2 flex flex-wrap gap-1">
              {asset.sample && <span className="px-1.5 py-0.5 rounded-md bg-gray-800/80 text-gray-200 text-[9px] font-bold uppercase">Sample</span>}
              {asset.ai === 'ai' && <span className="px-1.5 py-0.5 rounded-md bg-violet-600/80 text-white text-[9px] font-bold uppercase">AI</span>}
              {asset.ai === 'non-ai' && <span className="px-1.5 py-0.5 rounded-md bg-emerald-600/80 text-white text-[9px] font-bold uppercase">Human-made</span>}
            </div>
          </div>
          <div className="p-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <h2 className="text-base font-extrabold leading-tight">{asset.title}</h2>
                <p className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 mt-1 flex items-center gap-1">
                  <span className="inline-flex items-center gap-1 text-green-600 dark:text-green-400"><User size={11} /> {asset.contributor}</span>
                  <span>· {asset.id}</span>
                </p>
              </div>
              <span className="text-[10px] text-gray-400">{asset.firstSeen ? 'Seen since ' + asset.firstSeen : ''}</span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-[10px] font-bold text-gray-600 dark:text-gray-300">
                <TypeIcon size={11} className="text-green-500" /> {asset.contentType}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-green-50 dark:bg-green-900/20 text-[10px] font-bold text-green-700 dark:text-green-300">
                {asset.category}
              </span>
              {asset.url && (
                <a href={asset.url} target="_blank" rel="noopener noreferrer" className="px-2 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-[10px] font-bold text-gray-600 dark:text-gray-300 hover:text-green-600">
                  Open asset page
                </a>
              )}
            </div>

            {(asset.keywords || []).length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(asset.keywords || []).map((k) => (
                  <span key={k} className="px-2 py-1 rounded-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[10px] font-bold text-gray-500">
                    {k}
                  </span>
                ))}
              </div>
            )}

            <p className="mt-4 text-[9px] text-gray-400 dark:text-gray-600 leading-relaxed">
              Provenance: <span className="font-bold">{asset.sample ? 'Sample / Imported (confidence 50%)' : 'Observed / Imported (from your own portfolio)'}</span> — we
              never scrape or fabricate real Adobe Stock counts.
            </p>
          </div>
        </div>

        {/* Performance panel */}
        <div className="lg:col-span-2 space-y-4">
          <IntelCard title="Performance" subtitle="Observed data or sample demo" action={<ProvenanceTag source={asset.sample ? 'estimated' : 'imported'} />}>
            <div className="space-y-3">
              <StatRow icon={<CreditCard size={12} />} label="Downloads" value={perf.downloads.toLocaleString()} accent />
              <StatRow icon={<Activity size={12} />} label="Last 7 days" value={'+' + perf.d7} />
              <StatRow icon={<Activity size={12} />} label="Last 30 days" value={'+' + perf.d30} />
              <StatRow icon={<TrendingUp size={12} />} label="Growth vs last snapshot" value={(perf.growth >= 0 ? '+' : '') + perf.growth} green={perf.growth >= 0} />
              <div className="flex items-center justify-between pt-1 border-t border-gray-100 dark:border-gray-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Momentum</span>
                {asset.trend && <MomentumBadge m={asset.trend} />}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Velocity</span>
                <span className="text-[10px] font-extrabold tabular-nums">{perf.velocity}%</span>
              </div>
            </div>
          </IntelCard>

          <IntelCard title="Download history" subtitle={snaps.length + ' of your observations + sample series'} action={
            <span className="inline-flex items-center gap-1 text-[9px] font-bold text-gray-400"><InfoTip text="Line from the built-in series plus snapshots you record below. Sample rows: not real numbers." /></span>
          }>
            <SnapshotsChart points={chartPoints} />
            {currentUser?.uid && (
              <div className="mt-3 flex items-center gap-1.5">
                <input
                  type="number"
                  min="0"
                  value={snapVal}
                  onChange={(e) => setSnapVal(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && recordSnapshot()}
                  placeholder="Observed downloads…"
                  className="flex-1 min-w-0 text-[11px] font-semibold px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 focus:border-green-400 outline-none"
                />
                <button
                  onClick={recordSnapshot}
                  className="px-3 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[10px] font-bold transition-colors"
                >
                  Record
                </button>
              </div>
            )}
            {snaps.length > 0 && (
              <ul className="mt-3 space-y-1">
                {snaps.slice(0, 5).map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2 text-[10px] text-gray-600 dark:text-gray-300">
                    <span className="tabular-nums">{s.downloads.toLocaleString()} downloads · {fmtDate(s.createdAt)}</span>
                    <button onClick={() => removeSnap(s.id)} className="text-gray-300 hover:text-red-500 dark:text-gray-600 transition-colors">×</button>
                  </li>
                ))}
              </ul>
            )}
          </IntelCard>
        </div>
      </div>

      {/* AI analysis */}
      <IntelCard
        title="AI Performance Analysis"
        subtitle={'Costs 1 credit · real asset -> observed data -> AI reasoning'}
        action={<ProvenanceTag source="ai_insight" />}
      >
        {aiOff ? (
          <p className="text-xs text-gray-500 dark:text-gray-400">
            <b>AI analysis is disabled</b> by the site admin.
          </p>
        ) : (
        <>
        <NoteBanner tone="blue">
          The model reasons over this asset's labelled data only. It marks its own inferences and will flag sample data
          as sample. It never claims real marketplace numbers and does not speak for Adobe.
        </NoteBanner>
        <div className="mt-3 flex items-center gap-2 flex-wrap">
          <button
            onClick={runAi}
            disabled={aiBusy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white text-[11px] font-bold transition-colors"
          >
            {aiBusy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
            {aiBusy ? 'Analyzing…' : 'Run AI performance analysis'}
          </button>
          <span className="text-[9px] text-gray-400">Uses your configured AI provider keys.</span>
        </div>

        {ai && (
          <div className="mt-3 space-y-2">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.18em]">
              AI Insight · via {ai.provider}{ai.fallback ? ' (fallback)' : ''}
            </p>
            <div className="rounded-xl border border-gray-100 dark:border-gray-800 px-3 py-2.5">
              <p className="text-[12px] leading-relaxed text-gray-700 dark:text-gray-300">{ai.answer}</p>
            </div>
            <div className="grid md:grid-cols-2 gap-2">
              <PromptList icon={Sparkles} title="From the data" items={ai.dataDriven} tone="green" />
              <PromptList icon={Sparkles} title="AI inferences" items={ai.inferences} tone="amber" />
              <PromptList icon={Sparkles} title="Recommendations" items={ai.recommendations} tone="sky" />
              <PromptList icon={Sparkles} title="Avoid" items={ai.avoid} tone="red" />
            </div>
          </div>
        )}
        </>
        )}
      </IntelCard>

      {/* Similar assets */}
      <IntelCard title="Similar assets" subtitle="By shared category / contributor / keywords" action={<ProvenanceTag source="computed" />}>
        {similar.length ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {similar.map(({ asset: s, hits }) => (
              <button
                key={s.id}
                onClick={() => window.location.hash = 'asset-' + encodeURIComponent(s.id)}
                className="text-left rounded-xl overflow-hidden border border-gray-100 dark:border-gray-800 hover:border-green-400/60 transition-colors group"
                title="Open this asset"
              >
                <img src={s.thumbUrl || placeholderThumb(s)} alt={s.title} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                <div className="p-2">
                  <p className="text-[10px] font-extrabold leading-tight truncate">{s.title}</p>
                  <p className="text-[9px] text-gray-400 mt-0.5">{statusFor(s).downloads.toLocaleString()} downloads · {hits} SIMILAR MATCH{hits === 1 ? '' : 'ES'}</p>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <EmptyState icon={<Trophy size={20} />} title="No close matches" note="Import more assets to surface similar ones." />
        )}
      </IntelCard>

      <p className="text-[9px] text-gray-400 dark:text-gray-600 text-center leading-relaxed">
        Asset Tracker is an independent research tool. Data provenance is always shown; sample rows are clearly demo,
        and user-imported rows reflect the user's own observed figures. Not affiliated with Adobe or any marketplace.
      </p>
    </div>
  );
}

function StatRow({ icon, label, value, accent, green }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
        <span className={`${accent ? 'text-green-500' : 'text-gray-300 dark:text-gray-600'}`}>{icon}</span>
        {label}
      </span>
      <span className={`text-[11px] font-extrabold tabular-nums ${green === false ? 'text-red-500' : green ? 'text-green-600 dark:text-green-400' : 'text-gray-800 dark:text-gray-200'}`}>
        {value}
      </span>
    </div>
  );
}