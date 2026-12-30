import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  addDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  deleteDoc,
  serverTimestamp,
  increment,
  onSnapshot,
  deleteField,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { DEFAULT_SITE_THEME } from './siteTheme.js';
import {
  notifyPlanExpired,
  notifyLowCredits,
  notifyCreditReset,
  notifyPlanActivated,
} from './notificationService';

import {
  SUPER_ADMIN_EMAIL,
  ADMIN_EMAIL,
  normalizeEmail,
  emailOf,
  isSuperAdmin,
  validateNewAdminEmail,
  resolveAdminRole,
  canManageAdmins,
} from './adminRoles';

export { SUPER_ADMIN_EMAIL, ADMIN_EMAIL, isSuperAdmin, canManageAdmins };

// ── Admin roles (Super Admin + Admins) ──────────────────────────────
// Super Admin: hardcoded email, full access, can add/remove Admins,
// can never be removed. Admins: Firestore `admins/{lowercaseEmail}`
// docs, writable only by the Super Admin (firestore.rules). The
// client cache below holds admin emails this session has verified
// (own role check + the Super Admin's management list) so the many
// synchronous isAdmin(currentUser) call sites keep working. The
// cache is a UI convenience only — Firestore rules and the api/*
// endpoints re-verify from the auth token, never from the client.
const knownAdminEmails = new Set();

export function rememberAdminEmail(email, isAdminFlag) {
  const normalized = normalizeEmail(email);
  if (!normalized || normalized === SUPER_ADMIN_EMAIL) return;
  if (isAdminFlag) knownAdminEmails.add(normalized);
  else knownAdminEmails.delete(normalized);
}

export function clearKnownAdminEmails() {
  knownAdminEmails.clear();
}

/**
 * Live-subscribe to the signed-in user's own admin doc.
 * Calls onRole('superadmin' | 'admin' | null). Super Admin resolves
 * synchronously with no Firestore read (never locked out by an
 * outage). Lookup errors fail closed to null. Returns unsubscribe.
 */
export function subscribeToOwnAdminRole(user, onRole, onError) {
  const email = emailOf(user);
  if (!email) { onRole(null); return () => {}; }
  if (email === SUPER_ADMIN_EMAIL) { onRole('superadmin'); return () => {}; }
  return onSnapshot(
    doc(db, 'admins', email),
    (snap) => {
      const role = snap.exists() ? 'admin' : null;
      rememberAdminEmail(email, role === 'admin');
      onRole(role);
    },
    (err) => {
      rememberAdminEmail(email, false);
      onRole(null);
      if (onError) onError(err);
    },
  );
}

/** Super Admin only (rules enforce): list all Admin docs. */
export async function listAdmins() {
  const snap = await getDocs(collection(db, 'admins'));
  const admins = [];
  snap.forEach((d) => {
    const data = d.data() || {};
    admins.push({
      email: normalizeEmail(data.email || d.id),
      addedBy: data.addedBy || '',
      addedAt: data.addedAt || null,
    });
  });
  admins.sort((a, b) => a.email.localeCompare(b.email));
  admins.forEach((a) => rememberAdminEmail(a.email, true));
  return admins;
}

/**
 * Super Admin only (rules enforce; this guard is defence-in-depth).
 * Validates format/dedupe/superadmin before writing admins/{email}.
 */
export async function addAdmin(actorUser, value, existingEmails = []) {
  if (!canManageAdmins(actorUser)) {
    throw new Error('Only the Super Admin can add Admins.');
  }
  const check = validateNewAdminEmail(value, existingEmails);
  if (!check.ok) throw new Error(check.error);
  await setDoc(doc(db, 'admins', check.email), {
    email: check.email,
    role: 'admin',
    addedBy: emailOf(actorUser),
    addedAt: serverTimestamp(),
  });
  rememberAdminEmail(check.email, true);
  return check.email;
}

/** Super Admin only. The Super Admin email can never be removed. */
export async function removeAdmin(actorUser, value) {
  if (!canManageAdmins(actorUser)) {
    throw new Error('Only the Super Admin can remove Admins.');
  }
  const email = normalizeEmail(value);
  if (email === SUPER_ADMIN_EMAIL) {
    throw new Error('The Super Admin cannot be removed.');
  }
  await deleteDoc(doc(db, 'admins', email));
  rememberAdminEmail(email, false);
  return email;
}

export const DEFAULT_NEW_USER_CREDITS = 50;
export const DEFAULT_GENERATION_COST = 1;

// Canonical list of tool keys used everywhere (admin panel, gating hook,
// Topbar dropdown). Keep in sync with src/pages/Tool*.jsx routes.
export const TOOL_KEYS = ['generator', 'bgRemover', 'upscaler', 'converter', 'bento', 'palette', 'ascii', 'stockBuilder', 'promptGenerator', 'aiLabelRemover', 'ditherStudio', 'halftoneStudio',   'flowAiPro', 'adobeTracker', 'epsToJpg', 'svgVectorizer', 'usefulLinks', 'iconBuilder', 'vectorizerPro', 'keywordTool', 'backgroundMaker', 'knitStudio', 'creativeStudio', 'studio3d', 'animationStudio', 'mapCreator', 'videoUpscaler', 'imageToPsd', 'pdfTools', 'videoMaker', 'cartoonStory', 'businessAdImage'];

export const TOOL_META = {
  generator:  { label: 'Metadata Generator', route: '/tools/generator', tagline: 'Batch-generate accurate titles, keywords and descriptions for your stock uploads.' },
  bgRemover:  { label: 'Background Remover', route: '/tools/bg-remover', tagline: 'Cut out backgrounds in one click — perfect for product shots.' },
  upscaler:   { label: 'Image Upscaler', route: '/tools/upscaler', tagline: 'Upscale photos 2×–6× free — Fast in your browser or AI Real-ESRGAN, print-ready results.' },
  converter:  { label: 'File Converter', route: '/tools/converter', tagline: 'Convert JPG, PNG, WebP and more between formats in bulk.' },
  bento:      { label: 'Bento Builder', route: '/tools/bento', tagline: 'Design clean bento grids from your best images.' },
  palette:    { label: 'Color Palette', route: '/tools/palette', tagline: 'Extract professional palettes and JSON schemes from any image.' },
  ascii:      { label: 'ASCII Vision', route: '/tools/ascii', tagline: 'Turn images into shareable ASCII art instantly.' },
  stockBuilder: { label: 'Stock Image Builder', route: '/tools/stock-builder', tagline: 'Compose sellable stock images with props, poses and layouts.' },
  promptGenerator: { label: 'AI Prompt Generator', route: '/tools/prompt-generator', tagline: 'Generate production-ready AI image prompts for microstock platforms.' },
  aiLabelRemover: { label: 'AI Label Remover', route: '/tools/ai-label-remover', tagline: 'Strip C2PA, XMP, EXIF and PNG metadata losslessly, right in your browser.' },
  ditherStudio: { label: 'Dither Studio', route: '/tools/dither-studio', tagline: 'Premium image dithering — thresholds, Bayer, error diffusion, scanlines and dot halftone.' },
  halftoneStudio: { label: 'Halftone Studio', route: '/tools/halftone-studio', tagline: 'Professional halftone & stippling — amplitude-modulated dot grids and threshold matrices.' },
  flowAiPro:    { label: 'Flow AI Pro', route: '/tools/flow-ai-pro', tagline: 'Google AI Pro subscriptions, premium extensions & external tools — all in one flow.' },
  adobeTracker: { label: 'Adobe Tracker', route: '/tools/adobe-tracker', tagline: 'Track Adobe Stock downloads, keywords and competitor portfolios.' },
  epsToJpg: { label: 'AI/EPS to JPG', route: '/tools/eps-to-jpg', tagline: 'Batch convert AI, EPS, PS and PDF files to full-color JPG using Ghostscript WASM — 100% client-side.' },
  svgVectorizer: { label: 'Magic Layer Pro', route: '/tools/svg-vectorizer', tagline: 'Turn images into fully layered, editable SVG and EPS — AI redraws shapes, gradients and live text; photos stay real.' },
  iconBuilder: { label: 'Icon Builder Pro', route: '/tools/icon-builder', tagline: 'Make stock-ready icon sets — line, solid, duotone, flat and circle styles; every generate is a new set; AI draws icons for any theme.' },
  vectorizerPro: { label: 'Vectorizer Pro', route: '/tools/vectorizer-pro', tagline: 'Turn any image into a clean, smooth, layered vector — full color, gradient, one color or silhouette; single or batch, SVG and EPS.' },
  keywordTool: { label: 'Keyword Tool', route: '/tools/keyword-tool', tagline: 'Competitor keyword analyser, keyword cleaner and Adobe Stock keyword explorer.' },
  backgroundMaker: { label: 'Background Maker', route: '/tools/background-maker', tagline: 'Procedural vector backgrounds with endless variations — SVG, PNG and JPG up to 8K, batch ZIP.' },
  knitStudio: { label: 'Knit Pattern Studio', route: '/tools/knit-studio', tagline: 'Image to knit / cross-stitch / pixel chart with legend — SVG, PNG and CSV.' },
  creativeStudio: { label: 'Creative Studio', route: '/tools/creative-studio', tagline: 'WebGL shader art — 15 presets, 6K stills and seamless 4K loop videos.' },
  studio3d: { label: '3D Studio', route: '/tools/3d-studio', tagline: 'SVG to 3D — PBR materials, transparent PNG up to 6K, GLB and turntable video.' },
  animationStudio: { label: 'Animation Studio', route: '/tools/animation-studio', tagline: 'Animate SVGs — MP4/WebM video, animated SVG and HTML5 export.' },
  mapCreator: { label: 'Map Creator', route: '/tools/map-creator', tagline: 'Vector world maps — highlights, markers, routes; SVG, PNG and animated video.' },
  videoUpscaler: { label: 'Video Upscaler', route: '/tools/video-upscaler', tagline: 'Upscale videos to 1080p, 2K or 4K in the browser, audio included.' },
  imageToPsd: { label: 'Image to PSD', route: '/tools/image-to-psd', tagline: 'Split images into editable Photoshop layers and download a layered PSD.' },
  cartoonStory: { label: 'Cartoon Story Maker', route: '/tools/cartoon-story', tagline: 'Bangla 2D cartoon story videos from your voice-over + SRT — characters, lip-sync, bubbles, MP4.' },
  videoMaker: { label: 'Video Maker', route: '/tools/video-maker', tagline: 'Reels, Shorts, stories & ads from 41 animated templates — MP4 in your browser.' },
  businessAdImage: { label: 'Business Ads Image Maker', route: '/tools/business-ad-image', tagline: 'Bangla business posters — food, organic, Eid offers, delivery, clothing & gadgets. PNG/JPG export.' },
  pdfTools: { label: 'PDF Tools', route: '/tools/pdf-tools', tagline: 'Merge, split, convert, watermark, number and compress PDFs — offline.' },
  usefulLinks: { label: 'Useful Links', route: '/tools/useful-links', tagline: 'Curated links to sites, tools and downloads the CSV Tree community finds useful.' },
};

