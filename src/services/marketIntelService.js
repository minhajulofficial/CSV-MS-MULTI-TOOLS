// Microstock Intelligence - service layer.
//
// Responsibilities:
//   - merge live admin config (settings/app.marketIntel) with defaults
//   - normalize the compact seed signal library into labelled signals
//   - Firestore persistence for user-owned research (history, projects,
//     saved ideas, exports) - all docs carry uid + timestamps and are
//     locked down in firestore.rules
//   - credit charging for AI-heavy actions (costs admin-configurable)

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { consumeCredits, isAdmin, recordHistory } from './userService';
import { signalsFrom, computeOpportunity } from './intelScoring';
import { INTEL_NICHES, INTEL_KEYWORDS, INTEL_DATASET_META } from '../data/marketIntel/intelSeed';

// ------------------------------------------------------------- config
import { MARKET_INTEL_CONFIG_DEFAULTS } from './intelProviders';
export { MARKET_INTEL_CONFIG_DEFAULTS };

export function marketIntelConfig(settings) {
  const raw = settings?.marketIntel || {};
  const cfg = { ...MARKET_INTEL_CONFIG_DEFAULTS };
  if (raw.enabled != null) cfg.enabled = raw.enabled;
  if (raw.ai) cfg.ai = { ...cfg.ai, ...raw.ai };
  if (raw.credits) cfg.credits = { ...cfg.credits, ...raw.credits };
  if (raw.scoring) {
    cfg.scoring = {
      weights: { ...cfg.scoring.weights, ...(raw.scoring.weights || {}) },
      thresholds: { ...cfg.scoring.thresholds, ...(raw.scoring.thresholds || {}) },
    };
  }
  if (raw.features) cfg.features = { ...cfg.features, ...raw.features };
  return cfg;
}

export function featureEnabled(settings, key) {
  return marketIntelConfig(settings).features[key] !== false;
}

export function intelCreditCost(settings, action) {
  return Number(marketIntelConfig(settings).credits[action]) || 0;
}

// ------------------------------------------------- normalization
function sourceMeta(src, confidence) {
  return { source: src || 'estimated', confidence: confidence || 0.65 };
}

function normalizeGap(g) {
  return {
    title: g.t,
    demandSignal: g.d,
    competitionSignal: g.c,
    content: g.content,
    style: g.style,
    orientation: g.ori,
    keywords: g.kw || [],
  };
}

function baseSignals(n) {
  const meta = sourceMeta(n.src, n.conf);
  const s = signalsFrom(
    { demand: n.demand, trend: n.trend, competition: n.comp, saturation: n.sat, seasonality: n.season, contentGap: n.demand - n.comp },
    meta,
  );
  return s;
}

export function normalizeNiche(n, config) {
  const signals = baseSignals(n);
  const opp = computeOpportunity(signals, config?.scoring);
  return {
    id: n.id,
    name: n.name,
    momentum: n.mom,
    whyMatters: n.why,
    subNiches: n.subs || [],
    assetTypes: n.assets || [],
    aiNonAi: n.ain || 'both',
    gaps: (n.gaps || []).map(normalizeGap),
    signals,
    opportunity: opp,
    data: { source: n.src || 'estimated', confidence: n.conf || 0.65, reviewed: INTEL_DATASET_META.reviewed },
  };
}

export function normalizeKeyword(k, config) {
  const signals = baseSignals(k);
  const opp = computeOpportunity(signals, config?.scoring);
  return {
    word: k.word,
    momentum: k.mom,
    concept: k.concept,
    contentTypes: k.types || ['photo'],
    clusters: k.clusters || {},
    signals,
    opportunity: opp,
    data: { source: k.src || 'estimated', confidence: k.conf || 0.65, reviewed: INTEL_DATASET_META.reviewed },
  };
}

export function allNiches(config) {
  return INTEL_NICHES.map((n) => normalizeNiche(n, config));
}

export function allKeywords(config) {
  return INTEL_KEYWORDS.map((k) => normalizeKeyword(k, config));
}

export function findNiche(queryText, config) {
  const q = (queryText || '').trim().toLowerCase();
  if (!q) return null;
  const niches = allNiches(config);
  return (
    niches.find((n) => n.name.toLowerCase().includes(q) || n.id === q) ||
    niches.find((n) => n.subNiches.some((s) => s.toLowerCase().includes(q))) ||
    null
  );
}

