import React from 'react';

export function AdBannerHorizontal() {
  return (
    <div className="w-full max-w-3xl mx-auto px-4 my-3">
      <div className="w-full h-[80px] rounded-lg border border-dark-600/20 bg-dark-800/30 flex items-center justify-center overflow-hidden">
        <div className="text-center">
          <p className="text-[10px] text-slate-600 uppercase tracking-widest">Advertisement</p>
          <p className="text-xs text-slate-500 mt-0.5">Ad Space - 728x90</p>
        </div>
      </div>
    </div>
  );
}

export function AdBannerSidebar() {
  return (
    <div className="w-full px-5 py-3">
      <div className="w-full h-[200px] rounded-lg border border-dark-600/20 bg-dark-700/30 flex items-center justify-center overflow-hidden">
        <div className="text-center">
          <p className="text-[10px] text-slate-600 uppercase tracking-widest">Advertisement</p>
          <p className="text-xs text-slate-500 mt-0.5">Ad Space</p>
        </div>
      </div>
    </div>
  );
}

export function AdBannerInline() {
  return (
    <div className="w-full my-2">
      <div className="w-full h-[50px] rounded-lg border border-dark-600/20 bg-dark-800/30 flex items-center justify-center overflow-hidden">
        <p className="text-[10px] text-slate-600 uppercase tracking-widest">Sponsored</p>
      </div>
    </div>
  );
}
