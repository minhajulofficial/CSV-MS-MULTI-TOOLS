import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, ArrowLeft } from 'lucide-react';
import SiteBrand from '../components/SiteBrand';
import SiteMeta from '../components/SiteMeta';

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 bg-gray-50 dark:bg-[#0a1a0f] text-center">
      <SiteMeta title="Page not found" noindex />
      <SiteBrand size="lg" />
      <div className="mt-8 w-14 h-14 rounded-full bg-green-100 dark:bg-green-900/30 text-green-500 flex items-center justify-center">
        <Compass size={20} />
      </div>
      <p className="mt-5 text-[10px] font-bold uppercase tracking-[0.25em] text-gray-400 dark:text-gray-500">404</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-gray-900 dark:text-white">
        We can't find that page
      </h1>
      <p className="mt-2 max-w-md text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
        The page you were looking for has been moved, renamed, or never existed. Head back home and try again.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all"
      >
        <ArrowLeft size={12} /> Back to home
      </Link>
    </div>
  );
}
