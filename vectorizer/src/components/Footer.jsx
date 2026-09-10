import React from 'react';
import { Sparkles } from 'lucide-react';

const MAIN = 'https://csvtree.pro.bd';

export default function Footer() {
  return (
    <footer className="border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 mt-8">
      <div className="max-w-5xl mx-auto px-4 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <p className="flex items-center gap-2 text-base font-extrabold">
            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center">
              <Sparkles size={13} />
            </span>
            CSV <span className="text-green-600">TREE</span>
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 max-w-sm">
            AI-powered vectorizer for microstock contributors. PNG, JPG, GIF, WebP to SVG, PDF, EPS, DXF.
          </p>
        </div>
        <div className="flex gap-8 text-xs">
          <div className="space-y-2">
            <p className="font-bold uppercase tracking-wider text-[10px] text-gray-400">Platform</p>
            <a href={`${MAIN}/about`} className="block text-gray-500 hover:text-green-600">About Us</a>
            <a href={`${MAIN}/pricing`} className="block text-gray-500 hover:text-green-600">Pricing</a>
            <a href={`${MAIN}/guide`} className="block text-gray-500 hover:text-green-600">Tools Guide</a>
          </div>
          <div className="space-y-2">
            <p className="font-bold uppercase tracking-wider text-[10px] text-gray-400">Resources</p>
            <a href={`${MAIN}/privacy`} className="block text-gray-500 hover:text-green-600">Privacy Protocol</a>
            <a href={`${MAIN}/terms`} className="block text-gray-500 hover:text-green-600">Usage Terms</a>
            <a href={`${MAIN}/contact`} className="block text-gray-500 hover:text-green-600">Support</a>
          </div>
        </div>
      </div>
      <div className="border-t border-gray-100 dark:border-gray-800">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between text-[10px] text-gray-400">
          <span>© {new Date().getFullYear()} CSV TREE. MADE BY MINHAJUL ISLAM</span>
          <span>V1.0.0 - OPERATIONAL</span>
        </div>
      </div>
    </footer>
  );
}
