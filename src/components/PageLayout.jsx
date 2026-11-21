import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import Topbar from './Topbar';
import ToolNav from './ToolNav';
import Footer from './Footer';
import AdSlot from './AdSlot';

export default function PageLayout({
  children,
  backTo = '/',
  backLabel = 'Back to Dashboard',
  maxWidth = 'max-w-4xl',
  hideToolNav = false,
  hideFooter = false,
}) {
  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      {!hideToolNav && <ToolNav />}
      <Topbar
        withToolNav={!hideToolNav}
        hideSidebarToggle
        onToggleSidebar={() => {}}
      />
      <main className={`flex-1 pt-[56px] ${hideToolNav ? '' : 'lg:pl-[var(--toolnav-w,220px)]'}`}>
        <div className={`${maxWidth} mx-auto px-4 py-8 w-full`}>
          {backTo && (
            <Link to={backTo} className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-sm mb-6 transition-colors">
              <ArrowLeft size={16} /> {backLabel}
            </Link>
          )}
          <AdSlot slotId="site-top" />
          {children}
          <AdSlot slotId="site-bottom" />
        </div>
        {!hideFooter && <Footer />}
      </main>
    </div>
  );
}
