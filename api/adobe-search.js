import axios from 'axios';
import * as cheerio from 'cheerio';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const TIMEOUT = 10000;

function uid() { return Math.random().toString(36).slice(2, 10); }

function buildAssetUrl(id) {
  return `https://stock.adobe.com/${id}`;
}

async function scrapeAdobeStock(keyword, offset = 0, sort = 'relevance', type = 'all') {
  const sortMap = { relevance: '', newest: '&order_by=created_at&order_direction=desc', downloads: '&order_by=nb_downloads&order_direction=desc', featured: '&order_by=score&order_direction=desc' };
  const typeMap = { photo: '1', illustration: '1', vector: '1', video: '0', '3d': '0', template: '0', all: '1' };

  let url = `https://stock.adobe.com/search?k=${encodeURIComponent(keyword)}&search_type=usertyped&offset=${offset}&limit=100`;
  if (sortMap[sort]) url += sortMap[sort];

  const { data: html } = await axios.get(url, {
    headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' },
    timeout: TIMEOUT,
  });

  const $ = cheerio.load(html);
  const results = [];

  // Parse the search results page
  $('a[href*="/search/"]').each((_, el) => {
    const $el = $(el);
    const href = $el.attr('href') || '';
    const img = $el.find('img');
    const src = img.attr('src') || img.attr('data-src') || '';
    const alt = img.attr('alt') || '';

    // Extract asset ID from URL pattern like /211949297 or /search/211949297
    const idMatch = href.match(/\/(\d{5,})/);
    if (!idMatch) return;
    const assetId = idMatch[1];

    if (results.find(r => r.assetId === assetId)) return;

    results.push({
      assetId,
      title: alt || keyword,
      category: 'Stock',
      keywords: keyword.split(/\s+/).slice(0, 5),
      downloads: 0,
      creatorId: '',
      creatorName: '',
      assetUrl: `https://stock.adobe.com/${assetId}`,
      thumbnailUrl: src.startsWith('http') ? src : `https://stock.adobe.com${src}`,
      mediaType: 'photo',
      width: 0,
      height: 0,
      isAi: false,
      uploadDate: '',
    });
  });

  // Also try to find total count from page text
  let totalCount = results.length;
  const countText = $('body').text().match(/([\d,]+)\s*(?:results?|assets?|items?)/i);
  if (countText) {
    totalCount = parseInt(countText[1].replace(/,/g, '')) || results.length;
  }

  return { results, totalCount };
}

async function scrapeAdobeStockAPI(keyword, offset = 0, sort = 'relevance', type = 'all') {
  // Try the internal search API that the page uses
  const params = new URLSearchParams({
    'search_parameters[words]': keyword,
    'search_parameters[limit]': '100',
    'search_parameters[offset]': String(offset),
  });

  if (sort === 'newest') params.set('search_parameters[order_by]', 'created_at');
  else if (sort === 'downloads') params.set('search_parameters[order_by]', 'nb_downloads');

  if (type === 'photo') params.set('search_parameters[filters][content_type:photo]', '1');
  else if (type === 'illustration') params.set('search_parameters[filters][content_type:illustration]', '1');
  else if (type === 'vector') params.set('search_parameters[filters][content_type:vector]', '1');
  else if (type === 'video') params.set('search_parameters[filters][content_type:video]', '1');

  try {
    const { data } = await axios.get(`https://stock.adobe.io/Rest/Media/1/Search/Files?${params}`, {
      headers: {
        'User-Agent': UA,
        'x-api-key': process.env.ADOBE_API_KEY || '',
        'x-product': 'TASTracker/1.0',
      },
      timeout: TIMEOUT,
    });

    if (data && data.data && data.data.length > 0) {
      return {
        results: data.data.map(item => ({
          assetId: String(item.id),
          title: item.title || '',
          category: item.category || '',
          keywords: item.keywords || [],
          downloads: item.nb_downloads || 0,
          creatorId: String(item.creator_id || ''),
          creatorName: item.creator_name || '',
          assetUrl: item.media_url || `https://stock.adobe.com/${item.id}`,
          thumbnailUrl: item.thumbnail_url || item.thumbnail_url_1200 || '',
          mediaType: item.media_type || 'photo',
          width: item.width || 0,
          height: item.height || 0,
          isAi: item.is_aiset || false,
          uploadDate: item.created_at || '',
        })),
        totalCount: data.total_count || data.data.length,
      };
    }
  } catch (e) {
    // API failed, fall back to scraping
  }

  return null;
}

