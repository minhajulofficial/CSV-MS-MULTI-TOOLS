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
  upscaler: {
    title: 'Image Upscaler',
    description:
      'Free image upscaler with two engines: instant Fast mode (Pillow LANCZOS, ~50 ms) and Real-ESRGAN AI Enhance for detail recovery. Upscale microstock photos 2× or 4× to PNG or JPEG. No signup, no API key.',
    keywords: [
      'free image upscaler',
      'AI image upscaler',
      'Real-ESRGAN online',
      'enlarge photo without losing quality',
      '2x upscaler',
      '4x upscaler',
      'microstock upscaler',
      'super resolution',
      'PixelBoost upscaler',
    ],
    jsonLd: [
      softwareLd({ name: 'Image Upscaler', slug: '/tools/upscaler', description: 'Free image upscaler with Fast (LANCZOS) and Real-ESRGAN AI Enhance modes at 2× and 4×.' }),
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
    title: 'B&W Silhouette Vectorizer',
    description:
      'Free in-browser image vectorizer. Convert any photo into a clean black & white silhouette SVG — perfect for microstock contributors. No signup, no API key, no upload — your image never leaves your device.',
    keywords: [
      'free image vectorizer',
      'B&W silhouette vectorizer',
      'image to SVG',
      'silhouette maker online',
      'raster to vector',
      'black and white silhouette',
      'microstock silhouette',
      'browser based vectorizer',
      'png to svg',
      'jpg to svg',
    ],
    jsonLd: [
      softwareLd({
        name: 'B&W Silhouette Vectorizer',
        slug: '/tools/vectorizer',
        description: 'Free in-browser image-to-SVG vectorizer that produces clean black & white silhouettes.',
      }),
      breadcrumbLd('/tools/vectorizer', 'B&W Silhouette Vectorizer'),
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
  imageGen: {
    title: 'AI Image Generator',
    description:
      'Generate AI images from text prompts — Flux Schnell, Flux Dev, Imagen 4, Recraft (transparent PNG) and Nano Banana (Gemini 2.5 Flash Image). Single or bulk from a TXT file, multiple aspect ratios, JPG / PNG / transparent PNG, regenerate any card, bulk download as ZIP, automatic provider failover.',
    keywords: [
      'AI image generator',
      'text to image',
      'flux schnell',
      'flux dev',
      'imagen 4',
      'recraft transparent png',
      'nano banana',
      'gemini 2.5 flash image',
      'bulk image generation',
      'multi provider image AI',
      'auto failover image generator',
      'microstock image generator',
    ],
    jsonLd: [
      softwareLd({
        name: 'AI Image Generator',
        slug: '/tools/image-gen',
        description: 'Multi-provider AI image generation (Flux, Imagen, Recraft, Nano Banana) with single + bulk modes, transparent PNG support, and automatic failover.',
      }),
      breadcrumbLd('/tools/image-gen', 'AI Image Generator'),
    ],
  },
  videoGen: {
    title: 'AI Video Generator',
    description:
      'Generate AI videos from text prompts or starting images — Hailuo 02, Seedance, Kling v2.1, Veo 3 Fast, Wan i2v. Single or bulk from a TXT file, multiple aspect ratios, durations from 5–10 seconds, up to 1080p, bulk download as ZIP, automatic provider failover.',
    keywords: [
      'AI video generator',
      'text to video',
      'image to video',
      'hailuo 02',
      'seedance',
      'kling v2.1',
      'veo 3 fast',
      'wan video',
      'bulk video generation',
      'multi provider video AI',
      'auto failover video generator',
      'microstock video generator',
    ],
    jsonLd: [
      softwareLd({
        name: 'AI Video Generator',
        slug: '/tools/video-gen',
        description: 'Multi-provider AI video generation (Hailuo, Seedance, Kling, Veo, Wan) with text-to-video and image-to-video modes, single + bulk runs, and automatic failover.',
      }),
      breadcrumbLd('/tools/video-gen', 'AI Video Generator'),
    ],
  },
};

export function getToolSeo(toolKey) {
  return TOOL_SEO[toolKey] || null;
}
