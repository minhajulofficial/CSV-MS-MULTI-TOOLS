import React, { useRef, useState } from 'react';
import {
  Palette,
  PanelTop,
  PanelBottom,
  Image as ImageIcon,
  Megaphone,
  BookOpen,
  UserCircle,
  Wallet,
  Globe,
  Plus,
  Trash2,
  ChevronDown,
  ChevronRight,
  Search as SearchIcon,
  AlertTriangle,
  Upload,
  Loader2,
  X as XIcon,
  PartyPopper,
  FileText,
  ExternalLink,
  Code2,
  Wrench,
} from 'lucide-react';
import { detectSecret } from '../../utils/secretGuard';
import { uploadBrandImage } from '../../services/brandingUploads';
import { AD_AUDIENCES } from '../AdSlot';

const SECTIONS = [
  { id: 'brand', label: 'Branding & logo', icon: Palette, keywords: 'logo name tagline favicon' },
  { id: 'header', label: 'Header / Top bar', icon: PanelTop, keywords: 'topbar nav menu pricing about contact' },
  { id: 'footer', label: 'Footer', icon: PanelBottom, keywords: 'social links copyright credit version' },
  { id: 'banners', label: 'Banner slides', icon: ImageIcon, keywords: 'hero slider carousel slide' },
  { id: 'adSlots', label: 'Ad slots', icon: ImageIcon, keywords: 'ads adsterra adsense banner native html embed' },
  { id: 'globalScripts', label: 'Site-wide scripts', icon: Code2, keywords: 'adsterra popunder social bar gtm analytics verification' },
  { id: 'notifications', label: 'Notifications', icon: Megaphone, keywords: 'announcements alerts updates' },
  { id: 'tutorial', label: 'Tutorial / Guide', icon: BookOpen, keywords: 'onboarding steps how-to' },
  { id: 'successModal', label: 'Success popup (post-generation)', icon: PartyPopper, keywords: 'confirmation share download whatsapp' },
  { id: 'developer', label: 'Developer bio', icon: UserCircle, keywords: 'author about credit me' },
  { id: 'payments', label: 'Payments (bKash / Nagad)', icon: Wallet, keywords: 'bkash nagad mfs payment numbers' },
  { id: 'seo', label: 'SEO', icon: Globe, keywords: 'meta description keywords twitter og search' },
  { id: 'tools', label: 'Tools', icon: Wrench, keywords: 'upscaler upscale external link pixelboost' },
  { id: 'pages', label: 'Pages (tutorials / events / offers)', icon: FileText, keywords: 'custom pages markdown slug url events offers' },
];

// Visual grouping for the 13 sub-sections. Sections appear in their
// existing JSX order; the active category just filters which ones are
// visible, so we don't have to reshuffle hundreds of lines of JSX.
const CATEGORIES = [
  {
    id: 'layout',
    label: 'Branding & Layout',
    description: 'Logo, header, footer and SEO metadata.',
    sections: ['brand', 'header', 'footer', 'seo'],
  },
  {
    id: 'content',
    label: 'Content & Pages',
    description: 'Banners, custom pages, tutorial, notifications, popups and bio.',
    sections: ['banners', 'pages', 'notifications', 'tutorial', 'successModal', 'developer', 'tools'],
  },
  {
    id: 'monetization',
    label: 'Monetization & Ads',
    description: 'Payment methods, ad slots and site-wide ad scripts.',
    sections: ['payments', 'adSlots', 'globalScripts'],
  },
];

function categoryForSection(sectionId) {
  return CATEGORIES.find((c) => c.sections.includes(sectionId));
}

function genId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">{label}</span>
      {children}
      {hint && <span className="block text-[10px] text-gray-400 dark:text-gray-500 mt-1">{hint}</span>}
    </label>
  );
}

function SecretWarning({ value }) {
  const found = detectSecret(typeof value === 'string' ? value : '');
  if (!found) return null;
  return (
    <div className="mt-1 flex items-start gap-1.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
      <AlertTriangle size={11} className="flex-shrink-0 mt-0.5" />
      <span>
        Looks like a secret ({found.label}). Site config is publicly readable — do <strong>not</strong> save secrets here.
      </span>
    </div>
  );
}

function Text({ value, onChange, placeholder, type = 'text' }) {
  const isText = type === 'text';
  return (
    <div>
      <input
        type={type}
        value={value ?? ''}
        onChange={(e) => onChange(type === 'number' ? Number(e.target.value) || 0 : e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500"
      />
      {isText && <SecretWarning value={value} />}
    </div>
  );
}

function TextArea({ value, onChange, placeholder, rows = 3 }) {
  return (
    <div>
      <textarea
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={rows}
        className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500 resize-y"
      />
      <SecretWarning value={value} />
    </div>
  );
}

function ImageUploadField({ value, onChange, placeholder = 'https://...', slot = 'logo' }) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  async function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Please choose an image file.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    setUploading(true);
    setUploadError('');
    try {
      const url = await uploadBrandImage(file, slot);
      onChange(url);
    } catch (err) {
      setUploadError(err?.message || 'Upload failed.');
    }
    setUploading(false);
    if (inputRef.current) inputRef.current.value = '';
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input
          type="text"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="flex-1 px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500"
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 hover:border-green-500 hover:text-green-500 text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 disabled:opacity-40"
        >
          {uploading ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
          {uploading ? 'Uploading…' : 'Upload'}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          onChange={handleFile}
          className="hidden"
        />
      </div>
      {uploadError && (
        <p className="text-[11px] leading-relaxed text-red-500 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-900/40 rounded-lg px-2.5 py-1.5">
          {uploadError}
        </p>
      )}
      {value && (
        <div className="relative inline-block group">
          <img
            src={value}
            alt="Preview"
            className="h-16 w-auto rounded-lg border border-gray-200 dark:border-gray-700 object-cover"
            onError={(e) => { e.target.style.display = 'none'; }}
          />
          <button
            type="button"
            onClick={() => onChange('')}
            className="absolute -top-1.5 -right-1.5 p-0.5 rounded-full bg-red-500 text-white opacity-0 group-hover:opacity-100 transition-opacity"
            title="Remove image"
          >
            <XIcon size={10} />
          </button>
        </div>
      )}
    </div>
  );
}

function Toggle({ value, onChange, label }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer">
      <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} className="accent-green-500 w-4 h-4" />
      <span className="text-xs text-gray-700 dark:text-gray-300">{label}</span>
    </label>
  );
}

