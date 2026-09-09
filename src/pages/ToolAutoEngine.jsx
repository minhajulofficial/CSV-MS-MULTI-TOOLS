import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Wand2, Send, Plus, Trash2, MessageSquare, Loader2, Copy, Check,
  FileDown, X, Sparkles,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useToolGate } from '../hooks/useToolGate';
import { subscribeActiveMasterPrompts } from '../services/masterPromptService';
import {
  createChatSession, subscribeChatSessions, subscribeChatMessages,
  addChatMessage, deleteChatSession,
} from '../services/chatService';
import { runVisionAi } from '../services/aiApi';
import { buildPromptCsv, buildPromptTxt, downloadText } from '../services/promptGeneratorService';

const REASON_TEXT = {
  'sign-in-required': 'Sign in to use the auto engine.',
  'out-of-credits': 'Not enough credits.',
  'premium-required': 'Requires a premium plan.',
  disabled: 'This tool is currently disabled.',
  blocked: 'Your account is blocked.',
};

export default function ToolAutoEngine() {
  const { currentUser } = useAuth();
  const toast = useToast();
  const gate = useToolGate('promptGenerator');

  const [masterPrompts, setMasterPrompts] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [showSessions, setShowSessions] = useState(true);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId),
    [sessions, activeSessionId]
  );

  const activeMasterPrompt = useMemo(
    () => masterPrompts.find((mp) => mp.id === activeSession?.masterPromptId),
    [masterPrompts, activeSession]
  );

  const allPrompts = useMemo(() => {
    const prompts = [];
    messages.forEach((m) => {
      if (m.prompts && Array.isArray(m.prompts)) {
        m.prompts.forEach((p) => prompts.push(p));
      }
    });
    return prompts;
  }, [messages]);

  useEffect(() => {
    const unsub = subscribeActiveMasterPrompts(setMasterPrompts);
    return unsub;
  }, []);

  useEffect(() => {
    if (!currentUser?.uid) return;
    const unsub = subscribeChatSessions(currentUser.uid, setSessions);
    return unsub;
  }, [currentUser?.uid]);

  useEffect(() => {
    if (!currentUser?.uid || !activeSessionId) { setMessages([]); return; }
    const unsub = subscribeChatMessages(currentUser.uid, activeSessionId, setMessages);
    return unsub;
  }, [currentUser?.uid, activeSessionId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [activeSessionId, messages]);

  async function handleNewSession(masterPrompt) {
    if (!currentUser?.uid) { toast.error('Sign in to start a session.'); return; }
    const pre = gate.preflight();
    if (!pre.allowed) {
      toast.error(pre.reason === 'out-of-credits'
        ? `Not enough credits — each run costs ${gate.cost} credit${gate.cost > 1 ? 's' : ''}.`
        : (REASON_TEXT[pre.reason] || 'Cannot run this tool right now.'));
      return;
    }
    try {
      const sessionId = await createChatSession(currentUser.uid, masterPrompt.id, masterPrompt.title);
      setActiveSessionId(sessionId);
      const openingMessage = {
        role: 'assistant',
        content: `Welcome to **${masterPrompt.title}**!\n\n${masterPrompt.description}\n\nI'll guide you through the process. Let's start!\n\nType your first message to begin.`,
      };
      await addChatMessage(currentUser.uid, sessionId, openingMessage);
    } catch (err) {
      toast.error(err.message || 'Failed to create session.');
    }
  }

  async function handleSend() {
    if (!currentUser?.uid || !activeSessionId || !input.trim() || sending) return;
    const pre = gate.preflight();
    if (!pre.allowed) {
      toast.error(pre.reason === 'out-of-credits'
        ? `Not enough credits — each run costs ${gate.cost} credit${gate.cost > 1 ? 's' : ''}.`
        : (REASON_TEXT[pre.reason] || 'Cannot run this tool right now.'));
      return;
    }

    const userMessage = input.trim();
    setInput('');
    setSending(true);

    try {
      await addChatMessage(currentUser.uid, activeSessionId, { role: 'user', content: userMessage });
      await gate.charge({ mode: 'pro', model: 'ai', platform: 'stock', ratio: 'auto' });

      const history = [...messages, { role: 'user', content: userMessage }];
      const systemPrompt = activeMasterPrompt?.systemPrompt || 'You are a helpful AI assistant.';
      const contextMessages = history.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const fullInstruction = `${systemPrompt}\n\nConversation history:\n${contextMessages.map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`).join('\n')}\n\nRespond as the assistant following the master prompt rules. If the user has selected a topic or provided input that should trigger prompt generation, generate the prompts and include them in your response as a JSON block like:\n{"prompts":[{"prompt":"full prompt text","negativePrompt":"things to avoid"}]}`;

      const { text } = await runVisionAi(fullInstruction, null, 'image/png', {});

      let prompts = null;
      const jsonMatch = text.match(/\{[\s\S]*"prompts"[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]);
          if (Array.isArray(parsed.prompts)) {
            prompts = parsed.prompts.map((p) => ({
              prompt: String(p.prompt || ''),
              negativePrompt: String(p.negativePrompt || ''),
              pro: true,
            }));
          }
        } catch {}
      }

      const assistantMessage = {
        role: 'assistant',
        content: text.replace(/\{[\s\S]*"prompts"[\s\S]*\}/, '').trim() || text,
      };
      if (prompts) assistantMessage.prompts = prompts;

      await addChatMessage(currentUser.uid, activeSessionId, assistantMessage);
      if (prompts) toast.success(`${prompts.length} prompt(s) generated!`);
    } catch (err) {
      toast.error(err.message || 'Failed to get response.');
    } finally {
      setSending(false);
    }
  }

  async function handleDeleteSession(sessionId) {
    if (!currentUser?.uid) return;
    try {
      await deleteChatSession(currentUser.uid, sessionId);
      if (activeSessionId === sessionId) setActiveSessionId(null);
      toast.success('Session deleted.');
    } catch (err) {
      toast.error(err.message || 'Failed to delete session.');
    }
  }

  function handleCopy(text, id) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
    toast.success('Copied!');
  }

  function handleExportTxt() {
    if (!allPrompts.length) { toast.warn('No prompts to export.'); return; }
    downloadText(buildPromptTxt(allPrompts), 'auto-engine-prompts.txt');
    toast.success('Downloaded TXT!');
  }

  function handleExportCsv() {
    if (!allPrompts.length) { toast.warn('No prompts to export.'); return; }
    downloadText(buildPromptCsv(allPrompts), 'auto-engine-prompts.csv');
    toast.success('Downloaded CSV!');
  }

  function handleCopyAll() {
    if (!allPrompts.length) { toast.warn('No prompts to copy.'); return; }
    const text = allPrompts.map((p) => p.prompt).join('\n\n');
    navigator.clipboard.writeText(text);
    toast.success('All prompts copied!');
  }

  const autoEngine = (
    <main className="min-h-screen bg-gray-50 dark:bg-gray-950 flex flex-col">
      <Topbar />
      <ToolNav />
      <section className="flex-1 flex overflow-hidden">
        {/* Sidebar - Sessions & Master Prompts */}
        <aside className={`${showSessions ? 'w-64' : 'w-12'} flex-shrink-0 bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 flex flex-col transition-all`}>
          <button type="button" onClick={() => setShowSessions(!showSessions)} className="p-2 border-b border-gray-200 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 flex items-center gap-2">
            {showSessions ? <X size={14} /> : <Plus size={14} />}
            {showSessions && <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Sessions</span>}
          </button>
          {showSessions && (
            <div className="flex-1 overflow-y-auto">
              <div className="p-2 border-b border-gray-100 dark:border-gray-800">
                <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400">Master Prompts</span>
                <div className="mt-1 space-y-1">
                  {masterPrompts.map((mp) => (
                    <button key={mp.id} type="button" onClick={() => handleNewSession(mp)} className="w-full text-left px-2 py-1.5 rounded-lg text-[10px] font-semibold text-gray-700 dark:text-gray-300 hover:bg-green-50 dark:hover:bg-green-900/20 hover:text-green-700 dark:hover:text-green-300 flex items-center gap-1.5 transition-colors">
                      <Sparkles size={10} className="text-green-500 shrink-0" />
                      <span className="truncate">{mp.title}</span>
                    </button>
                  ))}
                  {!masterPrompts.length && (
                    <p className="text-[9px] text-gray-400 italic">No active master prompts.</p>
                  )}
                </div>
              </div>
              <div className="p-2">
                <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400">Your Sessions</span>
                <div className="mt-1 space-y-1">
                  {sessions.map((s) => (
                    <div key={s.id} className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 cursor-pointer transition-colors ${activeSessionId === s.id ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300' : 'hover:bg-gray-50 dark:hover:bg-gray-800/50 text-gray-600 dark:text-gray-400'}`} onClick={() => setActiveSessionId(s.id)}>
                      <MessageSquare size={10} className="shrink-0" />
                      <span className="text-[10px] font-semibold truncate flex-1">{s.title || 'Untitled'}</span>
                      <button type="button" onClick={(e) => { e.stopPropagation(); handleDeleteSession(s.id); }} className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500 transition-opacity">
                        <Trash2 size={10} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </aside>

        {/* Main Chat Area */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 px-4 py-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Link to="/tools/prompt-generator" className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors">
                  <ArrowLeft size={16} />
                </Link>
                <div>
                  <h1 className="text-sm font-bold flex items-center gap-1.5"><Wand2 size={14} className="text-green-500" /> Prompt Generator</h1>
                  {activeMasterPrompt && <p className="text-[9px] text-gray-500 mt-0.5">{activeMasterPrompt.title}</p>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {allPrompts.length > 0 && (
                  <>
                    <button type="button" onClick={handleCopyAll} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20 border border-green-200 dark:border-green-800 transition-colors">
                      <Copy size={10} /> Copy All ({allPrompts.length})
                    </button>
                    <button type="button" onClick={handleExportTxt} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 border border-blue-200 dark:border-blue-800 transition-colors">
                      <FileDown size={10} /> TXT
                    </button>
                    <button type="button" onClick={handleExportCsv} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-900/20 border border-purple-200 dark:border-purple-800 transition-colors">
                      <FileDown size={10} /> CSV
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 mt-3">
              <Link to="/tools/prompt-generator" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[11px] font-bold border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-green-400 hover:text-green-600 transition-colors">
                <Wand2 size={12} /> Manual Engine
              </Link>
              <Link to="/tools/prompt-generator/auto" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[11px] font-bold bg-green-500 text-white shadow-sm">
                <Sparkles size={12} /> Auto Engine
              </Link>
            </div>
          </header>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {!activeSessionId ? (
              <div className="flex flex-col items-center justify-center h-full gap-4">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-green-500 to-emerald-600 flex items-center justify-center shadow-lg">
                  <Wand2 size={28} className="text-white" />
                </div>
                <div className="text-center">
                  <h2 className="text-lg font-bold text-gray-900 dark:text-white">Auto Engine</h2>
                  <p className="text-[11px] text-gray-500 mt-1 max-w-sm">
                    Select a master prompt from the sidebar to start an interactive session.
                    The AI will guide you through the process step by step.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg w-full">
                  {masterPrompts.slice(0, 4).map((mp) => (
                    <button key={mp.id} type="button" onClick={() => handleNewSession(mp)} className="text-left p-3 rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 hover:border-green-300 dark:hover:border-green-700 transition-colors">
                      <div className="flex items-center gap-2 mb-1">
                        <Sparkles size={12} className="text-green-500" />
                        <span className="text-[11px] font-bold text-gray-900 dark:text-white">{mp.title}</span>
                      </div>
                      <p className="text-[9px] text-gray-500 line-clamp-2">{mp.description}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((m) => (
                  <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[80%] rounded-2xl px-4 py-3 ${m.role === 'user'
                      ? 'bg-green-600 text-white rounded-br-md'
                      : 'bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200 rounded-bl-md'
                    }`}>
                      <div className="text-[11px] leading-relaxed whitespace-pre-wrap">{m.content}</div>
                      {m.prompts && m.prompts.length > 0 && (
                        <div className="mt-3 space-y-2">
                          <span className="text-[9px] font-bold uppercase tracking-wider opacity-60">{m.prompts.length} Prompt(s) Generated</span>
                          {m.prompts.map((p, pi) => (
                            <div key={pi} className="p-2 rounded-lg bg-black/10 dark:bg-white/10">
                              <p className="text-[10px] leading-relaxed opacity-90">{p.prompt}</p>
                              {p.negativePrompt && <p className="text-[9px] mt-1 opacity-60">Negative: {p.negativePrompt}</p>}
                              <button type="button" onClick={() => handleCopy(p.prompt, `msg-${m.id}-${pi}`)} className="mt-1 inline-flex items-center gap-1 text-[9px] font-bold opacity-70 hover:opacity-100">
                                {copiedId === `msg-${m.id}-${pi}` ? <Check size={8} /> : <Copy size={8} />} Copy
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </>
            )}
          </div>

          {activeSessionId && (
            <div className="border-t border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3">
              <form onSubmit={(e) => { e.preventDefault(); handleSend(); }} className="flex items-center gap-2">
                <input ref={inputRef} type="text" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type your message..." disabled={sending} className="flex-1 px-4 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 text-[11px] focus:outline-none focus:ring-2 focus:ring-green-500/50 disabled:opacity-50" />
                <button type="submit" disabled={sending || !input.trim()} className="px-4 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed text-white transition-colors flex items-center gap-1.5">
                  {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  <span className="text-[10px] font-bold">Send</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </section>
      <Footer />
    </main>
  );

  return (
    <>
      <SiteMeta title="Auto Engine - AI Prompt Generator" url="/tools/prompt-generator/auto" />
      {autoEngine}
    </>
  );
}
