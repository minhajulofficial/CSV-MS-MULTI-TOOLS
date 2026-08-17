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
    image: image || `${SITE_URL}/og-image.png`,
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
      { '@type': 'ListItem', position: 2, name: 'Tools', item: `${SITE_URL}/welcome` },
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
      'image to prompt',
      'reverse prompt from image',
      'CSV metadata export',
      'bulk metadata generator',
      'microstock SEO',
      'stock photo description generator',
    ],
    jsonLd: [
      softwareLd({ name: 'AI Metadata Generator', slug: '/tools/generator', description: 'Free AI-powered titles, descriptions and keywords for microstock uploads, plus reverse image-to-prompt.' }),
      breadcrumbLd('/tools/generator', 'AI Metadata Generator'),
    ],
  },
  upscaler: {
    title: 'Image Upscaler',
    description:
      'Free image upscaler with two engines: instant Fast mode (Pillow LANCZOS, ~50 ms) and Real-ESRGAN AI Enhance for detail recovery. Upscale microstock photos 2×, 4× or 6× to PNG or JPEG. No signup, no API key.',
    keywords: [
      'free image upscaler',
      'AI image upscaler',
      'Real-ESRGAN online',
      'enlarge photo without losing quality',
      '2x upscaler',
      '4x upscaler',
      '6x upscaler',
      'microstock upscaler',
      'super resolution',
      'PixelBoost upscaler',
    ],
    jsonLd: [
      softwareLd({ name: 'Image Upscaler', slug: '/tools/upscaler', description: 'Free image upscaler with Fast (LANCZOS) and Real-ESRGAN AI Enhance modes at 2×, 4× and 6×.' }),
      breadcrumbLd('/tools/upscaler', 'Image Upscaler'),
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
      'IS-Net background remover',
      'microstock background remover',
      'transparent png maker',
      'browser background eraser',
    ],
    jsonLd: [
      softwareLd({ name: 'Background Remover', slug: '/tools/bg-remover', description: 'Free AI background remover that runs entirely in your browser.' }),
      breadcrumbLd('/tools/bg-remover', 'Background Remover'),
    ],
  },
  converter: {
    title: 'File Converter',
    description:
      'Free in-browser file converter. Convert PNG, JPG, WebP, BMP between formats; merge multiple images into one PDF; or split a PDF into per-page images. No signup, no upload — files never leave your device.',
    keywords: [
      'free image converter',
      'png to jpg',
      'jpg to webp',
      'webp converter',
      'pdf to image',
      'images to pdf',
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
      'image to palette',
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
      'Free in-browser bento grid composer. Drop your microstock images into a template, tweak gaps and corners, and export a single high-resolution PNG. No upload, no signup.',
    keywords: [
      'bento grid builder',
      'image collage maker',
      'microstock collage',
      'free bento grid generator',
      'instagram grid maker',
      'png collage builder',
    ],
    jsonLd: [
      softwareLd({ name: 'Bento Builder', slug: '/tools/bento', description: 'Free in-browser bento grid composer.' }),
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
      'free ascii art converter',
      'photo to ascii',
      'colorful ascii art',
      'browser ascii art',
    ],
    jsonLd: [
      softwareLd({ name: 'ASCII Vision', slug: '/tools/ascii', description: 'Free in-browser image-to-ASCII converter.' }),
      breadcrumbLd('/tools/ascii', 'ASCII Vision'),
    ],
  },
  vectorizer: {
    title: 'Vectorizer',
    description:
      'Free in-browser image vectorizer with two models: turn any photo into a clean black & white silhouette, or a full-color vector with automatic color quantization and background removal. No signup, no API key, no upload — your image never leaves your device.',
    keywords: [
      'free image vectorizer',
      'B&W silhouette vectorizer',
      'color vectorizer',
      'image to SVG',
      'silhouette maker online',
      'raster to vector',
      'black and white silhouette',
      'photo to vector',
      'multi color vector',
      'vector magic alternative',
      'microstock silhouette',
      'browser based vectorizer',
      'png to svg',
      'jpg to svg',
      'jpg to vector',
    ],
    jsonLd: [
      softwareLd({
        name: 'Vectorizer',
        slug: '/tools/vectorizer',
        description: 'Free in-browser image-to-SVG vectorizer with B&W silhouette and full-color tracing.',
      }),
      breadcrumbLd('/tools/vectorizer', 'Vectorizer'),
    ],
  },
  analyzer: {
    title: 'Microstock Analyzer',
    description:
      'Live snapshot of trending categories, top-downloaded assets and hot search keywords across Adobe Stock, Shutterstock and Magnific (freepik). Know what sells before you shoot.',
    keywords: [
      'microstock analyzer',
      'adobe stock trends',
      'shutterstock trends',
      'freepik trends',
      'magnific trends',
      'microstock keywords',
      'trending categories microstock',
      'top selling microstock',
      'microstock contributor research',
      'stock photo trends',
    ],
    jsonLd: [
      softwareLd({
        name: 'Microstock Analyzer',
        slug: '/tools/analyzer',
        description: 'Trending categories, top downloads and hot search keywords for Adobe Stock, Shutterstock and Magnific (freepik).',
      }),
      breadcrumbLd('/tools/analyzer', 'Microstock Analyzer'),
    ],
  },
  stockBuilder: {
    title: 'Stock Image Builder',
    description:
      'Free in-browser Stock Image Builder. Generate poster art, dark art, neon backgrounds, heart and star patterns, sticky notes, badges, speech bubbles, halftone shapes and more — fifteen procedural image generators, no upload, no signup.',
    keywords: [
      'stock image builder',
      'free image generator',
      'poster generator',
      'neon background generator',
      'heart pattern generator',
      'star pattern generator',
      'sticky note generator',
      'badge generator',
      'speech bubble generator',
      'halftone generator',
      'dark art generator',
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
      'stable diffusion prompt maker',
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
    ],
    jsonLd: [
      softwareLd({ name: 'Halftone Studio', slug: '/tools/halftone-studio', description: 'Professional halftone & stippling generator — amplitude-modulated dot grids, threshold matrices and character patterns with PNG / SVG export.' }),
      breadcrumbLd('/tools/halftone-studio', 'Halftone Studio'),
    ],
  },
};

export function getToolSeo(toolKey) {
  return TOOL_SEO[toolKey] || null;
}
