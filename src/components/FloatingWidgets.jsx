import React, { useState, useEffect } from 'react';
import { MessageCircle, ArrowUp } from 'lucide-react';
import ChatWidget from './ChatWidget';

export default function FloatingWidgets({ chatbotConfig }) {
  const [showTop, setShowTop] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);

  useEffect(() => {
    function onScroll() { setShowTop(window.scrollY > 300); }
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const chatEnabled = chatbotConfig?.enabled && chatbotConfig?.apiKey;

  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <>
      {/* Tap-to-Top */}
      {showTop && (
        <button onClick={scrollToTop}
          className="fixed bottom-4 right-4 sm:right-6 z-50 w-10 h-10 rounded-full bg-gray-700 hover:bg-gray-800 text-white shadow-lg flex items-center justify-center transition-all duration-200 hover:scale-110"
          aria-label="Scroll to top">
          <ArrowUp size={18} />
        </button>
      )}

      {/* Chatbot FAB */}
      {chatEnabled && !chatOpen && (
        <button onClick={() => setChatOpen(true)}
          className="fixed bottom-16 right-4 sm:right-6 z-50 w-12 h-12 rounded-full bg-gradient-to-br from-green-500 to-emerald-600 text-white shadow-xl flex items-center justify-center transition-all duration-200 hover:scale-110 hover:shadow-2xl"
          aria-label="Open chat">
          <MessageCircle size={22} />
        </button>
      )}

      {/* Chat Widget */}
      {chatEnabled && chatOpen && (
        <ChatWidget config={chatbotConfig} onClose={() => setChatOpen(false)} />
      )}
    </>
  );
}
