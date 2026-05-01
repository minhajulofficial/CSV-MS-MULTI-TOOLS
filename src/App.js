import React, { useState } from 'react';
import Sidebar, { SidebarToggle } from './components/Sidebar';
import Topbar from './components/Topbar';
import PlatformSelector from './components/PlatformSelector';
import UploadCard from './components/UploadCard';

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-dark-900">
      {/* Background gradient overlay */}
      <div className="fixed inset-0 bg-gradient-to-br from-blue-950/20 via-dark-900 to-purple-950/10 pointer-events-none" />

      {/* Sidebar Toggle (mobile) */}
      <SidebarToggle onClick={() => setSidebarOpen(true)} />

      {/* Sidebar */}
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Topbar */}
      <Topbar />

      {/* Main Content */}
      <main className="lg:ml-[280px] pt-[70px] relative z-10">
        <div className="flex flex-col items-center justify-center min-h-[calc(100vh-70px)] py-8">
          {/* Platform Selector */}
          <div className="w-full max-w-4xl mb-8">
            <PlatformSelector />
          </div>

          {/* Upload Card */}
          <UploadCard />
        </div>
      </main>
    </div>
  );
}

export default App;
