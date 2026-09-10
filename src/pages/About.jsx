import React from 'react';
import { Sparkles, Globe2, Shield, Rocket } from 'lucide-react';
import PageLayout from '../components/PageLayout';
import SiteMeta from '../components/SiteMeta';

export default function About() {
  return (
    <PageLayout hideToolNav>
      <SiteMeta title="About" description="CSV Tree is an AI-powered metadata workspace for microstock contributors. Learn what we're building and why." />
      <div className="mb-8">
        <div className="inline-flex items-center gap-1.5 text-green-500 text-xs font-bold uppercase tracking-[0.2em] mb-2">
          <Sparkles size={14} /> About CSV Tree
        </div>
        <h1 className="text-3xl font-extrabold mb-3">Metadata for microstock contributors, made fast.</h1>
        <p className="text-gray-500 dark:text-gray-400 leading-relaxed max-w-2xl">
          CSV Tree is an AI-powered metadata workspace built for stock photographers, illustrators and video creators.
          Generate optimized titles, descriptions and keywords for your assets in seconds — across every major
          microstock platform.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-4 mb-10">
        <Stat icon={<Rocket size={16} />} title="Fast" body="Sub-second inference on Groq, Gemini, OpenAI, Mistral and OpenRouter vision models." />
        <Stat icon={<Globe2 size={16} />} title="Cross-platform" body="AdobeStock, Shutterstock, Magnific (freepik), Vecteezy, Depositphotos, 123RF and Dreamstime." />
        <Stat icon={<Shield size={16} />} title="Private" body="Your keys stay in your browser. Generations are stored only when you ask." />
      </div>

      <h2 className="text-xl font-bold mb-2">Our story</h2>
      <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed mb-4">
        CSV Tree started as a personal tool for Minhajul Islam, a microstock contributor who was tired of writing the
        same titles and keywords over and over. After dozens of rebuilds it became the workflow it is today — open to
        every contributor, with bring-your-own-key support and a generous free tier.
      </p>
      <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
        We are independently funded, intentionally small, and laser-focused on shipping quality output you can drop
        straight into a CSV upload. Got a feature you want? Tell us.
      </p>
    </PageLayout>
  );
}

function Stat({ icon, title, body }) {
  return (
    <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-5">
      <div className="w-9 h-9 rounded-lg bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 flex items-center justify-center mb-3">{icon}</div>
      <p className="text-sm font-bold mb-1">{title}</p>
      <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{body}</p>
    </div>
  );
}
