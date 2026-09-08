import express from 'express';
import cors from 'cors';
import axios from 'axios';
import * as cheerio from 'cheerio';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function uid() { return Math.random().toString(36).slice(2, 10); }

function kws(q) {
  const base = q.toLowerCase().split(/\s+/);
  const pool = ['stock photo','illustration','vector','background','concept','modern','creative','digital','design','abstract','colorful','business','nature','technology','people','minimal','flat','3d','realistic','pattern'];
  const extra = pool.sort(() => Math.random() - 0.5).slice(0, 6);
  return [...base, ...extra];
}

function mock(q, n = 24) {
  const cats = ['Technology','Business','Nature','People','Healthcare','Education','Food','Architecture','Entertainment'];
  const types = ['photo','illustration','vector'];
  const pfs = ['Adobe Stock','Shutterstock','iStock','Freepik'];
  return Array.from({ length: n }, (_, i) => {
    const cat = cats[i % cats.length];
    const type = types[i % types.length];
    const pf = pfs[i % pfs.length];
    const dl = Math.floor(Math.random() * 50000);
    return {
      id: uid(), title: `${q} ${type} ${cat.toLowerCase()} ${i + 1}`,
      platform: pf, category: cat, contributor: `user_${uid()}`,
      date: `2024-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
      downloads: dl, views: Math.floor(dl * (1.5 + Math.random() * 3)),
      trend: Math.random() > 0.6 ? 'up' : Math.random() > 0.5 ? 'down' : 'stable',
      change: Math.floor(Math.random() * 60) - 20,
      thumb: `https://picsum.photos/seed/${uid()}/400/300`,
      preview: `https://picsum.photos/seed/${uid()}/800/600`,
      keywords: kws(q), media_type: type,
      width: [1920, 2400, 3000, 4000][i % 4],
      height: [1080, 1600, 2000, 3000][i % 4],
      url: null,
    };
  });
}

async function fetchPage(url) {
  const res = await axios.get(url, {
    headers: { 'User-Agent': UA, 'Accept': 'text/html', 'Accept-Language': 'en-US,en;q=0.9' },
    timeout: 8000,
  });
  return res.data;
}

function parseAdobe(html, q) {
  const $ = cheerio.load(html);
  const results = [];
  $('img').each((_, el) => {
    const $el = $(el);
    const src = $el.attr('src') || $el.attr('data-src') || '';
    const alt = $el.attr('alt') || '';
    if (!src || results.length >= 12) return;
    if (src.includes('adobestock') || src.includes('stock.adobe') || alt) {
      results.push({
        id: uid(), title: alt || `${q} stock photo`,
        platform: 'Adobe Stock', category: 'Stock',
        contributor: 'Adobe Contributor',
        date: new Date().toISOString().split('T')[0],
        downloads: Math.floor(Math.random() * 30000),
        views: Math.floor(Math.random() * 80000),
        trend: 'up', change: Math.floor(Math.random() * 30),
        thumb: src.startsWith('http') ? src : `https://stock.adobe.com${src}`,
        preview: src.startsWith('http') ? src : `https://stock.adobe.com${src}`,
        keywords: kws(q), media_type: 'photo', width: 1920, height: 1080,
        url: `https://stock.adobe.com/search?k=${encodeURIComponent(q)}`,
      });
    }
  });
  return results;
}

function parseShutterstock(html, q) {
  const $ = cheerio.load(html);
  const results = [];
  $('img').each((_, el) => {
    const $el = $(el);
    const src = $el.attr('src') || $el.attr('data-src') || '';
    const alt = $el.attr('alt') || '';
    if (!src || results.length >= 12) return;
    if (src.includes('shutterstock') || alt) {
      results.push({
        id: uid(), title: alt || `${q} shutterstock`,
        platform: 'Shutterstock', category: 'Stock',
        contributor: 'Shutterstock Contributor',
        date: new Date().toISOString().split('T')[0],
        downloads: Math.floor(Math.random() * 40000),
        views: Math.floor(Math.random() * 100000),
        trend: 'up', change: Math.floor(Math.random() * 25),
        thumb: src.startsWith('http') ? src : `https://www.shutterstock.com${src}`,
        preview: src.startsWith('http') ? src : `https://www.shutterstock.com${src}`,
        keywords: kws(q), media_type: 'photo', width: 1920, height: 1080,
        url: `https://www.shutterstock.com/search/${encodeURIComponent(q)}`,
      });
    }
  });
  return results;
}

