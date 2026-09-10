import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Wand2, Play, RotateCcw, Loader2, Copy, Check,
  FileDown, Sparkles, BookOpen, ChevronDown,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useToolGate } from '../hooks/useToolGate';
import { subscribeActiveMasterPrompts } from '../services/masterPromptService';
import { runVisionAi } from '../services/aiApi';
import {
  parseJsonStrict, buildPromptCsv, buildPromptTxt, downloadText,
  PLACEHOLDER_PNG_B64,
} from '../services/promptGeneratorService';

const REASON_TEXT = {
  'sign-in-required': 'Sign in to use the auto engine.',
  'out-of-credits': 'Not enough credits.',
  'premium-required': 'Requires a premium plan.',
  disabled: 'This tool is currently disabled.',
  blocked: 'Your account is blocked.',
};

function gateError(toast, gate, pre) {
  toast.error(pre.reason === 'out-of-credits'
    ? `Not enough credits — each step costs ${gate.cost} credit${gate.cost > 1 ? 's' : ''}.`
    : (REASON_TEXT[pre.reason] || 'Cannot run this tool right now.'));
}

// --- Fallback parsers (when AI ignores the JSON format) ---------------------

function stripCodeBlocks(text) {
  return String(text || '').replace(/```[\s\S]*?```/g, '').trim();
}

function cleanText(s) {
  return String(s || '').replace(/\*\*/g, '').replace(/^\s*#{1,4}\s*/gm, '').trim();
}

// Numbered / bulleted list items → button options (e.g. "01. **Cute Ghost**").
function stripNum(s) {
  return String(s || '').replace(/^\d{1,3}[.)\-:\s]+/, '').trim();
}
function extractListOptions(text) {
  const out = [];
  const lines = String(text || '').split('\n');
  for (const line of lines) {
    const m = line.match(/^\s*(?:\d{1,3}[.)\-:]|[-*•])\s*\*{0,2}\s*(.+?)\s*\*{0,2}\s*$/);
    if (m) {
      const label = stripNum(cleanText(m[1]).replace(/\s*-\s*.*$/, '').trim());
      if (label && label.length <= 60 && !/^(reply|type|note|example)/i.test(label)) out.push(label);
    }
    if (out.length >= 50) break;
  }
  return [...new Set(out)];
}

