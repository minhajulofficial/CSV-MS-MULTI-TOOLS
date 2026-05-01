import React from 'react';

export function AdBannerHorizontal() {
  return (
    <div className="w-full max-w-4xl mx-auto px-4 my-4">
      <div className="w-full h-[90px] rounded-xl border border-slate-700/30 bg-dark-800/50 flex items-center justify-center overflow-hidden">
        <div className="text-center">
          <p className="text-xs text-slate-600 uppercase tracking-widest">Advertisement</p>
          <p className="text-sm text-slate-500 mt-1">Ad Space - 728x90</p>
        </div>
      </div>
    </div>
  );
}

export function AdBannerSidebar() {
  return (
    <div className="w-full px-5 py-4">
      <div className="w-full h-[250px] rounded-xl border border-slate-700/30 bg-dark-800/50 flex items-center justify-center overflow-hidden">
        <div className="text-center">
          <p className="text-xs text-slate-600 uppercase tracking-widest">Advertisement</p>
          <p className="text-sm text-slate-500 mt-1">Ad Space - 250x250</p>
        </div>
      </div>
    </div>
  );
}

export function AdBannerInline() {
  return (
    <div className="w-full my-3">
      <div className="w-full h-[60px] rounded-lg border border-slate-700/30 bg-dark-800/50 flex items-center justify-center overflow-hidden">
        <p className="text-xs text-slate-600 uppercase tracking-widest">Sponsored</p>
      </div>
    </div>
  );
}
