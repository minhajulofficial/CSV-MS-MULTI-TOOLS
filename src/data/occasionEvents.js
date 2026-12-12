// Microstock event calendar (2026 dates), shared by the Events page and
// the Stock Builder Occasion Studio. Moved out of pages/Events.jsx
// unchanged. Fields: month (0-11), day, name, country (code or array),
// demand (0-100), halal ('caution' | 'avoid').

export const EVENTS_2026 = [
 // ────────────────────────── January ──────────────────────────
 { month: 0, day: 1, name: "New Year's Day", country: 'WW', demand: 100 },
 { month: 0, day: 4, name: 'World Braille Day', country: 'WW', demand: 40 },
 { month: 0, day: 14, name: 'Makar Sankranti / Pongal', country: 'IN' },
 { month: 0, day: 19, name: 'Martin Luther King Jr. Day', country: 'US', demand: 70 },
 { month: 0, day: 24, name: 'International Education Day', country: 'WW', demand: 90 },
 { month: 0, day: 26, name: 'India Republic Day', country: 'IN', demand: 100 },

 // ────────────────────────── February ─────────────────────────
 { month: 1, day: 1, name: 'National Freedom Day', country: 'US', demand: 100 },
 { month: 1, day: 2, name: 'World Wetlands Day' },
 { month: 1, day: 14, name: "Valentine's Day", country: 'WW', demand: 100, halal: 'caution' },
 { month: 1, day: 16, name: 'Family Day', country: 'CA', demand: 60, halal: 'caution' },
 { month: 1, day: 16, name: "Presidents' Day", country: 'US', demand: 60 },
 { month: 1, day: 17, name: 'Chinese New Year', country: 'CN', demand: 70, halal: 'avoid' },
 { month: 1, day: 17, name: 'Mardi Gras / Pancake Day' },
 { month: 1, day: 20, name: 'World Day of Social Justice', country: 'WW', demand: 60 },
 { month: 1, day: 21, name: 'International Mother Language Day' },

 // ──────────────────────────── March ──────────────────────────
 { month: 2, day: 1, name: "St David's Day", country: 'GB', demand: 50 },
 { month: 2, day: 4, name: 'Holi', country: 'IN', demand: 100, halal: 'avoid' },
 { month: 2, day: 8, name: "International Women's Day", country: 'WW', demand: 100 },
 { month: 2, day: 15, name: "Mother's Day (UK / Mothering Sunday)", country: 'GB', demand: 100 },
 { month: 2, day: 17, name: "St. Patrick's Day", country: ['US', 'GB', 'CA'], demand: 60 },
 { month: 2, day: 20, name: 'Spring Equinox / Nowruz' },
 { month: 2, day: 20, name: 'Eid al-Fitr (2026, approx.)' },
 { month: 2, day: 22, name: 'World Water Day', country: 'WW', demand: 70 },

 // ──────────────────────────── April ──────────────────────────
 { month: 3, day: 1, name: "April Fool's Day", country: 'WW', demand: 40 },
 { month: 3, day: 5, name: 'Easter Sunday', country: ['US', 'GB', 'CA'], demand: 100, halal: 'avoid' },
 { month: 3, day: 7, name: 'World Health Day', country: 'WW', demand: 80 },
 { month: 3, day: 22, name: 'Earth Day', country: 'WW', demand: 80 },
 { month: 3, day: 23, name: 'World Book Day', country: 'GB', demand: 40 },

 // ───────────────────────────── May ───────────────────────────
 { month: 4, day: 1, name: 'May Day / Labor Day', country: ['IN', 'CN'], demand: 100 },
 { month: 4, day: 3, name: 'National Space Day' },
 { month: 4, day: 4, name: 'Greenery Day', country: 'JP' },
 { month: 4, day: 7, name: 'National Teacher Appreciation Day' },
 { month: 4, day: 10, name: "Mother's Day", country: ['US', 'CA'], demand: 100 },
 { month: 4, day: 12, name: 'International Nurses Day' },
 { month: 4, day: 15, name: 'International Day of Families' },
 { month: 4, day: 17, name: 'World Telecommunication Day' },
 { month: 4, day: 22, name: 'International Day for Biological Diversity' },
 { month: 4, day: 25, name: 'Memorial Day', country: 'US', demand: 100 },
 { month: 4, day: 27, name: 'Eid al-Adha (2026, approx.)' },
 { month: 4, day: 31, name: 'World No-Tobacco Day' },

 // ───────────────────────────── June ──────────────────────────
 { month: 5, day: 5, name: 'World Environment Day', country: 'WW', demand: 60 },
 { month: 5, day: 8, name: 'World Oceans Day' },
 { month: 5, day: 14, name: 'Flag Day', country: 'US', demand: 100 },
 { month: 5, day: 21, name: "Father's Day", country: ['US', 'GB', 'CA'], demand: 100 },
 { month: 5, day: 21, name: 'International Yoga Day', country: 'IN', demand: 60 },
 { month: 5, day: 30, name: 'Social Media Day' },

 // ───────────────────────────── July ──────────────────────────
 { month: 6, day: 1, name: 'Canada Day', country: 'CA', demand: 90 },
 { month: 6, day: 4, name: 'US Independence Day', country: 'US', demand: 100 },
 { month: 6, day: 14, name: 'Bastille Day', country: 'FR' },
 { month: 6, day: 30, name: 'International Friendship Day', country: 'WW', demand: 80, halal: 'caution' },

 // ──────────────────────────── August ─────────────────────────
 { month: 7, day: 8, name: 'International Cat Day' },
 { month: 7, day: 12, name: 'International Youth Day' },
 { month: 7, day: 15, name: 'India Independence Day', country: 'IN', demand: 100 },
 { month: 7, day: 19, name: 'World Photography Day', country: 'WW', demand: 60 },
 { month: 7, day: 26, name: 'International Dog Day' },

 // ─────────────────────────── September ───────────────────────
 { month: 8, day: 5, name: 'International Day of Charity' },
 { month: 8, day: 7, name: 'Labor Day', country: ['US', 'CA'], demand: 100 },
 { month: 8, day: 10, name: "Teachers' Day", country: 'CN', demand: 80 },
 { month: 8, day: 21, name: 'International Day of Peace', country: 'WW', demand: 60 },
 { month: 8, day: 25, name: 'Mid-Autumn Festival', country: 'CN', demand: 40, halal: 'avoid' },
 { month: 8, day: 27, name: 'World Tourism Day' },

 // ──────────────────────────── October ────────────────────────
 { month: 9, day: 1, name: 'Breast Cancer Awareness Month (begins)', country: 'WW', demand: 90 },
 { month: 9, day: 1, name: 'National Day', country: 'CN', demand: 90 },
 { month: 9, day: 1, name: 'International Day of Older Persons' },
 { month: 9, day: 5, name: "World Teacher's Day" },
 { month: 9, day: 10, name: 'World Mental Health Day', country: 'WW', demand: 100 },
 { month: 9, day: 11, name: 'International Day of the Girl Child' },
 { month: 9, day: 12, name: 'Thanksgiving', country: 'CA', demand: 100 },
 { month: 9, day: 16, name: 'World Food Day' },
 { month: 9, day: 31, name: 'Halloween', country: 'US', demand: 100, halal: 'avoid' },

 // ─────────────────────────── November ────────────────────────
 { month: 10, day: 1, name: 'World Vegan Day' },
 { month: 10, day: 8, name: 'Diwali', country: ['IN', 'GB'], demand: 100, halal: 'avoid' },
 { month: 10, day: 11, name: 'Veterans Day', country: 'US', demand: 100 },
 { month: 10, day: 11, name: 'Remembrance Day', country: ['GB', 'CA'], demand: 70 },
 { month: 10, day: 14, name: "Children's Day" },
 { month: 10, day: 26, name: 'Thanksgiving', country: 'US', demand: 100 },
 { month: 10, day: 27, name: 'Black Friday', country: ['US', 'GB', 'CA'], demand: 100, halal: 'caution' },
 { month: 10, day: 30, name: 'Cyber Monday', country: 'WW', demand: 70, halal: 'caution' },

 // ─────────────────────────── December ────────────────────────
 { month: 11, day: 1, name: 'World AIDS Day', country: 'WW', demand: 100 },
 { month: 11, day: 10, name: 'Human Rights Day' },
 { month: 11, day: 21, name: 'First Day of Winter', country: ['US', 'CA'], demand: 100 },
 { month: 11, day: 24, name: 'Christmas Eve' },
 { month: 11, day: 25, name: 'Christmas Day', country: 'WW', demand: 100, halal: 'avoid' },
 { month: 11, day: 26, name: 'Kwanzaa Begins / Boxing Day' },
 { month: 11, day: 31, name: "New Year's Eve" },
];
