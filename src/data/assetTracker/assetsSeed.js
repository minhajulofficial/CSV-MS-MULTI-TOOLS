// Asset Tracker - internal curated SAMPLE dataset (Phase A).
//
// HONESTY: these rows are a demo dataset. Performance numbers are SAMPLE
// values clearly labelled dataType:'imported', source:'sample', low
// confidence - they are NOT real Adobe Stock download counts. Real numbers
// only come from the user's own imports / uploads / manual snapshots.
// The gallery shows a banner whenever this sample set is present.

export const SAMPLE_ASSETS = [
  {
    id: 'AST-1001', title: 'Doctor reviewing AI-assisted scan on a tablet in a small clinic', contributor: 'Nova Visuals', contentType: 'photo', category: 'Healthcare', trend: 'rising', ai: 'ai',
    firstSeen: '2026-05-20', lastSeen: '2026-08-09',
    keywords: ['telehealth', 'ai diagnostics', 'clinical ai', 'doctor tablet', 'small clinic', 'radiology'],
    perf: { downloads: 1284, d7: 24, d30: 61, series: [512, 540, 577, 620, 663, 712, 758, 806, 862, 920, 988, 1051, 1122, 1201, 1284] },
  },
  {
    id: 'AST-1002', title: 'Distributed team on a video call with AI meeting notes on screen', contributor: 'Method Studio', contentType: 'photo', category: 'Technology', trend: 'rising', ai: 'ai',
    firstSeen: '2026-04-11', lastSeen: '2026-08-08',
    keywords: ['remote team ai', 'ai meeting notes', 'distributed team', 'virtual collaboration', 'video call'],
    perf: { downloads: 934, d7: 31, d30: 44, series: [380, 402, 425, 450, 470, 501, 528, 549, 581, 611, 638, 665, 702, 748, 811, 870, 934] },
  },
  {
    id: 'AST-1003', title: 'Balcony compost bin with kitchen scraps and herbs at dawn', contributor: 'Fern Frame', contentType: 'photo', category: 'Food & Drink', trend: 'stable', ai: 'non-ai',
    firstSeen: '2026-06-02', lastSeen: '2026-08-07',
    keywords: ['balcony compost', 'urban composting', 'kitchen scraps', 'zero waste', 'sustainable'],
    perf: { downloads: 811, d7: 7, d30: 18, series: [420, 428, 436, 449, 458, 467, 481, 490, 505, 517, 533, 548, 562, 578, 601, 640, 677, 723, 768, 811] },
  },
  {
    id: 'AST-1004', title: 'Budgeting app being tapped by a hand next to receipts and coins', contributor: 'Ledger Lens', contentType: 'photo', category: 'Finance', trend: 'rising', ai: 'non-ai',
    firstSeen: '2026-01-05', lastSeen: '2026-08-09',
    keywords: ['budgeting app', 'expense tracker', 'monthly budget', 'finance app hand', 'savings'],
    perf: { downloads: 640, d7: 12, d30: 33, series: [300, 312, 321, 334, 340, 349, 362, 370, 381, 390, 401, 412, 424, 438, 451, 468, 484, 505, 528, 552, 577, 601, 622, 640] },
  },
  {
    id: 'AST-1005', title: 'Teen doing virtual classes from a bedroom desk at golden hour', contributor: 'Bright Young', contentType: 'photo', category: 'Education', trend: 'rising', ai: 'non-ai',
    firstSeen: '2026-07-01', lastSeen: '2026-08-08',
    keywords: ['teen remote learning', 'bedroom desk', 'virtual class', 'teen laptop', 'homework'],
    perf: { downloads: 471, d7: 42, d30: 118, series: [90, 98, 106, 112, 121, 130, 138, 149, 158, 171, 183, 197, 212, 231, 255, 281, 310, 344, 377, 410, 446, 471] },
  },
  {
    id: 'AST-1006', title: 'Flat vector illustration of a neural shield for AI safety concepts', contributor: 'Pixel Logic', contentType: 'vector', category: 'Technology', trend: 'rising', ai: 'ai',
    firstSeen: '2026-06-18', lastSeen: '2026-08-06',
    keywords: ['ai safety', 'ai governance', 'responsible ai', 'neural shield', 'security'],
    perf: { downloads: 398, d7: 18, d30: 47, series: [160, 168, 175, 184, 192, 201, 210, 222, 233, 247, 261, 276, 292, 308, 327, 346, 366, 398] },
  },
  {
    id: 'AST-1007', title: 'Street dessert cart glowing warm at dusk, golden-hour photo', contributor: 'Wanderplate', contentType: 'photo', category: 'Food & Drink', trend: 'rising', ai: 'non-ai',
    firstSeen: '2026-08-02', lastSeen: '2026-08-09',
    keywords: ['dessert cart', 'street sweets', 'dusk food stall', 'warm lights', 'night market'],
    perf: { downloads: 251, d7: 63, d30: 0, series: [42, 48, 55, 61, 70, 79, 88, 97, 108, 121, 135, 151, 168, 188, 214, 231, 251] },
  },
  {
    id: 'AST-1008', title: 'Side hustle - young creator selling prints from a small apartment', contributor: 'Small Study', contentType: 'photo', category: 'Business', trend: 'stable', ai: 'non-ai',
    firstSeen: '2026-03-22', lastSeen: '2026-08-07',
    keywords: ['side hustle', 'gen z income', 'creator income', 'small business home', 'prints'],
    perf: { downloads: 355, d7: 4, d30: 9, series: [240, 244, 250, 253, 258, 262, 269, 274, 280, 287, 294, 302, 311, 320, 330, 341, 355] },
  },
  {
    id: 'AST-1009', title: 'Compact corner desk in a studio flat with plants and window light', contributor: 'Studio Nord', contentType: 'photo', category: 'Business', trend: 'stable', ai: 'non-ai',
    firstSeen: '2026-02-10', lastSeen: '2026-08-08',
    keywords: ['small apartment office', 'compact desk', 'studio flat work', 'tiny home office', 'plants'],
    perf: { downloads: 540, d7: 2, d30: 6, series: [420, 422, 425, 428, 430, 433, 436, 441, 446, 452, 458, 465, 473, 482, 492, 504, 520, 540] },
  },
  {
    id: 'AST-1010', title: 'AI assistant on a laptop beside morning coffee at a cafe desk', contributor: 'Method Studio', contentType: 'photo', category: 'Technology', trend: 'rising', ai: 'ai',
    firstSeen: '2026-07-14', lastSeen: '2026-08-09',
    keywords: ['ai assistant laptop', 'coffee desk', 'artificial intelligence', 'sidekick concept', 'workspace'],
    perf: { downloads: 512, d7: 29, d30: 71, series: [120, 128, 136, 147, 158, 170, 184, 199, 218, 240, 264, 291, 322, 356, 392, 431, 471, 512] },
  },
  {
    id: 'AST-1011', title: 'Visible mending on a denim jacket with green thread, slow fashion', contributor: 'Fern Frame', contentType: 'photo', category: 'Fashion', trend: 'stable', ai: 'non-ai',
    firstSeen: '2026-05-30', lastSeen: '2026-08-05',
    keywords: ['clothing repair', 'visible mending', 'slow fashion', 'denim jacket', 'sustainable style'],
    perf: { downloads: 277, d7: 6, d30: 14, series: [140, 144, 147, 152, 155, 160, 164, 170, 175, 182, 188, 195, 203, 212, 222, 234, 248, 262, 277] },
  },
  {
    id: 'AST-1012', title: 'Person sleeping deeply in a dark, cool blue bedroom at night', contributor: 'Nova Visuals', contentType: 'photo', category: 'Wellness', trend: 'stable', ai: 'non-ai',
    firstSeen: '2026-04-19', lastSeen: '2026-08-06',
    keywords: ['deep sleep', 'bedroom night', 'wellness', 'rest', 'calm'],
    perf: { downloads: 402, d7: 3, d30: 5, series: [320, 322, 324, 325, 327, 329, 332, 335, 339, 344, 350, 357, 365, 374, 386, 402] },
  },
  {
    id: 'AST-1013', title: '3D rendering of a glass neural brain network in green tones', contributor: 'Pixel Logic', contentType: '3d', category: 'Technology', trend: 'rising', ai: 'ai',
    firstSeen: '2026-07-08', lastSeen: '2026-08-08',
    keywords: ['neural network', 'ai brain', '3d artificial intelligence', 'neural geometry', 'abstract'],
    perf: { downloads: 318, d7: 36, d30: 92, series: [80, 86, 94, 102, 112, 123, 136, 151, 168, 188, 211, 237, 265, 295, 318] },
  },
  {
    id: 'AST-1014', title: 'Gourmet food truck chef plating a dish at the window', contributor: 'Wanderplate', contentType: 'photo', category: 'Food & Drink', trend: 'stable', ai: 'non-ai',
    firstSeen: '2026-06-25', lastSeen: '2026-08-07',
    keywords: ['food truck chef', 'street food gourmet', 'food truck dish', 'night market'],
    perf: { downloads: 418, d7: 5, d30: 11, series: [240, 243, 247, 250, 254, 258, 263, 268, 274, 281, 289, 299, 310, 323, 338, 356, 378, 402, 418] },
  },
  {
    id: 'AST-1015', title: 'Overhead flat-lay of a spring-morning freelancer desk with coffee and sneakers', contributor: 'Method Studio', contentType: 'photo', category: 'Business', trend: 'stable', ai: 'non-ai',
    firstSeen: '2026-03-05', lastSeen: '2026-08-09',
    keywords: ['flat lay', 'freelancer desk', 'spring morning', 'coffee', 'sneakers'],
    perf: { downloads: 623, d7: 8, d30: 19, series: [340, 344, 350, 356, 362, 368, 377, 385, 395, 406, 418, 431, 446, 462, 480, 500, 524, 550, 577, 605, 623] },
  },
  {
    id: 'AST-1016', title: 'Teacher using an AI study assistant on a budget desk setup', contributor: 'Bright Young', contentType: 'photo', category: 'Education', trend: 'rising', ai: 'ai',
    firstSeen: '2026-07-22', lastSeen: '2026-08-09',
    keywords: ['ai student', 'study assistant', 'budget desk', 'e-learning ai'],
    perf: { downloads: 345, d7: 48, d30: 120, series: [70, 78, 87, 96, 106, 117, 130, 144, 160, 178, 198, 221, 246, 274, 305, 345] },
  },
  {
    id: 'AST-1017', title: 'Icon set of personal finance and savings goals in flat style', contributor: 'Ledger Lens', contentType: 'vector', category: 'Finance', trend: 'stable', ai: 'non-ai',
    firstSeen: '2026-02-28', lastSeen: '2026-08-04',
    keywords: ['savings goals', 'finance icons', 'flat vector', 'debt free journey', 'piggy bank'],
    perf: { downloads: 490, d7: 1, d30: 4, series: [380, 381, 383, 385, 386, 388, 390, 393, 396, 400, 404, 409, 415, 422, 430, 440, 452, 466, 482, 490] },
  },
  {
    id: 'AST-1018', title: 'Dark-mode AI code editor with copilot suggestions glowing', contributor: 'Pixel Logic', contentType: 'photo', category: 'Technology', trend: 'rising', ai: 'ai',
    firstSeen: '2026-07-30', lastSeen: '2026-08-09',
    keywords: ['ai code', 'code editor', 'copilot', 'programming', 'developer'],
    perf: { downloads: 288, d7: 55, d30: 130, series: [40, 46, 53, 61, 71, 82, 95, 110, 127, 146, 168, 193, 219, 249, 288] },
  },
];