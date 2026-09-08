import express from 'express';
import cors from 'cors';

const app = express();
app.use(cors());

const ADOBE_API_KEY = process.env.ADOBE_API_KEY || '';

// ── Adobe Stock Search ──
app.get('/api/search', async (req, res) => {
  const { q, limit = 20, page = 1, category, sort } = req.query;
  if (!q || !q.trim()) return res.json({ source: 'empty', results: [] });

  if (!ADOBE_API_KEY) {
    return res.json({ source: 'mock', results: generateMockResults(q, Number(limit)) });
  }

  try {
    let url = `https://stock.adobe.io/Rest/Media/1/Search/Files?search_parameters[words]=${encodeURIComponent(q)}&search_parameters[limit]=${limit}&search_parameters[page]=${page}`;
    if (category && category !== 'All Categories') {
      url += `&search_parameters[filters][age]=&search_parameters[category_id]=${getCategoryId(category)}`;
    }
    if (sort === 'relevance') url += '&search_parameters[order_by]=relevance';
    else if (sort === 'downloads') url += '&search_parameters[order_by]=downloads';
    else if (sort === 'newest') url += '&search_parameters[order_by]=create_date';

    const resp = await fetch(url, {
      headers: {
        'x-api-key': ADOBE_API_KEY,
        'x-product': 'TASTracker/1.0',
      },
    });
    const data = await resp.json();

    const results = (data.data || []).map((item) => ({
      id: item.id,
      title: item.title || 'Untitled',
      thumb: item.thumbnail_url || item.thumbnail_url_flex || '',
      preview: item.preview_url || item.comp_url || '',
      platform: 'Adobe Stock',
      category: getCategoryName(item.category_id),
      downloads: item.stats?.downloads || 0,
      views: item.stats?.views || 0,
      price: item.media_details?.previews?.length > 0 ? 'Yes' : 'Free',
      keywords: (item.keywords || []).slice(0, 20),
      contributor: item.contributor_name || '',
      date: item.created_date || '',
      width: item.width || 0,
      height: item.height || 0,
      media_type: item.media_type || 'image',
      url: `https://stock.adobe.com/${item.media_id}`,
    }));

    res.json({ source: 'adobe', total: data.total_count || results.length, results });
  } catch (err) {
    console.error('Adobe API error:', err.message);
    res.json({ source: 'mock', results: generateMockResults(q, Number(limit)) });
  }
});

// ── Adobe Stock Suggestions ──
app.get('/api/suggestions', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json([]);

  if (!ADOBE_API_KEY) {
    return res.json(generateMockSuggestions(q));
  }

  try {
    const resp = await fetch(
      `https://stock.adobe.io/Rest/Media/1/Search/Files?search_parameters[words]=${encodeURIComponent(q)}&search_parameters[limit]=5`,
      {
        headers: { 'x-api-key': ADOBE_API_KEY, 'x-product': 'TASTracker/1.0' },
      }
    );
    const data = await resp.json();
    const suggestions = [...new Set((data.data || []).flatMap((d) => d.keywords || []).slice(0, 10))];
    res.json(suggestions);
  } catch {
    res.json(generateMockSuggestions(q));
  }
});

// ── Asset Details ──
app.get('/api/asset/:id', async (req, res) => {
  const { id } = req.params;

  if (!ADOBE_API_KEY) {
    return res.json(generateMockAsset(id));
  }

  try {
    const resp = await fetch(
      `https://stock.adobe.io/Rest/Media/1/Search/Files?search_parameters[filters][media_id]=${id}`,
      {
        headers: { 'x-api-key': ADOBE_API_KEY, 'x-product': 'TASTracker/1.0' },
      }
    );
    const data = await resp.json();
    const item = data.data?.[0];
    if (!item) return res.status(404).json({ error: 'Not found' });

    res.json({
      id: item.id,
      title: item.title,
      thumb: item.thumbnail_url || '',
      preview: item.preview_url || '',
      platform: 'Adobe Stock',
      category: getCategoryName(item.category_id),
      downloads: item.stats?.downloads || 0,
      views: item.stats?.views || 0,
      keywords: item.keywords || [],
      contributor: item.contributor_name || '',
      date: item.created_date || '',
      width: item.width,
      height: item.height,
      media_type: item.media_type,
      url: `https://stock.adobe.com/${item.media_id}`,
      description: item.description || '',
    });
  } catch {
    res.json(generateMockAsset(id));
  }
});

// ── Health ──
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', hasApiKey: !!ADOBE_API_KEY });
});

