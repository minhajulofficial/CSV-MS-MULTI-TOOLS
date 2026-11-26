/* eslint-disable no-unused-vars */
import { doc, getDoc, setDoc, updateDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';

const FLOWAI_DOC = doc(db, 'settings', 'flowai');

export const DEFAULT_FLOWAI = {
  enabled: true,
  accessLevel: 'free',
  sections: {
    subscriptions: true,
    extensions: true,
    externalTools: true,
  },
  subscriptions: [
    {
      id: 'google-ai-pro-12',
      title: 'Google AI Pro — 12 Months',
      months: 12,
      price: 1990,
      currency: 'BDT',
      priceUsd: 18,
      features: ['Gemini 2.5 Pro unlimited', '2 TB Google One storage', 'NotebookLM Pro', 'Priority support'],
      description: 'Official Google AI Pro subscription for 12 months. Instant delivery via email.',
      videoUrl: '',
      logoUrl: '',
      enabled: true,
      featured: true,
      order: 1,
    },
    {
      id: 'google-ai-pro-18',
      title: 'Google AI Pro — 18 Months',
      months: 18,
      price: 2790,
      currency: 'BDT',
      priceUsd: 25,
      features: ['Gemini 2.5 Pro unlimited', '2 TB Google One storage', 'NotebookLM Pro', 'Priority support', 'Extra 6 months bonus'],
      description: 'Best value — 18 months Google AI Pro with bonus period.',
      videoUrl: '',
      logoUrl: '',
      enabled: true,
      featured: false,
      order: 2,
    },
  ],
  extensions: [
    {
      id: 'flow-ext-automation',
      name: 'Flow Automation Extension',
      description: 'Automate your stock workflow with one click.',
      features: ['Batch upload', 'Auto-tagging', 'One-click publish'],
      howToUse: 'Install from Chrome Web Store, login with your CSVTree account, and enable Flow AI Pro.',
      videoUrl: '',
      downloadUrl: '',
      iconUrl: '',
      logoUrl: '',
      enabled: true,
      order: 1,
    },
  ],
  externalTools: [
    {
      id: 'flow-tool-1',
      name: 'Flow External Tool',
      url: '',
      description: 'External AI tool linked for Flow users.',
      features: ['External API', 'Fast processing'],
      howToUse: 'Click the link to open the external tool.',
      videoUrl: '',
      iconUrl: '',
      logoUrl: '',
      enabled: true,
      order: 1,
    },
  ],
  checkoutConfig: {
    currency: 'BDT',
    instructions: 'Send money via bKash/Nagad and submit your transaction ID. Admin will verify within 2 hours.',
    methods: {
      bkash: { enabled: true, number: '01537373511', label: 'bKash' },
      nagad: { enabled: true, number: '01537373511', label: 'Nagad' },
    },
  },
};

/**
 * Shared merge for Firestore data -> full config. getFlowAiConfig and
 * subscribeFlowAiConfig MUST stay in sync: previously only get merged
 * `sections` / `checkoutConfig` (with its payment methods), so a live
 * snapshot could deliver a checkoutConfig without methods and the
 * checkout page showed "No payment methods enabled" while a fresh
 * getFlowAiConfig showed the defaults.
 */
export function mergeFlowAiConfig(data) {
  const d = data || {};
  return {
    ...DEFAULT_FLOWAI,
    ...d,
    sections: { ...DEFAULT_FLOWAI.sections, ...(d.sections || {}) },
    subscriptions: Array.isArray(d.subscriptions) ? d.subscriptions : DEFAULT_FLOWAI.subscriptions,
    extensions: Array.isArray(d.extensions) ? d.extensions : DEFAULT_FLOWAI.extensions,
    externalTools: Array.isArray(d.externalTools) ? d.externalTools : DEFAULT_FLOWAI.externalTools,
    checkoutConfig: {
      ...DEFAULT_FLOWAI.checkoutConfig,
      ...(d.checkoutConfig || {}),
      methods: { ...DEFAULT_FLOWAI.checkoutConfig.methods, ...(d.checkoutConfig?.methods || {}) },
    },
  };
}

/**
 * Normalise a video URL for embedding. Admins paste YouTube watch /
 * Shorts / youtu.be links; a raw watch URL in an <iframe> renders a
 * blank/error page, so convert to /embed/. Already-embedded URLs and
 * non-YouTube URLs pass through unchanged.
 */
export function toEmbedUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    const host = u.hostname.replace(/^www\./, '');
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = u.pathname.slice(1).split('/')[0] || '';
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      if (u.pathname === '/watch') {
        videoId = u.searchParams.get('v') || '';
      } else if (u.pathname.startsWith('/embed/')) {
        return trimmed;
      } else if (u.pathname.startsWith('/shorts/') || u.pathname.startsWith('/live/')) {
        videoId = u.pathname.split('/').filter(Boolean)[1] || '';
      }
    }
    if (videoId) {
      const start = u.searchParams.get('start');
      const startParam = start && /^\d+$/.test(start) ? `?start=${start}` : '';
      return `https://www.youtube.com/embed/${videoId}${startParam}`;
    }
  } catch {
    // Not a parseable URL — return as-is.
  }
  return trimmed;
}

