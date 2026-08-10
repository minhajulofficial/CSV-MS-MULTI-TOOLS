// Microstock auto-update probe.
//
// Runs nightly via .github/workflows/microstock-pulse.yml (and can be run
// locally: `node scripts/microstockPulse.mjs`).
//
// It fetches the platforms' own official trend / royalty / contributor
// pages and writes a small `src/data/microstockPulse.json` snapshot:
//   { updated, probes: [{ label, url, ok, status, title, fetchedAt }] }
//
// The Microstock Analyzer reads this snapshot client-side and shows a
// live "auto-check" status (how many official sources came back healthy
// and when), so visitors always see up-to-date reliability signals for
// the verified data — without any fake/fabricated metrics.
//
// Nothing here scrapes personal data or download counts: it only checks
// that sources are reachable and records their <title>. Intentionally
// small so it can run on a free GitHub-hosted runner in seconds.

import { readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, '../src/data/microstockPulse.json');

const PROBE = [
  { label: 'Adobe Creative Trends', url: 'https://business.adobe.com/resources/creative-trends-report.html' },
  { label: 'Adobe Stock royalty rates', url: 'https://helpx.adobe.com/stock/contributor/payments-earnings/royalties-pricing/royalty-rates-assets.html' },
  { label: 'Shutterstock contributor', url: 'https://www.shutterstock.com/contributor' },
  { label: 'Getty VisualGPS (Cultural Trends)', url: 'https://www.gettyimages.com/visualgps/creative-trends/culture/2026-human-craft-or-ai-potential' },
  { label: 'Depositphotos / Magnific', url: 'https://depositphotos.com/seller-price.html' },
  { label: 'Freepik contributor guide', url: 'https://www.freepik.com/contributor-guide' },
  { label: 'Dreamstime contributor', url: 'https://www.dreamstime.com/sell-stock-photos-images' },
  { label: '123RF contributors', url: 'https://www.123rf.com/contributors/' },
  { label: 'Vecteezy contribute', url: 'https://www.vecteezy.com/contributors' },
  { label: 'Pond5 contributor', url: 'https://www.pond5.com/contributor' },
  { label: 'Alamy contributor', url: 'https://www.alamy.com/contributor/' },
  { label: 'Envato contributor', url: 'https://contributor.envato.com/' },
  { label: 'Zedge contributor', url: 'https://contributors.zedge.net/' },
];

const UA =
  'Mozilla/5.0 (compatible; csvtree-microstock-pulse/1.0; +https://github.com)';

async function probeOne({ label, url }) {
  const fetchedAt = new Date().toISOString();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 14000);
    const res = await fetch(url, {
      headers: { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9' },
      redirect: 'follow',
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    let title = '';
    try {
      const text = await res.text();
      const m = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      if (m) title = m[1].replace(/\s+/g, ' ').trim().slice(0, 140);
    } catch {
      /* body not needed */
    }
    return { label, url, ok: res.ok, status: res.status, title, fetchedAt };
  } catch (e) {
    return { label, url, ok: false, status: 0, title: String(e?.message || 'fetch failed').slice(0, 100), fetchedAt };
  }
}

async function run() {
  const results = await Promise.all(PROBE.map(probeOne));
  const next = { updated: new Date().toISOString(), probes: results };

  let prev = { updated: '', probes: [] };
  try {
    prev = JSON.parse(await readFile(OUT, 'utf8'));
  } catch {
    /* first run */
  }

  const okCount = results.filter((r) => r.ok).length;
  console.log(`microstock pulse: ${okCount}/${results.length} sources healthy`);

  if (JSON.stringify(prev.probes) === JSON.stringify(next.probes)) {
    console.log('no change — leaving snapshot untouched');
    return;
  }
  await writeFile(OUT, JSON.stringify(next, null, 2) + '\n', 'utf8');
  console.log(`wrote ${OUT}`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});