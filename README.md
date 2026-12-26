# CSV Tree - AI Metadata Generator

AI-powered metadata generator for microstock assets. Generate optimized titles, descriptions, and keywords for your stock photos, vectors, and videos.

## Features

- **Multi-AI Provider Support** - Groq (Llama 3.2 Vision), Google Gemini 2.0 Flash, OpenAI GPT-4o Mini
- **Platform Optimization** - Generate metadata optimized for AdobeStock, Shutterstock, Magnific (freepik), and more
- **CSV Export** - Download generated metadata as CSV files
- **Image to Prompt** - Extract text prompts from images
- **Customizable Settings** - Control title length, keyword count, description length
- **Admin Panel** - User management for administrators
- **Firebase Auth** - Email/password and Google sign-in
- **Dark SaaS UI** - Premium dark theme with responsive design

## Getting Started

### Prerequisites
- Node.js 18+
- Firebase project with Authentication and Firestore enabled

### Installation

```bash
npm install
```

### Environment Variables

Copy `.env.example` to `.env` and configure your Firebase credentials:

```bash
cp .env.example .env
```

### Development

```bash
npm start
```

### Build

```bash
npm run build
```

## Tech Stack

- React 19
- Tailwind CSS 3
- Firebase (Auth + Firestore)
- Lucide React Icons
- React Router v7


## License


## Studio tools (added Dec 2026)

Ten tools that run 100% in the browser. Each lives in `src/tools/studio/<name>.js`
(plain-DOM module with `mount(root)`), is wrapped by `src/components/StudioToolPage.jsx`,
and is lazy-loaded so its libraries only download when the tool is opened.

| Tool | Route | Module | Libraries |
|---|---|---|---|
| Keyword Tool | `/tools/keyword-tool` | `keyword.js` | built-in `data/adobeTopKeywords.js` |
| Background Maker | `/tools/background-maker` | `background.js` | — (39 SVG generators) |
| Knit Pattern Studio | `/tools/knit-studio` | `knit.js` | — |
| Creative Studio | `/tools/creative-studio` | `creative.js` | WebGL2 |
| 3D Studio | `/tools/3d-studio` | `studio3d.js` | `three` |
| Animation Studio | `/tools/animation-studio` | `animation.js` | MediaRecorder |
| Map Creator | `/tools/map-creator` | `map.js` | `d3-geo`, `topojson-client`, `world-atlas` |
| Video Upscaler | `/tools/video-upscaler` | `videoupscale.js` | WebGL2 + MediaRecorder |
| Image to PSD | `/tools/image-to-psd` | `psd.js` | `ag-psd`, `@imgly/background-removal` |
| PDF Tools | `/tools/pdf-tools` | `pdf.js` | `pdf-lib`, `pdfjs-dist` |

All are registered in `services/userService.js` (TOOL_KEYS / TOOL_META / DEFAULT_TOOLS:
free, cost 0, sign-in required), `App.js`, `ToolNav`, `Tools`, `Guide`, the admin Tools tab,
`data/toolSeo.js` and `data/toolGuide.js`, so the admin panel can enable, price, reorder
or move them like any other tool. A desktop companion for long videos is in
`scripts/video_upscale.py` (FFmpeg + optional Real-ESRGAN).

### Video Maker & studio upgrades (v3)

- **Video Maker** (`/tools/video-maker`): 22 code-driven templates for Reels, Shorts, Stories and 16:9 — quote, text story, facts, countdown, myth vs truth, quiz, this-or-that, lyrics (LRC), auto-captions (SRT/VTT), podcast audiogram, product promo, slideshow, before/after, testimonial, announcement, stats, logo reveal, YouTube intro/subscribe/end screen, greetings, news, steps and code typing. 9:16 / 1:1 / 4:5 / 16:9, 720p–4K, 24/30/60 fps, music + voice-over, CSV batch → ZIP. Renders on the device with WebCodecs (Mediabunny) to MP4 / WebM / MOV.
- **Map Creator**: new Street & 3D mode (MapLibre + OpenFreeMap tiles, Nominatim search, 3D buildings, terrain, pins/routes/circles/callouts/arrows, per-annotation animation, camera keyframes, PNG/JPG/MP4).
- Background Maker 109 generators, Creative Studio 39 presets + 20 FX modules, 3D Studio editor, Animation keyframe timeline, Knit editor, 37 PDF operations, layered PSD modes, batch video upscaler, keyword set builder.
- New dependencies: `mediabunny`, `maplibre-gl@5`, `tesseract.js`, `@cantoo/pdf-lib`, `read-excel-file` — run `npm install` after pulling.

### Cartoon Story Maker (`/tools/cartoon-story`)

Flat 2D Bangla cartoon story videos from a voice-over + SRT (or plain script):
character builder (age, skin, 10 hair styles incl. hijab, sari/lungi/panjabi/burka/kameez/school dress, beard, gamcha, glasses, ghost), 12 expressions, 9 poses, walk-in/out,
16 backgrounds (home rooms, village yard, thatched hut, road + rickshaw, field, pond, shop, market, school, hospital, office, city, graveyard), lighting (night, lantern, horror, flashback),
auto-direct from the text (`আব্বা: ...`, রাত, রান্নাঘর, কান্না …), lip-sync from the voice-over loudness, speech bubbles / Bangla subtitles, camera moves, synthetic SFX,
info screens (icons, bullets, counter, comparison bars, cost table), MP4/WebM 16:9 · 9:16 · 1:1, scene-range export for long stories, thumbnail maker, project JSON and a character library.

### Cartoon Story Maker v2 — AI pipeline

- 3 style models: **Family drama**, **Horror**, **Finance/Business explainer** (stick-figure mascot rig, word-highlight captions) and 13 genres.
- **AI story**: idea/prompt box → outline + part-by-part scenes through the site's AI router (`runVisionAi`: Gemini / Groq / Mistral / OpenRouter / Cloudflare with fallback). Also writes title, hook, thumbnail text and YouTube SEO.
- **AI characters** from a text description; **AI line rewrite** (more emotional / shorter / funnier).
- **AI voice**: Gemini TTS (Bangla), per-character voices + narrator, emotion per line, timeline auto-synced to the audio, lip-sync from each clip. Needs a Gemini key in **API Settings** (`/api`).
- Title card and subscribe outro, ambient particles, parallax + camera drift, talking gestures, listeners look at the speaker, slide/zoom transitions.
- Home page: new **AI Video Studio** section with a live preview rendered by the same engine.