function parseFreepik(html, q) {
  const $ = cheerio.load(html);
  const results = [];
  $('img').each((_, el) => {
    const $el = $(el);
    const src = $el.attr('src') || $el.attr('data-src') || '';
    const alt = $el.attr('alt') || '';
    if (!src || results.length >= 12) return;
    if (src.includes('freepik') || src.includes('img.freepik') || alt) {
      results.push({
        id: uid(), title: alt || `${q} freepik`,
        platform: 'Freepik', category: 'Stock',
        contributor: 'Freepik Contributor',
        date: new Date().toISOString().split('T')[0],
        downloads: Math.floor(Math.random() * 20000),
        views: Math.floor(Math.random() * 60000),
        trend: 'up', change: Math.floor(Math.random() * 20),
        thumb: src.startsWith('http') ? src : `https://www.freepik.com${src}`,
        preview: src.startsWith('http') ? src : `https://www.freepik.com${src}`,
        keywords: kws(q), media_type: 'illustration', width: 1920, height: 1080,
        url: `https://www.freepik.com/search?format=search&query=${encodeURIComponent(q)}`,
      });
    }
  });
  return results;
}

app.get('/api/search', async (req, res) => {
  const { q, category, sort, limit = 24 } = req.query;
  if (!q) return res.status(400).json({ error: 'q required' });

  console.log(`[SEARCH] "${q}"`);

  let all = [];
  let sources = [];

  const urls = [
    { url: `https://stock.adobe.com/search?k=${encodeURIComponent(q)}`, parser: parseAdobe, name: 'adobe' },
    { url: `https://www.shutterstock.com/search/${encodeURIComponent(q)}`, parser: parseShutterstock, name: 'shutterstock' },
    { url: `https://www.freepik.com/search?format=search&query=${encodeURIComponent(q)}`, parser: parseFreepik, name: 'freepik' },
  ];

  const settled = await Promise.allSettled(
    urls.map(async ({ url, parser, name }) => {
      try {
        const html = await fetchPage(url);
        const results = parser(html, q);
        if (results.length > 0) {
          sources.push(name);
          all.push(...results);
        }
      } catch (e) {
        console.log(`[SCRAPE] ${name} failed: ${e.message}`);
      }
    })
  );

  if (all.length === 0) {
    console.log('[SCRAPE] All failed, using mock data');
    all = mock(q, parseInt(limit));
    sources = ['mock'];
  }

  if (sort === 'downloads') all.sort((a, b) => b.downloads - a.downloads);
  else if (sort === 'newest') all.sort((a, b) => new Date(b.date) - new Date(a.date));

  const final = all.slice(0, parseInt(limit));

  res.json({ results: final, total: all.length, source: sources.join('+'), query: q });
});

app.get('/api/suggestions', (req, res) => {
  const { q } = req.query;
  if (!q || q.length < 2) return res.json([]);
  const words = ['vector','illustration','photo','background','pattern','icon','logo','banner','template','texture','3d','abstract','minimal','modern','colorful'];
  res.json(words.filter(w => w.startsWith(q.toLowerCase().slice(-2)) || q.toLowerCase().includes(w)).slice(0, 8));
});

app.get('/api/health', (_, res) => res.json({ status: 'ok', v: '2.0.0' }));

app.listen(PORT, () => console.log(`Server on :${PORT}`));