// Default per-tool gating. accessLevel = 'free' | 'premium' | 'disabled'.
// cost is credits charged per successful run (0 = unlimited / free of charge).
// requireLogin gates the tool behind authentication regardless of cost; admin
// can flip individual tools to public if they ever want to expose one.
// uploadLimit is the maximum number of files allowed in the tool's batch
// queue per session (0 = unlimited). Only the tools listed in
// TOOLS_WITH_UPLOAD_LIMIT actually surface this in the admin UI — single-file
// tools (palette, ascii, bento, analyzer…) ignore it.
// fileExtDropdownEnabled (generator only) shows the "File ext" dropdown in
// the generator results header. Default ON; only an explicit false hides
// it — a settings doc written before this field existed keeps the dropdown.
// Editable live from the admin panel (Tools tab, generator card).
// order controls where the tool appears in the nav rail, the Topbar Tools
// dropdown and the marketing /tools page (lower = higher up). featured
// highlights the tool in those surfaces (star / ring). Both are editable
// live from the admin panel (Tools & Credits tab).
// Admin can override every value live from the admin panel.
// section: 'main' = sidebar menu, 'others' = Others Tools popup
export const DEFAULT_TOOLS = {
  generator:   { enabled: true, accessLevel: 'free', cost: 1, requireLogin: true, uploadLimit: 100, fileExtDropdownEnabled: true, order: 10, featured: true, section: 'main' },
  bgRemover:   { enabled: true, accessLevel: 'free', cost: 1, requireLogin: true, uploadLimit: 20,  order: 30, featured: false, section: 'main' },
  upscaler:    { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 35, featured: false, section: 'main' },
  converter:   { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, uploadLimit: 30,  order: 50, featured: false, section: 'convert' },
  bento:       { enabled: false, accessLevel: 'free', cost: 0, requireLogin: true, order: 60, featured: false, section: 'design' },
  palette:     { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 70, featured: false, section: 'design' },
  ascii:       { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 80, featured: false, section: 'design' },
  stockBuilder:{ enabled: true, accessLevel: 'free', cost: 0, requireLogin: false, order: 90, featured: false, section: 'main' },
  promptGenerator: { enabled: true, accessLevel: 'free', cost: 1, requireLogin: true, order: 100, featured: true, section: 'main' },
  aiLabelRemover: { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 75, featured: false, section: 'convert' },
  ditherStudio: { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 120, featured: false, section: 'design' },
  halftoneStudio: { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 121, featured: false, section: 'design' },
  flowAiPro:    { enabled: true, accessLevel: 'free', cost: 0, requireLogin: false, order: 15, featured: true, section: 'main' },
  adobeTracker: { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 130, featured: false, section: 'research' },
  epsToJpg:         { enabled: true,  accessLevel: 'free',     cost: 0, requireLogin: false, order: 55,  featured: false, section: 'convert' },
  // Magic Layer Pro — FREE offline OCR mode + AI REBUILD mode, 1 credit
  // per successful file in both modes (bgRemover precedent: browser-local
  // work still costs 1). Order 135 sits it after adobeTracker (130);
  // section 'others' matches the nav Others list.
  svgVectorizer:    { enabled: true,  accessLevel: 'free',     cost: 1, requireLogin: true,  uploadLimit: 20, order: 135, featured: false, section: 'design' },
  vectorizerPro:    { enabled: true,  accessLevel: 'free',     cost: 0, requireLogin: true,  uploadLimit: 50, order: 134, featured: true,  section: 'design' },
  iconBuilder:      { enabled: true,  accessLevel: 'free',     cost: 1, requireLogin: false, order: 136, featured: true,  section: 'main' },
  // Public directory — free, no sign-in, no cost. requireLogin: false
  // matters: ToolNav / useToolGate default requireLogin to true when a
  // tool has no registry entry, which showed this tool as locked to
  // signed-out users. Order 56 sits it with the other public 'others'
  // tools (epsToJpg 55); section 'others' matches the nav Others list.
  // Studio tools (Dec 2026) — all run fully in the browser, free by default.
  keywordTool: { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 131, featured: false, section: 'research' },
  backgroundMaker: { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 122, featured: false, section: 'design' },
  knitStudio: { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 123, featured: false, section: 'design' },
  creativeStudio: { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 124, featured: false, section: 'design' },
  studio3d: { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 125, featured: false, section: 'design' },
  animationStudio: { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 126, featured: false, section: 'design' },
  mapCreator: { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 127, featured: false, section: 'design' },
  videoUpscaler: { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 36, featured: false, section: 'main' },
  imageToPsd: { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 57, featured: false, section: 'convert' },
  cartoonStory: { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 21, featured: true, section: 'main' },
  videoMaker: { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 20, featured: true, section: 'main' },
  businessAdImage: { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 22, featured: true, section: 'main' },
  pdfTools: { enabled: true, accessLevel: 'free', cost: 0, requireLogin: true, order: 58, featured: false, section: 'convert' },
  usefulLinks:      { enabled: true,  accessLevel: 'free',     cost: 0, requireLogin: false, order: 56,  featured: false, section: 'research' },
};

// Effective sort order for a tool. Admin's `order` (from settings.tools)
// wins; otherwise the DEFAULT_TOOLS value; otherwise a high number so
// unknown tools sink to the bottom.
export function getToolOrder(settings, key) {
  const raw = settings?.tools?.[key]?.order;
  if (raw !== undefined && raw !== null && Number.isFinite(Number(raw))) return Number(raw);
  const def = DEFAULT_TOOLS[key];
  if (def && Number.isFinite(Number(def.order))) return Number(def.order);
  return 999;
}

// Effective section for a tool ('main' | 'others'). Admin's value wins.
// Sidebar groups. Admin picks one per tool (Tools tab → Group); the rail
// shows them in this order as collapsible dropdowns. 'main' and 'others'
// are the original two sections, so saved settings keep working.
export const NAV_GROUPS = [
  { id: 'main', label: 'Main Tools' },
  { id: 'ai', label: 'AI Tools' },
  { id: 'design', label: 'Design Studio' },
  { id: 'convert', label: 'Convert & Clean' },
  { id: 'research', label: 'Research' },
  { id: 'others', label: 'More Tools' },
];
const NAV_GROUP_IDS = NAV_GROUPS.map((g) => g.id);

export function getToolSection(settings, key) {
  const raw = settings?.tools?.[key]?.section;
  if (NAV_GROUP_IDS.includes(raw)) return raw;
  const def = DEFAULT_TOOLS[key];
  return def?.section || 'others';
}

// True when the admin has highlighted this tool (featured flag). Falls
// back to the DEFAULT_TOOLS value so brand-new tools light up sensibly.
export function isToolHighlighted(settings, key) {
  const def = DEFAULT_TOOLS[key] || {};
  const cfg = { ...def, ...(settings?.tools?.[key] || {}) };
  return !!cfg.featured;
}

// TOOL_KEYS sorted by the admin's `order` (stable by registry index).
// Every surface that lists tools (nav rail, dropdown, marketing page,
// admin editor) should use this so the admin's ordering is consistent.
export function sortedToolKeys(settings) {
  return TOOL_KEYS
    .map((key, index) => ({ key, index, order: getToolOrder(settings, key) }))
    .sort((a, b) => (a.order !== b.order ? a.order - b.order : a.index - b.index))
    .map((x) => x.key);
}

// ───── Stock Builder sub-tools (Admin → Tools → Stock Builder section) ─────
// Canonical list of the procedural generators bundled in the Stock
// Image Builder hub (src/pages/ToolStockBuilder.jsx). `id` is the stable
// key the hub's render switch uses and must never change; `label` is the
// admin-editable display name; `order` is the default tab order
// (lower = further left). The hub's icon map must list the same ids in
// the same order — tests pin that so the two lists cannot drift apart.
// Admin edits live in `settings.tools.stockBuilder.subTools`:
//   { [id]: { enabled, label, order } }
// — written by the Tools tab through the same settingsDraft / "Save
// settings" flow as every other tool. A missing subTools object behaves
// exactly like all-defaults (no migration, no crash on old settings).
export const STOCK_BUILDER_SUBTOOLS = [
  { id: 'mesh', label: 'Mesh Gradient', order: 0 },
  { id: 'waves', label: 'Fluid Waves', order: 1 },
  { id: 'pattern', label: 'Seamless Pattern', order: 2 },
  { id: 'neon', label: 'Neon Background', order: 3 },
  { id: 'neonfx', label: 'Neon FX', order: 3 },
  { id: 'poster', label: 'Abstract Poster', order: 4 },
  { id: 'orbit', label: 'Orbit Poster', order: 4 },
  { id: 'dark', label: 'Circuit Generator', order: 5 },
  { id: 'halftone', label: 'Y2K Halftone', order: 6 },
  { id: 'lightflare', label: 'Light Flare', order: 7 },
  { id: 'flarefx', label: 'Lens Flare FX', order: 7 },
  { id: 'stagefx', label: 'Stage FX', order: 8 },
  { id: 'spotlight', label: 'Spotlight', order: 9 },
  { id: 'star', label: 'Star Pattern', order: 10 },
  { id: 'heart', label: 'Heart Pattern', order: 10 },
  { id: 'frame', label: 'Frame Cutout', order: 11 },
  { id: 'letter', label: 'Cutout Letter', order: 12 },
  { id: 'bubble', label: 'Speech Bubble', order: 13 },
  { id: 'paper', label: 'Torn Paper', order: 14 },
  { id: 'sticky', label: 'Sticky Note', order: 15 },
  { id: 'badge', label: 'Text Badge', order: 16 },
  { id: 'seasonal', label: 'Occasion Studio', order: 0 },
  { id: 'texture', label: 'Texture Studio', order: 1 },
  { id: 'patternpro', label: 'Pattern Studio', order: 2 },
  { id: 'elements', label: 'Elements Studio', order: 11 },
  { id: 'templates', label: 'Template Studio', order: 17 },
  { id: 'scenes', label: 'Scene Illustrations', order: 18 },
  { id: 'lowpoly', label: 'Low Poly', order: 2 },
  { id: 'lineart', label: 'Line Art', order: 2 },
  { id: 'papercut', label: 'Paper Cut', order: 2 },
  { id: 'sunburst', label: 'Sunburst', order: 2 },
  { id: 'shapes', label: 'Abstract Shapes', order: 16 },
  { id: 'brush', label: 'Brush & Grunge', order: 16 },
];

// Hub categories (v2). Every id above belongs to exactly one group.
export const STOCK_BUILDER_GROUPS = [
  { id: 'occasions', label: 'Occasions', ids: ['seasonal'] },
  { id: 'backgrounds', label: 'Backgrounds', ids: ['texture', 'mesh', 'waves', 'lowpoly', 'lineart', 'papercut', 'sunburst', 'poster', 'orbit', 'dark'] },
  { id: 'light', label: 'Light & Neon', ids: ['neon', 'neonfx', 'lightflare', 'flarefx', 'stagefx', 'spotlight'] },
  { id: 'patterns', label: 'Patterns', ids: ['patternpro', 'pattern', 'star', 'heart'] },
  { id: 'paper', label: 'Paper & Stickers', ids: ['paper', 'sticky', 'bubble', 'letter'] },
  { id: 'elements', label: 'Frames & Elements', ids: ['elements', 'frame', 'badge', 'shapes', 'brush', 'halftone'] },
  { id: 'templates', label: 'Templates & Scenes', ids: ['templates', 'scenes'] },
]

