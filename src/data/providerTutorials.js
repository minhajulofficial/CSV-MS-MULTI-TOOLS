// Bilingual (English + Bengali) "How to get the API key" tutorials shown
// in the inline "How to get" panel on each API Hub step (no popup).
// Each entry is keyed by the provider id used in `src/services/aiApi.js`;
// the `apify` entry is keyed by the service id in `src/services/apiRegistry.js`.
// Steps are written from A to Z so a brand-new user can copy/paste an API
// key without prior context.
//
// `description` is a one-line tagline rendered at the top of the panel.
// `notes` (optional) is a short bullet list of warnings / limits.
// `dashUrl` is the canonical dashboard link the "Open dashboard" CTA
// points to. The `external` URL on each step is optional and renders
// as an inline link.
//
// Cloudflare Workers AI is the most involved setup so its tutorial is
// the longest and most thorough — that's intentional.

export const PROVIDER_TUTORIALS = {
  apify: {
    name: 'Apify',
    dashUrl: 'https://console.apify.com/',
    docsUrl: 'https://docs.apify.com/platform/integrations/api',
    en: {
      tagline: 'Your own Apify token keeps the Adobe Tracker running on your own quota.',
      keyHint: 'apify_api_…',
      summary:
        'The Adobe Tracker checks your Adobe Stock stats through Apify, and it runs on your own Apify account — so you need one Personal API token. About two minutes, free to start.',
      steps: [
        {
          title: 'Create a free Apify account',
          body: 'Open console.apify.com and sign up with your email, Google or GitHub. The free plan includes monthly platform credit — no credit card needed to start.',
          external: { label: 'console.apify.com', url: 'https://console.apify.com/' },
        },
        {
          title: 'Open Settings → Integrations',
          body: 'In the left sidebar click "Settings", then the "Integrations" tab — or go directly to console.apify.com/settings/integrations.',
          external: { label: 'console.apify.com/settings/integrations', url: 'https://console.apify.com/settings/integrations' },
        },
        {
          title: 'Find Personal API tokens',
          body: 'Scroll to the "Personal API tokens" section on the Integrations page.',
        },
        {
          title: 'Create a new token',
          body: 'Click "Create new token", give it a name you will recognise later — for example "CSV Tree" — and confirm.',
        },
        {
          title: 'Copy the token now',
          body: 'Apify shows the token only once. Copy it immediately — it starts with apify_api_. If you lose it, delete it and create a new one.',
        },
        {
          title: 'Paste it in the Apify step above',
          body: 'Paste the token into the input on this page and press "Save token". The tracker checks the connection right away.',
        },
      ],
      notes: [
        'The token is personal — never share it or post it publicly.',
        'The tracker uses your own Apify quota. You can revoke the token any time from the same Integrations page.',
      ],
    },
    bn: {
      tagline: 'আপনার নিজের Apify টোকেনে Adobe Tracker আপনার নিজের কোটায় চলবে।',
      keyHint: 'apify_api_…',
      summary:
        'Adobe Tracker আপনার Adobe Stock পরিসংখ্যান Apify দিয়ে দেখে, আর এটি চলে আপনার নিজের Apify অ্যাকাউন্টে — তাই একটি Personal API টোকেন লাগবে। প্রায় দুই মিনিটের কাজ, শুরু করতে ফ্রি।',
      steps: [
        {
          title: 'ফ্রি Apify অ্যাকাউন্ট খুলুন',
          body: 'console.apify.com খুলে ইমেইল, গুগল বা গিটহাব দিয়ে সাইন আপ করুন। ফ্রি প্ল্যানে মাসিক প্ল্যাটফর্ম ক্রেডিট থাকে — শুরুতে ক্রেডিট কার্ড লাগে না।',
          external: { label: 'console.apify.com', url: 'https://console.apify.com/' },
        },
        {
          title: 'Settings → Integrations খুলুন',
          body: 'বামদিকের মেনুতে "Settings"-এ ক্লিক করে "Integrations" ট্যাব খুলুন — অথবা সরাসরি console.apify.com/settings/integrations-এ যান।',
          external: { label: 'console.apify.com/settings/integrations', url: 'https://console.apify.com/settings/integrations' },
        },
        {
          title: '"Personal API tokens" খুঁজুন',
          body: 'Integrations পেজে নিচে স্ক্রল করে "Personal API tokens" সেকশনটি খুঁজুন।',
        },
        {
          title: 'নতুন টোকেন তৈরি করুন',
          body: '"Create new token"-এ ক্লিক করে একটা নাম দিন — যেমন "CSV Tree" — তারপর নিশ্চিত করুন।',
        },
        {
          title: 'এখনই টোকেনটি কপি করুন',
          body: 'Apify টোকেনটি শুধু একবারই দেখায়। সাথে সাথে কপি করুন — এটি apify_api_ দিয়ে শুরু হয়। হারিয়ে গেলে ডিলিট করে নতুন একটা বানান।',
        },
        {
          title: 'উপরের Apify ধাপে পেস্ট করুন',
          body: 'এই পেজের ইনপুটে টোকেনটি পেস্ট করে "Save token" চাপুন। ট্র্যাকার সাথে সাথে সংযোগ যাচাই করবে।',
        },
      ],
      notes: [
        'টোকেনটি ব্যক্তিগত — কখনো কারো সাথে শেয়ার করবেন না বা প্রকাশ্যে পোস্ট করবেন না।',
        'ট্র্যাকার আপনার নিজের Apify কোটা ব্যবহার করে। একই Integrations পেজ থেকে যেকোনো সময় টোকেনটি বাতিল করতে পারবেন।',
      ],
    },
  },
  cloudflare: {
    name: 'Cloudflare Workers AI',
    dashUrl: 'https://dash.cloudflare.com/',
    docsUrl: 'https://developers.cloudflare.com/workers-ai/',
    en: {
      tagline: 'Llama 4 Vision on Cloudflare\'s edge — paste as ACCOUNT_ID:API_TOKEN',
      keyHint: 'ACCOUNT_ID:API_TOKEN  (one colon, no spaces)',
      summary:
        'Cloudflare Workers AI is the fastest free vision model available right now, but its setup has two parts: the Account ID (a static identifier for your Cloudflare account) and an API Token (a scoped credential you create yourself). Paste both into CSV Tree separated by a single colon.',
      steps: [
        {
          title: 'Create a free Cloudflare account',
          body: 'Open the Cloudflare dashboard. If you don\'t have an account yet, click "Sign up" and create one with your email — no credit card is required for the free Workers AI tier.',
          external: { label: 'dash.cloudflare.com', url: 'https://dash.cloudflare.com/sign-up' },
        },
        {
          title: 'Verify your email',
          body: 'Cloudflare sends a confirmation email immediately after sign-up. Click the link inside it before continuing — token creation is blocked until the account is verified.',
        },
        {
          title: 'Copy your Account ID',
          body: 'After signing in, look at the right-hand sidebar of the dashboard home (or any zone\'s overview). You\'ll see a block titled "API" with an "Account ID" field — it looks like a 32-character hex string. Click the copy icon next to it. Save it in a safe place (a sticky note tab works fine).',
          external: { label: 'Where to find Account ID', url: 'https://developers.cloudflare.com/fundamentals/setup/find-account-and-zone-ids/' },
        },
        {
          title: 'Open the API tokens page',
          body: 'Click your profile icon (top-right) → "My Profile" → "API Tokens" tab. Or go directly to dash.cloudflare.com/profile/api-tokens.',
          external: { label: 'dash.cloudflare.com/profile/api-tokens', url: 'https://dash.cloudflare.com/profile/api-tokens' },
        },
        {
          title: 'Click "Create Token"',
          body: 'On the API Tokens page, press the blue "Create Token" button at the top. Cloudflare offers preset templates and a "Custom token" option — you\'ll use the custom one for the smallest possible permission scope.',
        },
        {
          title: 'Choose "Create Custom Token"',
          body: 'Scroll to the bottom of the templates list and click the "Get started" button under "Create Custom Token".',
        },
        {
          title: 'Name the token',
          body: 'Give it any name you can remember later — for example, "CSV Tree metadata". The name is purely for your own bookkeeping; CSV Tree never sees it.',
        },
        {
          title: 'Add the Workers AI permission',
          body: 'Under "Permissions", select "Account" → "Workers AI" → "Read". This is the *only* permission the token needs. Do NOT grant Edit / Account Settings / Zone permissions — Read is enough for inference.',
        },
        {
          title: 'Scope it to your account',
          body: 'Under "Account Resources", choose "Include" → "Specific account" → your account name. This stops the token from accidentally working on any future Cloudflare account you add.',
        },
        {
          title: '(Optional) Set an IP allowlist or expiry',
          body: 'If you want extra safety, fill in "Client IP Address Filtering" and a TTL. For most personal use you can leave both empty.',
        },
        {
          title: 'Continue to summary, then "Create Token"',
          body: 'Review the summary screen and press the green "Create Token" button. Cloudflare will show the raw token *exactly once* — copy it immediately. If you lose it, you have to delete the token and create a new one.',
        },
        {
          title: 'Combine the two values',
          body: 'In the step above, paste the value as: ACCOUNT_ID:API_TOKEN. Example: a1b2c3d4e5f6...:abcdef1234ABCDEF... — note the single colon between them, no spaces.',
        },
        {
          title: 'Press Add and you\'re done',
          body: 'Click the + button. CSV Tree will obfuscate and store the value in your browser only. Pick Cloudflare from the provider list and start generating.',
        },
      ],
      notes: [
        'Free tier gives ~10,000 neurons/day, which is roughly 2,000 vision generations.',
        'If you regenerate your token, paste the new ACCOUNT_ID:NEW_TOKEN combo — Account ID never changes.',
        'CSV Tree never sees your token in plain text; it routes through the in-app Cloudflare proxy.',
      ],
    },
    bn: {
      tagline: 'ক্লাউডফ্লেয়ারের এজে লামা ৪ ভিশন — ACCOUNT_ID:API_TOKEN ফরম্যাটে পেস্ট করুন',
      keyHint: 'ACCOUNT_ID:API_TOKEN  (একটি কোলন, কোনো স্পেস নয়)',
      summary:
        'ক্লাউডফ্লেয়ার ওয়ার্কারস এআই এখন ফ্রিতে সবচেয়ে দ্রুত ভিশন মডেল। সেটআপ দুই ধাপে: Account ID (আপনার ক্লাউডফ্লেয়ার অ্যাকাউন্টের স্থায়ী আইডেন্টিফায়ার) এবং API Token (আপনি নিজেই তৈরি করবেন)। CSV Tree-তে একটি কোলন (:) দিয়ে দুটোকে জোড়া দিয়ে পেস্ট করবেন।',
      steps: [
        {
          title: 'ফ্রি ক্লাউডফ্লেয়ার অ্যাকাউন্ট খুলুন',
          body: 'ক্লাউডফ্লেয়ার ড্যাশবোর্ডে যান। অ্যাকাউন্ট না থাকলে "Sign up"-এ ক্লিক করে ইমেইল দিয়ে অ্যাকাউন্ট তৈরি করুন — ফ্রি ওয়ার্কারস এআই টিয়ারের জন্য ক্রেডিট কার্ড লাগে না।',
          external: { label: 'dash.cloudflare.com', url: 'https://dash.cloudflare.com/sign-up' },
        },
        {
          title: 'ইমেইল ভেরিফাই করুন',
          body: 'সাইন-আপের পর ক্লাউডফ্লেয়ার সঙ্গে সঙ্গে একটি কনফার্মেশন ইমেইল পাঠাবে। সেটি খুলে ভিতরের লিংকে ক্লিক করে ইমেইল কনফার্ম করুন — ভেরিফাই না হলে টোকেন তৈরি করা যাবে না।',
        },
        {
          title: 'Account ID কপি করুন',
          body: 'লগইনের পর ড্যাশবোর্ডের ডান পাশে অথবা যেকোনো জোনের overview-তে "API" নামে একটি ব্লক দেখবেন। তার নিচে "Account ID" ফিল্ডে ৩২-ক্যারেক্টারের একটি হেক্স স্ট্রিং থাকবে। তার পাশের কপি আইকনে ক্লিক করুন। নিরাপদ কোনো জায়গায় (নোটস অ্যাপ/স্টিকি ট্যাব) সেভ করে রাখুন।',
          external: { label: 'Account ID কোথায় পাবেন', url: 'https://developers.cloudflare.com/fundamentals/setup/find-account-and-zone-ids/' },
        },
        {
          title: 'API Tokens পেজ খুলুন',
          body: 'উপরের ডানদিকের প্রোফাইল আইকন → "My Profile" → "API Tokens" ট্যাব। অথবা সরাসরি লিংক: dash.cloudflare.com/profile/api-tokens।',
          external: { label: 'dash.cloudflare.com/profile/api-tokens', url: 'https://dash.cloudflare.com/profile/api-tokens' },
        },
        {
          title: '"Create Token"-এ ক্লিক করুন',
          body: 'পেজের উপরের নীল "Create Token" বাটনে প্রেস করুন। ক্লাউডফ্লেয়ার কয়েকটি প্রিসেট টেমপ্লেট ও "Custom token" অপশন দেখাবে — আমরা কাস্টমটাই ব্যবহার করব (সবচেয়ে কম পারমিশনে)।',
        },
        {
          title: '"Create Custom Token" সিলেক্ট করুন',
          body: 'টেমপ্লেট লিস্টের একদম নিচে "Create Custom Token"-এর নিচে "Get started" বাটনে ক্লিক করুন।',
        },
        {
          title: 'টোকেনের একটি নাম দিন',
          body: 'মনে রাখার মতো একটি নাম দিন — যেমন "CSV Tree metadata"। এই নাম শুধু আপনার নিজস্ব রেফারেন্সের জন্য; CSV Tree এই নাম দেখে না।',
        },
        {
          title: 'Workers AI পারমিশন যোগ করুন',
          body: '"Permissions" সেকশনে: "Account" → "Workers AI" → "Read" সিলেক্ট করুন। শুধু এই একটি পারমিশনই লাগবে। Edit / Account Settings / Zone পারমিশন দেবেন না — শুধু Read দিয়েই ইনফারেন্স চলবে।',
        },
        {
          title: 'অ্যাকাউন্টের সাথে স্কোপ করুন',
          body: '"Account Resources"-এ "Include" → "Specific account" → আপনার অ্যাকাউন্টের নাম সিলেক্ট করুন। এতে টোকেনটি ভবিষ্যতে যোগ করা অন্য কোনো ক্লাউডফ্লেয়ার অ্যাকাউন্টে আকস্মিকভাবে কাজ করতে পারবে না।',
        },
        {
          title: '(ঐচ্ছিক) IP allowlist বা expiry সেট করুন',
          body: 'বাড়তি নিরাপত্তা চাইলে "Client IP Address Filtering" এবং একটি TTL ফিল করুন। সাধারণ পার্সোনাল ব্যবহারে দুটোই খালি রাখলেও সমস্যা নেই।',
        },
        {
          title: 'Continue → "Create Token" প্রেস করুন',
          body: 'সামারি স্ক্রিন রিভিউ করে সবুজ "Create Token" বাটনে প্রেস করুন। ক্লাউডফ্লেয়ার টোকেনটি কেবল একবারই raw form-এ দেখাবে — সঙ্গে সঙ্গে কপি করুন। হারিয়ে গেলে টোকেনটি ডিলিট করে নতুন একটি তৈরি করতে হবে।',
        },
        {
          title: 'দুটো ভ্যালু একসাথে যোগ করুন',
          body: 'CSV Tree-এর API Keys মডালে এই ফরম্যাটে পেস্ট করুন: ACCOUNT_ID:API_TOKEN। উদাহরণ: a1b2c3d4e5f6...:abcdef1234ABCDEF... — মাঝে একটি কোলন, কোনো স্পেস নয়।',
        },
        {
          title: 'Add বাটনে ক্লিক করুন, কাজ শেষ',
          body: '+ আইকনে ক্লিক করুন। CSV Tree ভ্যালুটি obfuscate করে কেবল আপনার ব্রাউজারে সেভ করবে। প্রোভাইডার লিস্ট থেকে Cloudflare সিলেক্ট করে জেনারেশন শুরু করুন।',
        },
      ],
      notes: [
        'ফ্রি টিয়ারে প্রতিদিন প্রায় ১০,০০০ নিউরন পাবেন, যা প্রায় ২,০০০টি ভিশন জেনারেশন।',
        'টোকেন রিজেনারেট করলে আবার নতুন ACCOUNT_ID:NEW_TOKEN কম্বো পেস্ট করবেন — Account ID কখনোই বদলায় না।',
        'CSV Tree আপনার টোকেন প্লেইন-টেক্সটে দেখে না; ইন-অ্যাপ ক্লাউডফ্লেয়ার প্রক্সির মাধ্যমে রুট হয়।',
      ],
    },
  },

  groq: {
    name: 'Groq',
    dashUrl: 'https://console.groq.com/',
    docsUrl: 'https://console.groq.com/docs/quickstart',
    en: {
      tagline: 'Lightning-fast Llama 4 Vision — easiest free key',
      keyHint: 'gsk_...',
      summary:
        'Groq is the fastest free provider in CSV Tree and the easiest one to set up — about 60 seconds end-to-end.',
      steps: [
        {
          title: 'Open the Groq Console',
          body: 'Go to console.groq.com and click "Sign in". You can use Google, GitHub, or email — no credit card required.',
          external: { label: 'console.groq.com', url: 'https://console.groq.com/' },
        },
        {
          title: 'Open the API Keys page',
          body: 'Once signed in, click "API Keys" in the left sidebar (or go directly to console.groq.com/keys).',
          external: { label: 'console.groq.com/keys', url: 'https://console.groq.com/keys' },
        },
        {
          title: 'Click "Create API Key"',
          body: 'Press the green "Create API Key" button at the top right. Give it a name like "CSV Tree" so you remember what it\'s for.',
        },
        {
          title: 'Copy the key',
          body: 'Groq will show the key (starting with `gsk_`) one time only. Click the copy icon next to it.',
        },
        {
          title: 'Paste it into CSV Tree',
          body: 'In the Groq step above, paste the value and press "Add key".',
        },
      ],
      notes: [
        'Free tier: 30 requests/minute · 14,400 requests/day · 500K tokens/day. Very generous.',
        'Best as the primary provider — keep it as your default unless you specifically need another model.',
      ],
    },
    bn: {
      tagline: 'বিদ্যুৎ-গতির লামা ৪ ভিশন — সবচেয়ে সহজ ফ্রি কী',
      keyHint: 'gsk_...',
      summary:
        'Groq হলো CSV Tree-এর সবচেয়ে দ্রুত ফ্রি প্রোভাইডার, এবং সেটআপও সবচেয়ে সহজ — প্রায় এক মিনিটেই শেষ।',
      steps: [
        {
          title: 'Groq Console খুলুন',
          body: 'console.groq.com-এ যান এবং "Sign in"-এ ক্লিক করুন। গুগল / গিটহাব / ইমেইল — যেটি ইচ্ছা দিয়ে সাইন-ইন করতে পারবেন, ক্রেডিট কার্ড লাগে না।',
          external: { label: 'console.groq.com', url: 'https://console.groq.com/' },
        },
        {
          title: 'API Keys পেজ খুলুন',
          body: 'লগইনের পর বাঁ পাশের সাইডবারে "API Keys"-এ ক্লিক করুন (অথবা সরাসরি: console.groq.com/keys)।',
          external: { label: 'console.groq.com/keys', url: 'https://console.groq.com/keys' },
        },
        {
          title: '"Create API Key"-তে ক্লিক করুন',
          body: 'উপরের ডানদিকের সবুজ "Create API Key" বাটনে প্রেস করুন। নাম দিন "CSV Tree" — পরে মনে থাকবে।',
        },
        {
          title: 'কী কপি করুন',
          body: 'Groq আপনাকে কী (`gsk_` দিয়ে শুরু) শুধু একবারই দেখাবে। পাশের কপি আইকনে ক্লিক করুন।',
        },
        {
          title: 'CSV Tree-তে পেস্ট করুন',
          body: 'CSV Tree-এর API Keys মডালে Groq সিলেক্ট করুন, ভ্যালু পেস্ট করুন, এবং Add-এ প্রেস করুন।',
        },
      ],
      notes: [
        'ফ্রি টিয়ার: ৩০ RPM · ১৪,৪০০ req/day · ৫০০K tokens/day — অনেক জেনারাস।',
        'বেস্ট প্রাইমারি প্রোভাইডার — বিশেষ কারণ ছাড়া সবসময় ডিফল্ট রাখতে পারেন।',
      ],
    },
  },

  gemini: {
    name: 'Google Gemini',
    dashUrl: 'https://aistudio.google.com/',
    docsUrl: 'https://ai.google.dev/gemini-api/docs/api-key',
    en: {
      tagline: 'Google\'s multimodal AI — generous free tier',
      keyHint: 'AIza...',
      summary:
        'Gemini API keys are issued through Google AI Studio. You\'ll need a Google account.',
      steps: [
        {
          title: 'Open Google AI Studio',
          body: 'Go to aistudio.google.com and sign in with any Google account.',
          external: { label: 'aistudio.google.com', url: 'https://aistudio.google.com/' },
        },
        {
          title: 'Open the API key page',
          body: 'Click "Get API key" in the top-left corner (or visit aistudio.google.com/app/apikey directly).',
          external: { label: 'aistudio.google.com/app/apikey', url: 'https://aistudio.google.com/app/apikey' },
        },
        {
          title: 'Accept the terms',
          body: 'If this is your first time, accept the Google APIs Terms of Service.',
        },
        {
          title: 'Click "Create API key"',
          body: 'Press the blue "Create API key" button. Choose "Create API key in new project" — it sets up a sane default Cloud project for you automatically.',
        },
        {
          title: 'Copy the key',
          body: 'The key (starting with `AIza`) is shown immediately. Click the copy icon and save it.',
        },
        {
          title: 'Paste it into CSV Tree',
          body: 'In CSV Tree, choose Google Gemini in the providers list and paste the key.',
        },
      ],
      notes: [
        'Gemini 2.5 Flash Lite free tier: ~10 RPM, ~1000 requests/day.',
        'CSV Tree auto-falls back through Lite → 2.0 Flash → 2.5 Flash if quota is hit.',
      ],
    },
    bn: {
      tagline: 'গুগলের মাল্টিমোডাল এআই — জেনারাস ফ্রি টিয়ার',
      keyHint: 'AIza...',
      summary:
        'Gemini API key গুগল AI Studio থেকে ইস্যু হয়। একটি গুগল অ্যাকাউন্ট থাকলেই হবে।',
      steps: [
        {
          title: 'গুগল AI Studio খুলুন',
          body: 'aistudio.google.com-এ যান এবং যেকোনো গুগল অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।',
          external: { label: 'aistudio.google.com', url: 'https://aistudio.google.com/' },
        },
        {
          title: 'API key পেজ খুলুন',
          body: 'উপরের বাঁ দিকে "Get API key"-তে ক্লিক করুন (অথবা সরাসরি: aistudio.google.com/app/apikey)।',
          external: { label: 'aistudio.google.com/app/apikey', url: 'https://aistudio.google.com/app/apikey' },
        },
        {
          title: 'Terms অ্যাকসেপ্ট করুন',
          body: 'প্রথমবার হলে Google APIs-এর Terms of Service অ্যাকসেপ্ট করুন।',
        },
        {
          title: '"Create API key"-তে ক্লিক করুন',
          body: 'নীল "Create API key" বাটনে প্রেস করুন। "Create API key in new project" সিলেক্ট করুন — এটি স্বয়ংক্রিয়ভাবে একটি ডিফল্ট ক্লাউড প্রজেক্ট তৈরি করে দেবে।',
        },
        {
          title: 'কী কপি করুন',
          body: 'কী (`AIza` দিয়ে শুরু) সঙ্গে সঙ্গে দেখাবে। কপি আইকনে ক্লিক করে সেভ করে রাখুন।',
        },
        {
          title: 'CSV Tree-তে পেস্ট করুন',
          body: 'CSV Tree-তে Google Gemini সিলেক্ট করে কী পেস্ট করুন।',
        },
      ],
      notes: [
        'Gemini 2.5 Flash Lite ফ্রি টিয়ার: প্রায় ১০ RPM, প্রায় ১০০০ req/day।',
        'কোটা শেষ হলে CSV Tree অটো-ফলব্যাক করে Lite → 2.0 Flash → 2.5 Flash দিয়ে চেষ্টা করবে।',
      ],
    },
  },

  mistral: {
    name: 'Mistral AI',
    dashUrl: 'https://console.mistral.ai/',
    docsUrl: 'https://docs.mistral.ai/getting-started/quickstart/',
    en: {
      tagline: 'Open-source vision model from Mistral',
      keyHint: 'Plain alphanumeric token',
      summary:
        'Mistral has a permanent free "Experiment" tier that\'s perfect as a backup provider.',
      steps: [
        {
          title: 'Sign up at console.mistral.ai',
          body: 'Create a free account at console.mistral.ai using email or Google.',
          external: { label: 'console.mistral.ai', url: 'https://console.mistral.ai/' },
        },
        {
          title: 'Verify your phone number',
          body: 'Mistral requires phone verification before issuing API keys. Add your phone number in the profile section and complete the SMS code.',
        },
        {
          title: 'Open API Keys',
          body: 'In the left sidebar click "API Keys" (or go to console.mistral.ai/api-keys/).',
          external: { label: 'console.mistral.ai/api-keys/', url: 'https://console.mistral.ai/api-keys/' },
        },
        {
          title: 'Click "Create new key"',
          body: 'Press the "Create new key" button. Give it any name and confirm.',
        },
        {
          title: 'Copy the key and paste in CSV Tree',
          body: 'Copy the displayed token and paste it into CSV Tree under the Mistral AI provider.',
        },
      ],
      notes: [
        'Free Experiment tier: 10 RPM, low daily quota — best as a fallback, not primary.',
      ],
    },
    bn: {
      tagline: 'Mistral-এর ওপেন-সোর্স ভিশন মডেল',
      keyHint: 'প্লেইন alphanumeric টোকেন',
      summary:
        'Mistral-এর স্থায়ী ফ্রি "Experiment" টিয়ার আছে, যা ব্যাকআপ প্রোভাইডার হিসেবে পারফেক্ট।',
      steps: [
        {
          title: 'console.mistral.ai-এ সাইন আপ করুন',
          body: 'ইমেইল বা গুগল দিয়ে console.mistral.ai-এ একটি ফ্রি অ্যাকাউন্ট তৈরি করুন।',
          external: { label: 'console.mistral.ai', url: 'https://console.mistral.ai/' },
        },
        {
          title: 'ফোন নাম্বার ভেরিফাই করুন',
          body: 'API key ইস্যু করার আগে Mistral ফোন ভেরিফিকেশন চায়। প্রোফাইল সেকশনে ফোন নাম্বার যোগ করে SMS কোড কমপ্লিট করুন।',
        },
        {
          title: 'API Keys খুলুন',
          body: 'বাঁ সাইডবারে "API Keys"-এ ক্লিক করুন (অথবা: console.mistral.ai/api-keys/)।',
          external: { label: 'console.mistral.ai/api-keys/', url: 'https://console.mistral.ai/api-keys/' },
        },
        {
          title: '"Create new key"-তে ক্লিক করুন',
          body: '"Create new key" বাটনে প্রেস করুন। যেকোনো নাম দিয়ে কনফার্ম করুন।',
        },
        {
          title: 'কী কপি করে CSV Tree-তে পেস্ট করুন',
          body: 'প্রদর্শিত টোকেন কপি করে CSV Tree-এর Mistral AI প্রোভাইডার সেকশনে পেস্ট করুন।',
        },
      ],
      notes: [
        'ফ্রি Experiment টিয়ার: ১০ RPM, কম ডেইলি কোটা — প্রাইমারি নয়, ফলব্যাক হিসেবে বেস্ট।',
      ],
    },
  },

  openai: {
    name: 'OpenAI',
    dashUrl: 'https://platform.openai.com/',
    docsUrl: 'https://platform.openai.com/docs/quickstart',
    en: {
      tagline: 'GPT-4o Mini vision — paid only, highest accuracy',
      keyHint: 'sk-...',
      summary:
        'OpenAI is paid-only — you need to add a credit balance to your account before the key works.',
      steps: [
        {
          title: 'Open the OpenAI platform',
          body: 'Go to platform.openai.com and sign in (or sign up).',
          external: { label: 'platform.openai.com', url: 'https://platform.openai.com/' },
        },
        {
          title: 'Add billing',
          body: 'Click your profile → "Billing" → "Add to credit balance". You need at least $5 for vision calls to work. Save a card and pre-purchase credits.',
          external: { label: 'platform.openai.com/account/billing', url: 'https://platform.openai.com/account/billing' },
        },
        {
          title: 'Open API Keys',
          body: 'Sidebar → "API keys" (platform.openai.com/api-keys).',
          external: { label: 'platform.openai.com/api-keys', url: 'https://platform.openai.com/api-keys' },
        },
        {
          title: 'Create a secret key',
          body: 'Click "Create new secret key", name it (e.g. "CSV Tree"), and select "All" or scope to "Model capabilities → Read" + "Model.use".',
        },
        {
          title: 'Copy and paste into CSV Tree',
          body: 'Copy the `sk-...` key (shown only once) and paste it under the OpenAI provider.',
        },
      ],
      notes: [
        'GPT-4o Mini vision is roughly $0.15 per 1M input tokens — extremely cheap for image work.',
        'CSV Tree never charges you; you pay OpenAI directly per the credits on your account.',
      ],
    },
    bn: {
      tagline: 'GPT-4o Mini ভিশন — শুধু পেইড, সর্বোচ্চ accuracy',
      keyHint: 'sk-...',
      summary:
        'OpenAI শুধুই পেইড — কী কাজ করার আগে অ্যাকাউন্টে ক্রেডিট ব্যালেন্স যোগ করতে হবে।',
      steps: [
        {
          title: 'OpenAI প্ল্যাটফর্ম খুলুন',
          body: 'platform.openai.com-এ যান এবং সাইন ইন/আপ করুন।',
          external: { label: 'platform.openai.com', url: 'https://platform.openai.com/' },
        },
        {
          title: 'বিলিং যোগ করুন',
          body: 'প্রোফাইল → "Billing" → "Add to credit balance"। ভিশন কলের জন্য মিনিমাম $5 লাগবে। কার্ড সেভ করে ক্রেডিট কিনে রাখুন।',
          external: { label: 'platform.openai.com/account/billing', url: 'https://platform.openai.com/account/billing' },
        },
        {
          title: 'API Keys খুলুন',
          body: 'সাইডবার → "API keys" (platform.openai.com/api-keys)।',
          external: { label: 'platform.openai.com/api-keys', url: 'https://platform.openai.com/api-keys' },
        },
        {
          title: 'সিক্রেট কী তৈরি করুন',
          body: '"Create new secret key"-তে ক্লিক করুন, নাম দিন (যেমন "CSV Tree"), স্কোপে "All" অথবা "Model capabilities → Read" + "Model.use" সিলেক্ট করুন।',
        },
        {
          title: 'কপি করে CSV Tree-তে পেস্ট করুন',
          body: '`sk-...` কী (শুধু একবারই দেখাবে) কপি করে OpenAI প্রোভাইডার সেকশনে পেস্ট করুন।',
        },
      ],
      notes: [
        'GPT-4o Mini ভিশন: প্রায় $0.15 প্রতি 1M ইনপুট টোকেন — ইমেজ কাজের জন্য অনেক সস্তা।',
        'CSV Tree থেকে কোনো চার্জ নেওয়া হয় না; OpenAI অ্যাকাউন্টের ক্রেডিট থেকে সরাসরি কাটে।',
      ],
    },
  },

  openrouter: {
    name: 'OpenRouter',
    dashUrl: 'https://openrouter.ai/',
    docsUrl: 'https://openrouter.ai/docs/quick-start',
    en: {
      tagline: 'Single key → 200+ models',
      keyHint: 'sk-or-...',
      summary:
        'OpenRouter aggregates many providers behind one key. Free tier is small but covers casual usage.',
      steps: [
        {
          title: 'Sign up at openrouter.ai',
          body: 'Use Google or GitHub for the fastest signup.',
          external: { label: 'openrouter.ai', url: 'https://openrouter.ai/' },
        },
        {
          title: 'Open the keys page',
          body: 'Click your avatar → "Keys" (or go to openrouter.ai/keys).',
          external: { label: 'openrouter.ai/keys', url: 'https://openrouter.ai/keys' },
        },
        {
          title: 'Create a key',
          body: '"Create Key", name it, and (optionally) cap its credit limit so it can\'t be drained.',
        },
        {
          title: 'Paste into CSV Tree',
          body: 'Copy the `sk-or-...` value and paste it under the OpenRouter provider.',
        },
      ],
      notes: [
        'Free tier: 20 RPM, 50 requests/day. Top up $10 to unlock 1,000 requests/day on the free model.',
      ],
    },
    bn: {
      tagline: 'একটি কী দিয়ে ২০০+ মডেল',
      keyHint: 'sk-or-...',
      summary:
        'OpenRouter অনেকগুলো প্রোভাইডারকে একটি কী-এর নিচে অ্যাগ্রিগেট করে। ফ্রি টিয়ার ছোট, ক্যাজুয়াল ব্যবহারের জন্য যথেষ্ট।',
      steps: [
        {
          title: 'openrouter.ai-এ সাইন আপ করুন',
          body: 'সবচেয়ে দ্রুত: গুগল বা গিটহাব লগইন।',
          external: { label: 'openrouter.ai', url: 'https://openrouter.ai/' },
        },
        {
          title: 'Keys পেজ খুলুন',
          body: 'অ্যাভাটার → "Keys" (অথবা: openrouter.ai/keys)।',
          external: { label: 'openrouter.ai/keys', url: 'https://openrouter.ai/keys' },
        },
        {
          title: 'কী তৈরি করুন',
          body: '"Create Key"-তে ক্লিক করে নাম দিন। ঐচ্ছিকভাবে ক্রেডিট লিমিট সেট করে রাখলে কী ড্রেইন হওয়ার ভয় থাকবে না।',
        },
        {
          title: 'CSV Tree-তে পেস্ট করুন',
          body: '`sk-or-...` ভ্যালু কপি করে OpenRouter প্রোভাইডার সেকশনে পেস্ট করুন।',
        },
      ],
      notes: [
        'ফ্রি টিয়ার: ২০ RPM, ৫০ req/day। $10 টপ-আপ করলে ফ্রি মডেলে ১,০০০ req/day পাওয়া যায়।',
      ],
    },
  },

  azure: {
    name: 'Microsoft Azure Speech',
    dashUrl: 'https://portal.azure.com/',
    docsUrl: 'https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support',
    en: {
      tagline: 'Bangla neural voice (bn-BD + bn-IN) — key + region',
      keyHint: 'REGION:KEY (choose region, paste key)',
      summary:
        'Azure Speech powers the Bangla voices in Cartoon Story Maker (Nabanita/Pradeep for Bangladesh, Tanishaa/Bashkar for India). The free F0 tier includes 0.5 million neural characters per month. Unlike other providers, Azure needs TWO values: the resource key AND its region — pick the region in the dropdown above, then paste the key.',
      steps: [
        {
          title: 'Create a free Azure account',
          body: 'Open portal.azure.com and sign in with a Microsoft account. If you do not have an Azure subscription yet, create a free Azure account first — Azure asks for a payment method for identity verification, but the Speech F0 tier itself is free and stops serving when the monthly allowance is used up.',
          external: { label: 'portal.azure.com', url: 'https://portal.azure.com/' },
        },
        {
          title: 'Create a Speech resource',
          body: 'In the Azure portal choose "Create a resource", search for "Speech", select the Microsoft Speech service and press Create. Do not pick a general Microsoft Foundry resource — the standalone Speech resource is the one with the free F0 tier.',
        },
        {
          title: 'Choose region + Free F0 tier',
          body: 'On the Basics tab: pick or create a resource group, give the resource a name, choose a Region close to you (for Bangladesh, Southeast Asia is a good default), and set Pricing tier to "Free F0". Note the region — you must select the same region in CSV Tree. Azure allows one F0 Speech resource per subscription; if F0 is greyed out, reuse your existing Speech resource instead of creating a paid S0 one.',
        },
        {
          title: 'Create and open the resource',
          body: 'Press "Review + create", then "Create". When deployment finishes, press "Go to resource".',
        },
        {
          title: 'Copy KEY 1 and the region',
          body: 'In the left menu open "Keys and Endpoint" (under Resource Management). Copy KEY 1 (KEY 2 also works) and note the Location/Region value, for example southeastasia or eastus.',
        },
        {
          title: 'Add it in the Azure step above',
          body: 'Select that same region in the dropdown on this page, paste the key into the input and press "Add key". CSV Tree verifies the key + region live before saving; a wrong region is rejected, so if verification fails, first check the region matches the resource.',
        },
      ],
      notes: [
        'Free F0: 0.5 million neural characters/month and 20 requests/minute. When the allowance ends, requests are refused until the next month — F0 does not silently switch to paid billing.',
        'Voice only: this key powers Cartoon Story Maker Bangla voice and joins the shared vault for Pro/included-plan voice. It is never used for metadata generation.',
        'Keep the key private. You can regenerate KEY 1/KEY 2 any time from the same Keys and Endpoint page; then update the key here.',
      ],
    },
    bn: {
      tagline: 'বাংলা নিউরাল ভয়েস (bn-BD + bn-IN) — key + region',
      keyHint: 'REGION:KEY (region সিলেক্ট করে key পেস্ট করুন)',
      summary:
        'Azure Speech দিয়ে Cartoon Story Maker-এর বাংলা ভয়েস চলবে (বাংলাদেশের জন্য নাবনিতা/প্রদীপ, ভারতের জন্য তানিশা/বাস্কার)। ফ্রি F0 টিয়ারে প্রতি মাসে ৫ লাখ নিউরাল ক্যারেক্টার ফ্রি। অন্য প্রোভাইডারের চেয়ে আলাদা: Azure-এ দুটো জিনিস লাগে — resource key আর তার region। উপরের ড্রপডাউনে region সিলেক্ট করে key পেস্ট করুন।',
      steps: [
        {
          title: 'ফ্রি Azure অ্যাকাউন্ট তৈরি করুন',
          body: 'portal.azure.com-এ গিয়ে Microsoft অ্যাকাউন্ট দিয়ে সাইন ইন করুন। Azure subscription না থাকলে আগে ফ্রি Azure অ্যাকাউন্ট তৈরি করুন — Azure পরিচয় যাচাইয়ের জন্য পেমেন্ট মেথড চায়, কিন্তু Speech F0 টিয়ার নিজে ফ্রি; মাসের ফ্রি কোটা শেষ হলে সার্ভিস বন্ধ হয়ে যায়, টাকা কাটে না।',
          external: { label: 'portal.azure.com', url: 'https://portal.azure.com/' },
        },
        {
          title: 'Speech resource তৈরি করুন',
          body: 'Azure portal-এ "Create a resource" চাপুন, "Speech" সার্চ করুন, Microsoft-এর Speech সার্ভিস সিলেক্ট করে Create চাপুন। সাধারণ Microsoft Foundry resource নেবেন না — আলাদা Speech resource-এই ফ্রি F0 টিয়ার থাকে।',
        },
        {
          title: 'Region + Free F0 টিয়ার সিলেক্ট করুন',
          body: 'Basics ট্যাবে: resource group সিলেক্ট/তৈরি করুন, resource-এর নাম দিন, কাছের Region সিলেক্ট করুন (বাংলাদেশের জন্য Southeast Asia ভালো ডিফল্ট), আর Pricing tier-এ "Free F0" দিন। Region-টা মনে রাখুন — CSV Tree-তেও একই region সিলেক্ট করতে হবে। এক subscription-এ একটাই F0 Speech resource হয়; F0 ধূসর (greyed out) থাকলে নতুন পেইড S0 না বানিয়ে আগের Speech resource-এর key-ই ব্যবহার করুন।',
        },
        {
          title: 'Create করে resource খুলুন',
          body: '"Review + create" তারপর "Create" চাপুন। Deployment শেষ হলে "Go to resource" চাপুন।',
        },
        {
          title: 'KEY 1 আর region কপি করুন',
          body: 'বাম মেনুতে "Keys and Endpoint" খুলুন (Resource Management-এর নিচে)। KEY 1 কপি করুন (KEY 2-ও চলবে) আর Location/Region-এর মানটা দেখে নিন, যেমন southeastasia বা eastus।',
        },
        {
          title: 'উপরের Azure ধাপে যোগ করুন',
          body: 'এই পেজের ড্রপডাউনে ঠিক সেই region সিলেক্ট করুন, key পেস্ট করে "Add key" চাপুন। CSV Tree সেভ করার আগে key + region লাইভ যাচাই করে; region ভুল হলে key বাতিল হবে — যাচাই ব্যর্থ হলে আগে region মিলিয়ে দেখুন।',
        },
      ],
      notes: [
        'ফ্রি F0: মাসে ৫ লাখ নিউরাল ক্যারেক্টার আর মিনিটে ২০ রিকোয়েস্ট। কোটা শেষ হলে পরের মাস পর্যন্ত রিকোয়েস্ট বন্ধ থাকবে — F0 নিজে থেকে পেইড বিলিংয়ে যায় না।',
        'শুধু ভয়েসের জন্য: এই key Cartoon Story Maker-এর বাংলা ভয়েস চালাবে আর Pro/included plan-এর vault voice-এর জন্য শেয়ার্ড vault-এ যোগ হবে। Metadata generation-এ এই key কখনো ব্যবহার হবে না।',
        'Key গোপন রাখুন। একই Keys and Endpoint পেজ থেকে যেকোনো সময় KEY 1/KEY 2 regenerate করা যায়; তখন এখানে নতুন key আপডেট করুন।',
      ],
    },
  },

  nvidia: {
    name: 'NVIDIA NIM',
    dashUrl: 'https://build.nvidia.com/',
    docsUrl: 'https://docs.nvidia.com/nim/large-language-models/latest/getting-started.html',
    en: {
      tagline: 'NVIDIA-hosted Llama 3.2 90B Vision',
      keyHint: 'nvapi-...',
      summary:
        'NVIDIA gives free hosted access to large open vision models. Account required.',
      steps: [
        { title: 'Sign in at build.nvidia.com', body: 'Create or sign in to your NVIDIA developer account.', external: { label: 'build.nvidia.com', url: 'https://build.nvidia.com/' } },
        { title: 'Open any vision model page', body: 'Search for "Llama 3.2 90B Vision" on the explore page and click into it.' },
        { title: 'Click "Get API key"', body: 'On the right side of the model page, press "Get API Key". Copy the `nvapi-...` value.' },
        { title: 'Paste into CSV Tree', body: 'Select NVIDIA NIM in the provider list and paste the key.' },
      ],
      notes: [
        '40 RPM free quota with a generous daily cap — good as a backup vision provider.',
      ],
    },
    bn: {
      tagline: 'NVIDIA-হোস্টেড লামা ৩.২ ৯০B ভিশন',
      keyHint: 'nvapi-...',
      summary: 'NVIDIA বড় ওপেন ভিশন মডেলগুলো ফ্রিতে হোস্ট করে। অ্যাকাউন্ট লাগবে।',
      steps: [
        { title: 'build.nvidia.com-এ সাইন ইন করুন', body: 'NVIDIA ডেভেলপার অ্যাকাউন্ট তৈরি করুন বা সাইন ইন করুন।', external: { label: 'build.nvidia.com', url: 'https://build.nvidia.com/' } },
        { title: 'যেকোনো ভিশন মডেল পেজ খুলুন', body: 'এক্সপ্লোর পেজে "Llama 3.2 90B Vision" সার্চ করে ক্লিক করুন।' },
        { title: '"Get API key"-তে ক্লিক করুন', body: 'মডেল পেজের ডান দিকে "Get API Key" প্রেস করে `nvapi-...` ভ্যালু কপি করুন।' },
        { title: 'CSV Tree-তে পেস্ট করুন', body: 'প্রোভাইডার লিস্ট থেকে NVIDIA NIM সিলেক্ট করে কী পেস্ট করুন।' },
      ],
      notes: [
        '৪০ RPM ফ্রি কোটা ও জেনারাস ডেইলি ক্যাপ — ব্যাকআপ ভিশন প্রোভাইডার হিসেবে ভালো।',
      ],
    },
  },

  cohere: {
    name: 'Cohere',
    dashUrl: 'https://dashboard.cohere.com/',
    docsUrl: 'https://docs.cohere.com/docs/the-cohere-platform',
    en: {
      tagline: 'Multilingual VLM with permanent free tier',
      keyHint: 'Plain alphanumeric token',
      summary: 'Cohere has a permanent free trial tier — perfect for occasional use.',
      steps: [
        { title: 'Sign up at dashboard.cohere.com', body: 'Use email or Google to register.', external: { label: 'dashboard.cohere.com', url: 'https://dashboard.cohere.com/' } },
        { title: 'Open API Keys', body: 'Sidebar → "API Keys" (dashboard.cohere.com/api-keys).', external: { label: 'dashboard.cohere.com/api-keys', url: 'https://dashboard.cohere.com/api-keys' } },
        { title: 'Use the trial key (or create a new one)', body: 'Cohere shows a default trial key. Copy it, or click "Create Trial key" to make a new one.' },
        { title: 'Paste into CSV Tree', body: 'Choose Cohere in the provider list and paste.' },
      ],
      notes: ['20 RPM, 1000 requests/month — permanent free tier.'],
    },
    bn: {
      tagline: 'মাল্টিলিঙ্গুয়াল VLM, স্থায়ী ফ্রি টিয়ার',
      keyHint: 'প্লেইন alphanumeric টোকেন',
      summary: 'Cohere-এর স্থায়ী ফ্রি ট্রায়াল টিয়ার আছে — মাঝে মাঝে ব্যবহারের জন্য পারফেক্ট।',
      steps: [
        { title: 'dashboard.cohere.com-এ সাইন আপ করুন', body: 'ইমেইল বা গুগল দিয়ে রেজিস্টার করুন।', external: { label: 'dashboard.cohere.com', url: 'https://dashboard.cohere.com/' } },
        { title: 'API Keys খুলুন', body: 'সাইডবার → "API Keys" (dashboard.cohere.com/api-keys)।', external: { label: 'dashboard.cohere.com/api-keys', url: 'https://dashboard.cohere.com/api-keys' } },
        { title: 'ট্রায়াল কী ব্যবহার করুন (অথবা নতুন তৈরি করুন)', body: 'Cohere একটি ডিফল্ট ট্রায়াল কী দেখাবে। সেটি কপি করুন, অথবা "Create Trial key" দিয়ে নতুন একটি তৈরি করুন।' },
        { title: 'CSV Tree-তে পেস্ট করুন', body: 'প্রোভাইডার লিস্ট থেকে Cohere সিলেক্ট করে পেস্ট করুন।' },
      ],
      notes: ['২০ RPM, ১০০০ req/month — স্থায়ী ফ্রি টিয়ার।'],
    },
  },

  together: {
    name: 'Together AI',
    dashUrl: 'https://api.together.xyz/',
    docsUrl: 'https://docs.together.ai/docs/quickstart',
    en: {
      tagline: 'Open vision models on Together\'s infra',
      keyHint: 'Plain alphanumeric token',
      summary: 'Together AI hosts free Llama Vision models with a small free quota.',
      steps: [
        { title: 'Sign up', body: 'Register at api.together.xyz with email or Google.', external: { label: 'api.together.xyz', url: 'https://api.together.xyz/' } },
        { title: 'Open API keys', body: 'Settings → API Keys (api.together.xyz/settings/api-keys).', external: { label: 'Settings → API Keys', url: 'https://api.together.xyz/settings/api-keys' } },
        { title: 'Copy the auto-generated key', body: 'A key is created automatically on signup. Copy it.' },
        { title: 'Paste into CSV Tree', body: 'Select Together AI in the provider list.' },
      ],
      notes: ['6 RPM and a low free quota — fallback only.'],
    },
    bn: {
      tagline: 'Together-এর ইনফ্রায় ওপেন ভিশন মডেল',
      keyHint: 'প্লেইন alphanumeric টোকেন',
      summary: 'Together AI ফ্রিতে লামা ভিশন মডেল হোস্ট করে, ছোট ফ্রি কোটা সহ।',
      steps: [
        { title: 'সাইন আপ করুন', body: 'api.together.xyz-এ ইমেইল বা গুগল দিয়ে রেজিস্টার করুন।', external: { label: 'api.together.xyz', url: 'https://api.together.xyz/' } },
        { title: 'API keys খুলুন', body: 'Settings → API Keys (api.together.xyz/settings/api-keys)।', external: { label: 'Settings → API Keys', url: 'https://api.together.xyz/settings/api-keys' } },
        { title: 'অটো-জেনারেটেড কী কপি করুন', body: 'সাইন-আপের পর স্বয়ংক্রিয়ভাবে একটি কী তৈরি হয়, সেটি কপি করুন।' },
        { title: 'CSV Tree-তে পেস্ট করুন', body: 'প্রোভাইডার লিস্ট থেকে Together AI সিলেক্ট করুন।' },
      ],
      notes: ['৬ RPM ও ছোট ফ্রি কোটা — শুধু ফলব্যাক হিসেবে।'],
    },
  },

  sambanova: {
    name: 'SambaNova Cloud',
    dashUrl: 'https://cloud.sambanova.ai/',
    docsUrl: 'https://docs.sambanova.ai/cloud/docs/get-started/overview',
    en: {
      tagline: 'Llama 3.3 70B text-only backup on RDU hardware',
      keyHint: 'Plain alphanumeric token',
      summary: 'SambaNova is paid — a payment method and credit purchase are required before the first request. Text only (vision retired).',
      steps: [
        { title: 'Sign up at cloud.sambanova.ai', body: 'Use email or Google.', external: { label: 'cloud.sambanova.ai', url: 'https://cloud.sambanova.ai/' } },
        { title: 'Open APIs', body: 'Sidebar → "APIs" (cloud.sambanova.ai/apis).', external: { label: 'cloud.sambanova.ai/apis', url: 'https://cloud.sambanova.ai/apis' } },
        { title: 'Generate a key', body: 'Click "Generate New Key", name it, and copy.' },
        { title: 'Paste into CSV Tree', body: 'Choose SambaNova Cloud in the provider list.' },
      ],
      notes: ['10 RPM with daily cap — fallback provider.'],
    },
    bn: {
      tagline: 'RDU হার্ডওয়্যারে লামা ৩.৩ ৭০B — শুধু টেক্সট ব্যাকআপ',
      keyHint: 'প্লেইন alphanumeric টোকেন',
      summary: 'SambaNova পেইড — প্রথম রিকোয়েস্টের আগে পেমেন্ট মেথড ও ক্রেডিট কিনতে হয়। শুধু টেক্সট (ভিশন বন্ধ)।',
      steps: [
        { title: 'cloud.sambanova.ai-এ সাইন আপ', body: 'ইমেইল বা গুগল দিয়ে সাইন আপ করুন।', external: { label: 'cloud.sambanova.ai', url: 'https://cloud.sambanova.ai/' } },
        { title: 'APIs খুলুন', body: 'সাইডবার → "APIs" (cloud.sambanova.ai/apis)।', external: { label: 'cloud.sambanova.ai/apis', url: 'https://cloud.sambanova.ai/apis' } },
        { title: 'কী জেনারেট করুন', body: '"Generate New Key"-তে ক্লিক করুন, নাম দিন, কপি করুন।' },
        { title: 'CSV Tree-তে পেস্ট করুন', body: 'প্রোভাইডার লিস্ট থেকে SambaNova Cloud সিলেক্ট করুন।' },
      ],
      notes: ['১০ RPM ও ডেইলি ক্যাপ — ফলব্যাক প্রোভাইডার।'],
    },
  },

  deepinfra: {
    name: 'DeepInfra',
    dashUrl: 'https://deepinfra.com/',
    docsUrl: 'https://deepinfra.com/docs',
    en: {
      tagline: 'OpenAI-compatible vision endpoint',
      keyHint: 'Plain alphanumeric token',
      summary: 'DeepInfra gives ~$1 starter credits then bills per token.',
      steps: [
        { title: 'Sign up at deepinfra.com', body: 'Use email or GitHub login.', external: { label: 'deepinfra.com', url: 'https://deepinfra.com/' } },
        { title: 'Open API keys dashboard', body: 'Avatar → "Dashboard" → "API Keys" (deepinfra.com/dash/api_keys).', external: { label: 'deepinfra.com/dash/api_keys', url: 'https://deepinfra.com/dash/api_keys' } },
        { title: 'Create a token', body: '"Create new token", name it, copy.' },
        { title: 'Paste into CSV Tree', body: 'Choose DeepInfra in the provider list.' },
      ],
      notes: ['Roughly $1 starter credit; very cheap per call after that.'],
    },
    bn: {
      tagline: 'OpenAI-কম্প্যাটিবল ভিশন এন্ডপয়েন্ট',
      keyHint: 'প্লেইন alphanumeric টোকেন',
      summary: 'DeepInfra প্রায় $1 স্টার্টার ক্রেডিট দেয়, তারপর টোকেন-অনুযায়ী বিল করে।',
      steps: [
        { title: 'deepinfra.com-এ সাইন আপ', body: 'ইমেইল বা গিটহাব লগইন।', external: { label: 'deepinfra.com', url: 'https://deepinfra.com/' } },
        { title: 'API keys ড্যাশবোর্ড খুলুন', body: 'অ্যাভাটার → "Dashboard" → "API Keys" (deepinfra.com/dash/api_keys)।', external: { label: 'deepinfra.com/dash/api_keys', url: 'https://deepinfra.com/dash/api_keys' } },
        { title: 'টোকেন তৈরি করুন', body: '"Create new token", নাম দিন, কপি করুন।' },
        { title: 'CSV Tree-তে পেস্ট করুন', body: 'প্রোভাইডার লিস্ট থেকে DeepInfra সিলেক্ট করুন।' },
      ],
      notes: ['প্রায় $1 স্টার্টার ক্রেডিট; তারপর প্রতিটি কলে অনেক কম খরচ।'],
    },
  },

  cerebras: {
    name: 'Cerebras',
    dashUrl: 'https://cloud.cerebras.ai/',
    docsUrl: 'https://inference-docs.cerebras.ai/introduction',
    en: {
      tagline: 'Fastest open inference — text-only fallback',
      keyHint: 'csk-...',
      summary: 'Cerebras is text-only (no vision) — CSV Tree uses it as a last-resort backup.',
      steps: [
        { title: 'Sign up at cloud.cerebras.ai', body: 'Email or Google login.', external: { label: 'cloud.cerebras.ai', url: 'https://cloud.cerebras.ai/' } },
        { title: 'Open API Keys', body: 'Click "API Keys" in the sidebar.' },
        { title: 'Generate key', body: '"Create API Key", name it, copy the `csk-...` value.' },
        { title: 'Paste into CSV Tree', body: 'Choose Cerebras in the provider list.' },
      ],
      notes: [
        'Trial $5 credit, 30 days, card required · 5 RPM, 1M tokens/day — but text only. Used only when every vision provider is exhausted.',
      ],
    },
    bn: {
      tagline: 'সবচেয়ে দ্রুত ওপেন ইনফারেন্স — শুধু টেক্সট ফলব্যাক',
      keyHint: 'csk-...',
      summary: 'Cerebras শুধু টেক্সট-অনলি (ভিশন নেই) — CSV Tree last-resort ব্যাকআপ হিসেবে ব্যবহার করে।',
      steps: [
        { title: 'cloud.cerebras.ai-এ সাইন আপ', body: 'ইমেইল বা গুগল লগইন।', external: { label: 'cloud.cerebras.ai', url: 'https://cloud.cerebras.ai/' } },
        { title: 'API Keys খুলুন', body: 'সাইডবারে "API Keys"-এ ক্লিক করুন।' },
        { title: 'কী জেনারেট করুন', body: '"Create API Key", নাম দিন, `csk-...` ভ্যালু কপি করুন।' },
        { title: 'CSV Tree-তে পেস্ট করুন', body: 'প্রোভাইডার লিস্ট থেকে Cerebras সিলেক্ট করুন।' },
      ],
      notes: [
        'ট্রায়াল $5 ক্রেডিট, ৩০ দিন, কার্ড লাগবে · ৫ RPM, 1M tokens/day — কিন্তু শুধুই টেক্সট। সব ভিশন প্রোভাইডার শেষ হলেই কেবল ব্যবহার হয়।',
      ],
    },
  },
  xai: {
    name: 'xAI Grok',
    dashUrl: 'https://console.x.ai/',
    docsUrl: 'https://docs.x.ai/docs/overview',
    en: {
      tagline: 'Grok 4.1 Fast vision — paid only',
      keyHint: 'xai-...',
      summary: 'xAI Grok is paid only. Create a key at console.x.ai and add billing before the first call.',
      steps: [
        { title: 'Open xAI console', body: 'Go to console.x.ai and sign in (or sign up).', external: { label: 'console.x.ai', url: 'https://console.x.ai/' } },
        { title: 'Add billing', body: 'Add a payment method — Grok has no free tier.' },
        { title: 'Create an API key', body: 'API Keys → "Create API Key", name it (e.g. "CSV Tree"), copy the `xai-...` value (shown only once).' },
        { title: 'Paste into CSV Tree', body: 'Choose xAI Grok in the provider list and paste the key.' },
      ],
      notes: ['Grok 4.1 Fast vision: $0.20/$0.50 per 1M tokens, 2M context.'],
    },
    bn: {
      tagline: 'Grok 4.1 Fast ভিশন — শুধু পেইড',
      keyHint: 'xai-...',
      summary: 'xAI Grok শুধুই পেইড। console.x.ai-তে কী তৈরি করে প্রথম কলের আগে বিলিং যোগ করুন।',
      steps: [
        { title: 'xAI কনসোল খুলুন', body: 'console.x.ai-এ যান, সাইন ইন/আপ করুন।', external: { label: 'console.x.ai', url: 'https://console.x.ai/' } },
        { title: 'বিলিং যোগ করুন', body: 'পেমেন্ট মেথড যোগ করুন — Grok-এর ফ্রি টিয়ার নেই।' },
        { title: 'API কী তৈরি করুন', body: 'API Keys → "Create API Key", নাম দিন (যেমন "CSV Tree"), `xai-...` ভ্যালু কপি করুন (শুধু একবারই দেখাবে)।' },
        { title: 'CSV Tree-তে পেস্ট করুন', body: 'প্রোভাইডার লিস্ট থেকে xAI Grok সিলেক্ট করে পেস্ট করুন।' },
      ],
      notes: ['Grok 4.1 Fast ভিশন: $0.20/$0.50 প্রতি 1M টোকেন, 2M কনটেক্সট।'],
    },
  },

  anthropic: {
    name: 'Anthropic Claude',
    dashUrl: 'https://console.anthropic.com/',
    docsUrl: 'https://docs.anthropic.com/en/docs/about-claude/models',
    en: {
      tagline: 'Claude Haiku 4.5 — best image understanding per dollar, paid only',
      keyHint: 'sk-ant-...',
      summary: 'Anthropic Claude is paid only. Create a key at console.anthropic.com and add billing before the first call.',
      steps: [
        { title: 'Open Anthropic console', body: 'Go to console.anthropic.com and sign in (or sign up).', external: { label: 'console.anthropic.com', url: 'https://console.anthropic.com/' } },
        { title: 'Add billing', body: 'Settings → Billing: add a payment method and buy credits — Claude has no free tier.' },
        { title: 'Create an API key', body: 'API Keys → "Create Key", name it (e.g. "CSV Tree"), copy the `sk-ant-...` value (shown only once).' },
        { title: 'Paste into CSV Tree', body: 'Choose Anthropic Claude in the provider list and paste the key.' },
      ],
      notes: ['Claude Haiku 4.5: $1/$5 per 1M tokens, 200K context. Calls go through the app proxy.'],
    },
    bn: {
      tagline: 'Claude Haiku 4.5 — প্রতি ডলারে সেরা ইমেজ বোঝাপড়া, শুধু পেইড',
      keyHint: 'sk-ant-...',
      summary: 'Anthropic Claude শুধুই পেইড। console.anthropic.com-এ কী তৈরি করে প্রথম কলের আগে বিলিং যোগ করুন।',
      steps: [
        { title: 'Anthropic কনসোল খুলুন', body: 'console.anthropic.com-এ যান, সাইন ইন/আপ করুন।', external: { label: 'console.anthropic.com', url: 'https://console.anthropic.com/' } },
        { title: 'বিলিং যোগ করুন', body: 'Settings → Billing: পেমেন্ট মেথড যোগ করে ক্রেডিট কিনুন — Claude-এর ফ্রি টিয়ার নেই।' },
        { title: 'API কী তৈরি করুন', body: 'API Keys → "Create Key", নাম দিন (যেমন "CSV Tree"), `sk-ant-...` ভ্যালু কপি করুন (শুধু একবারই দেখাবে)।' },
        { title: 'CSV Tree-তে পেস্ট করুন', body: 'প্রোভাইডার লিস্ট থেকে Anthropic Claude সিলেক্ট করে পেস্ট করুন।' },
      ],
      notes: ['Claude Haiku 4.5: $1/$5 প্রতি 1M টোকেন, 200K কনটেক্সট। কল অ্যাপ প্রক্সি দিয়ে যায়।'],
    },
  },

  huggingface: {
    name: 'Hugging Face',
    dashUrl: 'https://huggingface.co/settings/tokens',
    docsUrl: 'https://huggingface.co/docs/inference-providers/en/index',
    en: {
      tagline: 'One key, 100+ open models via Inference Providers',
      keyHint: 'hf_...',
      summary: 'Hugging Face Inference Providers routes one key to many open vision models. Free-tier limits change often — treat as a bonus provider.',
      steps: [
        { title: 'Open Hugging Face tokens', body: 'Go to huggingface.co/settings/tokens and sign in (or sign up).', external: { label: 'huggingface.co/settings/tokens', url: 'https://huggingface.co/settings/tokens' } },
        { title: 'Create a token', body: '"Create new token", pick Read access, name it (e.g. "CSV Tree"), copy the `hf_...` value.' },
        { title: 'Paste into CSV Tree', body: 'Choose Hugging Face in the provider list and paste the token.' },
      ],
      notes: ['Free-tier credits/limits change often. Bonus provider, never the default.'],
    },
    bn: {
      tagline: 'এক কী-তে ১০০+ ওপেন মডেল (Inference Providers)',
      keyHint: 'hf_...',
      summary: 'Hugging Face Inference Providers এক কী দিয়ে অনেক ওপেন ভিশন মডেলে রুট করে। ফ্রি টিয়ারের লিমিট প্রায়ই বদলায় — বোনাস প্রোভাইডার হিসেবে ব্যবহার করুন।',
      steps: [
        { title: 'Hugging Face টোকেন পেজ খুলুন', body: 'huggingface.co/settings/tokens-এ যান, সাইন ইন/আপ করুন।', external: { label: 'huggingface.co/settings/tokens', url: 'https://huggingface.co/settings/tokens' } },
        { title: 'টোকেন তৈরি করুন', body: '"Create new token", Read অ্যাক্সেস দিন, নাম দিন (যেমন "CSV Tree"), `hf_...` ভ্যালু কপি করুন।' },
        { title: 'CSV Tree-তে পেস্ট করুন', body: 'প্রোভাইডার লিস্ট থেকে Hugging Face সিলেক্ট করে পেস্ট করুন।' },
      ],
      notes: ['ফ্রি টিয়ারের ক্রেডিট/লিমিট প্রায়ই বদলায়। বোনাস প্রোভাইডার, ডিফল্ট নয়।'],
    },
  },

  deepseek: {
    name: 'DeepSeek',
    dashUrl: 'https://platform.deepseek.com/',
    docsUrl: 'https://api-docs.deepseek.com/',
    en: {
      tagline: 'DeepSeek Chat — very cheap text-only backup',
      keyHint: 'sk-...',
      summary: 'DeepSeek is text only (no vision) and very cheap. Add billing before the first call.',
      steps: [
        { title: 'Open DeepSeek platform', body: 'Go to platform.deepseek.com and sign in (or sign up).', external: { label: 'platform.deepseek.com', url: 'https://platform.deepseek.com/' } },
        { title: 'Add billing', body: 'Top up a small balance — DeepSeek is paid only, but very cheap.' },
        { title: 'Create an API key', body: 'API Keys → "Create API key", name it (e.g. "CSV Tree"), copy the `sk-...` value (shown only once).' },
        { title: 'Paste into CSV Tree', body: 'Choose DeepSeek in the provider list and paste the key.' },
      ],
      notes: ['Text only — used only when every vision provider is exhausted.'],
    },
    bn: {
      tagline: 'DeepSeek Chat — অনেক সস্তা টেক্সট-অনলি ব্যাকআপ',
      keyHint: 'sk-...',
      summary: 'DeepSeek শুধু টেক্সট (ভিশন নেই) এবং অনেক সস্তা। প্রথম কলের আগে বিলিং যোগ করুন।',
      steps: [
        { title: 'DeepSeek প্ল্যাটফর্ম খুলুন', body: 'platform.deepseek.com-এ যান, সাইন ইন/আপ করুন।', external: { label: 'platform.deepseek.com', url: 'https://platform.deepseek.com/' } },
        { title: 'বিলিং যোগ করুন', body: 'অল্প ব্যালেন্স টপ-আপ করুন — DeepSeek পেইড, তবে অনেক সস্তা।' },
        { title: 'API কী তৈরি করুন', body: 'API Keys → "Create API key", নাম দিন (যেমন "CSV Tree"), `sk-...` ভ্যালু কপি করুন (শুধু একবারই দেখাবে)।' },
        { title: 'CSV Tree-তে পেস্ট করুন', body: 'প্রোভাইডার লিস্ট থেকে DeepSeek সিলেক্ট করে পেস্ট করুন।' },
      ],
      notes: ['শুধু টেক্সট — সব ভিশন প্রোভাইডার শেষ হলেই কেবল ব্যবহার হয়।'],
    },
  },
};

export function getProviderTutorial(providerId) {
  return PROVIDER_TUTORIALS[providerId] || null;
}