function Section({ id, title, icon: Icon, open, setOpen, children, hidden, badge }) {
  if (hidden) return null;
  return (
    <div className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700">
      <button
        type="button"
        onClick={() => setOpen(open === id ? null : id)}
        className="w-full flex items-center justify-between px-5 py-3.5 text-left"
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon size={14} className="text-green-500 flex-shrink-0" />
          <span className="text-sm font-bold truncate">{title}</span>
          {badge && (
            <span className="ml-1 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400">
              {badge}
            </span>
          )}
        </span>
        {open === id ? <ChevronDown size={14} className="flex-shrink-0" /> : <ChevronRight size={14} className="flex-shrink-0" />}
      </button>
      {open === id && <div className="px-5 pb-5 border-t border-gray-100 dark:border-gray-800 pt-4">{children}</div>}
    </div>
  );
}

function ListEditor({ items = [], onChange, renderItem, newItem, addLabel = 'Add item' }) {
  function update(idx, patch) {
    const next = items.slice();
    next[idx] = { ...next[idx], ...patch };
    onChange(next);
  }
  function remove(idx) {
    const next = items.slice();
    next.splice(idx, 1);
    onChange(next);
  }
  function move(idx, dir) {
    const next = items.slice();
    const j = idx + dir;
    if (j < 0 || j >= next.length) return;
    [next[idx], next[j]] = [next[j], next[idx]];
    onChange(next);
  }
  return (
    <div className="space-y-3">
      {items.map((item, idx) => (
        <div key={item.id || idx} className="rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-3">
          {renderItem(item, idx, (patch) => update(idx, patch))}
          <div className="flex items-center justify-end gap-1 mt-2">
            <button type="button" onClick={() => move(idx, -1)} disabled={idx === 0}
              className="text-[10px] px-2 py-1 rounded border border-gray-200 dark:border-gray-700 disabled:opacity-30">Up</button>
            <button type="button" onClick={() => move(idx, 1)} disabled={idx === items.length - 1}
              className="text-[10px] px-2 py-1 rounded border border-gray-200 dark:border-gray-700 disabled:opacity-30">Down</button>
            <button type="button" onClick={() => remove(idx)}
              className="text-[10px] px-2 py-1 rounded border border-red-200 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 inline-flex items-center gap-1">
              <Trash2 size={11} /> Remove
            </button>
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...items, { id: genId(), ...newItem }])}
        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-gray-300 dark:border-gray-700 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 hover:text-green-500 hover:border-green-500 transition-colors"
      >
        <Plus size={12} /> {addLabel}
      </button>
    </div>
  );
}