/**
 * Effective Stock Builder sub-tool config for a settings object.
 * Missing / malformed entries fall back to the canonical defaults, so a
 * settings doc written before this feature (or a corrupt edit) behaves
 * exactly like all-enabled in hub order. Unknown saved ids are
 * ignored — they can never render, the hub only knows the canonical
 * ids. Returns a NEW array sorted by (order, canonical index), each
 * entry { id, label, enabled, order }.
 */
export function getStockBuilderSubTools(settings) {
  const saved = settings?.tools?.stockBuilder?.subTools;
  const savedObj = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  return STOCK_BUILDER_SUBTOOLS
    .map((def, index) => {
      const raw = savedObj[def.id];
      const cfg = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
      const orderRaw = Number(cfg.order);
      const label = typeof cfg.label === 'string' && cfg.label.trim() ? cfg.label.trim() : def.label;
      return {
        id: def.id,
        label,
        enabled: cfg.enabled !== false,
        order: Number.isFinite(orderRaw) ? orderRaw : def.order,
        index,
      };
    })
    .sort((a, b) => (a.order !== b.order ? a.order - b.order : a.index - b.index))
    .map(({ id, label, enabled, order }) => ({ id, label, enabled, order }));
}

/**
 * Sub-tools the current viewer may use in the hub. Admins see all
 * (disabled ones render muted with an "Off" badge so they can verify and
 * re-enable); everyone else sees only the enabled ones, in admin order.
 */
export function getVisibleStockBuilderSubTools(settings, isAdminUser) {
  const all = getStockBuilderSubTools(settings);
  return isAdminUser ? all : all.filter((t) => t.enabled);
}

/**
 * Which sub-tool the hub should show. Returns the requested id when it
 * is visible, otherwise the first visible tool, otherwise null (no tool
 * is visible — the hub shows its empty state instead of a blank page).
 */
export function resolveStockBuilderActive(visibleTools, activeId) {
  if (!Array.isArray(visibleTools) || visibleTools.length === 0) return null;
  if (visibleTools.some((t) => t.id === activeId)) return activeId;
  return visibleTools[0].id;
}

// Tools that have a batch / multi-file upload queue. Admin can edit
// `uploadLimit` for these from the Tools & Credits tab. Other tools
// either accept a single file or don't take an upload at all.
export const TOOLS_WITH_UPLOAD_LIMIT = ['generator', 'bgRemover', 'converter', 'svgVectorizer'];

/**
 * Effective upload limit for a tool. Returns `Infinity` when admin has
 * configured 0 / blank / negative ("unlimited"). Falls back to the
 * DEFAULT_TOOLS value when the saved settings doc doesn't have one.
 */
export function getToolUploadLimit(settings, toolKey) {
  const def = DEFAULT_TOOLS[toolKey];
  const fallback = def && Number.isFinite(def.uploadLimit) ? def.uploadLimit : Infinity;
  const raw = settings?.tools?.[toolKey]?.uploadLimit;
  if (raw === undefined || raw === null || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return Infinity;
  return Math.floor(n);
}

// Whether the generator results header shows the "File ext" dropdown
// (Admin → Tools → Metadata Generator card). Default ON: the stored
// tools.generator is spread over DEFAULT_TOOLS, so a settings doc written
// before this field existed still yields true and the dropdown keeps
// showing — matching the pre-removal behaviour. Only an explicit false
// hides it. The workbench reads this live via useSiteSettings, so the
// toggle applies the moment the admin saves (no redeploy).
export function isFileExtDropdownEnabled(settings) {
  const def = DEFAULT_TOOLS.generator || {};
  const cfg = { ...def, ...(settings?.tools?.generator || {}) };
  return cfg.fileExtDropdownEnabled !== false;
}

// REMOVED 2026-11-24 (all-in-one round): getUpscalerLink /
// getStockBuilderLink used to read the admin-configured external links
// (settings.header.upscaler / settings.header.stockBuilder). Both tools
// are internal now, so the helpers and their call sites are gone. Any
// leftover header.upscaler / header.stockBuilder values in old settings
// docs are ignored.


// Daily/monthly credit top-ups. mode='off' disables auto-reset entirely.
// Free vs premium amounts let the admin give paid users a bigger refill.
export const DEFAULT_CREDIT_RESET = {
  mode: 'monthly',     // 'off' | 'daily' | 'monthly'
  freeAmount: 50,      // credits topped up to per cycle for plan='free'
  premiumAmount: 1000, // credits topped up to per cycle for paid plans
  // When true, top-up *adds* the amount; when false, it sets the balance to
  // the amount (capped). 'set' is the typical "monthly allowance" model.
  strategy: 'set',     // 'set' | 'add'
};

export function isAdmin(user) {
  return resolveAdminRole(user, knownAdminEmails) !== null;
}

export function adminRoleOf(user) {
  return resolveAdminRole(user, knownAdminEmails);
}

// True when the user is on a paid plan (or is the admin). Admin counts as
// premium so they can preview locked/premium-gated options.
export function isPremium(userOrDoc) {
  if (!userOrDoc) return false;
  if (resolveAdminRole(userOrDoc, knownAdminEmails) !== null) return true;
  const plan = userOrDoc.plan;
  if (typeof plan === 'string' && plan.toLowerCase() !== 'free') return true;
  return false;
}

// API onboarding completion (API rebuild, PLAN §4.6 / §6 rule 3) —
// SERVER-SIDE ONLY. When a user finishes the API onboarding task, the
// server endpoint `api/onboarding-complete.js` verifies their stored keys
// and writes these fields on users/{uid}:
//   apiOnboardingComplete: boolean      — API tools unlock when true
//   apiOnboardingCompletedAt: timestamp — when the task was completed
//   apiOnboardingBonusGranted: number   — bonus credits granted (once)
// These fields are NEVER written from the client: a client-side writer
// would let anyone flip the flag in the console and mint the bonus.
// There is intentionally no client helper in this file that sets them —
// the credit side goes through the server endpoint, not grantCredits()
// called from the browser. A missing flag means incomplete (no
// grandfathering); admins bypass the lock.
//
// Trial + redeem grants (trial/redeem round) follow the same rule —
// written ONLY by the server ops in api/_lib/redeemTrial.js:
//   planSource: 'trial' | 'redeem' | null — how the current plan was
//     granted (cleared on expiry conversion; absent on older docs).
//   trialClaimedAt / trialEndsAt: ISO strings — one-trial-per-user
//     record (the server also keeps trialClaims/{uid}; clearing these
//     from a client cannot re-arm a trial).
//   everPaidOrPro / everPaidOrProAt / everPaidOrProSource: durable
//     "ever held a paid/Pro/trial/redeem plan" marker. Trial is for
//     new users only, so every non-free grant below sets it in the
//     SAME write as the plan (payment approval goes through
//     setUserPlan). Only a Super Admin full reset (server op
//     admin-codes action=reset-trial-eligibility) clears it, stamping
//     trialHistoryClearedAt. Never set/clear it from a user client.
// Client calls live in src/services/redeemTrial.js; this file only
// carries the settings defaults + expiry/reset guards in ensureUserDoc.
export async function ensureUserDoc(user) {
  if (!user) return null;
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  // Sign-in must never break on a transient settings-read failure, so
  // a failed read falls back to defaults HERE (and only here). Admin
  // paths use getAppSettings() directly, where a read error throws
  // instead of silently loading defaults as an editable draft.
  let settings;
  try {
    settings = await getAppSettings();
  } catch {
    settings = DEFAULT_SETTINGS;
  }
  if (!snap.exists()) {
    const initialCredits = settings.defaultCredits ?? DEFAULT_NEW_USER_CREDITS;
    const data = {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'User'),
      photoURL: user.photoURL || '',
      plan: 'free',
      everPaidOrPro: false,
      credits: initialCredits,
      creditsLifetime: initialCredits,
      creditsUsed: 0,
      generations: 0,
      blocked: false,
      lastCreditResetAt: serverTimestamp(),
      planStartedAt: serverTimestamp(),
      planExpiresAt: null,
      planRenewalReminderSent: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, data);
    return data;
  }
  const data = snap.data();
  const patch = {};
  if (data.credits === undefined) patch.credits = DEFAULT_NEW_USER_CREDITS;
  if (data.creditsLifetime === undefined) patch.creditsLifetime = patch.credits ?? DEFAULT_NEW_USER_CREDITS;
  if (data.creditsUsed === undefined) patch.creditsUsed = 0;
  if (data.generations === undefined) patch.generations = 0;
  if (data.plan === undefined) patch.plan = 'free';
  if (data.blocked === undefined) patch.blocked = false;
  if (data.planStartedAt === undefined) patch.planStartedAt = serverTimestamp();
  if (data.planExpiresAt === undefined) patch.planExpiresAt = null;
  if (data.planRenewalReminderSent === undefined) patch.planRenewalReminderSent = false;

  // Check if plan has expired — downgrade to free AND zero the balance
  // (pricing rebuild, PLAN12 §3.4). The reset clock restarts at conversion
  // so the free plan's monthly top-up resumes from next month, and the
  // per-plan reset below is skipped in the same call — it would read the
  // OLD plan's reset config and re-grant credits right after the zeroing.
  const userPlan = data.plan || 'free';
  let expiredNow = false;
  if (userPlan !== 'free') {
    const planDef = settings?.prices?.[userPlan] || {};
    const expiryDays = Number(planDef.expiryDays) || 0;
    // Trial/redeem grants carry a custom duration in planExpiresAt
    // that may differ from the plan def's expiryDays (e.g. a 3-day Pro
    // trial, or a code for a plan whose def was later set to
    // never-expire) — their expiry must not depend on the def.
    const sourceGrant = data.planSource === 'trial' || data.planSource === 'redeem';
    if ((expiryDays > 0 || sourceGrant) && data.planExpiresAt) {
      const expiresAt = toDateOrNull(data.planExpiresAt);
      if (expiresAt && new Date() >= expiresAt) {
        expiredNow = true;
        patch.plan = 'free';
        patch.planSource = null;
        patch.credits = 0;
        patch.planExpiresAt = null;
        patch.planRenewalReminderSent = false;
        patch.lastCreditResetAt = serverTimestamp();
        // Auto notification: plan expired
        notifyPlanExpired(user.uid, user.email, userPlan, settings).catch(() => {});
      }
    }
  }

  // Per-plan credit reset (skipped when the plan just expired — see above).
  // Also suppressed while a trial is running: if the admin picked a
  // monthly-reset plan (Scale/Student) as the trial plan, a calendar
  // boundary mid-trial would hard-reset the trial balance. The trial
  // grant already set the balance; expiry converts to Free + 0.
  const onTrial = data.planSource === 'trial' && userPlan !== 'free' && !expiredNow;
  const planDef = userPlan !== 'free' ? (settings?.prices?.[userPlan] || {}) : (settings?.freePlan || {});
  const resetPatch = (expiredNow || onTrial) ? {} : computeCreditResetPatch(data, {
    creditResetEnabled: planDef.creditResetEnabled,
    creditResetAmount: planDef.creditResetAmount,
    creditResetStrategy: planDef.creditResetStrategy,
  });
  if (resetPatch.lastCreditResetAt) {
    // Auto notification: credit reset
    const resetAmount = Number(planDef.creditResetAmount) || 0;
    if (resetAmount > 0) {
      notifyCreditReset(user.uid, user.email, resetAmount, settings).catch(() => {});
    }
  }
  Object.assign(patch, resetPatch);

  // Low credits notification (check after patch is computed)
  const finalCredits = patch.credits !== undefined ? patch.credits : (Number(data.credits) || 0);
  if (finalCredits > 0 && finalCredits <= 10) {
    // Only notify once per session to avoid spam
    const lowCreditKey = `csvtree_low_credit_notified_${user.uid}`;
    if (!sessionStorage.getItem(lowCreditKey)) {
      sessionStorage.setItem(lowCreditKey, '1');
      notifyLowCredits(user.uid, user.email, finalCredits, settings).catch(() => {});
    }
  }

  if (Object.keys(patch).length) {
    patch.updatedAt = serverTimestamp();
    try {
      await updateDoc(ref, patch);
    } catch {
      // Fail-soft (R2): once the published rules forbid owner edits of
      // plan/credits, the expiry-conversion / credit-reset patch above
      // is rules-denied. Sign-in must never break on it — the daily
      // expire-subscriptions cron performs the same conversion
      // server-side within a day. Return the unpatched doc rather
      // than echoing a patch that did not land.
      return data;
    }
    const echo = { ...data, ...patch };
    if (resetPatch.lastCreditResetAt) echo.lastCreditResetAt = new Date();
    return echo;
  }
  return data;
}