// ── Helpers ──
function getCategoryId(name) {
  const map = {
    'Architecture': 1, 'Business': 2, 'Education': 3, 'Entertainment': 4,
    'Food & Drink': 5, 'Healthcare': 6, 'Holidays': 7, 'Industrial': 8,
    'Nature': 9, 'Objects': 10, 'People': 11, 'Pets & Animals': 12,
    'Religion': 13, 'Science': 14, 'Sports': 15, 'Technology': 16,
    'Travel': 17,
  };
  return map[name] || 0;
}

function getCategoryName(id) {
  const map = {
    1: 'Architecture', 2: 'Business', 3: 'Education', 4: 'Entertainment',
    5: 'Food & Drink', 6: 'Healthcare', 7: 'Holidays', 8: 'Industrial',
    9: 'Nature', 10: 'Objects', 11: 'People', 12: 'Pets & Animals',
    13: 'Religion', 14: 'Science', 15: 'Sports', 16: 'Technology', 17: 'Travel',
  };
  return map[id] || 'General';
}

function generateMockResults(query, limit = 20) {
  const categories = ['Technology', 'Business', 'Nature', 'People', 'Abstract', 'Education', 'Healthcare', 'Food & Drink'];
  const platforms = ['Adobe Stock', 'Shutterstock', 'iStock', 'Freepik', 'Dreamstime'];
  const results = [];
  for (let i = 0; i < Math.min(limit, 24); i++) {
    const downloads = Math.floor(50 + Math.random() * 2000);
    const revenue = (downloads * (0.1 + Math.random() * 0.5)).toFixed(2);
    results.push({
      id: `mock-${query.replace(/\s/g, '-')}-${i}`,
      title: `${query} — Stock ${['Photo', 'Illustration', 'Vector', 'Video'][i % 4]} ${i + 1}`,
      thumb: `https://picsum.photos/seed/${query.replace(/\s/g, '')}${i}/400/300`,
      preview: `https://picsum.photos/seed/${query.replace(/\s/g, '')}${i}/1600/1200`,
      platform: platforms[i % platforms.length],
      category: categories[i % categories.length],
      downloads,
      views: downloads * (3 + Math.floor(Math.random() * 5)),
      price: `$${(0.1 + Math.random() * 0.5).toFixed(2)}/dl`,
      keywords: [query, ...generateKeywords(query, i)],
      contributor: `Contributor_${String.fromCharCode(65 + (i % 26))}${i}`,
      date: `2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`,
      width: [4000, 6000, 3000, 8000][i % 4],
      height: [3000, 4000, 2000, 4500][i % 4],
      media_type: ['image', 'image', 'image', 'video'][i % 4],
      url: `https://stock.adobe.com/search?k=${encodeURIComponent(query)}`,
      trend: Math.random() > 0.3 ? 'up' : Math.random() > 0.5 ? 'down' : 'steady',
      change: Math.floor(Math.random() * 40) - 10,
      revenue: Number(revenue),
    });
  }
  return results;
}

function generateKeywords(query, seed) {
  const extras = ['stock', 'photo', 'vector', 'illustration', 'digital', 'modern', 'creative', 'design', 'abstract', 'background', 'concept', 'flat', 'minimal', 'professional', 'business'];
  const words = query.toLowerCase().split(/\s+/);
  const kws = [...words];
  for (let i = 0; i < 8; i++) {
    const idx = (seed * 7 + i * 13) % extras.length;
    if (!kws.includes(extras[idx])) kws.push(extras[idx]);
  }
  return kws.slice(1);
}

function generateMockSuggestions(q) {
  const words = q.toLowerCase().split(/\s+/);
  const pool = ['stock photo', 'vector', 'illustration', 'background', 'concept', 'digital', 'modern', 'abstract', 'business', 'nature', 'technology', 'people', 'healthcare', 'education', 'minimal'];
  return pool.filter((s) => s.includes(words[0]) || words.some((w) => s.includes(w))).slice(0, 8);
}

function generateMockAsset(id) {
  return {
    id, title: `Asset ${id}`, thumb: `https://picsum.photos/seed/${id}/400/300`,
    preview: `https://picsum.photos/seed/${id}/1600/1200`, platform: 'Adobe Stock',
    category: 'Technology', downloads: Math.floor(100 + Math.random() * 1500),
    views: Math.floor(500 + Math.random() * 5000),
    keywords: ['stock', 'photo', 'digital', 'modern', 'abstract', 'concept'],
    contributor: 'Contributor_A', date: '2026-08-01', width: 4000, height: 3000,
    media_type: 'image', url: `https://stock.adobe.com/search?k=${id}`,
    description: `High-quality stock content featuring ${id}.`,
  };
}

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`TAS Tracker API running on port ${PORT}`);
  console.log(`Adobe API Key: ${ADOBE_API_KEY ? 'configured ✓' : 'not set (using mock data)'}`);
});
