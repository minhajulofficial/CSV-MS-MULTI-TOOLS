import React from 'react';
import { Sparkles, Zap, Layers, Image as ImageIcon } from 'lucide-react';

export default function LandingHero({ onSignIn }) {
  return (
    <div className="rounded-2xl bg-gradient-to-br from-green-500 via-emerald-500 to-teal-500 text-white p-6 md:p-8 mb-6 relative overflow-hidden">
      <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg width=\'60\' height=\'60\' viewBox=\'0 0 60 60\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cg fill=\'none\' fill-rule=\'evenodd\'%3E%3Cg fill=\'%23fff\' fill-opacity=\'0.2\'%3E%3Cpath d=\'M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z\'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")' }} />
      <div className="relative">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.2em] mb-3 bg-white/20 px-2.5 py-1 rounded-full">
          <Sparkles size={12} /> AI Metadata for Microstock
        </div>
        <h1 className="text-2xl md:text-3xl font-extrabold leading-tight mb-2">
          Generate titles, descriptions and keywords in seconds.
        </h1>
        <p className="text-sm text-green-50 max-w-xl mb-4">
          Drop your images. Pick a microstock platform. We optimize the metadata for AdobeStock, Shutterstock,
          Magnific (freepik) and more — exportable straight to CSV.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={onSignIn}
            className="px-4 py-2 rounded-full bg-white text-green-600 hover:bg-green-50 text-xs font-bold uppercase tracking-wider transition-all">
            Get 50 free credits
          </button>
          <span className="text-xs text-green-50">No credit card required</span>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-3 text-xs">
          <div className="flex items-center gap-1.5"><Zap size={13} /> Fast Groq inference</div>
          <div className="flex items-center gap-1.5"><Layers size={13} /> 8 platforms</div>
          <div className="flex items-center gap-1.5"><ImageIcon size={13} /> Image-to-prompt</div>
        </div>
      </div>
    </div>
  );
}