/**
 * Decide whether the user's credit balance should be topped up based on the
 * plan's credit reset config and the time of their last reset. Returns a
 * patch object suitable for `updateDoc` (possibly empty).
 * @param {object} user - user doc
 * @param {object} planConfig - per-plan config: { creditResetEnabled, creditResetAmount, creditResetStrategy }
 */
export function computeCreditResetPatch(user, planConfig) {
  if (!user || !planConfig || planConfig.creditResetEnabled === false) return {};
  const amount = Number(planConfig.creditResetAmount) || 0;
  if (amount <= 0) return {};
  const strategy = planConfig.creditResetStrategy || 'set';
  const now = new Date();
  const last = toDateOrNull(user.lastCreditResetAt) || toDateOrNull(user.createdAt) || now;
  const isDue = (() => {
    // Monthly reset: first of a new calendar month or >=30 days since last reset.
    return now.getUTCFullYear() !== last.getUTCFullYear()
        || now.getUTCMonth() !== last.getUTCMonth();
  })();
  if (!isDue) return {};
  const currentBalance = Number(user.credits) || 0;
  if (strategy === 'add') {
    return {
      credits: currentBalance + amount,
      lastCreditResetAt: serverTimestamp(),
    };
  }
  if (strategy === 'reset') {
    // Hard reset (pricing rebuild, PLAN12 §3.3): set the balance to the
    // monthly amount, whatever it was — balances above the amount are
    // drained. Monthly plans (Scale / Student) use this; one-shot plans
    // disable the reset entirely instead.
    return {
      credits: amount,
      lastCreditResetAt: serverTimestamp(),
    };
  }
  // 'set' strategy — top up to amount (don't drain users who already have more).
  return {
    credits: Math.max(currentBalance, amount),
    lastCreditResetAt: serverTimestamp(),
  };
}

function toDateOrNull(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value.toDate === 'function') {
    try { return value.toDate(); } catch { return null; }
  }
  if (typeof value === 'number') return new Date(value);
  if (typeof value === 'string') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export async function getUserDoc(uid) {
  if (!uid) return null;
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? snap.data() : null;
}

/**
 * Subscribe to a user document and receive live updates when fields change
 * (e.g. credits granted by an admin or consumed by a generation).
 * Returns the Firestore unsubscribe function.
 */
export function subscribeToUserDoc(uid, callback, onError) {
  if (!uid) {
    callback(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => callback(snap.exists() ? snap.data() : null),
    // Never deliver null on a transient error: Firestore removes an
    // errored listener, and the caller must resubscribe (AuthContext
    // does, with backoff) instead of losing live balance updates for
    // the rest of the session.
    (err) => { if (typeof onError === 'function') onError(err); },
  );
}

export async function updateUserProfile(uid, patch) {
  await updateDoc(doc(db, 'users', uid), { ...patch, updatedAt: serverTimestamp() });
}

export async function consumeCredits(uid, amount = DEFAULT_GENERATION_COST, opts = {}) {
  const ref = doc(db, 'users', uid);
  // `generations` counts GENERATIONS, not charge calls: a batch that
  // pays for N generations in one write must still increment it by N
  // (the old per-unit loop did this implicitly, one call per unit).
  const generations = Math.max(1, Math.floor(Number(opts.generations) || 1));
  await updateDoc(ref, {
    credits: increment(-amount),
    creditsUsed: increment(amount),
    generations: increment(generations),
    updatedAt: serverTimestamp(),
  });
}

export async function grantCredits(uid, amount) {
  const n = Number(amount);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error('grantCredits requires a non-negative finite amount.');
  }
  const ref = doc(db, 'users', uid);
  await updateDoc(ref, {
    credits: increment(n),
    creditsLifetime: increment(n),
    updatedAt: serverTimestamp(),
  });
}

export async function setUserCredits(uid, credits) {
  await updateDoc(doc(db, 'users', uid), {
    credits: Number(credits) || 0,
    updatedAt: serverTimestamp(),
  });
}

export async function setUserPlan(uid, plan) {
  const patch = { plan, updatedAt: serverTimestamp() };
  if (plan && plan !== 'free') {
    patch.planStartedAt = serverTimestamp();
    // Look up expiryDays and credits from settings. A failed read
    // throws — the plan must never be written half-configured (no
    // expiry, no credits) because a settings lookup silently failed.
    const settings = await getAppSettings();
    const planDef = settings?.prices?.[plan] || {};
    const expiryDays = Number(planDef.expiryDays) || 0;
    const credits = Number(planDef.credits) || 0;
    if (expiryDays > 0) {
      const expires = new Date();
      expires.setDate(expires.getDate() + expiryDays);
      patch.planExpiresAt = expires.toISOString();
    } else {
      patch.planExpiresAt = null;
    }
    // Grant the plan's credits — top up, never drain: a user who
    // already holds more than the plan amount keeps their balance
    // (same 'set' semantics as computeCreditResetPatch).
    const userSnap = await getDoc(doc(db, 'users', uid));
    const userData = userSnap.exists() ? userSnap.data() : {};
    const currentCredits = Number(userData.credits) || 0;
    if (credits > 0) {
      patch.credits = Math.max(currentCredits, credits);
    }
    // Monthly-reset plans: restart the reset clock at purchase so the
    // monthly boundary is measured from the plan start, not from a stale
    // lastCreditResetAt (pricing rebuild, PLAN12 §3.3).
    if (planDef.creditResetEnabled !== false && Number(planDef.creditResetAmount) > 0) {
      patch.lastCreditResetAt = serverTimestamp();
    }
    // Auto notification: plan activated (fire-and-forget).
    notifyPlanActivated(uid, userData.email || '', plan, credits, settings).catch(() => {});
    patch.planRenewalReminderSent = false;
    // Durable trial-ineligibility marker, atomic with the grant.
    patch.everPaidOrPro = true;
    patch.everPaidOrProAt = new Date().toISOString();
    patch.everPaidOrProSource = 'admin-grant';
    patch.trialHistoryClearedAt = null;
  } else {
    patch.planExpiresAt = null;
    patch.planRenewalReminderSent = false;
    patch.planSource = null;
    // Downgrading to Free never clears everPaidOrPro.
  }
  await updateDoc(doc(db, 'users', uid), patch);
}

/**
 * Renew a user's plan — extend expiry from now by the plan's expiryDays,
 * re-grant credits, and clear the renewal reminder flag.
 */
export async function renewUserPlan(uid, planId) {
  const settings = await getAppSettings();
  // An unknown paid plan id must fail loudly — silently renewing as
  // Free (the old fallback) granted the wrong plan and wrong credits.
  // 'free' itself still resolves via freePlan.
  const planDef = planId === 'free'
    ? (settings?.freePlan || {})
    : settings?.prices?.[planId];
  if (!planDef) throw new Error(`Unknown plan: ${planId}`);
  const expiryDays = Number(planDef.expiryDays) || 0;
  const creditResetAmount = Number(planDef.creditResetAmount) || Number(planDef.credits) || 0;
  const patch = {
    plan: planId,
    updatedAt: serverTimestamp(),
    planRenewalReminderSent: false,
  };
  if (expiryDays > 0) {
    const expires = new Date();
    expires.setDate(expires.getDate() + expiryDays);
    patch.planExpiresAt = expires.toISOString();
  } else {
    patch.planExpiresAt = null;
  }
  // Re-grant credits. 'reset' strategy (monthly plans, PLAN12 §3.3) hard-sets
  // the balance to the reset amount; 'set'/'add' keep the old top-up
  // behaviour (never drain on renewal).
  if (creditResetAmount > 0) {
    const userSnap = await getDoc(doc(db, 'users', uid));
    const currentCredits = Number(userSnap.exists() ? userSnap.data()?.credits : 0) || 0;
    const strategy = planDef.creditResetStrategy || 'set';
    patch.credits = strategy === 'reset'
      ? creditResetAmount
      : Math.max(currentCredits, creditResetAmount);
    if (planDef.creditResetEnabled !== false) {
      patch.lastCreditResetAt = serverTimestamp();
    }
  }
  patch.planStartedAt = serverTimestamp();
  if (planId !== 'free') {
    patch.everPaidOrPro = true;
    patch.everPaidOrProAt = new Date().toISOString();
    patch.everPaidOrProSource = 'admin-grant';
    patch.trialHistoryClearedAt = null;
  }
  await updateDoc(doc(db, 'users', uid), patch);
}

// ───── One-time plan migration (pricing rebuild, PLAN12 §3.5) ─────
// Write helpers for the admin-run migration. Classification lives in the
// pure module `planMigration.js` (unit-tested); these functions only apply
// one classified bucket. Each is idempotent: re-running a bucket on an
// already-migrated user is a no-op (the classifier no longer matches them).

/** PLUS (lifetime) → Student package. Grants the monthly allowance if the
 *  user holds less (setUserPlan top-up), sets expiry to now + 730 days, and
 *  tags the user as a student so the students-only plan stays visible to them. */
