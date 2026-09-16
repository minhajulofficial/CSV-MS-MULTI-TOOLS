import React, { useState, useEffect } from 'react';
import { MessageCircle, X, ArrowUp } from 'lucide-react';
import ChatWidget from './ChatWidget';

export default function FloatingWidgets({ chatbotConfig }) {
  const [showTop, setShowTop] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);

  useEffect(() => {
    function onScroll() { setShowTop(window.scrollY > 300); }
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const chatEnabled = chatbotConfig?.enabled && chatbotConfig?.apiKey;

  return (
    <>
      {/* Tap to Top */}
      {showTop && (
        <button onClick={scrollToTop}
          className="fixed bottom-4 right-4 sm:right-6 z-40 w-10 h-10 rounded-full bg-gray-800 dark:bg-gray-700 text-white shadow-lg hover:bg-gray-700 dark:hover:bg-gray-600 transition-all flex items-center justify-center animate-in fade-in slide-in-from-bottom-2 duration-200"
          title="Back to top">
          <ArrowUp size={16} />
        </button>
      )}

      {/* Chatbot FAB */}
      {chatEnabled && !chatOpen && (
        <button onClick={() => setChatOpen(true)}
          className="fixed bottom-16 right-4 sm:right-6 z-50 w-12 h-12 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-lg hover:shadow-xl hover:scale-105 transition-all flex items-center justify-center animate-in fade-in slide-in-from-bottom-2 duration-200"
          title={chatbotConfig?.name || 'Chat with us'}>
          <MessageCircle size={20} />
        </button>
      )}

      {/* Chat panel */}
      {chatEnabled && chatOpen && (
        <ChatWidget config={chatbotConfig} onClose={() => setChatOpen(false)} />
      )}
    </>
  );
}