export function searchKeywords(queryText, config) {
  const q = (queryText || '').trim().toLowerCase();
  const list = allKeywords(config);
  if (!q) return list;
  return list.filter(
    (k) =>
      k.word.toLowerCase().includes(q) ||
      Object.values(k.clusters || {}).some((arr) => (arr || []).some((s) => s.toLowerCase().includes(q))),
  );
}

// ------------------------------------------------ Firestore persistence
const researchColl = (uid) => collection(db, 'users', uid, 'research_history');
const projectColl = (uid) => collection(db, 'users', uid, 'research_projects');
const ideaColl = (uid) => collection(db, 'users', uid, 'saved_ideas');
const exportColl = (uid) => collection(db, 'users', uid, 'research_exports');

async function addOwned(collRef, data) {
  const ref = await addDoc(collRef, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  return ref.id;
}

export function subscribeResearchHistory(uid, cb) {
  return onSnapshot(query(researchColl(uid), orderBy('createdAt', 'desc')), cb);
}

export async function listResearchHistory(uid) {
  const snap = await getDocs(query(researchColl(uid), orderBy('createdAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function addResearch(uid, entry) {
  return addOwned(researchColl(uid), { uid, ...entry });
}

export async function deleteResearch(uid, id) {
  await deleteDoc(doc(researchColl(uid), id));
}

export function subscribeProjects(uid, cb) {
  return onSnapshot(query(projectColl(uid), orderBy('updatedAt', 'desc')), cb);
}

export async function listProjects(uid) {
  const snap = await getDocs(query(projectColl(uid), orderBy('updatedAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function createProject(uid, { name, description = '', notes = '' }) {
  return addOwned(projectColl(uid), { uid, name, description, notes, items: [] });
}

export async function updateProject(uid, id, patch) {
  await updateDoc(doc(projectColl(uid), id), { ...patch, updatedAt: serverTimestamp() });
}

export async function deleteProject(uid, id) {
  await deleteDoc(doc(projectColl(uid), id));
}

export function subscribeSavedIdeas(uid, cb) {
  return onSnapshot(query(ideaColl(uid), orderBy('createdAt', 'desc')), cb);
}

export async function addSavedIdea(uid, idea) {
  return addOwned(ideaColl(uid), { uid, idea });
}

export async function deleteSavedIdea(uid, id) {
  await deleteDoc(doc(ideaColl(uid), id));
}

export async function listExports(uid) {
  const snap = await getDocs(query(exportColl(uid), orderBy('createdAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export function subscribeExports(uid, cb) {
  return onSnapshot(query(exportColl(uid), orderBy('createdAt', 'desc')), cb);
}

export async function addExportRecord(uid, { type, format, summary, fileName, content = null }) {
  return addOwned(exportColl(uid), { uid, type, format, summary, fileName, content });
}

// Sub-collection helpers for project notes/items (kept simple; items are
// stored inline on the project doc so no composite indexes are needed).
export async function getProject(uid, id) {
  const snap = await getDoc(doc(projectColl(uid), id));
  return snap.exists() ? { id, ...snap.data() } : null;
}

// ------------------------------------------------------------ credits
export const INTEL_CREDIT_ACTIONS = [
  'keywordResearch',
  'nicheAnalysis',
  'imageAnalysis',
  'aiAnalyst',
  'contentIdeas',
  'promptGeneration',
  'metadataGeneration',
  'pdfReport',
];

/**
 * Charge for an AI/research action using the admin-configurable cost.
 * Admins are never charged. Returns true when allowed (charged or free).
 */
export async function chargeIntelAction({ user, settings, action, meta = {} }) {
  const cost = intelCreditCost(settings, action);
  if (cost <= 0) return { allowed: true, cost: 0 };
  if (!user?.uid) return { allowed: false, cost, reason: 'sign-in-required' };
  if (isAdmin(user)) return { allowed: true, cost: 0 };
  const credits = user?.credits ?? 0;
  if (credits < cost) return { allowed: false, cost, reason: 'out-of-credits' };
  await consumeCredits(user.uid, cost);
  recordHistory(user.uid, { kind: 'market-intel', action, cost, ...meta }).catch(() => {});
  return { allowed: true, cost };
}

// Convenience read of a persisted research doc (used by reopen).
export async function getResearchDoc(uid, id) {
  const snap = await getDoc(doc(researchColl(uid), id));
  return snap.exists() ? { id, ...snap.data() } : null;
}