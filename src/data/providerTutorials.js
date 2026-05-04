// Bilingual (English + Bengali) "How to get the API key" tutorials shown
// in the API Keys modal. Each entry is keyed by the provider id used in
// `src/services/aiApi.js`. Steps are written from A to Z so a brand-new
// user can copy/paste an API key without prior context.
//
// `description` is a one-line tagline rendered below the modal title.
// `notes` (optional) is a short bullet list of warnings / limits.
// `dashUrl` is the canonical dashboard link the "Open dashboard" CTA
// points to. The `external` URL on each step is optional and renders
// as an inline link.
//
// Cloudflare Workers AI is the most involved setup so its tutorial is
// the longest and most thorough — that's intentional.

export const PROVIDER_TUTORIALS = {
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
          body: 'In CSV Tree\'s API Keys modal, paste the value as: ACCOUNT_ID:API_TOKEN. Example: a1b2c3d4e5f6...:abcdef1234ABCDEF... — note the single colon between them, no spaces.',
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
      tagline: 'Cloudflare-er edge e Llama 4 Vision — ACCOUNT_ID:API_TOKEN format e paste korun',
      keyHint: 'ACCOUNT_ID:API_TOKEN  (ekta colon, kono space na)',
      summary:
        'Cloudflare Workers AI ekhon free te shob theke fast vision model. Setup-ta du-stage: Account ID (apnar Cloudflare account er sthayee identifier) ar API Token (apni nije banaben). CSV Tree e ekta colon (:) diye ei dui-tato joro kore paste korben.',
      steps: [
        {
          title: 'Free Cloudflare account khulun',
          body: 'Cloudflare-er dashboard e jaan. Account na thakle "Sign up" e click kore email diye account banan — free Workers AI tier er jonno credit card lage na.',
          external: { label: 'dash.cloudflare.com', url: 'https://dash.cloudflare.com/sign-up' },
        },
        {
          title: 'Email verify korun',
          body: 'Sign-up er por Cloudflare ekta confirmation email pathabe. Sheta open kore link e click kore email confirm korun — verify na hole token banano jabe na.',
        },
        {
          title: 'Account ID copy korun',
          body: 'Login er por dashboard er right side e ba kono zone er overview e "API" naam er ekta block dekhben. Tar nichey "Account ID" field e 32-character hex string thakbe. Tar pasher copy icon e click korun. Ekta safe jaayga te (notes app/sticky tab) save kore rakhun.',
          external: { label: 'Account ID kothay paben', url: 'https://developers.cloudflare.com/fundamentals/setup/find-account-and-zone-ids/' },
        },
        {
          title: 'API Tokens page khulun',
          body: 'Top-right er profile icon → "My Profile" → "API Tokens" tab. Othoba direct link: dash.cloudflare.com/profile/api-tokens.',
          external: { label: 'dash.cloudflare.com/profile/api-tokens', url: 'https://dash.cloudflare.com/profile/api-tokens' },
        },
        {
          title: '"Create Token" e click korun',
          body: 'Page er upore neela "Create Token" button e press korun. Cloudflare kichu preset template ar "Custom token" option dekhabe — amra custom-tai use korbo (sob theke kom permission e).',
        },
        {
          title: '"Create Custom Token" select korun',
          body: 'Template list er ekdom nichey "Create Custom Token" er nichey "Get started" button e click korun.',
        },
        {
          title: 'Token er ekta naam din',
          body: 'Apnar mone thake emon ekta naam din — jemon "CSV Tree metadata". Ei naam-ta sudhu apnar nijer note korar jonno; CSV Tree ei naam dekhbe na.',
        },
        {
          title: 'Workers AI permission add korun',
          body: '"Permissions" section e: "Account" → "Workers AI" → "Read" select korun. Ei ektai permission lagbe. Edit / Account Settings / Zone permissions DEBEN NA — sudhu Read e generation chole.',
        },
        {
          title: 'Apnar account-er sathe scope korun',
          body: '"Account Resources" e "Include" → "Specific account" → apnar account er naam choose korun. Eta token-take onyo Cloudflare account theke accidentally use howa thekey rokkha korbe.',
        },
        {
          title: '(Optional) IP allowlist ba expiry set korun',
          body: 'Aro safety chaile "Client IP Address Filtering" ar TTL fill korun. Bashir personal use er jonno duitai blank rakhle problem nei.',
        },
        {
          title: 'Continue → "Create Token" press korun',
          body: 'Summary screen review kore sobuj "Create Token" button e press korun. Cloudflare token-ta SUDHU EKBARI raw form e dekhabe — sathe sathe copy korun. Hariye gele token mucche notun ekta banaate hobe.',
        },
        {
          title: 'Du-tato value joro korun',
          body: 'CSV Tree er API Keys modal e paste korun ei format e: ACCOUNT_ID:API_TOKEN. Udaharon: a1b2c3d4e5f6...:abcdef1234ABCDEF... — majhe ekta colon, kono space na.',
        },
        {
          title: 'Add button e click korun, done',
          body: '+ icon e click korun. CSV Tree value-ta obfuscate kore sudhu apnar browser e save korbe. Provider list e Cloudflare select kore generation shuru korun.',
        },
      ],
      notes: [
        'Free tier-e protyek din ~10,000 neuron paben, jaa praay 2,000 vision generation.',
        'Token regenerate korle abar notun ACCOUNT_ID:NEW_TOKEN combo paste korben — Account ID kokhonoi change hoy na.',
        'CSV Tree apnar token plain-text e dekhe na; in-app Cloudflare proxy diye route hoy.',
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
          body: 'In CSV Tree\'s API Keys modal, select Groq, paste the value, and press Add.',
        },
      ],
      notes: [
        'Free tier: 30 requests/minute · 14,400 requests/day · 500K tokens/day. Very generous.',
        'Best as the primary provider — keep it as your default unless you specifically need another model.',
      ],
    },
    bn: {
      tagline: 'Bidyut-gotir Llama 4 Vision — sob theke shoja free key',
      keyHint: 'gsk_...',
      summary:
        'Groq CSV Tree-r sob theke fast free provider ar setup-o sob theke shoja — paray ek minute e ses.',
      steps: [
        {
          title: 'Groq Console khulun',
          body: 'console.groq.com e jaan ar "Sign in" e click korun. Google / GitHub / email — jeta khushi diye sign-in korte parben, credit card lage na.',
          external: { label: 'console.groq.com', url: 'https://console.groq.com/' },
        },
        {
          title: 'API Keys page khulun',
          body: 'Login howar por left sidebar e "API Keys" e click korun (othoba direct: console.groq.com/keys).',
          external: { label: 'console.groq.com/keys', url: 'https://console.groq.com/keys' },
        },
        {
          title: '"Create API Key" e click korun',
          body: 'Top-right er sobuj "Create API Key" button e press korun. Naam din "CSV Tree" — pore mone thakbe.',
        },
        {
          title: 'Key copy korun',
          body: 'Groq apnake key (`gsk_` diye shuru) sudhu ekbar dekhabe. Pasher copy icon e click korun.',
        },
        {
          title: 'CSV Tree e paste korun',
          body: 'CSV Tree-r API Keys modal e Groq select korun, value paste korun, ar Add e press korun.',
        },
      ],
      notes: [
        'Free tier: 30 RPM · 14,400 req/day · 500K tokens/day — onek generous.',
        'Best primary provider — special reason chhara sob shomoy default rakhte paren.',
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
      tagline: 'Google-er multimodal AI — generous free tier',
      keyHint: 'AIza...',
      summary:
        'Gemini API key Google AI Studio theke issue hoy. Ekta Google account thakle hobe.',
      steps: [
        {
          title: 'Google AI Studio khulun',
          body: 'aistudio.google.com e jaan ar je kono Google account diye sign-in korun.',
          external: { label: 'aistudio.google.com', url: 'https://aistudio.google.com/' },
        },
        {
          title: 'API key page khulun',
          body: 'Top-left e "Get API key" e click korun (othoba direct: aistudio.google.com/app/apikey).',
          external: { label: 'aistudio.google.com/app/apikey', url: 'https://aistudio.google.com/app/apikey' },
        },
        {
          title: 'Terms accept korun',
          body: 'Prothom bar hole Google APIs er Terms of Service accept korun.',
        },
        {
          title: '"Create API key" e click korun',
          body: 'Neela "Create API key" button e press korun. "Create API key in new project" select korun — automatic ekta default Cloud project banabe.',
        },
        {
          title: 'Key copy korun',
          body: 'Key (`AIza` diye shuru) sathe sathe dekhabe. Copy icon e click kore save kore rakhun.',
        },
        {
          title: 'CSV Tree e paste korun',
          body: 'CSV Tree e Google Gemini select kore key paste korun.',
        },
      ],
      notes: [
        'Gemini 2.5 Flash Lite free tier: ~10 RPM, ~1000 req/day.',
        'Quota shesh hole CSV Tree auto-fallback kore Lite → 2.0 Flash → 2.5 Flash diye chesta korbe.',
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
      tagline: 'Mistral-er open-source vision model',
      keyHint: 'Plain alphanumeric token',
      summary:
        'Mistral-er sthayee free "Experiment" tier ase, jeta backup provider hishebe perfect.',
      steps: [
        {
          title: 'console.mistral.ai e sign up korun',
          body: 'Email ba Google diye console.mistral.ai e ekta free account banan.',
          external: { label: 'console.mistral.ai', url: 'https://console.mistral.ai/' },
        },
        {
          title: 'Phone number verify korun',
          body: 'API key issue korar agey Mistral phone verification chay. Profile section e phone number add kore SMS code complete korun.',
        },
        {
          title: 'API Keys khulun',
          body: 'Left sidebar e "API Keys" e click korun (othoba: console.mistral.ai/api-keys/).',
          external: { label: 'console.mistral.ai/api-keys/', url: 'https://console.mistral.ai/api-keys/' },
        },
        {
          title: '"Create new key" e click korun',
          body: '"Create new key" button e press korun. Je kono naam diye confirm korun.',
        },
        {
          title: 'Key copy kore CSV Tree e paste korun',
          body: 'Token copy kore CSV Tree-r Mistral AI provider section e paste korun.',
        },
      ],
      notes: [
        'Free Experiment tier: 10 RPM, kom daily quota — primary noy, fallback hishebe best.',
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
      tagline: 'GPT-4o Mini vision — paid only, sob theke high accuracy',
      keyHint: 'sk-...',
      summary:
        'OpenAI paid-only — key kaaj korbar agey account e credit balance add korte hobe.',
      steps: [
        {
          title: 'OpenAI platform khulun',
          body: 'platform.openai.com e jaan ar sign in/up korun.',
          external: { label: 'platform.openai.com', url: 'https://platform.openai.com/' },
        },
        {
          title: 'Billing add korun',
          body: 'Profile → "Billing" → "Add to credit balance". Vision call er jonno minimum $5 lagbe. Card save kore credit kine rakhun.',
          external: { label: 'platform.openai.com/account/billing', url: 'https://platform.openai.com/account/billing' },
        },
        {
          title: 'API Keys khulun',
          body: 'Sidebar → "API keys" (platform.openai.com/api-keys).',
          external: { label: 'platform.openai.com/api-keys', url: 'https://platform.openai.com/api-keys' },
        },
        {
          title: 'Secret key banan',
          body: '"Create new secret key" e click korun, naam din (e.g. "CSV Tree"), scope "All" othoba "Model capabilities → Read" + "Model.use" select korun.',
        },
        {
          title: 'Copy kore CSV Tree e paste korun',
          body: '`sk-...` key (sudhu ekbari dekhabe) copy kore OpenAI provider section e paste korun.',
        },
      ],
      notes: [
        'GPT-4o Mini vision: roughly $0.15 per 1M input tokens — image kaaj er jonno khub kom kharach.',
        'CSV Tree theke kichu charge nei na; OpenAI account er credit theke direct cut hoy.',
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
      tagline: 'Ekta key diye 200+ model',
      keyHint: 'sk-or-...',
      summary:
        'OpenRouter onekguli provider ke ek key er nichey aggregate kore. Free tier choto, casual use er jonno enough.',
      steps: [
        {
          title: 'openrouter.ai e sign up korun',
          body: 'Sob theke fast: Google ba GitHub login.',
          external: { label: 'openrouter.ai', url: 'https://openrouter.ai/' },
        },
        {
          title: 'Keys page khulun',
          body: 'Avatar → "Keys" (othoba: openrouter.ai/keys).',
          external: { label: 'openrouter.ai/keys', url: 'https://openrouter.ai/keys' },
        },
        {
          title: 'Key banan',
          body: '"Create Key" e click kore naam din. Optional credit limit set kore rakhle key drain howar bhoy thakbe na.',
        },
        {
          title: 'CSV Tree e paste korun',
          body: '`sk-or-...` value copy kore OpenRouter provider section e paste korun.',
        },
      ],
      notes: [
        'Free tier: 20 RPM, 50 req/day. $10 top-up korle free model e 1,000 req/day pawa jay.',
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
      tagline: 'NVIDIA-hosted Llama 3.2 90B Vision',
      keyHint: 'nvapi-...',
      summary: 'NVIDIA boro open vision model gulo free te host kore. Account lagbe.',
      steps: [
        { title: 'build.nvidia.com e sign in korun', body: 'NVIDIA developer account banan ba sign in korun.', external: { label: 'build.nvidia.com', url: 'https://build.nvidia.com/' } },
        { title: 'Je kono vision model page khulun', body: 'Explore page e "Llama 3.2 90B Vision" search kore click korun.' },
        { title: '"Get API key" e click korun', body: 'Model page er right side e "Get API Key" press korun ar `nvapi-...` value copy korun.' },
        { title: 'CSV Tree e paste korun', body: 'Provider list theke NVIDIA NIM select kore key paste korun.' },
      ],
      notes: [
        '40 RPM free quota ar generous daily cap — backup vision provider hishebe bhalo.',
      ],
    },
  },

  github: {
    name: 'GitHub Models',
    dashUrl: 'https://github.com/settings/tokens',
    docsUrl: 'https://docs.github.com/en/copilot/customizing-copilot/customizing-the-development-environment-for-copilot-chat',
    en: {
      tagline: 'Free GPT-4o vision through your GitHub PAT',
      keyHint: 'ghp_...',
      summary:
        'GitHub Marketplace Models lets you call GPT-4o through your existing GitHub Personal Access Token (PAT).',
      steps: [
        { title: 'Go to GitHub PAT settings', body: 'Open github.com/settings/tokens (sign in if needed).', external: { label: 'github.com/settings/tokens', url: 'https://github.com/settings/tokens' } },
        { title: 'Generate a new fine-grained token', body: 'Click "Generate new token (classic)" or fine-grained. Name it "CSV Tree" and pick at least 7 days expiry.' },
        { title: 'No special scopes needed', body: 'Default read scopes are enough for marketplace model inference. Click "Generate".' },
        { title: 'Copy the token', body: 'Copy the `ghp_...` value (shown only once).' },
        { title: 'Paste into CSV Tree', body: 'Choose "GitHub Models" in the provider list and paste.' },
      ],
      notes: [
        '15 RPM, 50–150 requests/day on GitHub Free; higher on Copilot Pro.',
      ],
    },
    bn: {
      tagline: 'Apnar GitHub PAT diye free GPT-4o vision',
      keyHint: 'ghp_...',
      summary:
        'GitHub Marketplace Models e apnar existing GitHub Personal Access Token (PAT) diye GPT-4o call kora jay.',
      steps: [
        { title: 'GitHub PAT settings khulun', body: 'github.com/settings/tokens e jaan (proyojone sign in korun).', external: { label: 'github.com/settings/tokens', url: 'https://github.com/settings/tokens' } },
        { title: 'New fine-grained token banan', body: '"Generate new token (classic)" ba fine-grained click korun. Naam "CSV Tree", expiry 7+ days.' },
        { title: 'Special scope lage na', body: 'Default read scopes-i marketplace model inference er jonno enough. "Generate" e click korun.' },
        { title: 'Token copy korun', body: '`ghp_...` value (sudhu ekbari dekhabe) copy korun.' },
        { title: 'CSV Tree e paste korun', body: 'Provider list e "GitHub Models" select kore paste korun.' },
      ],
      notes: [
        'GitHub Free e 15 RPM, 50–150 req/day; Copilot Pro e aro beshi.',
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
      tagline: 'Multilingual VLM, sthayee free tier',
      keyHint: 'Plain alphanumeric token',
      summary: 'Cohere er sthayee free trial tier ase — occasional use er jonno perfect.',
      steps: [
        { title: 'dashboard.cohere.com e sign up korun', body: 'Email ba Google diye register korun.', external: { label: 'dashboard.cohere.com', url: 'https://dashboard.cohere.com/' } },
        { title: 'API Keys khulun', body: 'Sidebar → "API Keys" (dashboard.cohere.com/api-keys).', external: { label: 'dashboard.cohere.com/api-keys', url: 'https://dashboard.cohere.com/api-keys' } },
        { title: 'Trial key use korun (ba notun banan)', body: 'Cohere ekta default trial key dekhabe. Sheta copy korun, ba "Create Trial key" diye notun ekta banan.' },
        { title: 'CSV Tree e paste korun', body: 'Provider list theke Cohere select kore paste korun.' },
      ],
      notes: ['20 RPM, 1000 req/month — sthayee free tier.'],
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
      tagline: 'Together-er infra te open vision models',
      keyHint: 'Plain alphanumeric token',
      summary: 'Together AI free te Llama Vision model host kore, choto free quota sathey.',
      steps: [
        { title: 'Sign up korun', body: 'api.together.xyz e email ba Google diye register korun.', external: { label: 'api.together.xyz', url: 'https://api.together.xyz/' } },
        { title: 'API keys khulun', body: 'Settings → API Keys (api.together.xyz/settings/api-keys).', external: { label: 'Settings → API Keys', url: 'https://api.together.xyz/settings/api-keys' } },
        { title: 'Auto-generated key copy korun', body: 'Sign-up er por automatic ekta key tairi hoye, sheta copy korun.' },
        { title: 'CSV Tree e paste korun', body: 'Provider list theke Together AI select korun.' },
      ],
      notes: ['6 RPM ar choto free quota — sudhu fallback hishebe.'],
    },
  },

  sambanova: {
    name: 'SambaNova Cloud',
    dashUrl: 'https://cloud.sambanova.ai/',
    docsUrl: 'https://docs.sambanova.ai/cloud/docs/get-started/overview',
    en: {
      tagline: 'Llama 3.2 90B Vision on RDU hardware',
      keyHint: 'Plain alphanumeric token',
      summary: 'SambaNova has a free tier with strict rate limit but high model quality.',
      steps: [
        { title: 'Sign up at cloud.sambanova.ai', body: 'Use email or Google.', external: { label: 'cloud.sambanova.ai', url: 'https://cloud.sambanova.ai/' } },
        { title: 'Open APIs', body: 'Sidebar → "APIs" (cloud.sambanova.ai/apis).', external: { label: 'cloud.sambanova.ai/apis', url: 'https://cloud.sambanova.ai/apis' } },
        { title: 'Generate a key', body: 'Click "Generate New Key", name it, and copy.' },
        { title: 'Paste into CSV Tree', body: 'Choose SambaNova Cloud in the provider list.' },
      ],
      notes: ['10 RPM with daily cap — fallback provider.'],
    },
    bn: {
      tagline: 'RDU hardware-e Llama 3.2 90B Vision',
      keyHint: 'Plain alphanumeric token',
      summary: 'SambaNova er free tier ase strict rate limit shoho but high quality model.',
      steps: [
        { title: 'cloud.sambanova.ai e sign up', body: 'Email ba Google diye sign up korun.', external: { label: 'cloud.sambanova.ai', url: 'https://cloud.sambanova.ai/' } },
        { title: 'APIs khulun', body: 'Sidebar → "APIs" (cloud.sambanova.ai/apis).', external: { label: 'cloud.sambanova.ai/apis', url: 'https://cloud.sambanova.ai/apis' } },
        { title: 'Key generate korun', body: '"Generate New Key" e click korun, naam din, copy korun.' },
        { title: 'CSV Tree e paste korun', body: 'Provider list theke SambaNova Cloud select korun.' },
      ],
      notes: ['10 RPM ar daily cap — fallback provider.'],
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
      tagline: 'OpenAI-compatible vision endpoint',
      keyHint: 'Plain alphanumeric token',
      summary: 'DeepInfra ~$1 starter credit dey, tarpor token-onujayi bill kore.',
      steps: [
        { title: 'deepinfra.com e sign up', body: 'Email ba GitHub login.', external: { label: 'deepinfra.com', url: 'https://deepinfra.com/' } },
        { title: 'API keys dashboard khulun', body: 'Avatar → "Dashboard" → "API Keys" (deepinfra.com/dash/api_keys).', external: { label: 'deepinfra.com/dash/api_keys', url: 'https://deepinfra.com/dash/api_keys' } },
        { title: 'Token banan', body: '"Create new token", naam din, copy korun.' },
        { title: 'CSV Tree e paste korun', body: 'Provider list theke DeepInfra select korun.' },
      ],
      notes: ['~$1 starter credit; tarpor protyek call e khub kom kharach.'],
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
        '30 RPM, 1M tokens/day — but text only. Used only when every vision provider is exhausted.',
      ],
    },
    bn: {
      tagline: 'Sob theke fast open inference — text-only fallback',
      keyHint: 'csk-...',
      summary: 'Cerebras text-only (vision nei) — CSV Tree last-resort backup hishebe use kore.',
      steps: [
        { title: 'cloud.cerebras.ai e sign up', body: 'Email ba Google login.', external: { label: 'cloud.cerebras.ai', url: 'https://cloud.cerebras.ai/' } },
        { title: 'API Keys khulun', body: 'Sidebar e "API Keys" e click korun.' },
        { title: 'Key generate korun', body: '"Create API Key", naam din, `csk-...` value copy korun.' },
        { title: 'CSV Tree e paste korun', body: 'Provider list theke Cerebras select korun.' },
      ],
      notes: [
        '30 RPM, 1M tokens/day — kintu sudhu text. Vision provider sob exhaust hole tobei use hoy.',
      ],
    },
  },
};

export function getProviderTutorial(providerId) {
  return PROVIDER_TUTORIALS[providerId] || null;
}