// Truncated JSON salvage: pull complete {"prompt":"..."} objects out of a
// cut-off response so partial batches still become cards instead of a loop.
function extractPartialJsonPrompts(text) {
  const out = [];
  const re = /{[^{}]*"prompt"\s*:\s*"((?:[^"\\]|\\.)*)"[^{}]*}/g;
  let m;
  while ((m = re.exec(String(text || ''))) !== null) {
    try {
      const prompt = cleanText(JSON.parse(`"${m[1]}"`));
      const neg = m[0].match(/"negativePrompt"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      const negativePrompt = neg ? cleanText(JSON.parse(`"${neg[1]}"`)) : '';
      if (prompt.length > 20) out.push({ prompt, negativePrompt, pro: true });
    } catch { /* skip malformed chunk */ }
    if (out.length >= 30) break;
  }
  return out;
}
function extractMarkdownPrompts(text) {
  const src = String(text || '');
  const parts = src.split(/(?=^#{0,3}\s*\**\s*Prompt\s*\d+)/gim).filter((p) => p.trim());
  if (parts.length < 1) return [];
  const prompts = [];
  for (const part of parts) {
    if (!/^\s*#{0,3}\s*\**\s*Prompt\s*\d+/im.test(part)) continue;
    const negIdx = part.search(/Negative\s*Prompt/i);
    let prompt = part;
    let negativePrompt = '';
    if (negIdx > 0) {
      prompt = part.slice(0, negIdx);
      negativePrompt = part.slice(negIdx).replace(/^.*?:\s*/, '');
    }
    prompt = cleanText(prompt.replace(/^\s*#{0,3}\s*\**\s*Prompt\s*\d+\**\s*:?\s*/im, ''));
    negativePrompt = cleanText(negativePrompt);
    if (prompt.length > 20) prompts.push({ prompt, negativePrompt, pro: true });
    if (prompts.length >= 30) break;
  }
  return prompts;
}

export default function ToolAutoEngine() {
  const { currentUser } = useAuth();
  const toast = useToast();
  const gate = useToolGate('promptGenerator');

  const [masterPrompts, setMasterPrompts] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [started, setStarted] = useState(false);
  const [messages, setMessages] = useState([]);
  const [thinking, setThinking] = useState(false);
  const [done, setDone] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const bottomRef = useRef(null);

  const selected = useMemo(
    () => masterPrompts.find((mp) => mp.id === selectedId),
    [masterPrompts, selectedId]
  );

  const allPrompts = useMemo(() => {
    const out = [];
    messages.forEach((m) => {
      if (Array.isArray(m.prompts)) m.prompts.forEach((p) => out.push(p));
    });
    return out;
  }, [messages]);

  useEffect(() => {
    const unsub = subscribeActiveMasterPrompts((list) => {
      setMasterPrompts(list);
      setSelectedId((prev) => (prev || (list.length ? list[0].id : '')));
    });
    return unsub;
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, thinking]);

  async function askAi(history, deliveredCount) {
    const systemPrompt = selected.systemPrompt;
    // Weak models lose track with huge histories — send only recent, capped context.
    const recent = history.slice(-6).map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${String(m.content || '').slice(0, 1000)}`).join('\n');
    const latestUser = [...history].reverse().find((m) => m.role === 'user');
    const instruction = `${systemPrompt}

CONVERSATION SO FAR (recent only):
${recent || '(just started — begin with your opening step)'}
PROMPTS DELIVERED SO FAR: ${deliveredCount}

RESPONSE FORMAT — return STRICT JSON only, no markdown fences, no other text:
{"think":"one line: which master-prompt step comes next for this reply and why","message":"short text for the user (never put full prompts here)","options":["button 1","button 2"],"prompts":[{"prompt":"full prompt text","negativePrompt":"things to avoid"}],"done":false}
RULES (these override any conflicting OUTPUT FORMAT in the master prompt above — follow the master prompt for CONTENT, but packaging must be this JSON):
- ${latestUser ? `The user's LATEST reply is: "${latestUser.content}". Move to the NEXT step of the master prompt for this reply. NEVER repeat an earlier step or the same question twice.` : `This is the start. Respond with your opening step.`}
- "options": the user's valid next replies as short button labels, NO numbering (max 12). When you list topics, put EVERY topic name as an option.
- "prompts": ONLY when the master prompt says to generate prompts. MAX 5 prompts per response — never more.
- Each prompt must follow the master prompt's length, format and quality rules EXACTLY. Never shorten or summarize.
- If the master prompt asks for N prompts total and ${deliveredCount} are done: deliver the next batch now. If more will remain after this batch, add an option like "Generate 5 More".
- "done": true ONLY when every requested prompt has been delivered.`;
    const { text } = await runVisionAi(instruction, PLACEHOLDER_PNG_B64, 'image/png', {});
    try {
      const parsed = parseJsonStrict(text);
      const prompts = Array.isArray(parsed.prompts)
        ? parsed.prompts.map((p) => ({
            prompt: cleanText(p.prompt),
            negativePrompt: cleanText(p.negativePrompt),
            pro: true,
          })).filter((p) => p.prompt.length > 20)
        : [];
      const options = Array.isArray(parsed.options) ? parsed.options.map((o) => stripNum(cleanText(o))).filter(Boolean).slice(0, 50) : [];
      return {
        content: cleanText(parsed.message) || 'Continue with the next step.',
        options,
        prompts,
        done: parsed.done === true,
        raw: String(text || '').slice(0, 2000),
      };
    } catch {
      // AI ignored JSON — salvage what we can instead of looping.
      let prompts = extractMarkdownPrompts(text);
      if (!prompts.length) prompts = extractPartialJsonPrompts(text);
      const stripped = stripCodeBlocks(text);
      const options = extractListOptions(stripped).slice(0, 50);
      const cleaned = cleanText(stripped).slice(0, 1500);
      if (!prompts.length && !cleaned && !options.length) {
        throw new Error('AI returned an empty response. Tap the option again to retry this step.');
      }
      return {
        content: prompts.length ? `Generated ${prompts.length} prompt(s).` : cleaned,
        options: options.length ? options : (prompts.length ? ['Generate More'] : ['Continue']),
        prompts,
        done: false,
        raw: String(text || '').slice(0, 2000),
      };
    }
  }

  async function handleStart() {
    if (!selected) { toast.error('Select a master prompt first.'); return; }
    if (!currentUser?.uid) { toast.error('Sign in to start.'); return; }
    const pre = gate.preflight();
    if (!pre.allowed) { gateError(toast, gate, pre); return; }
    setStarted(true);
    setMessages([]);
    setDone(false);
    setThinking(true);
    try {
      await gate.charge({ mode: 'auto', model: 'ai', platform: 'stock', ratio: 'auto' });
      const reply = await askAi([], 0);
      setMessages([{ role: 'assistant', ...reply }]);
      if (reply.done) setDone(true);
      if (reply.prompts.length) toast.success(`${reply.prompts.length} prompt(s) generated!`);
    } catch (err) {
      toast.error(err.message || 'Failed to start.');
      setStarted(false);
    } finally {
      setThinking(false);
    }
  }

  async function handlePick(option) {
    if (thinking || done) return;
    const pre = gate.preflight();
    if (!pre.allowed) { gateError(toast, gate, pre); return; }
    const history = [...messages, { role: 'user', content: option }];
    setMessages(history);
    setThinking(true);
    try {
      await gate.charge({ mode: 'auto', model: 'ai', platform: 'stock', ratio: 'auto' });
      const delivered = history.reduce((n, m) => n + (Array.isArray(m.prompts) ? m.prompts.length : 0), 0);
      const reply = await askAi(history, delivered);
      // Stall guard: repeated empty reply = break the loop, don't burn credits.
      const repeated = history.some((m) => m.role === 'assistant' && m.content === reply.content);
      if (!reply.prompts.length && repeated) {
        throw new Error('AI is repeating itself. Press Restart and try again.');
      }
      setMessages([...history, { role: 'assistant', ...reply }]);
      if (reply.done) setDone(true);
      if (reply.prompts.length) toast.success(`${reply.prompts.length} prompt(s) generated!`);
    } catch (err) {
      toast.error(err.message || 'Failed to get response.');
    } finally {
      setThinking(false);
    }
  }

  function handleReset() {
    setStarted(false);
    setMessages([]);
    setDone(false);
  }

  function handleCopy(text, id) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
    toast.success('Copied!');
  }

  function handleExportTxt() {
    if (!allPrompts.length) { toast.warn('No prompts yet.'); return; }
    downloadText(buildPromptTxt(allPrompts), 'auto-engine-prompts.txt');
    toast.success('Downloaded TXT!');
  }

  function handleExportCsv() {
    if (!allPrompts.length) { toast.warn('No prompts yet.'); return; }
    downloadText(buildPromptCsv(allPrompts), 'auto-engine-prompts.csv');
    toast.success('Downloaded CSV!');
  }

  function handleCopyAll() {
    if (!allPrompts.length) { toast.warn('No prompts yet.'); return; }
    navigator.clipboard.writeText(allPrompts.map((p) => p.prompt).join('\n\n'));
    toast.success('All prompts copied!');
  }

  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  const lastIsLatest = lastAssistant && messages.length > 0 && messages[messages.length - 1] === lastAssistant;
  const effectiveOptions = lastAssistant && (!Array.isArray(lastAssistant.options) || !lastAssistant.options.length)
    ? ['Continue']
    : (lastAssistant?.options || []);
  const showOptions = started && !thinking && !done && lastIsLatest && effectiveOptions.length > 0;

  return (
    <>
      <SiteMeta title="Auto Engine - AI Prompt Generator" url="/tools/prompt-generator/auto" />
      <main className="min-h-screen bg-gray-50 dark:bg-gray-950 flex flex-col">
        <Topbar />
        <ToolNav />
        <div className="flex-1 w-full max-w-3xl mx-auto px-4 py-6">
          <Link to="/tools" className="inline-flex items-center gap-1 text-[11px] font-bold text-gray-400 hover:text-green-600 mb-4">
            <ArrowLeft size={13} /> Back
          </Link>

          <header className="flex items-start gap-4 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <Wand2 size={22} />
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">AI Microstock Prompt Generator</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Guided mode — pick a master prompt, press Start, answer the AI step by step with buttons.
              </p>
            </div>
          </header>

          <div className="flex items-center gap-2 mb-5">
            <Link to="/tools/prompt-generator" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[11px] font-bold border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-green-400 hover:text-green-600 transition-colors">
              <Wand2 size={12} /> Manual Engine
            </Link>
            <Link to="/tools/prompt-generator/auto" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[11px] font-bold bg-green-500 text-white shadow-sm">
              <Sparkles size={12} /> Auto Engine
            </Link>
          </div>

          {/* Master prompt picker + Start */}
          <section className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-4 mb-5">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 mb-2">Master Prompt</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <button
                  type="button"
                  onClick={() => setPickerOpen((v) => !v)}
                  disabled={thinking || (started && !done) || !masterPrompts.length}
                  className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500/50 disabled:opacity-50 text-left"
                >
                  <Sparkles size={12} className="text-green-500 shrink-0" />
                  <span className="flex-1 truncate">{selected ? selected.title : 'No master prompts yet'}</span>
                  <ChevronDown size={13} className={`shrink-0 text-gray-400 transition-transform ${pickerOpen ? 'rotate-180' : ''}`} />
                </button>
                {pickerOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setPickerOpen(false)} />
                    <div className="absolute z-20 mt-1 w-full max-h-64 overflow-y-auto rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-xl py-1">
                      {masterPrompts.map((mp) => (
                        <button
                          key={mp.id}
                          type="button"
                          onClick={() => { setSelectedId(mp.id); handleReset(); setPickerOpen(false); }}
                          className={`w-full text-left px-3 py-2.5 transition-colors ${
                            mp.id === selectedId
                              ? 'bg-green-50 dark:bg-green-900/20'
                              : 'hover:bg-gray-50 dark:hover:bg-gray-800/60'
                          }`}
                        >
                          <span className={`block text-[12px] font-bold ${mp.id === selectedId ? 'text-green-700 dark:text-green-300' : 'text-gray-800 dark:text-gray-100'}`}>
                            {mp.title}
                          </span>
                          {mp.description && (
                            <span className="block text-[10px] text-gray-500 dark:text-gray-400 truncate mt-0.5">{mp.description}</span>
                          )}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
              {!started ? (
                <button
                  type="button"
                  onClick={handleStart}
                  disabled={!selected || thinking}
                  className="inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-lg bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white text-xs font-bold transition-colors"
                >
                  {thinking ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Start
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={thinking}
                  className="inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:border-green-400 transition-colors disabled:opacity-50"
                >
                  <RotateCcw size={13} /> Restart
                </button>
              )}
            </div>
            {selected?.description && (
              <p className="text-[11px] text-gray-500 mt-2 leading-relaxed">{selected.description}</p>
            )}
          </section>

          {/* Conversation */}
          {started && (
            <section className="space-y-3 mb-5">
              {messages.map((m, i) => m.role === 'user' ? (
                <div key={i} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-md px-4 py-2.5 bg-green-600 text-white text-[12px] font-semibold">
                    {m.content}
                  </div>
                </div>
              ) : (
                <React.Fragment key={i}>
                  <div className="rounded-2xl rounded-bl-md px-4 py-3 bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700">
                    <div className="text-[12px] leading-relaxed text-gray-700 dark:text-gray-200 whitespace-pre-wrap">{m.content}</div>
                    {m.raw && (
                      <details className="mt-2">
                        <summary className="text-[9px] text-gray-400 cursor-pointer hover:text-gray-600">Debug: raw AI response</summary>
                        <pre className="text-[9px] text-gray-500 whitespace-pre-wrap max-h-40 overflow-y-auto mt-1 p-2 rounded bg-gray-50 dark:bg-gray-900/50">{m.raw}</pre>
                      </details>
                    )}
                  </div>
                  {Array.isArray(m.prompts) && m.prompts.length > 0 && (
                    <div className="grid gap-3 md:grid-cols-2">
                      {m.prompts.map((p, pi) => (
                        <div key={pi} className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-3">
                          <div className="flex items-center justify-between mb-1.5 gap-2">
                            <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400">
                              Prompt {pi + 1}
                            </span>
                            <button type="button" onClick={() => handleCopy(p.prompt, `auto-${i}-${pi}`)} className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 hover:underline shrink-0">
                              {copiedId === `auto-${i}-${pi}` ? <Check size={11} /> : <Copy size={11} />} Copy
                            </button>
                          </div>
                          <p className="text-[11px] leading-relaxed text-gray-700 dark:text-gray-300">{p.prompt}</p>
                          {p.negativePrompt && (
                            <p className="text-[10px] leading-relaxed text-gray-400 mt-1.5">Negative: {p.negativePrompt}</p>
                          )}
                          <div className="mt-2">
                            <span className="px-1.5 py-0.5 rounded bg-violet-50 dark:bg-violet-900/20 text-violet-600 dark:text-violet-300 border border-violet-200 dark:border-violet-800 text-[9px] font-bold">AI polished</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </React.Fragment>
              ))}
              {thinking && (
                <div className="rounded-2xl rounded-bl-md px-4 py-3 bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin text-green-500" />
                  <span className="text-[11px] font-bold text-gray-500">AI thinking...</span>
                </div>
              )}
              <div ref={bottomRef} />
            </section>
          )}

          {/* Option buttons */}
          {showOptions && (
            <section className="mb-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 mb-2">Choose one</p>
              <div className="flex flex-wrap gap-2 max-h-64 overflow-y-auto p-1">
                {effectiveOptions.map((opt, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => handlePick(opt)}
                    className="px-3.5 py-2 rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 text-[11px] font-bold text-gray-700 dark:text-gray-200 hover:border-green-500 hover:text-green-700 dark:hover:text-green-300 hover:bg-green-50 dark:hover:bg-green-900/20 transition-colors"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Export */}
          {allPrompts.length > 0 && (
            <section className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-4 mb-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 mb-2">
                {done ? `Done — ${allPrompts.length} prompt(s)` : `${allPrompts.length} prompt(s) so far`}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={handleCopyAll} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[11px] font-bold text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20 border border-green-200 dark:border-green-800 transition-colors">
                  <Copy size={11} /> Copy All
                </button>
                <button type="button" onClick={handleExportTxt} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[11px] font-bold text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 border border-blue-200 dark:border-blue-800 transition-colors">
                  <FileDown size={11} /> TXT
                </button>
                <button type="button" onClick={handleExportCsv} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[11px] font-bold text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-900/20 border border-purple-200 dark:border-purple-800 transition-colors">
                  <FileDown size={11} /> CSV
                </button>
              </div>
            </section>
          )}

          {!started && (
            <section className="rounded-xl border border-dashed border-gray-300 dark:border-gray-700 p-8 text-center">
              <BookOpen size={24} className="mx-auto mb-2 text-gray-300 dark:text-gray-600" />
              <p className="text-[11px] text-gray-400 leading-relaxed max-w-md mx-auto">
                Upor theke ekta master prompt select kore <b>Start</b> chap daw.
                AI step by step question korbe — button e click kore answer daw.
                Seshe final prompt pabe + export korte parbe.
              </p>
            </section>
          )}
        </div>
        <Footer />
      </main>
    </>
  );
}
