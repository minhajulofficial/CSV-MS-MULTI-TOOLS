// Per-tool SEO metadata. Each entry exposes:
//  - title (used as the <title> page suffix and OG title)
//  - description (meta + OG description)
//  - keywords (meta keywords)
//  - jsonLd (SoftwareApplication / WebPage structured data)
//
// Building this in one file makes it trivial for the admin to extend tools
// in the future without hunting for SiteMeta call-sites in every page.

const SITE_URL = 'https://csvtree.pro.bd';

function softwareLd({ name, slug, description, image }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: `${name} | CSV Tree`,
    applicationCategory: 'DesignApplication',
    operatingSystem: 'Web',
    url: `${SITE_URL}${slug}`,
    description,
    image: image || `${SITE_URL}/og-image.jpg`,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    creator: { '@type': 'Organization', name: 'CSV Tree' },
  };
}

function breadcrumbLd(slug, name) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
      { '@type': 'ListItem', position: 2, name: 'Tools', item: `${SITE_URL}/tools` },
      { '@type': 'ListItem', position: 3, name, item: `${SITE_URL}${slug}` },
    ],
  };
}

export const TOOL_SEO = {
  generator: {
    title: 'AI Metadata Generator',
    description:
      'Free AI metadata generator for microstock contributors. Upload your image and get optimized titles, descriptions and keywords for AdobeStock, Shutterstock, Magnific (freepik), Vecteezy, Depositphotos, 123RF and Dreamstime — plus reverse image-to-prompt. Export CSV or TXT.',
    keywords: [
      'AI metadata generator',
      'microstock keywords generator',
      'Adobe Stock title description keywords',
      'Shutterstock metadata generator',
      'Shutterstock title generator',
      'Adobe Stock keyword generator',
      'Freepik metadata generator',
      'Vecteezy keywords generator',
      'Depositphotos keywords',
      'stock photo keywording tool',
      'AI title generator for stock photos',
      'microstock description writer',
      'bulk metadata generator',
      'CSV metadata export',
      'image to prompt',
      'reverse prompt from image',
      'microstock SEO',
      'stock photo description generator',
    ],
    jsonLd: [
      softwareLd({ name: 'AI Metadata Generator', slug: '/tools/generator', description: 'Free AI-powered titles, descriptions and keywords for microstock uploads, plus reverse image-to-prompt.' }),
      breadcrumbLd('/tools/generator', 'AI Metadata Generator'),
    ],
  },
  bgRemover: {
    title: 'Background Remover',
    description:
      'Free in-browser AI background remover. Cut subjects out of any image instantly with IS-Net ONNX — no signup, no API key, no upload. Perfect for microstock contributors and product photos.',
    keywords: [
      'free background remover',
      'AI background remover',
      'remove background from image',
      'remove bg online free',
      'background eraser online',
      'transparent background maker',
      'transparent PNG maker',
      'product photo background remover',
      'remove background no signup',
      'IS-Net background remover',
      'microstock background remover',
      'browser background eraser',
    ],
    jsonLd: [
      softwareLd({ name: 'Background Remover', slug: '/tools/bg-remover', description: 'Free AI background remover that runs entirely in your browser.' }),
      breadcrumbLd('/tools/bg-remover', 'Background Remover'),
    ],
  },
  upscaler: {
    title: 'Image Upscaler',
    description:
      'Free AI image upscaler. Enlarge photos 2x–6x with Real-ESRGAN while keeping details sharp and clean — print-ready results for microstock contributors and product photos. Free, no credits.',
    keywords: [
      'free image upscaler',
      'AI image upscaler',
      'upscale image online',
      'enlarge image without losing quality',
      'photo upscaler 2x 4x 6x',
      'Real-ESRGAN upscaler',
      'increase image resolution',
      'print-ready image upscaler',
      'microstock image upscaler',
    ],
    jsonLd: [
      softwareLd({ name: 'Image Upscaler', slug: '/tools/upscaler', description: 'AI image upscaler — enlarge photos 2x–6x with Real-ESRGAN, sharp and print-ready. Free, no credits.' }),
      breadcrumbLd('/tools/upscaler', 'Image Upscaler'),
    ],
  },
  converter: {
    title: 'File Converter',
    description:
      'Free in-browser file converter. Convert PNG, JPG, WebP, BMP between formats; merge multiple images into one PDF; or split a PDF into per-page images. No signup, no upload — files never leave your device.',
    keywords: [
      'free image converter',
      'image converter online',
      'png to jpg',
      'convert png to jpg online',
      'jpg to png converter',
      'jpg to webp',
      'webp converter',
      'svg converter',
      'photo format converter',
      'pdf to image',
      'pdf to png online',
      'images to pdf',
      'merge jpg to pdf',
      'browser file converter',
      'offline image converter',
    ],
    jsonLd: [
      softwareLd({ name: 'File Converter', slug: '/tools/converter', description: 'Free PNG / JPG / WebP / BMP / PDF converter that runs entirely in your browser.' }),
      breadcrumbLd('/tools/converter', 'File Converter'),
    ],
  },
  palette: {
    title: 'Color Palette Extractor',
    description:
      'Free in-browser color palette extractor. Pull on-brand color palettes from any reference image and export them as PNG, JSON, or CSS variables — no signup, no upload, no API key.',
    keywords: [
      'free color palette generator',
      'extract colors from image',
      'color picker from image',
      'image to palette',
      'image color extractor',
      'brand color palette generator',
      'hex color finder',
      'css variables palette',
      'designer color palette',
      'microstock color palette',
    ],
    jsonLd: [
      softwareLd({ name: 'Color Palette', slug: '/tools/palette', description: 'Free in-browser color palette extractor with PNG, JSON and CSS export.' }),
      breadcrumbLd('/tools/palette', 'Color Palette'),
    ],
  },
  bento: {
    title: 'Bento Grid Builder',
    description:
      'Free in-browser bento grid builder. Generate a grid in 10 styles — Bento, Mondrian, Fibonacci, Masonry and more — tweak spacing and corners, drop in your images, and export as PNG, JPG or SVG. No upload, no signup.',
    keywords: [
      'bento grid builder',
      'bento grid generator',
      'image collage maker',
      'photo collage maker online',
      'picture grid maker',
      'mood board maker',
      'microstock collage',
      'free bento grid generator',
      'instagram grid maker',
      'png collage builder',
      'svg collage maker',
      'masonry grid maker',
      'mondrian grid maker',
      'collage maker jpg',
    ],
    jsonLd: [
      softwareLd({ name: 'Bento Builder', slug: '/tools/bento', description: 'Free in-browser bento grid builder with 10 generative styles.' }),
      breadcrumbLd('/tools/bento', 'Bento Builder'),
    ],
  },
  ascii: {
    title: 'ASCII Vision',
    description:
      'Free in-browser image-to-ASCII art converter. Pick a charset, width, and color mode — download as .txt or .png. Runs entirely on your device, no upload required.',
    keywords: [
      'image to ascii',
      'ascii art generator',
      'ascii art text generator',
      'free ascii art converter',
      'photo to ascii',
      'text art generator',
      'image to text art',
      'colorful ascii art',
      'browser ascii art',
    ],
    jsonLd: [
      softwareLd({ name: 'ASCII Vision', slug: '/tools/ascii', description: 'Free in-browser image-to-ASCII converter.' }),
      breadcrumbLd('/tools/ascii', 'ASCII Vision'),
    ],
  },
  stockBuilder: {
    title: 'Stock Image Builder',
    description:
      'Free in-browser Stock Image Builder for microstock. Generate grainy mesh gradients, fluid wave backgrounds, seamless patterns, neon and poster art, lens flares, stage lights, stickers, badges and speech bubbles — 30+ generators with 15MP+ stock-ready JPG, PNG, SVG and EPS export. No upload, no signup.',
    keywords: [
      'stock image builder',
      'free image generator',
      'poster generator',
      'poster art maker',
      'neon background generator',
      'gradient background generator',
      'background pattern generator',
      'heart pattern generator',
      'star pattern generator',
      'sticky note generator',
      'badge generator',
      'speech bubble generator',
      'halftone generator',
      'dark art generator',
      'lens flare generator',
      'starburst generator',
      'light flare generator',
      'christmas background generator',
      'abstract poster generator',
      'eps poster export',
      'sparkle generator',
      'browser image generator',
      'procedural art generator',
    ],
    jsonLd: [
      softwareLd({ name: 'Stock Image Builder', slug: '/tools/stock-builder', description: 'Sixteen procedural in-browser image generators bundled into one free tool.' }),
      breadcrumbLd('/tools/stock-builder', 'Stock Image Builder'),
    ],
  },
  promptGenerator: {
    title: 'AI Microstock Prompt Generator',
    description:
      'Free AI prompt generator for microstock contributors. Build production-grade Midjourney, DALL·E 3, SDXL, FLUX, Leonardo, Firefly and Imagen prompts from concept fields, choose ratio and platform, then polish wording with AI. No image upload needed.',
    keywords: [
      'microstock prompt generator',
      'AI image prompt builder',
      'midjourney prompt generator',
      'dalle prompt generator',
      'flux prompt generator',
      'stable diffusion prompt maker',
      'leonardo ai prompts',
      'ai art prompt ideas',
      'adobe stock prompt tool',
      'shutterstock ai image prompts',
      'prompt template builder',
      'text to image prompt engineer',
      'negative prompt bank',
      'bulk prompt generator csv',
      'microstock ai content',
    ],
    jsonLd: [
      softwareLd({ name: 'AI Microstock Prompt Generator', slug: '/tools/prompt-generator', description: 'Build production-grade AI image-generation prompts for microstock with model, ratio and platform targeting, plus optional AI polish.' }),
      breadcrumbLd('/tools/prompt-generator', 'AI Microstock Prompt Generator'),
    ],
  },
  aiLabelRemover: {
    title: 'AI Label Remover — Strip C2PA, XMP & EXIF Metadata',
    description:
      'Free browser-based AI label remover. Strip C2PA Content Credentials, XMP and EXIF metadata from JPG, PNG and WebP images losslessly — pixels are never re-encoded and your files never leave your device. Remove the "AI info" label before uploading to Instagram, Facebook or stock agencies.',
    keywords: [
      'remove AI label',
      'AI label remover',
      'strip C2PA metadata',
      'remove content credentials',
      'remove XMP metadata',
      'strip EXIF data',
      'bypass instagram AI label',
      'instagram made with AI label remove',
      'c2pa remover',
      'content credentials remover',
      'remove ai info label',
      'remove meta ai label',
      'jpg metadata stripper',
      'png metadata remover',
      'webp metadata stripper',
      'ai generated label remover',
    ],
    jsonLd: [
      softwareLd({ name: 'AI Label Remover', slug: '/tools/ai-label-remover', description: 'Strip C2PA, XMP and EXIF metadata from JPG, PNG and WebP losslessly in your browser.' }),
      breadcrumbLd('/tools/ai-label-remover', 'AI Label Remover'),
    ],
  },
  ditherStudio: {
    title: 'Dither Studio — Bayer, Error Diffusion & Dot Halftone Generator',
    description:
      'Free browser-based dithering tool. Apply threshold, Bayer 2x2–16x16 ordered dithering, Floyd-Steinberg, Atkinson, Jarvis, Stucki and Burkes error diffusion, scanlines, crosshatch or dot halftone to any image. Adjust highlights, midtones, shadows, brightness, contrast and palette, then export PNG, SVG vector or copy to clipboard — 100% in your browser.',
    keywords: [
      'dithering tool',
      'image dithering',
      'bayer matrix dither',
      'floyd-steinberg online',
      'atkinson dithering',
      'error diffusion',
      'dot halftone generator',
      'pixel dither effect',
      'retro pixel art effect',
      'dither image to svg',
      'ordered dithering',
      'scanline dither',
      'crosshatch effect image',
      'dither png',
      'image posterize pixelate',
      '1-bit dither',
      'retro game effect',
    ],
    jsonLd: [
      softwareLd({ name: 'Dither Studio', slug: '/tools/dither-studio', description: 'Premium image dithering — thresholds, Bayer matrices, error diffusion, scanlines, crosshatch and dot halftone, with PNG / SVG export.' }),
      breadcrumbLd('/tools/dither-studio', 'Dither Studio'),
    ],
  },
  halftoneStudio: {
    title: 'Halftone Studio — Halftone Dot & Stippling Generator',
    description:
      'Free professional halftone and stippling generator. Turn any photo into amplitude-modulated dot grids (square, hexagonal or radial), threshold-matrix dithers, or character patterns. Control spacing, rotation, dot shape and size, source colors and more, then export as PNG or SVG vector — all in your browser.',
    keywords: [
      'halftone generator',
      'halftone dot pattern',
      'stippling generator',
      'photo to halftone',
      'halftone effect online',
      'dot grid image',
      'halftone svg',
      'amplitude modulation halftone',
      'comic dot effect',
      'halftone pattern generator',
      'bmp halftone',
      'retro dot art',
      'screen printing halftone',
      'halftone image to vector',
      'pop art effect',
      'comic book effect photo',
    ],
    jsonLd: [
      softwareLd({ name: 'Halftone Studio', slug: '/tools/halftone-studio', description: 'Professional halftone & stippling generator — amplitude-modulated dot grids, threshold matrices and character patterns with PNG / SVG export.' }),
      breadcrumbLd('/tools/halftone-studio', 'Halftone Studio'),
    ],
  },
  flowAiPro: {
    title: 'Flow AI Pro — Google AI Pro, Extensions & External Tools',
    description:
      'Flow AI Pro hub — Google AI Pro 12 & 18 month subscriptions, premium extensions and curated external AI tools. Video guides, feature breakdowns and secure checkout with bKash/Nagad. Managed centrally from the admin panel.',
    keywords: [
      'flow ai pro',
      'google ai pro subscription',
      'google ai pro 12 months',
      'google ai pro 18 months',
      'ai extensions',
      'external ai tools',
      'flow ai',
      'csvtree flow ai pro',
    ],
    jsonLd: [
      softwareLd({ name: 'Flow AI Pro', slug: '/tools/flow-ai-pro', description: 'Google AI Pro subscriptions, premium extensions and external AI tools in one flow.' }),
      breadcrumbLd('/tools/flow-ai-pro', 'Flow AI Pro'),
    ],
  },
  epsToJpg: {
    title: 'AI / EPS to JPG Converter',
    description:
      'Free batch AI and EPS to JPG converter. Convert Adobe Illustrator (.ai), Encapsulated PostScript (.eps), PostScript (.ps) and PDF files to full-color JPEG images using Ghostscript WASM. 100% client-side — your files never leave your browser.',
    keywords: [
      'EPS to JPG converter',
      'EPS to JPEG online free',
      'AI to JPG converter',
      'Adobe Illustrator to JPEG',
      'eps file opener online',
      'view eps file online',
      'ai file to jpg',
      'batch EPS converter',
      'PostScript to JPG',
      'Ghostscript WASM browser',
      'AI file converter',
      'EPS preview generator',
      'vector to raster converter',
    ],
    jsonLd: [
      softwareLd({ name: 'AI / EPS to JPG Converter', slug: '/tools/eps-to-jpg', description: 'Free batch AI and EPS to JPG converter using Ghostscript WASM. 100% client-side processing.' }),
      breadcrumbLd('/tools/eps-to-jpg', 'AI / EPS to JPG Converter'),
    ],
  },
  vectorizerPro: {
    title: 'Vectorizer Pro — Image to Smooth Vector SVG & EPS (Color, Gradient, Silhouette)',
    description:
      'Convert JPG, PNG and WebP images into clean, smooth, layered vectors in your browser: full colour, fitted linear and radial gradients, one colour or silhouette. Sharp corners, straight aligned lines, no specks or gaps. Single or batch, download SVG, EPS or 4MP PNG.',
    keywords: ['image to vector', 'png to svg', 'jpg to svg converter', 'vectorize image online', 'raster to vector', 'silhouette vector maker', 'one color vector', 'gradient vectorizer', 'batch vectorizer', 'svg eps converter'],
  },
  iconBuilder: {
    title: 'Icon Builder Pro — Stock Icon Set Generator (SVG, EPS, PNG)',
    description:
      'Generate stock-ready icon sets in your browser: line, solid, duotone, flat colour, gradient and circle styles, titled sets, grids and style-variant sheets. Every generate is a new set from an original icon library, and AI can draw icons for any theme. Export SVG, EPS, transparent PNG or JPG with Adobe Stock titles and keywords.',
    keywords: ['icon set generator', 'stock icon maker', 'line icon set', 'vector icons svg eps', 'icon pack generator', 'microstock icons', 'editable stroke icons', 'AI icon generator'],
  },
  svgVectorizer: {
    title: 'Magic Layer Pro — Image to Layered, Editable SVG & EPS',
    description:
      'Turn slides, posters and infographics into fully layered, editable vectors. AI redraws the design as named layers with clean shapes, gradients and live text; photos stay real photos inside clipping masks with their old text removed. Download SVG or EPS for Illustrator.',
    keywords: [
      'JPG to SVG converter',
      'JPG to editable SVG',
      'image to vector online free',
      'image to layered SVG',
      'editable text SVG converter',
      'JPG to EPS converter',
      'JPG to AI converter',
      'vectorize image online',
      'image to vector with editable text',
      'raster to vector SVG',
    ],
    jsonLd: [
      softwareLd({ name: 'Magic Layer Pro', slug: '/tools/svg-vectorizer', description: 'Turn images into fully layered, editable SVG and EPS — AI redraws shapes, gradients and live text; photos stay real.' }),
      breadcrumbLd('/tools/svg-vectorizer', 'Magic Layer Pro'),
    ],
  },
  adobeTracker: {
    title: 'Adobe Tracker — Real Download Stats & Portfolio Research',
    description:
      'Free Adobe Stock tracker for contributors. Search any keyword to see real per-asset download counts, views, categories and keywords — or track any contributor portfolio with exact totals and top assets. Find what actually sells.',
    keywords: [
      'adobe stock tracker',
      'adobe stock analytics',
      'stock download tracker',
      'microstock analytics',
      'track contributor downloads',
      'adobe stock keyword research',
      'what sells on adobe stock',
      'top selling stock photos',
      'stock photo trends',
      'competitor research microstock',
      'tas tracker',
    ],
    jsonLd: [
      softwareLd({ name: 'Adobe Tracker', slug: '/tools/adobe-tracker', description: 'Track Adobe Stock downloads, keywords and competitor portfolios with real per-asset stats.' }),
      breadcrumbLd('/tools/adobe-tracker', 'Adobe Tracker'),
    ],
  },
  usefulLinks: {
    title: 'Useful Links — Curated Resources for Creators',
    description:
      'Hand-picked links to research tools, resources, automation and downloads the CSV Tree creator community finds useful. Free forever.',
    keywords: [
      'creator resources',
      'microstock resources',
      'design resources',
      'free tools directory',
      'stock contributor links',
    ],
    jsonLd: [
      softwareLd({ name: 'Useful Links', slug: '/tools/useful-links', description: 'Curated links to sites, tools and downloads for creators.' }),
      breadcrumbLd('/tools/useful-links', 'Useful Links'),
    ],
  },
  keywordTool: {
    title: "Keyword Tool — Competitor keyword analyser, keyword cleaner and Adobe Stock keyword explorer",
    description:
      "Analyse the keywords of best-selling assets, clean and de-duplicate your keyword lists, strip trademarks and explore the built-in Adobe Stock keyword list.",
    keywords: [
      "keyword tool",
      "adobe stock keywords",
      "keyword research",
      "microstock keywords",
      "keyword cleaner",
      "competitor keywords",
    ],
    jsonLd: [
      softwareLd({ name: "Keyword Tool", slug: '/tools/keyword-tool', description: "Competitor keyword analyser, keyword cleaner and Adobe Stock keyword explorer." }),
      breadcrumbLd('/tools/keyword-tool', "Keyword Tool"),
    ],
  },
  backgroundMaker: {
    title: "Background Maker — Procedural vector backgrounds with endless variations — SVG, PNG and JPG up to 8K, batch ZIP",
    description:
      "Procedural vector backgrounds — seamless patterns, abstract, geometric, halftone, tech, terrazzo, gradient, 3D mesh, luxury and more. Endless variations by seed, SVG / PNG / JPG up to 8K, and batch ZIPs of 10, 25 or 50 variations.",
    keywords: [
      "background maker",
      "pattern generator",
      "svg background",
      "abstract background generator",
      "seamless pattern maker",
      "vector background",
    ],
    jsonLd: [
      softwareLd({ name: "Background Maker", slug: '/tools/background-maker', description: "Procedural vector backgrounds with endless variations — SVG, PNG and JPG up to 8K, batch ZIP." }),
      breadcrumbLd('/tools/background-maker', "Background Maker"),
    ],
  },
  knitStudio: {
    title: "Knit Pattern Studio — Image to knit / cross-stitch / pixel chart with legend — SVG, PNG and CSV",
    description:
      "Turn any image into a knitting, cross-stitch or pixel chart — reduced colours, grid, symbols, row numbers and a colour legend with stitch counts. Export SVG (vector), PNG or a CSV grid.",
    keywords: [
      "knitting chart maker",
      "cross stitch pattern generator",
      "pixel art chart",
      "image to knit pattern",
      "stitch chart",
    ],
    jsonLd: [
      softwareLd({ name: "Knit Pattern Studio", slug: '/tools/knit-studio', description: "Image to knit / cross-stitch / pixel chart with legend — SVG, PNG and CSV." }),
      breadcrumbLd('/tools/knit-studio', "Knit Pattern Studio"),
    ],
  },
  creativeStudio: {
    title: "Creative Studio — WebGL shader art — 15 presets, 6K stills and seamless 4K loop videos",
    description:
      "GPU shader backgrounds — liquid gradients, aurora, plasma, marble, voronoi, kaleidoscope, metaballs and more. Export 6K stills or record seamless looping videos in Full HD or 4K.",
    keywords: [
      "shader background",
      "animated gradient",
      "looping background video",
      "4k background loop",
      "webgl art",
    ],
    jsonLd: [
      softwareLd({ name: "Creative Studio", slug: '/tools/creative-studio', description: "WebGL shader art — 15 presets, 6K stills and seamless 4K loop videos." }),
      breadcrumbLd('/tools/creative-studio', "Creative Studio"),
    ],
  },
  studio3d: {
    title: "3D Studio — SVG to 3D — PBR materials, transparent PNG up to 6K, GLB and turntable video",
    description:
      "Extrude any SVG logo, icon or lettering into a lit 3D object with glossy, metal, chrome, glass, clay or balloon materials. Export transparent PNG up to 6K, a GLB 3D file or a 360° turntable video.",
    keywords: [
      "svg to 3d",
      "3d logo maker",
      "3d text",
      "extrude svg",
      "3d render online",
      "glb export",
    ],
    jsonLd: [
      softwareLd({ name: "3D Studio", slug: '/tools/3d-studio', description: "SVG to 3D — PBR materials, transparent PNG up to 6K, GLB and turntable video." }),
      breadcrumbLd('/tools/3d-studio', "3D Studio"),
    ],
  },
  cartoonStory: {
    title: "Cartoon Story Maker — Bangla 2D cartoon story video from voice-over & SRT",
    description:
      "Make Bangla 2D cartoon story videos online: custom characters, lip-sync to your voice-over, speech bubbles, village and horror backgrounds, info screens and MP4 export for YouTube and Shorts.",
    keywords: ["bangla cartoon video maker", "cartoon story video", "2d animation maker", "bhuter cartoon maker", "srt to animation", "lip sync cartoon"],
    jsonLd: [
      softwareLd({ name: "Cartoon Story Maker", slug: '/tools/cartoon-story', description: "Bangla 2D cartoon story videos from your voice-over + SRT." }),
      breadcrumbLd('/tools/cartoon-story', "Cartoon Story Maker"),
    ],
  },
  videoMaker: {
    title: "Video Maker — Reels, Shorts & story videos from animated templates",
    description:
      "Free online video maker: 41 animated templates for Reels, Shorts, Stories and ads — Bangla business ads, chapter/step-slide tool-access ads, quotes, captions, quizzes, countdowns, product promos, slideshows and more. Export MP4 in your browser.",
    keywords: ["reels maker", "shorts video maker", "story video maker", "quote video maker", "text animation video", "auto caption video", "audiogram maker"],
    jsonLd: [
      softwareLd({ name: "Video Maker", slug: '/tools/video-maker', description: "Reels, Shorts, stories & ads from 41 animated templates — MP4 in your browser." }),
      breadcrumbLd('/tools/video-maker', "Video Maker"),
    ],
  },
  businessAdImage: {
    title: "Business Ads Image Maker — Bangla business poster maker for Facebook",
    description:
      "Make Bangla business ad posters online: 16 templates for food, honey/organic, combo deals, Eid offers, delivery, clothing and gadgets — product photo with AI background removal, price and discount badge, logo, phone/WhatsApp CTA bar, AI headline options, PNG/JPG export at 1080×1080, 1080×1350, 1080×1920 and 1920×1080.",
    keywords: ["business poster maker", "bangla ad image maker", "facebook poster maker bangladesh", "food poster design", "eid offer poster", "product ad image maker"],
    jsonLd: [
      softwareLd({ name: "Business Ads Image Maker", slug: '/tools/business-ad-image', description: "Bangla business posters from 16 templates — PNG/JPG export in your browser." }),
      breadcrumbLd('/tools/business-ad-image', "Business Ads Image Maker"),
    ],
  },
  animationStudio: {
    title: "Animation Studio — Animate SVGs — MP4/WebM video, animated SVG and HTML5 export",
    description:
      "Animate any SVG element by element — line draw, fade, pop, slide, spin or drop with stagger, easing and an idle loop. Export MP4 / WebM video, animated SVG or an HTML5 page.",
    keywords: [
      "svg animation",
      "animate svg online",
      "line drawing animation",
      "svg to mp4",
      "animated svg maker",
    ],
    jsonLd: [
      softwareLd({ name: "Animation Studio", slug: '/tools/animation-studio', description: "Animate SVGs — MP4/WebM video, animated SVG and HTML5 export." }),
      breadcrumbLd('/tools/animation-studio', "Animation Studio"),
    ],
  },
  mapCreator: {
    title: "Map Creator — Vector world maps — highlights, markers, routes; SVG, PNG and animated video",
    description:
      "Vector world maps in six projections with flat, dotted, outline or neon styles. Highlight countries, add city markers and curved flight routes, then export SVG, PNG up to 8K or an animated video.",
    keywords: [
      "world map maker",
      "vector map generator",
      "dotted world map",
      "flight route map",
      "animated map video",
    ],
    jsonLd: [
      softwareLd({ name: "Map Creator", slug: '/tools/map-creator', description: "Vector world maps — highlights, markers, routes; SVG, PNG and animated video." }),
      breadcrumbLd('/tools/map-creator', "Map Creator"),
    ],
  },
  videoUpscaler: {
    title: "Video Upscaler — Upscale videos to 1080p, 2K or 4K in the browser, audio included",
    description:
      "Upscale videos to 1080p, 2K or 4K on your GPU with bicubic scaling and adaptive sharpening, keeping the original audio. Everything runs in your browser.",
    keywords: [
      "video upscaler",
      "upscale video to 4k",
      "video enhancer online",
      "1080p to 4k",
      "browser video upscaler",
    ],
    jsonLd: [
      softwareLd({ name: "Video Upscaler", slug: '/tools/video-upscaler', description: "Upscale videos to 1080p, 2K or 4K in the browser, audio included." }),
      breadcrumbLd('/tools/video-upscaler', "Video Upscaler"),
    ],
  },
  imageToPsd: {
    title: "Image to PSD — Split images into editable Photoshop layers and download a layered PSD",
    description:
      "Split an image into editable Photoshop layers — colour separation, AI subject and background, tonal bands or line art plus colour — and download a real layered PSD.",
    keywords: [
      "image to psd",
      "layer separation",
      "jpg to psd layers",
      "color separation psd",
      "photo to layers",
    ],
    jsonLd: [
      softwareLd({ name: "Image to PSD", slug: '/tools/image-to-psd', description: "Split images into editable Photoshop layers and download a layered PSD." }),
      breadcrumbLd('/tools/image-to-psd', "Image to PSD"),
    ],
  },
  pdfTools: {
    title: "PDF Tools — Merge, split, convert, watermark, number and compress PDFs — offline",
    description:
      "Merge, split, extract, delete, reorder, rotate and duplicate pages, convert images to PDF and PDF to JPG/PNG, add watermarks and page numbers, compress and edit metadata — offline in your browser.",
    keywords: [
      "pdf tools",
      "merge pdf",
      "split pdf",
      "pdf to jpg",
      "compress pdf",
      "add page numbers pdf",
    ],
    jsonLd: [
      softwareLd({ name: "PDF Tools", slug: '/tools/pdf-tools', description: "Merge, split, convert, watermark, number and compress PDFs — offline." }),
      breadcrumbLd('/tools/pdf-tools', "PDF Tools"),
    ],
  },
};

export function getToolSeo(toolKey) {
  return TOOL_SEO[toolKey] || null;
}