/**
 * Usable outbound link for an external tool (or any item with
 * externalLink/url). Rejects empty, non-http(s) and example.com
 * placeholder links — the same rule the hub used inline before.
 * Returns '' when there is no usable link.
 */
export function getUsableExternalLink(item) {
  const rawLink = ((item?.externalLink || item?.url) || '').trim();
  if (/^https?:\/\//i.test(rawLink) && !/^https?:\/\/(www\.)?example\.com\/?$/i.test(rawLink)) return rawLink;
  return '';
}

export async function getFlowAiConfig() {
  try {
    const snap = await getDoc(FLOWAI_DOC);
    if (!snap.exists()) return DEFAULT_FLOWAI;
    return mergeFlowAiConfig(snap.data());
  } catch {
    return DEFAULT_FLOWAI;
  }
}

export function subscribeFlowAiConfig(callback, onError) {
  return onSnapshot(
    FLOWAI_DOC,
    (snap) => {
      if (!snap.exists()) callback(DEFAULT_FLOWAI);
      else callback(mergeFlowAiConfig(snap.data()));
    },
    (err) => {
      // D4: without an error callback a Firestore failure left the hub
      // on its skeleton forever. Report it so the caller can show an
      // error state; fall back to defaults only for callers that did
      // not supply an error handler.
      if (typeof onError === 'function') onError(err);
      else callback(DEFAULT_FLOWAI);
    },
  );
}

export async function saveFlowAiConfig(patch) {
  const current = await getFlowAiConfig();
  const next = { ...current, ...patch };
  await setDoc(FLOWAI_DOC, next, { merge: true });
  return next;
}

export async function saveFlowAiSubscriptions(subscriptions) {
  await setDoc(FLOWAI_DOC, { subscriptions }, { merge: true });
}

export async function saveFlowAiExtensions(extensions) {
  await setDoc(FLOWAI_DOC, { extensions }, { merge: true });
}

export async function saveFlowAiExternalTools(externalTools) {
  await setDoc(FLOWAI_DOC, { externalTools }, { merge: true });
}

export async function uploadFlowAiImage(file, folder = 'flowai') {
  if (!file) throw new Error('No file');
  const { getSupabase, SUPABASE_BUCKET, isSupabaseConfigured } = await import('../lib/supabase');
  if (!isSupabaseConfigured()) throw new Error('Supabase not configured. Set REACT_APP_SUPABASE_URL and REACT_APP_SUPABASE_ANON_KEY.');
  const supabase = getSupabase();
  if (!supabase) throw new Error('Supabase client not available');
  const ext = (file.name.split('.').pop() || 'png').toLowerCase();
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from(SUPABASE_BUCKET).upload(path, file, { contentType: file.type || 'image/png', upsert: true, cacheControl: '3600' });
  if (error) throw error;
  const { data } = supabase.storage.from(SUPABASE_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}