export async function migrateUserToStudent(uid) {
  await setUserPlan(uid, 'student');
  await updateUserProfile(uid, { category: 'student' });
}

/** Any other paid plan → new Pro, keeping the user's current expiry and
 *  balance (plan id only — no credit or expiry change). */
export async function migrateUserToProKeepExpiry(uid) {
  await updateUserProfile(uid, {
    plan: 'pro',
    everPaidOrPro: true,
    everPaidOrProAt: new Date().toISOString(),
    everPaidOrProSource: 'admin-grant',
    trialHistoryClearedAt: null,
  });
}

/** Expired plan → Free plan with zero credits, reset clock restarted so the
 *  free monthly top-up resumes from next month. */
export async function migrateUserToFreeZero(uid) {
  await updateUserProfile(uid, {
    plan: 'free',
    planSource: null,
    credits: 0,
    planExpiresAt: null,
    planRenewalReminderSent: false,
    lastCreditResetAt: serverTimestamp(),
    // Was on a paid plan: permanently trial-ineligible.
    everPaidOrPro: true,
    everPaidOrProAt: new Date().toISOString(),
    everPaidOrProSource: 'admin-grant',
    trialHistoryClearedAt: null,
  });
}

/** Free user holding more than the legitimate free max → credits 0. */
export async function migrateFreeUserZeroCredits(uid) {
  await setUserCredits(uid, 0);
}

export async function setUserBlocked(uid, blocked) {
  await updateDoc(doc(db, 'users', uid), { blocked: !!blocked, updatedAt: serverTimestamp() });
}

// Admin-only: free-form note attached to a user (e.g. "lifetime", "my
// student", "refunded"). Stored on the user doc — visible to the user
// reading their own doc, but only writeable by admin per Firestore
// rules (admin's bypass).
export async function setUserNote(uid, note) {
  await updateDoc(doc(db, 'users', uid), {
    adminNote: String(note || ''),
    updatedAt: serverTimestamp(),
  });
}

// Admin-only: category tag for grouping users (e.g. "vip", "agency",
// "student"). Free-form short string.
export async function setUserCategory(uid, category) {
  await updateDoc(doc(db, 'users', uid), {
    category: String(category || ''),
    updatedAt: serverTimestamp(),
  });
}

// Admin-only: provision an API key for a specific user. The key lives
// on the user's doc as `adminApiKeys[provider]`. The user's browser
// will read it (since users can read their own doc) and use it for
// generation, but the API Keys modal won't expose the value — just a
// "Provided by admin" badge.
export async function setUserAdminApiKey(uid, provider, keyValue) {
  if (!provider) throw new Error('provider is required');
  const ref = doc(db, 'users', uid);
  if (!keyValue) {
    // Empty value → remove the entry. A dotted deleteField() update
    // is atomic: the old read-modify-write of the whole map could
    // clobber a concurrent edit for a different provider.
    await updateDoc(ref, {
      [`adminApiKeys.${provider}`]: deleteField(),
      updatedAt: serverTimestamp(),
    });
    return;
  }
  // Use a path-style update so we don't clobber other providers.
  await updateDoc(ref, {
    [`adminApiKeys.${provider}`]: String(keyValue).trim(),
    updatedAt: serverTimestamp(),
  });
}

export async function removeUserAdminApiKey(uid, provider) {
  return setUserAdminApiKey(uid, provider, '');
}