export default function SiteConfigEditor({ draft, setDraft }) {
  const [open, setOpen] = useState('brand');
  const [activeCategory, setActiveCategory] = useState('layout');
  const [searchQuery, setSearchQuery] = useState('');

  // A section is visible when (a) it lives in the active category OR a
  // search query is active, AND (b) the search query (if any) matches
  // its label or keywords. Empty query → category filter only.
  const normQuery = searchQuery.trim().toLowerCase();
  function isSectionVisible(id) {
    const meta = SECTIONS.find((s) => s.id === id);
    if (normQuery) {
      const hay = `${meta?.label || ''} ${meta?.keywords || ''}`.toLowerCase();
      return hay.includes(normQuery);
    }
    if (activeCategory === 'all') return true;
    return categoryForSection(id)?.id === activeCategory;
  }
  const visibleCount = SECTIONS.filter((s) => isSectionVisible(s.id)).length;

  function patch(section, value) {
    setDraft({ ...draft, [section]: { ...(draft[section] || {}), ...value } });
  }
  function setList(section, list) {
    setDraft({ ...draft, [section]: list });
  }

  const brand = draft.brand || {};
  const header = draft.header || {};
  const navLinks = Array.isArray(header.navLinks) ? header.navLinks : [];
  const footer = draft.footer || {};
  const banners = draft.banners || [];
  // adSlots is stored as { slotId: config } so AdSlot.jsx can do an O(1)
  // lookup. The editor needs an array of { slotId, ...config } to render
  // each slot as a removable / re-orderable card. Convert in both directions.
  const adSlotsObj =
    draft.adSlots && typeof draft.adSlots === 'object' && !Array.isArray(draft.adSlots)
      ? draft.adSlots
      : {};
  const adSlotsList = Object.entries(adSlotsObj).map(([slotId, cfg]) => ({
    slotId,
    ...(cfg || {}),
  }));
  function setAdSlots(list) {
    const obj = {};
    (list || []).forEach((item) => {
      if (!item) return;
      const id = ((item.slotId) || '').trim();
      if (!id) return;
      // Drop the array-row helpers (id from genId, slotId itself) before persisting.
      const cfg = {};
      Object.keys(item).forEach((k) => {
        if (k !== 'id' && k !== 'slotId') cfg[k] = item[k];
      });
      obj[id] = cfg;
    });
    setDraft({ ...draft, adSlots: obj });
  }
  const notifications = draft.notifications || [];
  const tutorial = draft.tutorial || { steps: [] };
  const successModal = draft.successModal || {};
  const developer = draft.developer || { links: {} };
  const payments = draft.payments || { methods: {} };
  const seo = draft.seo || {};
  const globalScripts = draft.globalScripts || {};
  // 20 fixed page slots. mergeSettings() in AdminPanel guarantees the
  // array is always exactly 20 long, so editing by index is safe.
  const pageItems = (draft.pages && Array.isArray(draft.pages.items))
    ? draft.pages.items
    : [];
  function patchPage(idx, value) {
    const next = pageItems.slice();
    next[idx] = { ...(next[idx] || {}), ...value };
    setDraft({ ...draft, pages: { ...(draft.pages || {}), items: next } });
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        These settings live on <code className="text-[10px]">settings/app</code> and update everywhere on the site in real time.
      </p>

      <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/40 text-[11px] text-amber-700 dark:text-amber-300">
        <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
        <span>
          <strong>Public document.</strong> Everything you save here is readable by anyone visiting the site (including
          banner copy, notifications and ad HTML). Never paste API keys, passwords or other secrets — fields that
          look like credentials will be flagged inline and again on save.
        </span>
      </div>

      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1 flex items-center gap-1 flex-wrap">
            {[{ id: 'all', label: 'All' }, ...CATEGORIES].map((c) => {
              const isActive = !normQuery && activeCategory === c.id;
              const count = c.id === 'all'
                ? SECTIONS.length
                : (CATEGORIES.find((x) => x.id === c.id)?.sections.length || 0);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => { setActiveCategory(c.id); setSearchQuery(''); }}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-green-500 text-white'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                  }`}
                >
                  {c.label}
                  <span className={`text-[9px] font-bold px-1 rounded ${isActive ? 'bg-white/25' : 'bg-white dark:bg-gray-900 text-gray-400 dark:text-gray-500'}`}>{count}</span>
                </button>
              );
            })}
          </div>
          <div className="relative sm:w-72">
            <SearchIcon size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search settings… (e.g. adsterra, slug, footer)"
              className="w-full pl-7 pr-7 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-full text-xs focus:outline-none focus:border-green-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                aria-label="Clear search"
              >
                <XIcon size={12} />
              </button>
            )}
          </div>
        </div>

        {!normQuery && activeCategory !== 'all' && (
          <p className="text-[11px] text-gray-500 dark:text-gray-400 px-1">
            {CATEGORIES.find((c) => c.id === activeCategory)?.description}
          </p>
        )}
        {normQuery && (
          <p className="text-[11px] text-gray-500 dark:text-gray-400 px-1">
            {visibleCount === 0
              ? <>No settings match <span className="font-mono">&quot;{searchQuery}&quot;</span>.</>
              : <>{visibleCount} section{visibleCount === 1 ? '' : 's'} matching <span className="font-mono">&quot;{searchQuery}&quot;</span>.</>}
          </p>
        )}
      </div>

      <Section id="brand" title="Branding & logo" icon={Palette} open={open} setOpen={setOpen} hidden={!isSectionVisible('brand')}>
        <div className="grid md:grid-cols-2 gap-4">
          <Field label="Brand name"><Text value={brand.name} onChange={(v) => patch('brand', { name: v })} /></Field>
          <Field label="Tagline"><Text value={brand.tagline} onChange={(v) => patch('brand', { tagline: v })} /></Field>
          <Field label="Accent text" hint="Coloured prefix in logo (e.g. CSV)"><Text value={brand.nameAccent} onChange={(v) => patch('brand', { nameAccent: v })} /></Field>
          <Field label="Plain text" hint="Rest of logo (e.g. TREE)"><Text value={brand.nameRest} onChange={(v) => patch('brand', { nameRest: v })} /></Field>
          <Field label="Logo — light mode" hint="Header logo on light theme. Upload or paste URL."><ImageUploadField slot="logo" value={brand.logoUrl} onChange={(v) => patch('brand', { logoUrl: v })} /></Field>
          <Field label="Logo — dark mode" hint="Header logo on dark theme. Empty = auto white version."><ImageUploadField slot="logo-dark" value={brand.logoUrlDark} onChange={(v) => patch('brand', { logoUrlDark: v })} /></Field>
          <Field label="Footer logo" hint="Separate logo for the dark footer. Empty = dark-mode logo."><ImageUploadField slot="footer-logo" value={brand.footerLogoUrl} onChange={(v) => patch('brand', { footerLogoUrl: v })} /></Field>
          <Field label="Favicon" hint="Upload or paste URL."><ImageUploadField slot="favicon" value={brand.favicon} onChange={(v) => patch('brand', { favicon: v })} /></Field>
          <div className="md:col-span-2">
            <Field label="Site description"><TextArea value={brand.description} onChange={(v) => patch('brand', { description: v })} /></Field>
          </div>
        </div>
      </Section>

      <Section id="header" title="Header / Top bar" icon={PanelTop} open={open} setOpen={setOpen} hidden={!isSectionVisible('header')}>
        <div className="space-y-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-3">Navigation Links</p>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 space-y-2">
                <p className="text-xs font-bold text-gray-700 dark:text-gray-300">Tools Dropdown</p>
                <Toggle value={header.showToolsDropdown !== false} onChange={(v) => patch('header', { showToolsDropdown: v })} label="Show in nav" />
              </div>
              <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 space-y-2">
                <p className="text-xs font-bold text-gray-700 dark:text-gray-300">Generator</p>
                <Toggle value={header.showGeneratorLink !== false} onChange={(v) => patch('header', { showGeneratorLink: v })} label="Show in nav" />
                <Field label="URL path" hint="Internal path or external URL"><Text value={header.generatorUrl || '/tools/generator'} onChange={(v) => patch('header', { generatorUrl: v })} placeholder="/tools/generator" /></Field>
              </div>
              <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 space-y-2">
                <p className="text-xs font-bold text-gray-700 dark:text-gray-300">Events</p>
                <Toggle value={header.showEventsLink !== false} onChange={(v) => patch('header', { showEventsLink: v })} label="Show in nav" />
                <Field label="URL path" hint="Internal path or external URL"><Text value={header.eventsUrl || '/events'} onChange={(v) => patch('header', { eventsUrl: v })} placeholder="/events" /></Field>
              </div>
              <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 space-y-2">
                <p className="text-xs font-bold text-gray-700 dark:text-gray-300">Discord</p>
                <Toggle value={header.showDiscordLink !== false} onChange={(v) => patch('header', { showDiscordLink: v })} label="Show in nav" />
                <Field label="Discord URL"><Text value={header.discordUrl || ''} onChange={(v) => patch('header', { discordUrl: v })} placeholder="https://discord.gg/..." /></Field>
              </div>
              <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 space-y-2">
                <p className="text-xs font-bold text-gray-700 dark:text-gray-300">Pricing</p>
                <Toggle value={header.showPricingLink !== false} onChange={(v) => patch('header', { showPricingLink: v })} label="Show in nav" />
                <Field label="URL path"><Text value={header.pricingUrl || '/pricing'} onChange={(v) => patch('header', { pricingUrl: v })} placeholder="/pricing" /></Field>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100 dark:border-gray-800">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-3">Custom Nav Links</p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-3">
              Additional links shown in the topbar after built-in ones. Use a site path (e.g. /about) for internal pages or
              a full https:// URL for external links (opens in a new tab).
            </p>
            <ListEditor
              items={navLinks}
              onChange={(list) => patch('header', { navLinks: list })}
              newItem={{ label: 'New link', href: '/', enabled: true }}
              addLabel="Add nav link"
              renderItem={(l, idx, update) => (
                <div className="grid md:grid-cols-2 gap-3">
                  <Field label="Label"><Text value={l.label} onChange={(v) => update({ label: v })} placeholder="About" /></Field>
                  <Field label="URL / path"><Text value={l.href} onChange={(v) => update({ href: v })} placeholder="/about or https://..." /></Field>
                  <div className="flex items-end">
                    <Toggle value={l.enabled !== false} onChange={(v) => update({ enabled: v })} label="Show in topbar" />
                  </div>
                </div>
              )}
            />
          </div>

          <div className="pt-4 border-t border-gray-100 dark:border-gray-800">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-3">Right-Side Buttons</p>
            <div className="grid md:grid-cols-2 gap-3">
              <Toggle value={header.showCreditsBadge !== false} onChange={(v) => patch('header', { showCreditsBadge: v })} label="Show credits badge" />
              <Toggle value={header.showNotifications !== false} onChange={(v) => patch('header', { showNotifications: v })} label="Show notifications bell" />
              <Toggle value={header.showDeveloperBio !== false} onChange={(v) => patch('header', { showDeveloperBio: v })} label="Show developer bio button" />
              <Toggle value={header.showTutorial !== false} onChange={(v) => patch('header', { showTutorial: v })} label="Show tutorial button" />
              <Toggle value={header.showSourceIcon !== false} onChange={(v) => patch('header', { showSourceIcon: v })} label="Show source code link" />
              <Toggle value={header.showStatusIcon !== false} onChange={(v) => patch('header', { showStatusIcon: v })} label="Show status indicator" />
              <Toggle value={header.showThemeToggle !== false} onChange={(v) => patch('header', { showThemeToggle: v })} label="Show dark/light toggle" />
              <Toggle value={header.showRefresh !== false} onChange={(v) => patch('header', { showRefresh: v })} label="Show refresh button" />
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100 dark:border-gray-800">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-3">Status & Source</p>
            <div className="grid md:grid-cols-2 gap-4">
              <Field label="Status label" hint="Tooltip on the green status dot"><Text value={header.statusLabel} onChange={(v) => patch('header', { statusLabel: v })} /></Field>
              <Field label="Source link label"><Text value={header.sourceLabel} onChange={(v) => patch('header', { sourceLabel: v })} /></Field>
              <div className="md:col-span-2">
                <Field label="Source link URL"><Text value={header.sourceUrl} onChange={(v) => patch('header', { sourceUrl: v })} placeholder="https://github.com/..." /></Field>
              </div>
            </div>
          </div>
        </div>
      </Section>

      <Section id="footer" title="Footer" icon={PanelBottom} open={open} setOpen={setOpen} hidden={!isSectionVisible('footer')}>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <Field label="Footer blurb"><TextArea value={footer.blurb} onChange={(v) => patch('footer', { blurb: v })} /></Field>
          </div>
          <Field label="Copyright owner"><Text value={footer.copyright} onChange={(v) => patch('footer', { copyright: v })} /></Field>
          <Field label="Credit line" hint="Shown next to the © year"><Text value={footer.creditLine} onChange={(v) => patch('footer', { creditLine: v })} /></Field>
          <Field label="Version label"><Text value={footer.version} onChange={(v) => patch('footer', { version: v })} placeholder="v3.1.0" /></Field>
          <Toggle value={footer.showVersion !== false} onChange={(v) => patch('footer', { showVersion: v })} label="Show version line" />
          <h4 className="md:col-span-2 text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mt-2">Social links</h4>
          {['twitter', 'instagram', 'youtube', 'facebook', 'linkedin', 'github', 'website', 'email'].map((key) => (
            <Field key={key} label={key.charAt(0).toUpperCase() + key.slice(1)}>
              <Text
                value={(footer.socials || {})[key]}
                onChange={(v) => patch('footer', { socials: { ...(footer.socials || {}), [key]: v } })}
                placeholder={key === 'email' ? 'hello@example.com' : 'https://...'}
              />
            </Field>
          ))}
        </div>
      </Section>

      <Section id="banners" title="Banner slides" icon={ImageIcon} open={open} setOpen={setOpen} hidden={!isSectionVisible('banners')}>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">Auto-rotating slides shown above the dashboard. Leave empty to show a default gradient.</p>
        <ListEditor
          items={banners}
          onChange={(list) => setList('banners', list)}
          newItem={{ title: 'New offer', subtitle: 'Add details here', cta: 'Learn more', href: '#', gradient: 'from-emerald-400 to-cyan-400', imageUrl: '' }}
          addLabel="Add slide"
          renderItem={(slide, idx, update) => (
            <div className="grid md:grid-cols-2 gap-3">
              <Field label="Title"><Text value={slide.title} onChange={(v) => update({ title: v })} /></Field>
              <Field label="Subtitle"><Text value={slide.subtitle} onChange={(v) => update({ subtitle: v })} /></Field>
              <Field label="CTA label"><Text value={slide.cta} onChange={(v) => update({ cta: v })} /></Field>
              <Field label="CTA URL"><Text value={slide.href} onChange={(v) => update({ href: v })} placeholder="https://..." /></Field>
              <Field label="Image (upload or URL)" hint="Upload an image or paste a URL"><ImageUploadField value={slide.imageUrl} onChange={(v) => update({ imageUrl: v })} /></Field>
              <Field label="Tailwind gradient" hint="e.g. from-emerald-400 to-cyan-400"><Text value={slide.gradient} onChange={(v) => update({ gradient: v })} /></Field>
            </div>
          )}
        />
      </Section>

      <Section id="adSlots" title="Ad slots" icon={ImageIcon} open={open} setOpen={setOpen} hidden={!isSectionVisible('adSlots')}>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">
          Place reserved ad slots used across the site. Each slot is keyed by
          a fixed <code>slotId</code> referenced in code.
        </p>
        <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-2">
          Built-in positions:{' '}
          <span className="font-mono">site-top</span> ·{' '}
          <span className="font-mono">site-bottom</span> ·{' '}
          <span className="font-mono">tools-top</span> ·{' '}
          <span className="font-mono">tools-bottom</span> ·{' '}
          <span className="font-mono">landing-hero</span> ·{' '}
          <span className="font-mono">dashboard-mid</span> ·{' '}
          <span className="font-mono">dashboard-bottom</span> ·{' '}
          <span className="font-mono">pricing-top</span> ·{' '}
          <span className="font-mono">sidebar-bottom</span> ·{' '}
          <span className="font-mono">events-bottom</span>
        </p>
        <div className="mb-3 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-700/40 text-[11px] text-emerald-700 dark:text-emerald-300 leading-relaxed">
          <strong>Adsterra:</strong> use type <em>Raw HTML / ad network</em> and paste the <strong>Banner</strong> or <strong>Native Banner</strong> snippet
          here, then set its Height. Each slot renders isolated, so use a <strong>separate placement code per slot</strong> — never paste the same banner code twice.
          <strong>Popunder</strong> and <strong>Social Bar</strong> formats do <em>not</em> belong in slots — paste those
          into <em>Site-wide scripts</em> below instead, otherwise they will not load.
          <strong>Duo</strong> type: 2 banners side-by-side; add a 3rd for trio layout (728 left, two 320s stacked top-bottom on the right).
        </div>
        <ListEditor
          items={adSlotsList}
          onChange={setAdSlots}
          newItem={{ slotId: 'dashboard-mid', enabled: true, type: 'card', title: '', body: '', cta: 'Learn more', href: '', imageUrl: '', html: '', label: 'Sponsored' }}
          addLabel="Add ad slot"
          renderItem={(slot, idx, update) => (
            <div className="grid md:grid-cols-2 gap-3">
              <Field label="Slot ID" hint="Must match the slotId used in <AdSlot slotId=...>.">
                <Text value={slot.slotId} onChange={(v) => update({ slotId: v })} placeholder="dashboard-mid" />
              </Field>
              <Field label="Type">
                <select value={slot.type || 'card'} onChange={(e) => update({ type: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500">
                  <option value="card">Built-in card</option>
                  <option value="image">Image banner</option>
                  <option value="html">Raw HTML / ad network</option>
                  <option value="wide">Wide banner (full-width fluid)</option>
                  <option value="duo">Banner row (728×90 + 320×50 ×2)</option>
                </select>
              </Field>
              <Field label="Sponsored label" hint="Tiny label above the ad. Defaults to 'Sponsored'.">
                <Text value={slot.label} onChange={(v) => update({ label: v })} placeholder="Sponsored" />
              </Field>
              <Field label="Audience" hint="Who sees this slot.">
                <select value={slot.audience || 'all'} onChange={(e) => update({ audience: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500">
                  {AD_AUDIENCES.map((a) => (
                    <option key={a.id} value={a.id}>{a.label}</option>
                  ))}
                </select>
              </Field>
              <div className="flex items-end">
                <Toggle value={slot.enabled !== false} onChange={(v) => update({ enabled: v })} label="Enabled" />
              </div>
              {slot.type === 'card' && (
                <>
                  <Field label="Title"><Text value={slot.title} onChange={(v) => update({ title: v })} /></Field>
                  <Field label="CTA label"><Text value={slot.cta} onChange={(v) => update({ cta: v })} /></Field>
                  <div className="md:col-span-2"><Field label="Body"><TextArea value={slot.body} onChange={(v) => update({ body: v })} /></Field></div>
                  <Field label="CTA URL"><Text value={slot.href} onChange={(v) => update({ href: v })} placeholder="https://..." /></Field>
                </>
              )}
              {slot.type === 'image' && (
                <>
                  <Field label="Image (upload or URL)"><ImageUploadField value={slot.imageUrl} onChange={(v) => update({ imageUrl: v })} /></Field>
                  <Field label="Click URL"><Text value={slot.href} onChange={(v) => update({ href: v })} placeholder="https://..." /></Field>
                </>
              )}
              {slot.type === 'duo' && (
                <>
                  <div className="md:col-span-2">
                    <Field label="Left HTML — 728×90 leaderboard" hint="Paste the leaderboard snippet.">
                      <TextArea rows={5} value={slot.html} onChange={(v) => update({ html: v })} placeholder="<script>...</script>" />
                    </Field>
                  </div>
                  <div className="md:col-span-2">
                    <Field label="Middle HTML — 320×50 mobile banner" hint="Paste the first mobile banner snippet.">
                      <TextArea rows={5} value={slot.html2} onChange={(v) => update({ html2: v })} placeholder="<script>...</script>" />
                    </Field>
                  </div>
                  <div className="md:col-span-2">
                    <Field label="Right HTML — 320×50 mobile banner (2nd)" hint="Paste the second mobile banner snippet. Empty = hidden.">
                      <TextArea rows={5} value={slot.html3} onChange={(v) => update({ html3: v })} placeholder="<script>...</script>" />
                    </Field>
                  </div>
                </>
              )}
              {slot.type === 'wide' && (
                <>
                  <Field label="Height (px)" hint="Card height — the creative fills 100% width.">
                    <Text type="number" value={slot.height ?? 90} onChange={(v) => update({ height: Number(v) > 0 ? Number(v) : 90 })} placeholder="90" />
                  </Field>
                  <div className="md:col-span-2">
                    <Field label="HTML — fluid full-width creative" hint="Responsive / native snippet. Rendered edge-to-edge in a gradient-ring card.">
                      <TextArea rows={7} value={slot.html} onChange={(v) => update({ html: v })} placeholder={'<script async src="..."></script>\n<ins class="adsbygoogle" ...></ins>'} />
                    </Field>
                  </div>
                </>
              )}
              {slot.type === 'html' && (
                <>
                  <Field label="Width (px)" hint="728 for leaderboard, 468 for banner. Empty = fluid full-width.">
                    <Text type="number" value={slot.width ?? ''} onChange={(v) => update({ width: Number(v) > 0 ? Number(v) : '' })} placeholder="728" />
                  </Field>
                  <Field label="Height (px)" hint="90 for 728×90, 60 for 468×60, 250 for 300×250.">
                    <Text type="number" value={slot.height ?? 250} onChange={(v) => update({ height: Number(v) > 0 ? Number(v) : 250 })} placeholder="90" />
                  </Field>
                  <div className="md:col-span-2">
                    <Field label="HTML / embed code" hint="Paste the full embed snippet from your ad network (AdSense, Adsterra, PropellerAds, etc.). Rendered as-is — trusted networks only.">
                      <TextArea rows={7} value={slot.html} onChange={(v) => update({ html: v })} placeholder={'<script async src="..."></script>\n<ins class="adsbygoogle" ...></ins>'} />
                    </Field>
                  </div>
                </>
              )}
            </div>
          )}
        />
      </Section>

      <Section id="globalScripts" title="Site-wide scripts" icon={Code2} open={open} setOpen={setOpen} hidden={!isSectionVisible('globalScripts')}>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
          Snippets injected into every page exactly once. Use this for ad-network scripts that load themselves
          (Adsterra <strong>Popunder</strong> / <strong>Social Bar</strong>, AdSense{' '}
          <span className="font-mono">pagead.js</span>, GTM bootstrap, search-console verification
          meta tags, etc.). Inline <code className="text-[10px]">&lt;script&gt;</code>{' '}
          and external <code className="text-[10px]">&lt;script src="..."&gt;</code> tags both run.
        </p>
        <div className="mb-4 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/40 text-[11px] text-amber-700 dark:text-amber-300 leading-relaxed">
          <strong>Public document.</strong> Anything pasted here runs on every visitor's browser. Paste
          embed snippets from trusted networks only — never API keys, server credentials, or any
          script that could compromise users.
        </div>
        <div className="grid gap-3">
          <Toggle
            value={globalScripts.enabled === true}
            onChange={(v) => patch('globalScripts', { enabled: v })}
            label="Enable site-wide scripts"
          />
          <Field
            label="Head scripts / meta tags"
            hint="Loaded into <head>. Good for verification meta tags and analytics bootstrap."
          >
            <TextArea
              rows={6}
              value={globalScripts.head}
              onChange={(v) => patch('globalScripts', { head: v })}
              placeholder={'<meta name="google-site-verification" content="..." />\n<script>...</script>'}
            />
          </Field>
          <Field
            label="Body scripts (Adsterra Popunder / Social Bar, AdSense pagead, etc.)"
            hint="Loaded at end of <body>. Paste the full snippet — invoke.js loaders run automatically."
          >
            <TextArea
              rows={8}
              value={globalScripts.body}
              onChange={(v) => patch('globalScripts', { body: v })}
              placeholder={'<script type="text/javascript" src="//pl12345.profitablecpmrate.com/abc/invoke.js"></script>'}
            />
          </Field>
          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            Tip: enabling Adsterra Popunder / Social Bar typically takes a few minutes after saving — clear cache
            and visit the site in a private window if it doesn't show up immediately.
          </p>
        </div>
      </Section>

      <Section id="notifications" title="Notifications (moved to Overview → Notifications)" icon={Megaphone} open={open} setOpen={setOpen} hidden={true}>
        <ListEditor
          items={notifications}
          onChange={(list) => setList('notifications', list)}
          newItem={{ title: 'New update', body: '', href: '', kind: 'info', createdAt: Date.now() }}
          addLabel="Add notification"
          renderItem={(n, idx, update) => (
            <div className="grid md:grid-cols-2 gap-3">
              <Field label="Title"><Text value={n.title} onChange={(v) => update({ title: v })} /></Field>
              <Field label="Kind">
                <select value={n.kind || 'info'} onChange={(e) => update({ kind: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500">
                  <option value="info">Info</option>
                  <option value="success">Success</option>
                  <option value="warning">Warning</option>
                  <option value="error">Critical</option>
                </select>
              </Field>
              <div className="md:col-span-2"><Field label="Body"><TextArea value={n.body} onChange={(v) => update({ body: v })} /></Field></div>
              <Field label="Link (optional)"><Text value={n.href} onChange={(v) => update({ href: v })} /></Field>
              <Field label="Created at (ms)"><Text type="number" value={n.createdAt} onChange={(v) => update({ createdAt: v })} /></Field>
            </div>
          )}
        />
      </Section>

      <Section id="tutorial" title="Tutorial / Guide" icon={BookOpen} open={open} setOpen={setOpen} hidden={!isSectionVisible('tutorial')}>
        <div className="grid md:grid-cols-2 gap-3 mb-4">
          <div className="md:col-span-2">
            <Toggle value={tutorial.enabled !== false} onChange={(v) => patch('tutorial', { enabled: v })} label="Show tutorial button in topbar" />
          </div>
          <Field label="Eyebrow"><Text value={tutorial.eyebrow} onChange={(v) => patch('tutorial', { eyebrow: v })} /></Field>
          <Field label="Title"><Text value={tutorial.title} onChange={(v) => patch('tutorial', { title: v })} /></Field>
          <div className="md:col-span-2"><Field label="Tip"><TextArea value={tutorial.tip} onChange={(v) => patch('tutorial', { tip: v })} /></Field></div>
        </div>
        <ListEditor
          items={tutorial.steps || []}
          onChange={(list) => patch('tutorial', { steps: list })}
          newItem={{ title: 'New step', body: '' }}
          addLabel="Add step"
          renderItem={(step, idx, update) => (
            <div className="grid md:grid-cols-2 gap-3">
              <Field label="Step title"><Text value={step.title} onChange={(v) => update({ title: v })} /></Field>
              <Field label="Icon name (lucide)" hint="Optional, e.g. Sparkles, Upload, Wand2"><Text value={step.icon} onChange={(v) => update({ icon: v })} /></Field>
              <div className="md:col-span-2"><Field label="Description"><TextArea value={step.body} onChange={(v) => update({ body: v })} /></Field></div>
            </div>
          )}
        />
      </Section>

      <Section id="successModal" title="Success popup (post-generation)" icon={PartyPopper} open={open} setOpen={setOpen} hidden={!isSectionVisible('successModal')}>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
          Shown after a metadata or prompt batch finishes successfully. Toggle off to suppress entirely (downloads still work via the toolbar buttons). Use <code>{'{count}'}</code> in the subtitle templates — it's replaced with the number of generated rows.
        </p>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <Toggle
              value={successModal.enabled !== false}
              onChange={(v) => patch('successModal', { enabled: v })}
              label="Show success popup after generation"
            />
          </div>

          <Field label="Title (metadata mode)">
            <Text value={successModal.title} onChange={(v) => patch('successModal', { title: v })} placeholder="Metadata Generated!" />
          </Field>
          <Field label="Title (prompt mode)">
            <Text value={successModal.promptTitle} onChange={(v) => patch('successModal', { promptTitle: v })} placeholder="Prompts Generated!" />
          </Field>
          <Field label="Subtitle template (metadata)" hint="Use {count} for the row count.">
            <Text value={successModal.subtitleTemplate} onChange={(v) => patch('successModal', { subtitleTemplate: v })} placeholder="Successfully generated {count} metadata sets." />
          </Field>
          <Field label="Subtitle template (prompt)" hint="Use {count} for the row count.">
            <Text value={successModal.promptSubtitleTemplate} onChange={(v) => patch('successModal', { promptSubtitleTemplate: v })} placeholder="Successfully generated {count} prompts." />
          </Field>

          <h4 className="md:col-span-2 text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mt-2">Social share</h4>
          <div className="md:col-span-2">
            <Toggle
              value={successModal.showSocialShare !== false}
              onChange={(v) => patch('successModal', { showSocialShare: v })}
              label="Show Twitter / Facebook / LinkedIn share row"
            />
          </div>
          <Field label="Social share section title">
            <Text value={successModal.shareSectionTitle} onChange={(v) => patch('successModal', { shareSectionTitle: v })} placeholder="Share with your network" />
          </Field>
          <Field label="Share text">
            <Text value={successModal.shareText} onChange={(v) => patch('successModal', { shareText: v })} placeholder="I just generated metadata in seconds with CSV Tree — try it free:" />
          </Field>
          <div className="md:col-span-2">
            <Field label="Share URL" hint="Leave empty to auto-use the current site URL.">
              <Text value={successModal.shareUrl} onChange={(v) => patch('successModal', { shareUrl: v })} placeholder="https://csvtree.pro.bd" />
            </Field>
          </div>

          <h4 className="md:col-span-2 text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mt-2">Copy-link block</h4>
          <div className="md:col-span-2">
            <Toggle
              value={successModal.showShareLink !== false}
              onChange={(v) => patch('successModal', { showShareLink: v })}
              label="Show 'Share CSV Tree' copy-link block"
            />
          </div>
          <div className="md:col-span-2">
            <Field label="Copy-link section title">
              <Text value={successModal.shareLinkSectionTitle} onChange={(v) => patch('successModal', { shareLinkSectionTitle: v })} placeholder="Share CSV Tree" />
            </Field>
          </div>

          <h4 className="md:col-span-2 text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mt-2">More ways to engage</h4>
          <div className="md:col-span-2">
            <Field label="Section title">
              <Text value={successModal.engageSectionTitle} onChange={(v) => patch('successModal', { engageSectionTitle: v })} placeholder="More ways to engage" />
            </Field>
          </div>
          <div>
            <Toggle
              value={successModal.showWhatsApp !== false}
              onChange={(v) => patch('successModal', { showWhatsApp: v })}
              label="Show WhatsApp invite card"
            />
          </div>
          <div>
            <Toggle
              value={successModal.showDownload !== false}
              onChange={(v) => patch('successModal', { showDownload: v })}
              label="Show CSV download card"
            />
          </div>
          <Field label="WhatsApp URL">
            <Text value={successModal.whatsappUrl} onChange={(v) => patch('successModal', { whatsappUrl: v })} placeholder="https://chat.whatsapp.com/..." />
          </Field>
          <Field label="WhatsApp card title">
            <Text value={successModal.whatsappTitle} onChange={(v) => patch('successModal', { whatsappTitle: v })} placeholder="Join our WhatsApp Group" />
          </Field>
          <div className="md:col-span-2">
            <Field label="WhatsApp card description">
              <Text value={successModal.whatsappDescription} onChange={(v) => patch('successModal', { whatsappDescription: v })} placeholder="Get support, share tips, and connect with other users." />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Download card description">
              <Text value={successModal.downloadDescription} onChange={(v) => patch('successModal', { downloadDescription: v })} placeholder="Export your generated content." />
            </Field>
          </div>

          <div className="md:col-span-2 mt-2">
            <Toggle
              value={successModal.showDontShowAgain !== false}
              onChange={(v) => patch('successModal', { showDontShowAgain: v })}
              label="Show 'Don't show again' checkbox"
            />
          </div>
        </div>
      </Section>

      <Section id="developer" title="Developer bio" icon={UserCircle} open={open} setOpen={setOpen} hidden={!isSectionVisible('developer')}>
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Show developer popup">
            <Toggle value={developer.enabled !== false} onChange={(v) => patch('developer', { enabled: v })} label="Visible in topbar" />
          </Field>
          <Field label="Photo URL"><Text value={developer.photoUrl} onChange={(v) => patch('developer', { photoUrl: v })} /></Field>
          <Field label="Name"><Text value={developer.name} onChange={(v) => patch('developer', { name: v })} /></Field>
          <Field label="Role"><Text value={developer.role} onChange={(v) => patch('developer', { role: v })} /></Field>
          <div className="md:col-span-2"><Field label="Bio"><TextArea value={developer.bio} onChange={(v) => patch('developer', { bio: v })} /></Field></div>
          <h4 className="md:col-span-2 text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mt-2">Social & contact</h4>
          {['github', 'website', 'twitter', 'instagram', 'linkedin', 'youtube', 'facebook', 'email'].map((key) => (
            <Field key={key} label={key}>
              <Text
                value={(developer.links || {})[key]}
                onChange={(v) => patch('developer', { links: { ...(developer.links || {}), [key]: v } })}
                placeholder={key === 'email' ? 'hello@example.com' : 'https://...'}
              />
            </Field>
          ))}
        </div>
      </Section>

      <Section id="payments" title="Payments (moved to Users & Money → Payments)" icon={Wallet} open={open} setOpen={setOpen} hidden={true}>
        <div className="grid md:grid-cols-2 gap-3 mb-4">
          <Field label="Currency"><Text value={payments.currency} onChange={(v) => patch('payments', { currency: v })} placeholder="BDT" /></Field>
          <Field label="USD → BDT rate"><Text type="number" value={payments.fxRate} onChange={(v) => patch('payments', { fxRate: v })} placeholder="120" /></Field>
          <div className="md:col-span-2">
            <Field label="Instructions shown to user">
              <TextArea rows={4} value={payments.instructions} onChange={(v) => patch('payments', { instructions: v })} />
            </Field>
          </div>
        </div>
        {['bkash', 'nagad'].map((m) => {
          const meth = (payments.methods || {})[m] || {};
          return (
            <div key={m} className="rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-3 mb-3">
              <h4 className="text-xs font-bold uppercase tracking-wider mb-2">{m === 'bkash' ? 'bKash' : 'Nagad'}</h4>
              <div className="grid md:grid-cols-2 gap-3">
                <Toggle value={meth.enabled !== false} onChange={(v) => patch('payments', { methods: { ...(payments.methods || {}), [m]: { ...meth, enabled: v } } })} label="Enabled" />
                <Field label="Receiver number">
                  <Text value={meth.number} onChange={(v) => patch('payments', { methods: { ...(payments.methods || {}), [m]: { ...meth, number: v } } })} placeholder="01XXXXXXXXX" />
                </Field>
                <Field label="Account type">
                  <select value={meth.accountType || 'personal'}
                    onChange={(e) => patch('payments', { methods: { ...(payments.methods || {}), [m]: { ...meth, accountType: e.target.value } } })}
                    className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:border-green-500">
                    <option value="personal">Personal (Send Money)</option>
                    <option value="agent">Agent</option>
                    <option value="merchant">Merchant (Payment)</option>
                  </select>
                </Field>
                <Field label="Action label">
                  <Text value={meth.action} onChange={(v) => patch('payments', { methods: { ...(payments.methods || {}), [m]: { ...meth, action: v } } })} placeholder="Send Money" />
                </Field>
              </div>
            </div>
          );
        })}
      </Section>

      <Section id="seo" title="SEO" icon={SearchIcon} open={open} setOpen={setOpen} hidden={!isSectionVisible('seo')}>
        <div className="grid md:grid-cols-2 gap-4">
          <Field label="Default title"><Text value={seo.title} onChange={(v) => patch('seo', { title: v })} /></Field>
          <Field label="Title template" hint="Use %s as the page title placeholder"><Text value={seo.titleTemplate} onChange={(v) => patch('seo', { titleTemplate: v })} placeholder="%s · CSV Tree" /></Field>
          <div className="md:col-span-2">
            <Field label="Meta description"><TextArea value={seo.description} onChange={(v) => patch('seo', { description: v })} /></Field>
          </div>
          <Field label="Keywords (comma separated)"><Text value={seo.keywords} onChange={(v) => patch('seo', { keywords: v })} /></Field>
          <Field label="Canonical site URL"><Text value={seo.siteUrl} onChange={(v) => patch('seo', { siteUrl: v })} placeholder="https://..." /></Field>
          <Field label="OG image" hint="Upload or paste URL. Shown when links are shared."><ImageUploadField slot="og-image" value={seo.ogImage} onChange={(v) => patch('seo', { ogImage: v })} placeholder="https://..." /></Field>
          <Field label="Twitter handle"><Text value={seo.twitter} onChange={(v) => patch('seo', { twitter: v })} placeholder="@yourhandle" /></Field>
        </div>
      </Section>

      <Section id="tools" title="Tools" icon={Wrench} open={open} setOpen={setOpen} hidden={!isSectionVisible('tools')}>
        <div className="mt-1 mb-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">Image Upscaler (external link)</p>
          <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-3">
            The internal upscaler has been removed. When enabled, every upscaler entry ("Open tool") links out to the
            external URL below in a new tab. Leave disabled to hide upscaler entries entirely.
          </p>
          <div className="grid md:grid-cols-2 gap-4">
            <Toggle value={header.upscaler?.enabled === true} onChange={(v) => patch('header', { upscaler: { ...(header.upscaler || {}), enabled: v } })} label="Enable upscaler external link" />
            <Field label="Upscaler URL"><Text value={header.upscaler?.url || ''} onChange={(v) => patch('header', { upscaler: { ...(header.upscaler || {}), url: v } })} placeholder="https://pixelboost.vercel.app" /></Field>
            <Field label="Label"><Text value={header.upscaler?.label || ''} onChange={(v) => patch('header', { upscaler: { ...(header.upscaler || {}), label: v } })} placeholder="Image Upscaler" /></Field>
          </div>
        </div>
        <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">Stock Image Builder (external link)</p>
          <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-3">
            When enabled, Stock Builder entries link out to the separate Stock Builder site. Same DB — admin free/pro controls apply to the external site. Leave disabled to keep it as internal tool.
          </p>
          <div className="grid md:grid-cols-2 gap-4">
            <Toggle value={header.stockBuilder?.enabled === true} onChange={(v) => patch('header', { stockBuilder: { ...(header.stockBuilder || {}), enabled: v } })} label="Enable Stock Builder external link" />
            <Field label="Stock Builder URL"><Text value={header.stockBuilder?.url || ''} onChange={(v) => patch('header', { stockBuilder: { ...(header.stockBuilder || {}), url: v } })} placeholder="https://stock.csvtree.pro.bd" /></Field>
            <Field label="Label"><Text value={header.stockBuilder?.label || ''} onChange={(v) => patch('header', { stockBuilder: { ...(header.stockBuilder || {}), label: v } })} placeholder="Stock Image Builder" /></Field>
          </div>
        </div>
      </Section>

      <Section id="pages" title="Pages (tutorials / events / offers)" icon={FileText} open={open} setOpen={setOpen} hidden={!isSectionVisible('pages')}>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
          20 reusable content slots. Enable a slot, set a slug and write Markdown content — the page goes live at{' '}
          <code className="text-[10px]">/p/&lt;slug&gt;</code>. <strong>Links are not auto-injected anywhere</strong>;
          paste the URL into a banner, notification, footer, etc. as you want.
        </p>
        <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-4">
          Markdown quick-ref: <code className="text-[10px]"># H1</code>, <code className="text-[10px]">**bold**</code>,{' '}
          <code className="text-[10px]">[link](https://...)</code>, <code className="text-[10px]">![alt](image-url)</code>,{' '}
          <code className="text-[10px]">- list item</code>, <code className="text-[10px]">&gt; quote</code>.
        </p>
        <div className="space-y-3">
          {pageItems.map((p, idx) => {
            const slot = p || {};
            const isEnabled = slot.enabled === true;
            const summary = slot.title || slot.slug || `Empty slot #${idx + 1}`;
            const slug = (slot.slug || '').trim();
            return (
              <details key={idx} className="rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
                <summary className="cursor-pointer flex items-center justify-between px-3 py-2.5 text-xs font-bold uppercase tracking-wider list-none">
                  <span className="flex items-center gap-2 truncate">
                    <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${isEnabled ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-600'}`} />
                    <span className="text-gray-400 dark:text-gray-500 font-mono text-[10px]">#{idx + 1}</span>
                    <span className="truncate">{summary}</span>
                  </span>
                  {isEnabled && slug && (
                    <a
                      href={`/p/${slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="ml-2 flex-shrink-0 inline-flex items-center gap-1 text-[10px] text-green-600 dark:text-green-400 hover:underline normal-case font-semibold"
                      title={`Open /p/${slug}`}
                    >
                      <ExternalLink size={10} /> open
                    </a>
                  )}
                </summary>
                <div className="px-3 pb-3 pt-1 grid md:grid-cols-2 gap-3">
                  <div className="md:col-span-2">
                    <Toggle value={isEnabled} onChange={(v) => patchPage(idx, { enabled: v })} label="Enable this page" />
                  </div>
                  <Field label="Slug" hint={slug ? `URL: /p/${slug}` : 'Lowercase, dashes only. Example: diwali-offer'}>
                    <Text
                      value={slot.slug}
                      onChange={(v) => patchPage(idx, { slug: (v || '').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-') })}
                      placeholder="diwali-offer"
                    />
                  </Field>
                  <Field label="Title">
                    <Text value={slot.title} onChange={(v) => patchPage(idx, { title: v })} placeholder="Diwali offer 2025" />
                  </Field>
                  <div className="md:col-span-2">
                    <Field label="Subtitle (optional)">
                      <Text value={slot.subtitle} onChange={(v) => patchPage(idx, { subtitle: v })} placeholder="Limited-time bonus credits" />
                    </Field>
                  </div>
                  <div className="md:col-span-2">
                    <Field label="Banner image (optional)" hint="Shown above the title.">
                      <ImageUploadField value={slot.bannerImage} onChange={(v) => patchPage(idx, { bannerImage: v })} />
                    </Field>
                  </div>
                  <div className="md:col-span-2">
                    <Field label="Body (Markdown)" hint="Headings, bold, links, images, lists, blockquote, code.">
                      <TextArea
                        rows={10}
                        value={slot.body}
                        onChange={(v) => patchPage(idx, { body: v })}
                        placeholder={'# Welcome\n\nThis is **markdown**.\n\n- list item\n- another\n\n[Visit our site](https://example.com)'}
                      />
                    </Field>
                  </div>
                  <div className="md:col-span-2">
                    <Toggle
                      value={!!slot.noindex}
                      onChange={(v) => patchPage(idx, { noindex: v })}
                      label="Hide from search engines (noindex,nofollow)"
                    />
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      </Section>
    </div>
  );
}