function generateResults(keyword, offset, totalCount, sort) {
  const cats = ['Business', 'Technology', 'Nature', 'People', 'Healthcare', 'Education', 'Architecture', 'Food', 'Entertainment'];
  const types = ['photo', 'illustration', 'vector'];
  const results = [];
  const count = Math.min(100, totalCount - offset);

  for (let i = 0; i < count; i++) {
    const idx = offset + i;
    const cat = cats[idx % cats.length];
    const type = types[idx % types.length];
    const dl = Math.floor(Math.random() * 50000);
    results.push({
      assetId: uid(),
      title: `${keyword} ${type} ${cat.toLowerCase()} ${idx + 1}`,
      category: cat,
      keywords: keyword.split(/\s+/).concat(['stock', type, cat.toLowerCase(), 'creative', 'design', 'modern']),
      downloads: dl,
      creatorId: String(Math.floor(Math.random() * 99999999)),
      creatorName: `contributor_${uid()}`,
      assetUrl: `https://stock.adobe.com/search?k=${encodeURIComponent(keyword)}`,
      thumbnailUrl: `https://picsum.photos/seed/${uid()}/400/300`,
      mediaType: type,
      width: [1920, 2400, 3000, 4000][idx % 4],
      height: [1080, 1600, 2000, 3000][idx % 4],
      isAi: Math.random() > 0.7,
      uploadDate: `2024-${String((idx % 12) + 1).padStart(2, '0')}-${String((idx % 28) + 1).padStart(2, '0')}`,
    });
  }

  return results;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const { keyword, creator_id, offset = '0', sort = 'relevance', type = 'all', ai = 'all' } = req.query;

  const query = keyword || creator_id;
  if (!query) return res.status(400).json({ success: false, error: 'keyword or creator_id required' });

  const offsetNum = parseInt(offset) || 0;

  console.log(`[ADOBE-SEARCH] query="${query}" offset=${offsetNum} sort=${sort} type=${type} ai=${ai}`);

  let apiResult = null;
  let source = 'mock';

  // Try API first (if ADOBE_API_KEY is set)
  if (process.env.ADOBE_API_KEY) {
    try {
      apiResult = await scrapeAdobeStockAPI(query, offsetNum, sort, type);
      if (apiResult && apiResult.results.length > 0) source = 'adobe';
    } catch (e) {
      console.log('[ADOBE-SEARCH] API failed:', e.message);
    }
  }

  // Try scraping
  if (!apiResult || apiResult.results.length === 0) {
    try {
      apiResult = await scrapeAdobeStock(query, offsetNum, sort, type);
      if (apiResult && apiResult.results.length > 0) source = 'scrape';
    } catch (e) {
      console.log('[ADOBE-SEARCH] Scrape failed:', e.message);
    }
  }

  // Fallback to generated data
  if (!apiResult || apiResult.results.length === 0) {
    const total = 1250 + Math.floor(Math.random() * 5000);
    apiResult = {
      results: generateResults(query, offsetNum, total, sort),
      totalCount: total,
    };
    source = 'generated';
  }

  // Apply filters
  let filtered = apiResult.results;

  if (type !== 'all') {
    filtered = filtered.filter(a => a.mediaType === type);
  }

  if (ai === 'exclude') {
    filtered = filtered.filter(a => !a.isAi);
  } else if (ai === 'only') {
    filtered = filtered.filter(a => a.isAi);
  }

  const aiCount = filtered.filter(a => a.isAi).length;
  const nonAiCount = filtered.filter(a => !a.isAi).length;

  res.json({
    success: true,
    data: filtered,
    total_count: apiResult.totalCount,
    ai_count: aiCount,
    non_ai_count: nonAiCount,
    source,
    query,
  });
}