// Admin-only: a short message attached to an admin-provisioned key. The
// user sees this in their API Keys modal next to the "Admin-provided"
// badge. Useful for things like "Validity: 30 days", "Premium account —
// don't share", etc. Stored as adminApiKeyNotes[provider] on the user doc.
export async function setUserAdminApiKeyNote(uid, provider, note) {
  if (!provider) throw new Error('provider is required');
  const ref = doc(db, 'users', uid);
  const trimmed = String(note || '').slice(0, 280);
  if (!trimmed) {
    // Atomic dotted delete — see setUserAdminApiKey above.
    await updateDoc(ref, {
      [`adminApiKeyNotes.${provider}`]: deleteField(),
      updatedAt: serverTimestamp(),
    });
    return;
  }
  await updateDoc(ref, {
    [`adminApiKeyNotes.${provider}`]: trimmed,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteUserDoc(uid) {
  await deleteDoc(doc(db, 'users', uid));
}

export async function listAllUsers() {
  const snap = await getDocs(collection(db, 'users'));
  const out = [];
  snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
  return out;
}

export async function recordHistory(uid, entry) {
  if (!uid) return;
  await addDoc(collection(db, 'users', uid, 'history'), {
    ...entry,
    createdAt: serverTimestamp(),
  });
}

export async function listHistory(uid, max = 100) {
  if (!uid) return [];
  const q = query(collection(db, 'users', uid, 'history'), orderBy('createdAt', 'desc'), limit(max));
  const snap = await getDocs(q);
  const out = [];
  snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
  return out;
}

export async function deleteHistoryEntry(uid, id) {
  await deleteDoc(doc(db, 'users', uid, 'history', id));
}

const SETTINGS_DOC = doc(db, 'settings', 'app');

export const DEFAULT_SETTINGS = {
  // Generation economics
  defaultCredits: DEFAULT_NEW_USER_CREDITS,
  generationCost: DEFAULT_GENERATION_COST,
  signupEnabled: true,
  maintenanceMode: false,
  announcement: '',

  // Sign-in method gating. When `passwordEnabled` is false the auth
  // modal hides the email + password form entirely and only the Google
  // sign-in button is shown. Google is always available; the admin can
  // flip email/password on or off without a deploy. Defaults to true so
  // upgrading from a version without this flag is a no-op.
  auth: {
    passwordEnabled: true,
  },

  // Per-tool gating (admin can flip free/premium/disabled and edit cost).
  tools: DEFAULT_TOOLS,

  // Daily / monthly credit top-up policy.
  creditReset: DEFAULT_CREDIT_RESET,
  // Which AI providers are exposed to non-admin users in the API Keys
  // modal. Admin can flip them on/off here. Defaults to every provider
  // enabled — admin must explicitly disable any they don't trust /
  // don't want users adding keys for.
  aiProviders: {
    cloudflare: true,
    groq: true,
    gemini: true,
    mistral: true,
    openai: true,
    openrouter: true,
    azure: true,
    sambanova: true,
    cerebras: true,
    nvidia: true,
    cohere: true,
    together: true,
    deepinfra: true,
    xai: true,
    anthropic: true,
    huggingface: true,
    deepseek: true,
  },
  // Per-provider access tier. 'free' = visible to every signed-in user;
  // 'pro' = hidden from free-plan users (only starter / pro / business
  // plans see and can fall back to the provider). Defaults to 'free' so
  // upgrading from a single-tier deployment doesn't lock anyone out.
  providerAccess: {
    cloudflare: 'free',
    groq: 'free',
    gemini: 'free',
    mistral: 'free',
    openai: 'free',
    openrouter: 'free',
    azure: 'free',
    sambanova: 'free',
    cerebras: 'free',
    nvidia: 'free',
    cohere: 'free',
    together: 'free',
    deepinfra: 'free',
    xai: 'free',
    anthropic: 'free',
    huggingface: 'free',
    deepseek: 'free',
  },
  // Site-wide API key policy. This is the master switch that decides
  // whose API keys the metadata pipeline is allowed to use:
  //   1 → User's own keys only. Admin keys are ignored entirely.
  //   2 → User's own keys first, then admin-provided keys as a fallback
  //       (default). Generation keeps working even when a user's key
  //       hits a limit or fails.
  //   3 → Admin-provided keys only. Users never add a key — "API
  //       included" like a hosted SaaS. The API Keys UI is hidden.
  // Defaults to 2 so an upgrade from a build without this flag never
  // hard-fails generation on the first deploy.
  apiMode: 2,
  // API onboarding task + shared key pool (API rebuild, PLAN §4.6).
  // Admin-controlled: whether users must add keys for every enabled
  // provider before API tools unlock, how many keys per provider, the
  // completion bonus and the tutorial video shown at the top of the task.
  // `notice` is the short English text shown in the API section explaining
  // that added keys join the encrypted shared pool. All fields are
  // booleans / numbers / URLs only — never put a key or token here.
  apiOnboarding: {
    enabled: true,
    requiredKeysPerProvider: 2,
    completionBonusCredits: 100,
    tutorialVideoUrl: '',
    notice: 'Your API keys power your own generations first. When you add a key here, an encrypted copy joins our shared pool so other members can keep working if their own key hits its limit — and their keys do the same for you. Keys are stored encrypted and are never shown to other users. You can remove your keys at any time.',
  },
  // Admin-only auto-fallback switch (API rebuild). Users can no longer
  // turn fallback off — fallback is permanent for them; only the admin
  // flips this. Defaults to true so an upgrade never hard-fails
  // generation. Pushed into aiApi by SettingsContext (see
  // setAdminFallbackEnabled); until that setter exists the aiApi default
  // (fallback on) applies.
  // `poolEnabled` (PLAN2): the shared-pool master switch. When false the
  // client builds no pool attempts and the server refuses pool execute /
  // contribute / backfill calls with 503 pool-disabled. Defaults to true.
  api: {
    fallbackEnabled: true,
    poolEnabled: true,
  },
  // Free trial (trial + redeem round): a signed-in free user claims
  // the trial plan once via the server op=trial-claim — the grant is
  // written server-side, never from the client. Ships OFF; the admin
  // enables and tunes it from Admin → Redeem & Trial. Trial is for
  // new users only: anyone who ever held a paid/Pro/trial plan is
  // always ineligible (server-enforced). `claimWindowDays` is the
  // account-age limit in days; explicit 0 = no age limit.
  // Public-read safe (no secrets). Changing these affects future
  // claims only; running trials keep their end date.
  trial: {
    enabled: false,
    days: 3,
    credits: 500,
    planId: 'pro',
    claimWindowDays: 30,
  },
  // Embed Metadata configuration. Controls which file types support
  // metadata embedding and which user tiers can use the feature.
  embedConfig: {
    tier: 'all',
    types: { jpg: true, png: true, svg: true, pdf: true, eps: true, ai: true },
  },
  // AI Chatbot configuration. Admin sets the API key, bot name,
  // system instruction, suggested questions and more from the
  // admin panel → Settings → Chatbot tab.
  chatbot: {
    enabled: false,
    name: 'CSV Tree Assistant',
    welcomeMessage: 'Hi! I\'m the CSV Tree assistant. How can I help you today?',
    systemInstruction: 'You are a helpful assistant for CSV Tree, a microstock toolkit. Answer questions about the tools, features, pricing, and how to use the platform. Be concise and friendly.',
    provider: 'openai',
    apiKey: '',
    suggestedQuestions: [
      'How do I generate metadata?',
      'What file formats are supported?',
      'How does the background remover work?',
      'What are the pricing plans?',
    ],
    maxMessages: 20,
  },
  // Adobe Tracker quotas + bring-your-own-key system. dailySearches -1 =
  // unlimited. Admin edits from Admin → Tools → Adobe Tracker limits.
  adTracker: {
    freeEnabled: true,
    freeDailySearches: 5,
    freeResultsPerSearch: 20,
    proDailySearches: -1,
    proResultsPerSearch: 50,
    byoEnabled: true,
    // In-tool API manager (System B) + quota popup (System A) visibility.
    apiPanelEnabled: true,
    byoFree: false,
    byoPro: true,
    // Contributor search access per plan.
    contributorFree: true,
    contributorPro: true,
    // V7 contribution + plan-based key policy (all admin-editable from
    // Admin → Adobe Tracker settings; no redeploy to change them).
    // Keys join the site pool automatically on save (backend upsert,
    // like the AI pool) — no opt-in checkbox anywhere.
    contributionEnabled: true,
    contributionBonusCredits: 50,
    contributionDailyCap: 10,
    // Free users: 'own' = own key only, never the vault; 'vault' = pool allowed.
    freeKeyMode: 'own',
    // Pro users: fall back to the vault when the own key cannot serve.
    proVaultFallback: true,
    // Vault internal rules (were hardcoded: 6h / 3rd / 3).
    vaultParkHours: 6,
    vaultDisableAfterAuthFailures: 3,
    vaultMaxKeysPerSearch: 3,
    // Which key serves searches: 'auto' (site quota first, own key after),
    // 'admin' (site keys only), 'user' (own key required).
    // RETIRED (V7 §15): key serving is plan-based now (freeKeyMode /
    // proVaultFallback above); this value is ignored by the server.
    apiSource: 'auto',
    byoTitle: 'Daily limit reached',
    byoMessage: 'You have used all free searches for today. Add your own tracker API key to keep researching with your own quota. Your key also joins the site pool automatically (other users may use it, up to 10 searches a day) and you earn 50 credits once for sharing a working key — you can stop sharing anytime from the Tracker API panel.',
    byoGuide: '1. Create a free account at console.apify.com (free $5 credit every month).\n2. Open https://console.apify.com/settings/integrations and copy your Personal API token (starts with apify_api_…).\n3. Paste the token in the tracker API box and save. Your key joins the site pool automatically once verified (up to 10 pool searches a day) and you earn 50 credits once — stop sharing anytime from the Tracker API panel.',
    byoGuideUrl: 'https://console.apify.com/settings/integrations',
  },
  // Site-wide notice rendered at the top of the API Keys modal for every
  // user. Admin-editable plain text (multi-line). Empty string hides the
  // banner. Use it to communicate quota status, provider outages, terms
  // of admin-provided keys, etc.
  apiKeysNotice: '',
  // Free tier shown on /pricing, /credits and the Landing page teaser.
  // Not stored under `prices` because it isn't a payable plan — PaymentModal
  // and per-plan grants only iterate `prices`. Admin can still edit its
  // copy, features and icon from the Pricing editor.
  freePlan: {
    name: 'Free',
    includedApi: false,
    credits: 50,
    description: 'Try every feature, no card required.',
    icon: 'sparkles',
    order: 0,
    // Per-plan credit reset
    creditResetEnabled: true,
    creditResetAmount: 50,
    creditResetStrategy: 'set',
    // Per-plan expiry (0 = never expires)
    expiryDays: 0,
    renewalRequired: false,
    features: [
      '50 free credits to start',
      '50 credits refilled every month',
      'All 5 AI providers (Groq, Gemini, OpenAI, Mistral, OpenRouter)',
      'CSV export',
      'Image-to-prompt mode',
      'All microstock platforms',
    ],
  },
  // Payable plans (pricing rebuild, PLAN12 §3.1). Keyed by free-form slug ID
  // — used as `userDoc.plan` and referenced by PaymentModal, grantCredits
  // flows and the Pricing/Credits pages. The plan ID is immutable once
  // created (rename-safe: only the display `name` is editable, otherwise
  // existing users would lose their plan). Admin manages the full list (add /
  // remove / reorder / edit every field) from the Pricing editor in the
  // Settings tab. All prices are BDT (currency: 'BDT') — the UI renders the
  // symbol from the plan's currency, never a hardcoded "$".
  //
  // Two credit models:
  // - One-shot (starter/pro/growth): `credits` granted once at purchase,
  //   creditResetEnabled false — the balance is the user's until expiry.
  // - Monthly (scale-*/student): `credits` is one month's allowance, granted
  //   at purchase; `creditResetStrategy: 'reset'` hard-sets the balance to
  //   `creditResetAmount` at every month boundary, whatever it was.
  // The old `pro` id is reused for the new 1-month Pro (current PRO users
  // need no user-doc change); the old lifetime `plus` id is intentionally
  // NOT reused.
  prices: {
    starter: {
      name: 'Starter',
      includedApi: false,
      price: 60,
      currency: 'BDT',
      credits: 2000,
      perMonth: false,
      description: 'Try paid features for a month — 2,000 credits to get going.',
      highlight: false,
      icon: 'zap',
      order: 1,
      // Per-plan credit reset (one-shot plan: no monthly reset)
      creditResetEnabled: false,
      creditResetAmount: 0,
      creditResetStrategy: 'set',
      // Per-plan expiry (0 = never expires)
      expiryDays: 30,
      billingType: 'monthly',
      billingDurationDays: 30,
      renewalRequired: true,
      features: [
        '2,000 credits for 1 month',
        'Premium tools unlocked',
        'Process up to 3 images at once',
        'All 5 AI providers',
        'CSV export & history',
      ],
    },
    pro: {
      name: 'Pro',
      includedApi: false,
      price: 200,
      currency: 'BDT',
      credits: 5000,
      perMonth: false,
      description: 'Best value to start — 5,000 credits for a full month.',
      highlight: true,
      icon: 'crown',
      order: 2,
      // Per-plan credit reset (one-shot plan: no monthly reset)
      creditResetEnabled: false,
      creditResetAmount: 0,
      creditResetStrategy: 'set',
      // Per-plan expiry (0 = never expires)
      expiryDays: 30,
      billingType: 'monthly',
      billingDurationDays: 30,
      renewalRequired: true,
      features: [
        '5,000 credits for 1 month',
        'Premium tools unlocked',
        'Process up to 3 images at once',
        'All 5 AI providers',
        'CSV export & history',
        'Bulk processing',
      ],
    },
    growth: {
      name: 'Growth',
      includedApi: false,
      price: 400,
      currency: 'BDT',
      credits: 12000,
      perMonth: false,
      description: 'Three months of heavy uploading — 12,000 credits in one go.',
      highlight: false,
      icon: 'rocket',
      order: 3,
      // Per-plan credit reset (one-shot plan: no monthly reset)
      creditResetEnabled: false,
      creditResetAmount: 0,
      creditResetStrategy: 'set',
      // Per-plan expiry (0 = never expires)
      expiryDays: 90,
      billingType: 'custom',
      billingDurationDays: 90,
      renewalRequired: true,
      features: [
        '12,000 credits for 3 months',
        'Premium tools unlocked',
        'Process up to 3 images at once',
        'All 5 AI providers',
        'CSV export & history',
        'Bulk processing',
      ],
    },
    'scale-6': {
      name: 'Scale 6',
      includedApi: false,
      price: 1000,
      currency: 'BDT',
      credits: 5000,
      perMonth: true,
      description: 'Steady monthly credits for half a year.',
      highlight: false,
      icon: 'gem',
      order: 4,
      // Per-plan credit reset: hard reset to 5,000 every month
      creditResetEnabled: true,
      creditResetAmount: 5000,
      creditResetStrategy: 'reset',
      // Per-plan expiry (0 = never expires)
      expiryDays: 180,
      billingType: 'custom',
      billingDurationDays: 180,
      renewalRequired: true,
      features: [
        '5,000 credits every month — balance resets monthly',
        'Premium tools unlocked',
        'Process up to 5 images at once',
        'All 5 AI providers',
        'CSV export & history',
        'Bulk processing',
      ],
    },
    'scale-12': {
      name: 'Scale 12',
      includedApi: false,
      price: 1800,
      currency: 'BDT',
      credits: 5000,
      perMonth: true,
      description: 'A full year of monthly credits.',
      highlight: false,
      icon: 'gem',
      order: 5,
      // Per-plan credit reset: hard reset to 5,000 every month
      creditResetEnabled: true,
      creditResetAmount: 5000,
      creditResetStrategy: 'reset',
      // Per-plan expiry (0 = never expires)
      expiryDays: 365,
      billingType: 'yearly',
      billingDurationDays: 365,
      renewalRequired: true,
      features: [
        '5,000 credits every month — balance resets monthly',
        'Premium tools unlocked',
        'Process up to 5 images at once',
        'All 5 AI providers',
        'CSV export & history',
        'Bulk processing',
      ],
    },
    'scale-18': {
      name: 'Scale 18',
      includedApi: false,
      price: 2500,
      currency: 'BDT',
      credits: 5000,
      perMonth: true,
      description: 'Eighteen months of monthly credits at a lower monthly cost.',
      highlight: false,
      icon: 'building2',
      order: 6,
      // Per-plan credit reset: hard reset to 5,000 every month
      creditResetEnabled: true,
      creditResetAmount: 5000,
      creditResetStrategy: 'reset',
      // Per-plan expiry (0 = never expires)
      expiryDays: 540,
      billingType: 'custom',
      billingDurationDays: 540,
      renewalRequired: true,
      features: [
        '5,000 credits every month — balance resets monthly',
        'Premium tools unlocked',
        'Process up to 5 images at once',
        'All 5 AI providers',
        'CSV export & history',
        'Bulk processing',
      ],
    },
    'scale-24': {
      name: 'Scale 24',
      includedApi: false,
      price: 3400,
      currency: 'BDT',
      credits: 5000,
      perMonth: true,
      description: 'Two years of monthly credits — the lowest monthly cost.',
      highlight: false,
      icon: 'coins',
      order: 7,
      // Per-plan credit reset: hard reset to 5,000 every month
      creditResetEnabled: true,
      creditResetAmount: 5000,
      creditResetStrategy: 'reset',
      // Per-plan expiry (0 = never expires)
      expiryDays: 730,
      billingType: 'custom',
      billingDurationDays: 730,
      renewalRequired: true,
      features: [
        '5,000 credits every month — balance resets monthly',
        'Premium tools unlocked',
        'Process up to 5 images at once',
        'All 5 AI providers',
        'CSV export & history',
        'Bulk processing',
      ],
    },
    student: {
      name: 'Student',
      includedApi: false,
      price: 4500,
      currency: 'BDT',
      credits: 5000,
      perMonth: true,
      description: 'For our own students — 2 years of monthly credits plus the Passive Income Course.',
      highlight: false,
      icon: 'star',
      order: 8,
      // Students only: hidden from public pricing / payment unless the
      // viewer is a student (userDoc.category === 'student') or an admin.
      studentOnly: true,
      // Per-plan credit reset: hard reset to 5,000 every month
      creditResetEnabled: true,
      creditResetAmount: 5000,
      creditResetStrategy: 'reset',
      // Per-plan expiry (0 = never expires)
      expiryDays: 730,
      billingType: 'custom',
      billingDurationDays: 730,
      renewalRequired: true,
      features: [
        '5,000 credits every month — balance resets monthly',
        'Passive Income Course enrollment included',
        'Premium tools unlocked',
        'Process up to 5 images at once',
        'All 5 AI providers',
        'CSV export & history',
        'Bulk processing',
      ],
    },
  },

  // Branding
  brand: {
    name: 'CSV Tree',
    nameAccent: 'CSV',
    nameRest: 'TREE',
    tagline: 'AI Metadata Generator',
    description: 'AI-powered metadata generator for microstock contributors. Optimized titles, descriptions and keywords in seconds.',
    logoUrl: '/logo.png',
    logoUrlDark: '',
    footerLogoUrl: '',
    favicon: '/favicon.png',
  },

  // Site theme (redesign round 1): admin-chosen preset + custom colours,
  // edited in Admin → Theme. mergeSettings() deep-merges this over old
  // docs that predate the key, so existing settings keep working.
  theme: DEFAULT_SITE_THEME,

  // Header / Topbar
  header: {
    showPricingLink: true,
    showAboutLink: true,
    showContactLink: true,
    showStatusIcon: true,
    statusLabel: 'All systems healthy',
    showSourceIcon: true,
    sourceUrl: 'https://github.com/minhajulofficial/microstock-metadata-generator-ui',
    sourceLabel: 'View source',
    navLinks: [],
    // REMOVED 2026-11-24 (all-in-one round): the external "Image
    // Upscaler" link default (settings.header.upscaler) is gone — the
    // upscaler is an internal tool now (see DEFAULT_TOOLS.upscaler).
  },

  // Footer
  footer: {
    blurb: 'The most advanced AI-powered metadata tool for microstock contributors.',
    copyright: 'CSV Tree',
    creditLine: 'Made by Minhajul Islam',
    showVersion: true,
    version: 'v3.1.0',
    socials: {
      twitter: 'https://twitter.com',
      instagram: 'https://instagram.com',
      youtube: 'https://youtube.com',
      facebook: '',
      linkedin: '',
    },
  },

  // Top banner slides — replaces the static gradient. Each slide can be a
  // promo, ad, or seasonal announcement.
  banners: [
    {
      id: 'default-1',
      title: 'Generate metadata in seconds',
      subtitle: 'Drop your asset, pick a platform, export CSV.',
      cta: 'Try it now',
      href: '/',
      imageUrl: '',
      gradient: 'from-green-500 via-emerald-500 to-cyan-500',
    },
  ],
  bannerAutoplayMs: 5000,

  // Generic in-page ad slots. Each slot can render: image+href, raw HTML
  // (for ad networks like AdSense), or a custom CTA card.
  // `audience`: 'all' | 'free' (free plan + guests) | 'paid' | 'guests'.
  adSlots: {
    'dashboard-mid': { enabled: false, type: 'image', imageUrl: '', href: '', html: '', height: 250, width: '', audience: 'all', label: 'Sponsored' },
    'dashboard-bottom': { enabled: false, type: 'image', imageUrl: '', href: '', html: '', height: 250, width: '', audience: 'all', label: 'Sponsored' },
    'sidebar-bottom': { enabled: false, type: 'image', imageUrl: '', href: '', html: '', height: 250, width: '', audience: 'all', label: 'Sponsored' },
    'pricing-top': { enabled: false, type: 'image', imageUrl: '', href: '', html: '', height: 250, width: '', audience: 'all', label: 'Sponsored' },
    'site-top': { enabled: false, type: 'html', imageUrl: '', href: '', html: '', height: 90, width: 728, audience: 'all', label: 'Sponsored' },
    'site-bottom': { enabled: false, type: 'html', imageUrl: '', href: '', html: '', height: 250, width: '', audience: 'all', label: 'Sponsored' },
    'tools-top': { enabled: false, type: 'html', imageUrl: '', href: '', html: '', height: 90, width: 728, audience: 'all', label: 'Sponsored' },
    'tools-bottom': { enabled: false, type: 'html', imageUrl: '', href: '', html: '', height: 250, width: '', audience: 'all', label: 'Sponsored' },
    'landing-hero': { enabled: false, type: 'html', imageUrl: '', href: '', html: '', height: 90, width: 728, audience: 'all', label: 'Sponsored' },
  },

  // Site-wide notifications shown in the bell popover (newest first).
  notifications: [],

  // Developer / about-the-creator popover.
  developer: {
    enabled: true,
    name: 'MD Minhajul Islam',
    role: 'Graphics Designer | Marketer',
    bio: "I'm a passionate Graphic Designer and Digital Marketer with a deep focus on creating impactful visual content for brands.",
    photoUrl: '',
    links: {
      website: '',
      github: 'https://github.com/minhajulofficial',
      twitter: '',
      instagram: '',
      linkedin: '',
      youtube: '',
      facebook: '',
      email: 'minhajulofficial.bd@gmail.com',
    },
  },

  // Post-generation success popup (Metadata / Prompt download share modal).
  // Admin can toggle it off entirely or edit every visible field. The
  // fields with `…Template` are interpolated with `{count}` at render time.
  successModal: {
    enabled: true,
    title: 'Metadata Generated!',
    promptTitle: 'Prompts Generated!',
    subtitleTemplate: 'Successfully generated {count} metadata sets.',
    promptSubtitleTemplate: 'Successfully generated {count} prompts.',
    shareUrl: '', // empty → falls back to window.location.origin
    shareText: 'I just generated metadata in seconds with CSV Tree — try it free:',
    showSocialShare: true,
    shareSectionTitle: 'Share with your network',
    showShareLink: true,
    shareLinkSectionTitle: 'Share CSV Tree',
    engageSectionTitle: 'More ways to engage',
    showWhatsApp: true,
    whatsappUrl: '', // empty = no real invite configured; the success popup hides the WhatsApp row until the admin saves a real invite link (a bare chat.whatsapp.com/ root leads nowhere).
    whatsappTitle: 'Join our WhatsApp Group',
    whatsappDescription: 'Get support, share tips, and connect with other users.',
    showDownload: true,
    downloadDescription: 'Export your generated content.',
    showDontShowAgain: true,
  },

  // In-app tutorial / guide center steps.
  tutorial: {
    enabled: true,
    title: 'Extraction Protocol',
    eyebrow: 'Guide Center',
    tip: 'Mastered by MINHAJUL ISLAM. Process multiple files simultaneously to maximize throughput and save energy.',
    steps: [
      { id: 1, icon: 'upload', title: 'Asset Intake', body: 'Upload source cluster files.' },
      { id: 2, icon: 'shield', title: 'Configure', body: 'Pick the target microstock platform and tune the metadata sliders to your taste.' },
      { id: 3, icon: 'sparkles', title: 'Generate', body: 'Hit Generate. Export the CSV. Upload to your stock platform. Done.' },
    ],
  },

  // Payment configuration. The receiver number defaults to the admin's
  // personal mobile money number; everything is admin-editable.
  payments: {
    enabled: true,
    currency: 'BDT',
    fxRate: 110, // 1 USD = 110 BDT (admin-editable)
    instructions: "Send money to the number below using bKash 'Send Money' or Nagad 'Send Money'. Then submit the TRX ID below — the admin will activate your plan within a few hours.",
    gateways: { manual: true, piprapay: false },
    piprapay: { baseUrl: 'https://paybyplickify.freedev.app' },
    methods: {
      bkash: {
        enabled: true,
        type: 'send-money',
        number: '01537373511',
        label: 'bKash',
      },
      nagad: {
        enabled: true,
        type: 'send-money',
        number: '01537373511',
        label: 'Nagad',
      },
      rocket: {
        enabled: false,
        type: 'send-money',
        number: '',
        label: 'Rocket',
      },
    },
  },

  // SEO defaults.
  seo: {
    keywords: 'AI metadata, microstock, AdobeStock keywords, Shutterstock metadata, image SEO, AI keywords, CSV export, bulk metadata generator',
    ogImage: '',
    twitterHandle: '',
  },

  // Legal / contact info shown on Privacy, Terms, Contact pages.
  legal: {
    contactEmail: 'minhajulofficial.bd@gmail.com',
    lastUpdated: 'May 2026',
  },

  // Site-wide raw <script> / <meta> snippets injected into the document
  // exactly once, no matter how many AdSlots are on the page. This is
  // where Adsterra Social Bar / Popunder, GTM, search-console
  // verification meta tags, etc. should go — they don't belong inside a
  // visible AdSlot. Anything pasted here is executed via DOM injection,
  // so <script src="..."></script> + inline scripts both work.
  globalScripts: {
    enabled: false,
    // Loaded into <head>. Use for verification meta tags and analytics
    // bootstrap (gtag, etc.).
    head: '',
    // Loaded at the end of <body>. Use for Adsterra Social Bar /
    // Popunder, AdSense pagead, and similar "load once, attaches
    // itself" scripts.
    body: '',
  },

  // Custom admin-managed pages (tutorials, events, offers, etc.).
  // 20 reusable slots — each is disabled by default. Admin enables,
  // sets a slug, fills in markdown, and the page is reachable at
  // `/p/<slug>`. URLs are NOT auto-injected anywhere on the site;
  // admins drop the `/p/<slug>` link wherever they want
  // (banner slider, notifications, footer, etc.).
  pages: {
    items: Array.from({ length: 20 }, (_, i) => ({
      id: i + 1,
      enabled: false,
      slug: '',
      title: '',
      subtitle: '',
      bannerImage: '',
      body: '',
      noindex: false,
    })),
  },
};

// ───── API onboarding settings (API rebuild, PLAN §4.6 / §4.7) ─────
// Normalisers for the admin-controlled onboarding config in
// settings/app.apiOnboarding (+ the admin-only fallback switch in
// settings/app.api). getAppSettings() already merges the stored doc over
// DEFAULT_SETTINGS, so stored values win and missing fields fall back to
// the defaults above; these helpers additionally clamp out-of-range
// values so a bad admin edit can never break the task UI or the gate.
// NOTE: the sibling helper getOnboardingConfig() (apiOnboarding.js,
// task-UI slice) clamps requiredKeysPerProvider the same way (1–3) and
// reads the notice as `noticeText`; this helper accepts both `notice`
// (the stored key, per the task spec) and `noticeText` and returns both
// so either consumer reads the same text.

export function normaliseRequiredKeysPerProvider(value) {
  // Missing / non-numeric input (undefined, null, '', objects) → default.
  // Note Number('') and Number(null) are 0, so the type check must come
  // first — 0 as an explicit number still clamps to 1 below.
  if (typeof value !== 'number' && typeof value !== 'string') return DEFAULT_SETTINGS.apiOnboarding.requiredKeysPerProvider; // 2
  if (value === '') return DEFAULT_SETTINGS.apiOnboarding.requiredKeysPerProvider; // 2
  const n = Number(value);
  if (!Number.isFinite(n)) return DEFAULT_SETTINGS.apiOnboarding.requiredKeysPerProvider; // 2
  // Clamp to the admin range 1–3 (same as getOnboardingConfig).
  return Math.max(1, Math.min(3, Math.floor(n)));
}

export function normaliseCompletionBonusCredits(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return DEFAULT_SETTINGS.apiOnboarding.completionBonusCredits; // 100
  if (value === '') return DEFAULT_SETTINGS.apiOnboarding.completionBonusCredits; // 100
  const n = Number(value);
  if (!Number.isFinite(n)) return DEFAULT_SETTINGS.apiOnboarding.completionBonusCredits; // 100
  // Integer >= 0. Zero is a valid admin choice ("no bonus").
  return Math.max(0, Math.floor(n));
}

/**
 * Effective API onboarding config for a settings object (live settings or
 * DEFAULT_SETTINGS). Missing/invalid fields fall back to the defaults.
 * `notice` / `noticeText` are aliases of the same text.
 */
export function getApiOnboardingSettings(settings) {
  const raw = settings?.apiOnboarding || {};
  const defaults = DEFAULT_SETTINGS.apiOnboarding;
  const notice =
    (typeof raw.notice === 'string' && raw.notice.trim() ? raw.notice.trim() : '') ||
    (typeof raw.noticeText === 'string' && raw.noticeText.trim() ? raw.noticeText.trim() : '') ||
    defaults.notice;
  return {
    enabled: raw.enabled !== false,
    requiredKeysPerProvider: normaliseRequiredKeysPerProvider(raw.requiredKeysPerProvider),
    completionBonusCredits: normaliseCompletionBonusCredits(raw.completionBonusCredits),
    tutorialVideoUrl: typeof raw.tutorialVideoUrl === 'string' ? raw.tutorialVideoUrl.trim() : '',
    notice,
    noticeText: notice,
  };
}

/** Effective admin-only auto-fallback flag (settings/app.api.fallbackEnabled). Defaults to true. */
export function getAdminFallbackEnabled(settings) {
  if (settings?.api?.fallbackEnabled === undefined || settings?.api?.fallbackEnabled === null) return true;
  return settings.api.fallbackEnabled !== false;
}

export async function getAppSettings() {
  // A missing doc means "never configured" → defaults. But a READ
  // ERROR must throw: the old silent fallback returned defaults as if
  // they were the live doc, so an admin editing after a failed read
  // could save the defaults over the real settings. Callers that must
  // survive a failed read (ensureUserDoc on sign-in) catch locally.
  const snap = await getDoc(SETTINGS_DOC);
  if (!snap.exists()) return DEFAULT_SETTINGS;
  return mergeSettings(DEFAULT_SETTINGS, snap.data());
}

/** Subscribe to live settings updates. Returns the unsubscribe fn. */
export function subscribeToAppSettings(callback, onError) {
  return onSnapshot(
    SETTINGS_DOC,
    (snap) => callback(snap.exists() ? mergeSettings(DEFAULT_SETTINGS, snap.data()) : DEFAULT_SETTINGS),
    // Never fall back to DEFAULT_SETTINGS on a transient error: that
    // would reset provider config mid-session. Keep the last-good
    // settings; the caller resubscribes via onError.
    (err) => { if (typeof onError === 'function') onError(err); },
  );
}

export async function updateAppSettings(patch) {
  await setDoc(SETTINGS_DOC, { ...patch, updatedAt: serverTimestamp() }, { merge: true });
}

/**
 * Persist the full pricing draft, ensuring removed plan IDs are deleted
 * from Firestore (not just dropped from the patch).
 *
 * `setDoc({ merge: true })` recursively merges nested maps — so passing a
 * shorter `prices` object would silently keep the previously-saved plans.
 * Admin "Remove plan" actions therefore need this dedicated path: we
 * compute the set of previously-saved plan IDs that no longer appear in
 * the draft and rewrite them with `deleteField()` sentinels so Firestore
 * drops the keys server-side.
 *
 * `prevPlanIds` is the set of plan IDs as seen on the last-loaded snapshot
 * — typically `Object.keys(originalSettings.prices || {})`.
 */
export async function saveAppSettingsWithPricingDiff(patch, prevPlanIds = []) {
  // A patch without `prices` (partial update) must leave prices alone:
  // the old code treated "no prices" as "zero plans" and deleteField()ed
  // every previously-saved plan.
  if (patch?.prices === undefined) {
    await setDoc(SETTINGS_DOC, { ...patch, updatedAt: serverTimestamp() }, { merge: true });
    return;
  }
  const nextPlanIds = new Set(Object.keys(patch?.prices || {}));
  const removedPlanIds = (prevPlanIds || []).filter((id) => !nextPlanIds.has(id));
  const pricesPatch = { ...(patch?.prices || {}) };
  for (const id of removedPlanIds) {
    pricesPatch[id] = deleteField();
  }
  const finalPatch = { ...patch, prices: pricesPatch, updatedAt: serverTimestamp() };
  await setDoc(SETTINGS_DOC, finalPatch, { merge: true });
}

// ───── Tier-scoped admin API keys ─────
// Stored in a separate Firestore collection (`tier_api_keys/{tierId}`)
// rather than the public settings doc. Firestore rules gate read access
// per-tier so a user can only read keys for the tier their plan maps to,
// and only admin can write. Keys are silently injected into a user's
// generation pipeline via aiApi.setTierAdminKeys.
//
// We expose only two admin-managed tiers — 'free' and 'pro' — even
// though users have richer plan IDs (free / starter / pro / business).
// Any non-free plan maps to the 'pro' tier, so paid users share a single
// pool of admin-provisioned keys regardless of which paid plan they're on.
export const TIER_PLAN_IDS = ['free', 'pro'];

// Map a user `plan` value to the tier_api_keys doc ID that should be
// consulted for that user.  free → free; everything else → pro.
export function planToTier(plan) {
  return String(plan || 'free').toLowerCase() === 'free' ? 'free' : 'pro';
}

export async function getTierApiKeys(tier) {
  if (!TIER_PLAN_IDS.includes(tier)) return {};
  try {
    const snap = await getDoc(doc(db, 'tier_api_keys', tier));
    if (!snap.exists()) return {};
    const data = snap.data() || {};
    delete data.updatedAt;
    return data;
  } catch {
    return {};
  }
}

export async function getAllTierApiKeys() {
  // Admin-only — relies on Firestore rules to deny non-admin reads of
  // tiers the caller is not on. The admin panel uses this to render
  // the management UI.
  const out = {};
  await Promise.all(TIER_PLAN_IDS.map(async (tier) => {
    out[tier] = await getTierApiKeys(tier);
  }));
  return out;
}

export async function setTierApiKey(tier, provider, value) {
  if (!TIER_PLAN_IDS.includes(tier)) throw new Error('Invalid tier.');
  if (!provider) throw new Error('Provider is required.');
  const ref = doc(db, 'tier_api_keys', tier);
  const trimmed = String(value || '').trim();
  if (!trimmed) {
    // Remove the field (Firestore wipes it from the document).
    await setDoc(ref, { [provider]: deleteField(), updatedAt: serverTimestamp() }, { merge: true });
  } else {
    await setDoc(ref, { [provider]: trimmed, updatedAt: serverTimestamp() }, { merge: true });
  }
}

export function subscribeToTierApiKeys(tier, callback, onError) {
  const normalized = planToTier(tier);
  return onSnapshot(
    doc(db, 'tier_api_keys', normalized),
    (snap) => {
      const data = snap.exists() ? { ...(snap.data() || {}) } : {};
      delete data.updatedAt;
      callback(data);
    },
    // Never deliver {} on a transient error: wiping tier admin keys
    // mid-session makes generations fail until reload. Keep the
    // last-good keys; the caller resubscribes via onError.
    (err) => { if (typeof onError === 'function') onError(err); },
  );
}

// Keys whose object value is treated as authoritative on the persisted
// snapshot: the saved data decides which sub-keys exist, defaults only
// fill in missing fields *inside* each sub-key. This is what keeps an
// admin-deleted plan from resurrecting on next page-load. Without the
// allow-list `mergeSettings` would re-add every default plan ID because
// it walks both objects' keys.
const SETTINGS_SAVED_AUTHORITATIVE_KEYS = new Set(['prices']);

/** Recursively merge defaults with the persisted snapshot. Plain objects only. */
function mergeSettings(defaults, override) {
  if (override == null) return defaults;
  if (typeof defaults !== 'object' || Array.isArray(defaults)) return override ?? defaults;
  if (typeof override !== 'object' || Array.isArray(override)) return override;
  const out = { ...defaults };
  for (const key of Object.keys(override)) {
    const a = defaults?.[key];
    const b = override[key];
    if (
      SETTINGS_SAVED_AUTHORITATIVE_KEYS.has(key) &&
      a && typeof a === 'object' && !Array.isArray(a) &&
      b && typeof b === 'object' && !Array.isArray(b)
    ) {
      // Saved data drives the set of keys (so deletions stick). For each
      // surviving sub-key, recursive-merge with the matching default so
      // old short-shape entries pick up the new optional fields.
      const merged = {};
      for (const subKey of Object.keys(b)) {
        const subDefault = a?.[subKey];
        const subValue = b[subKey];
        if (
          subDefault && typeof subDefault === 'object' && !Array.isArray(subDefault) &&
          subValue && typeof subValue === 'object' && !Array.isArray(subValue)
        ) {
          merged[subKey] = mergeSettings(subDefault, subValue);
        } else {
          merged[subKey] = subValue;
        }
      }
      out[key] = merged;
    } else if (a && typeof a === 'object' && !Array.isArray(a) && b && typeof b === 'object' && !Array.isArray(b)) {
      out[key] = mergeSettings(a, b);
    } else {
      out[key] = b;
    }
  }
  return out;
}

// ───── Payment requests ─────
export async function submitPaymentRequest(payload) {
  const ref = await addDoc(collection(db, 'payment_requests'), {
    ...payload,
    status: 'pending',
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function listPaymentRequests(max = 200) {
  const q = query(collection(db, 'payment_requests'), orderBy('createdAt', 'desc'), limit(max));
  const snap = await getDocs(q);
  const out = [];
  snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
  return out;
}

export async function listMyPaymentRequests(uid, max = 50) {
  if (!uid) return [];
  // Query by uid on the server — the old version downloaded the 50
  // newest requests of ALL users and filtered client-side (missed the
  // user's own older requests and exposed other users' payment data).
  // Sorted client-side so no composite index is needed.
  const q = query(collection(db, 'payment_requests'), where('uid', '==', uid), limit(max));
  const snap = await getDocs(q);
  const out = [];
  snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
  const ts = (v) => {
    if (!v) return 0;
    if (typeof v.toDate === 'function') return v.toDate().getTime();
    if (typeof v === 'number') return v;
    const t = Date.parse(v);
    return Number.isFinite(t) ? t : 0;
  };
  out.sort((a, b) => ts(b.createdAt) - ts(a.createdAt));
  return out;
}

export async function updatePaymentRequest(id, patch) {
  await updateDoc(doc(db, 'payment_requests', id), { ...patch, updatedAt: serverTimestamp() });
}

export async function deletePaymentRequest(id) {
  await deleteDoc(doc(db, 'payment_requests', id));
}
