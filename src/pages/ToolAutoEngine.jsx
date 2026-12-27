import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Wand2, Play, RotateCcw, Loader2, Copy, Check,
  FileDown, Sparkles, BookOpen, ChevronDown,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useToolGate } from '../hooks/useToolGate';
import { subscribeActiveMasterPrompts } from '../services/masterPromptService';
import { runVisionAi } from '../services/aiApi';
import {
  buildPromptCsv, buildPromptTxt, downloadText,
  PLACEHOLDER_PNG_B64, cleanPromptText, onePara,
  GENERIC_MASTER_PROMPT, validateQaReply, formatElapsedMs,
} from '../services/promptGeneratorService';

// Max generation calls in flight at once. The old code ran prompts
// strictly one by one — 35 sequential vision calls is why auto felt
// so slow. 3 matches the manual engine's PARALLEL_PROMPTS.
const PARALLEL_AUTO = 3;

// Q&A spend cap (D3): each question step costs 1 credit and a
// salvaged step can return many prompt cards, so an unbounded
// question loop is an unbounded charge. Master prompts ask 4–6
// questions; 12 steps leaves generous headroom for clarifications
// and retries, then the flow moves to the count phase with the
// choices gathered so far.
const MAX_QA_STEPS = 12;
// One 1-credit question step must not yield a whole library: a step
// whose reply salvages into prompt cards is capped at 10 cards.
const MAX_SALVAGED_PROMPTS_PER_STEP = 10;

const REASON_TEXT = {
  'sign-in-required': 'Sign in to use the auto engine.',
  'out-of-credits': 'Not enough credits.',
  'premium-required': 'Requires a premium plan.',
  'api-onboarding-required': 'Complete the API setup task first — add your keys on the API Hub.',
  disabled: 'This tool is currently disabled.',
  blocked: 'Your account is blocked.',
};

function gateError(toast, gate, pre, navigate) {
  // The onboarding lock must point the user at the task, not just toast.
  if (pre.reason === 'api-onboarding-required') {
    toast.error(REASON_TEXT['api-onboarding-required']);
    if (navigate) navigate('/api');
    return;
  }
  toast.error(pre.reason === 'out-of-credits'
    ? `Not enough credits — each step costs ${gate.cost} credit${gate.cost > 1 ? 's' : ''}.`
    : (REASON_TEXT[pre.reason] || 'Cannot run this tool right now.'));
}

function stripCodeBlocks(text) {
  return String(text || '').replace(/```[\s\S]*?```/g, '').trim();
}

function cleanText(s) {
  return String(s || '').replace(/\*\*/g, '').replace(/^\s*#{1,4}\s*/gm, '').trim();
}

function stripNum(s) {
  return String(s || '').replace(/^\d{1,3}[.)\-:\s]+/, '').trim();
}

// Numbered / bulleted list items → button options (e.g. "01. **Cute Ghost**").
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

// Last "BUTTONS: a | b | c" (or BUTTONS: READY / DONE) line → options + body.
function extractButtonsLine(text) {
  const src = String(text || '');
  const m = src.match(/^BUTTONS:\s*(.*)\s*$/im);
  if (!m) return null;
  const body = src.slice(0, m.index).trim();
  const raw = m[1].trim();
  if (/^(done|ready)$/i.test(raw)) return { body, options: [], done: false, ready: true };
  const options = raw.split('|').map((o) => stripNum(cleanText(o))).filter(Boolean).slice(0, 50);
  return { body, options, done: false, ready: false };
}

// Markdown prompt sections ("### Prompt 01 ... NegativePrompt: ...") → cards.
function extractMarkdownPrompts(text) {
  const src = String(text || '');
  const parts = src.split(/(?=^#{0,3}\s*\**\s*Prompt\s*\d+)/gim).filter((p) => p.trim());
  if (!parts.length) return [];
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
    prompt = cleanPromptText(prompt.replace(/^\s*#{0,3}\s*\**\s*Prompt\s*\d+\**\s*:?\s*/im, ''));
    negativePrompt = onePara(negativePrompt);
    if (prompt.length > 20) prompts.push({ prompt, negativePrompt, pro: true });
    if (prompts.length >= 30) break;
  }
  return prompts;
}

// Single-prompt response (generation phase) → { prompt, negativePrompt }.
function extractSinglePrompt(text) {
  const src = stripCodeBlocks(text);
  if (cleanText(src).length < 50) return null;
  const negIdx = src.search(/Negative\s*Prompt/i);
  if (negIdx > 0) {
    return {
      prompt: cleanPromptText(src.slice(0, negIdx)),
      negativePrompt: onePara(src.slice(negIdx).replace(/^.*?:\s*/, '')),
    };
  }
  return { prompt: cleanPromptText(src), negativePrompt: '' };
}

const AI_OPTS = { maxTokens: 4000, textMode: true };

export default function ToolAutoEngine() {
  const { currentUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const gate = useToolGate('promptGenerator');

  const [masterPrompts, setMasterPrompts] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [masterPromptsError, setMasterPromptsError] = useState(null);
  const [mpRetry, setMpRetry] = useState(0);
  // Custom topic (C7): the auto page previously offered only the
  // Firestore master prompt, so users could not generate on their own
  // topic. The built-in generic master prompt + this field fix that.
  const [topic, setTopic] = useState('');
  // Session elapsed timer (C11): starts at Start, runs through Q&A
  // and generation, ticks every second.
  const [elapsedMs, setElapsedMs] = useState(0);
  const sessionStartRef = useRef(null);
  const [started, setStarted] = useState(false);
  const [phase, setPhase] = useState('qa'); // qa | count
  const [messages, setMessages] = useState([]);
  const [thinking, setThinking] = useState(false);
  const [done, setDone] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [summary, setSummary] = useState('');
  const [countNum, setCountNum] = useState(5);
  const [genItems, setGenItems] = useState([]);
  const [generating, setGenerating] = useState(false);
  const failedHistoryRef = useRef(null);
  const bottomRef = useRef(null);
  // Stop / unmount guards (D2): runVisionAi takes no AbortSignal, so
  // in-flight AI calls cannot be cancelled — but the loop must stop
  // starting new work, and nothing may be charged after Stop or after
  // the user navigates away (the charge would pay for prompts the
  // user never sees).
  const stopRequestedRef = useRef(false);
  const mountedRef = useRef(true);
  const qaStepCountRef = useRef(0);
  // Generation progress ({ done, total } while a batch runs) — the
  // running state shows "Generating… N of M" instead of a bare spinner.
  const [genProgress, setGenProgress] = useState(null);

  useEffect(() => () => { mountedRef.current = false; }, []);

  const selected = useMemo(
    () => masterPrompts.find((mp) => mp.id === selectedId),
    [masterPrompts, selectedId]
  );

  const qaPrompts = useMemo(() => {
    const out = [];
    messages.forEach((m) => {
      if (Array.isArray(m.prompts)) m.prompts.forEach((p) => out.push(p));
    });
    return out;
  }, [messages]);

  const allPrompts = useMemo(() => [
    ...qaPrompts,
    ...genItems.filter((g) => !g.processing && g.prompt),
  ], [qaPrompts, genItems]);

  useEffect(() => {
    const unsub = subscribeActiveMasterPrompts((list) => {
      // Built-in generic entry first in the picker would change the
      // default for existing users — append it instead, so the first
      // Firestore entry stays the default selection.
      const merged = [...list, GENERIC_MASTER_PROMPT];
      setMasterPromptsError(null);
      setMasterPrompts(merged);
      setSelectedId((prev) => (prev || (merged.length ? merged[0].id : '')));
    }, (err) => {
      // Listener died on a transient Firestore error: keep the
      // last-good list (never wipe to []) and let the user retry.
      setMasterPromptsError(err?.message || 'Could not load master prompts.');
    });
    return unsub;
  }, [mpRetry]);

  useEffect(() => {
    if (!started) return undefined;
    const startedAt = sessionStartRef.current || Date.now();
    const timer = setInterval(() => setElapsedMs(Date.now() - startedAt), 1000);
    return () => clearInterval(timer);
  }, [started]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, thinking, genItems]);

  // --- Q&A step: questions only, buttons only, never Continue ----------------
  async function askAi(history) {
    const systemPrompt = selected.systemPrompt;
    const recent = history.slice(-6).map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${String(m.content || '').slice(0, 1000)}`).join('\n');
    const latestUser = [...history].reverse().find((m) => m.role === 'user');
    // Custom topic (C7): the user's own topic overrides any fixed
    // subject in the master prompt.
    const topicLine = String(topic || '').trim()
      ? `\nUSER'S TOPIC: "${String(topic).trim()}" — every question and every prompt must be about THIS topic. If the master prompt names a fixed subject, the user's topic takes precedence.`
      : '';
    const instruction = `${systemPrompt}${topicLine}

CONVERSATION SO FAR (recent only):
${recent || '(just started — begin with your opening step)'}

YOUR TASK: ask the NEXT question of the master prompt for the user's latest reply. NEVER repeat an earlier question. DO NOT generate final prompts yet.
${latestUser ? `The user's LATEST reply is: "${latestUser.content}".` : `This is the start. Give your opening step.`}

FORMAT — TWO parts (these FORMAT rules override any conflicting output-format rule in the master prompt above; CONTENT still follows the master prompt):
PART 1: your normal reply — questions and short confirmations ONLY, no final prompts.
PART 2: the LAST line must be exactly one of:
BUTTONS: choice 1 | choice 2 | choice 3
BUTTONS: READY
Rules: short labels, no numbering, max 12. Topic-list step → every topic as a button. When NO more questions remain: PART 1 = one-line summary of all user choices, PART 2 = BUTTONS: READY with nothing after it.`;
    const { text } = await runVisionAi(instruction, PLACEHOLDER_PNG_B64, 'image/png', AI_OPTS);
    const btn = extractButtonsLine(text);
    const body = btn ? btn.body : String(text || '');
    // Model generated prompts anyway → salvage into cards, jump to count phase.
    // Capped per step (MAX_SALVAGED_PROMPTS_PER_STEP): one 1-credit
    // step must not return up to 30 full prompts.
    let prompts = extractMarkdownPrompts(body).slice(0, MAX_SALVAGED_PROMPTS_PER_STEP);
    const listOpts = extractListOptions(stripCodeBlocks(body)).slice(0, 50);
    const cleaned = cleanText(stripCodeBlocks(body)).slice(0, 3000);
    const options = btn ? btn.options : listOpts;
    if (!prompts.length && !cleaned && !options.length) {
      throw new Error('AI returned an empty response. Retry this step.');
    }
    const reply = {
      content: cleaned || (prompts.length ? `Generated ${prompts.length} prompt(s).` : 'Please choose.'),
      options,
      prompts,
      ready: btn ? btn.ready : false,
      raw: String(text || '').slice(0, 2000),
    };
    // A reply with no options, no prompts and no READY renders as a
    // dead end ("Please choose." with nothing to click) — the live
    // "Start failed silently" symptom. Fail loudly instead so the
    // retry UI appears.
    const problem = validateQaReply(reply);
    if (problem) throw new Error(problem);
    return reply;
  }

  function enterCountPhase(text) {
    setSummary(cleanText(stripCodeBlocks(text)).slice(0, 500) || selected.title);
    setPhase('count');
  }

  async function handleStart() {
    if (!selected) { toast.error('Select a master prompt first.'); return; }
    if (!currentUser?.uid) { toast.error('Sign in to start.'); return; }
    const pre = gate.preflight();
    if (pre.loading) { toast.error('Still checking your access — please try again in a moment.'); return; }
    if (!pre.allowed) { gateError(toast, gate, pre, navigate); return; }
    setStarted(true);
    setPhase('qa');
    setMessages([]);
    setGenItems([]);
    setDone(false);
    setSummary('');
    failedHistoryRef.current = null;
    sessionStartRef.current = Date.now();
    setElapsedMs(0);
    setThinking(true);
    qaStepCountRef.current = 0;
    stopRequestedRef.current = false;
    try {
      const reply = await askAi([]);
      if (!mountedRef.current) return;
      await gate.charge({ mode: 'auto', model: 'ai', platform: 'stock', ratio: 'auto' });
      qaStepCountRef.current += 1;
      setMessages([{ role: 'assistant', ...reply }]);
      if (reply.ready || reply.prompts.length) enterCountPhase(reply.content);
    } catch (err) {
      // Keep the session visible with the error + Retry button instead
      // of wiping back to idle: the old setStarted(false) made a
      // failed Start look like nothing happened (live: silent Start
      // failures that only worked after a reload).
      const message = err.message || 'Failed to start.';
      toast.error(message);
      failedHistoryRef.current = [];
      setMessages([{ role: 'assistant', content: '', isError: true, error: message }]);
    } finally {
      setThinking(false);
    }
  }

  async function handlePick(option) {
    if (thinking || generating || phase !== 'qa') return;
    const pre = gate.preflight();
    if (pre.loading) { toast.error('Still checking your access — please try again in a moment.'); return; }
    if (!pre.allowed) { gateError(toast, gate, pre, navigate); return; }
    const history = [...messages, { role: 'user', content: option }];
    setMessages(history);
    setThinking(true);
    try {
      const reply = await askAi(history);
      // Repeat guard: identical empty reply = stop, don't burn credits.
      const repeated = history.some((m) => m.role === 'assistant' && m.content === reply.content);
      if (!reply.prompts.length && !reply.ready && repeated) {
        throw new Error('AI is repeating itself. Press Restart and try again.');
      }
      if (!mountedRef.current) return;
      await gate.charge({ mode: 'auto', model: 'ai', platform: 'stock', ratio: 'auto' });
      qaStepCountRef.current += 1;
      failedHistoryRef.current = null;
      setMessages([...history, { role: 'assistant', ...reply }]);
      if (reply.prompts.length) toast.success(`${reply.prompts.length} prompt(s) generated!`);
      if (reply.ready || reply.prompts.length) enterCountPhase(reply.content);
      else if (qaStepCountRef.current >= MAX_QA_STEPS) {
        toast.warn('Question limit reached — continuing to prompt count with your answers so far.');
        enterCountPhase(reply.content);
      }
    } catch (err) {
      failedHistoryRef.current = history;
      setMessages([...history, { role: 'assistant', content: '', isError: true, error: err.message || 'Step failed.' }]);
    } finally {
      setThinking(false);
    }
  }

  async function handleRetryStep() {
    const history = failedHistoryRef.current;
    if (!history || thinking) return;
    const pre = gate.preflight();
    if (pre.loading) { toast.error('Still checking your access — please try again in a moment.'); return; }
    if (!pre.allowed) { gateError(toast, gate, pre, navigate); return; }
    setThinking(true);
    try {
      const reply = await askAi(history.filter((m) => !m.isError));
      if (!mountedRef.current) return;
      await gate.charge({ mode: 'auto', model: 'ai', platform: 'stock', ratio: 'auto' });
      qaStepCountRef.current += 1;
      failedHistoryRef.current = null;
      setMessages([...history.filter((m) => !m.isError), { role: 'assistant', ...reply }]);
      if (reply.prompts.length) toast.success(`${reply.prompts.length} prompt(s) generated!`);
      if (reply.ready || reply.prompts.length) enterCountPhase(reply.content);
      else if (qaStepCountRef.current >= MAX_QA_STEPS) {
        toast.warn('Question limit reached — continuing to prompt count with your answers so far.');
        enterCountPhase(reply.content);
      }
    } catch (err) {
      setMessages([...history.filter((m) => !m.isError), { role: 'assistant', content: '', isError: true, error: err.message || 'Step failed.' }]);
    } finally {
      setThinking(false);
    }
  }

  function handleReset() {
    // A reset also stops any batch still running (Restart is disabled
    // while generating, so this is a belt-and-braces guard).
    stopRequestedRef.current = true;
    qaStepCountRef.current = 0;
    setGenProgress(null);
    setStarted(false);
    setPhase('qa');
    setMessages([]);
    setGenItems([]);
    setDone(false);
    setSummary('');
    failedHistoryRef.current = null;
    setElapsedMs(0);
    sessionStartRef.current = null;
  }

  function handleSkipToCount() {
    const last = [...messages].reverse().find((m) => m.role === 'assistant' && !m.isError);
    enterCountPhase(last ? last.content : selected.title);
  }

  // --- Generation: one-by-one like manual engine -----------------------------
  function priorPromptsText() {
    const all = [...qaPrompts.map((p) => p.prompt), ...genItems.filter((g) => !g.processing && g.prompt).map((g) => g.prompt)];
    return all.map((p, i) => `${i + 1}. ${String(p).slice(0, 250)}`).join('\n');
  }

  async function generateOne(idx, total, priorText) {
    const topicLine = String(topic || '').trim()
      ? `\nUSER'S TOPIC: "${String(topic).trim()}" — generate on THIS topic.`
      : '';
    const instruction = `${selected.systemPrompt}${topicLine}

CONTEXT (user's confirmed choices): ${summary}
TASK: Write prompt #${idx} of ${total} for this request. Follow the master prompt's length, format and quality rules EXACTLY — never shorten or summarize.
OUTPUT: ONLY the single prompt text${/negative/i.test(selected.systemPrompt) ? ' plus one "NegativePrompt:" line at the end' : ''}. No headings, no numbering, no commentary, no BUTTONS line.
DO NOT repeat any of these already-generated prompts:
${priorText ?? (priorPromptsText() || '(none yet)')}`;
    const { text } = await runVisionAi(instruction, PLACEHOLDER_PNG_B64, 'image/png', AI_OPTS);
    const parsed = extractSinglePrompt(text);
    if (!parsed || parsed.prompt.length < 50) throw new Error(`Prompt #${idx} came back too short.`);
    return { ...parsed, pro: true };
  }

  function handleStopGeneration() {
    // The loop and the per-item guards below do the rest: no new
    // batches start, and in-flight completions are shown but never
    // charged after a stop.
    stopRequestedRef.current = true;
  }

  async function handleGenerateCount() {
    const n = Math.max(1, Math.min(50, Number(countNum) || 5));
    if (!summary) { toast.error('No topic context yet.'); return; }
    const pre = gate.preflight();
    if (pre.loading) { toast.error('Still checking your access — please try again in a moment.'); return; }
    if (!pre.allowed) { gateError(toast, gate, pre, navigate); return; }
    stopRequestedRef.current = false;
    setGenerating(true);
    setGenProgress({ done: 0, total: n });
    const placeholders = Array.from({ length: n }, (_, i) => ({
      prompt: '', negativePrompt: '', processing: true, failed: false, error: '',
      ts: Date.now() + i, subject: summary,
    }));
    setGenItems((prev) => [...placeholders, ...prev].slice(0, 200));
    // Snapshot the already-generated prompts once: parallel jobs cannot
    // rely on state reads that go stale mid-batch.
    const basePrior = priorPromptsText();
    let ok = 0;
    let firstError = '';
    // Balance guard (D1): gate.preflight() reads the memoised user
    // doc, which only refreshes every ~5s after a charge — far too
    // stale to stop a 50-prompt batch. Track the remaining balance
    // locally: start from the preflighted credits and deduct per
    // charge. Admins and free (cost 0) runs are unbounded.
    let remaining = gate.isAdmin || gate.cost <= 0 ? Infinity : gate.credits;
    const markStopped = (ts, error) => {
      setGenItems((prev) => prev.map((g) => (g.ts === ts ? { ...g, processing: false, failed: true, error } : g)));
    };
    const generateAt = async (i) => {
      const ts = placeholders[i].ts;
      if (stopRequestedRef.current || !mountedRef.current) {
        markStopped(ts, 'Stopped — not charged.');
        return false;
      }
      try {
        const res = await generateOne(i + 1, n, basePrior);
        // The user left mid-batch: never charge for prompts nobody sees.
        if (!mountedRef.current) return false;
        if (stopRequestedRef.current) {
          // The AI call already ran — show the result instead of
          // wasting it, but never charge for a stopped run.
          setGenItems((prev) => prev.map((g) => (g.ts === ts ? { ...g, ...res, processing: false } : g)));
          setGenProgress((p) => (p ? { ...p, done: p.done + 1 } : p));
          return true;
        }
        // Re-check before every charge: stop the batch cleanly the
        // moment the balance runs out instead of driving it negative.
        if (remaining < gate.cost) {
          stopRequestedRef.current = true;
          markStopped(ts, 'Out of credits — stopped.');
          return false;
        }
        const pre2 = gate.preflight();
        if (!pre2.allowed) {
          stopRequestedRef.current = true;
          markStopped(ts, pre2.reason === 'out-of-credits' ? 'Out of credits — stopped.' : 'Stopped — access changed.');
          return false;
        }
        await gate.charge({ mode: 'auto', model: 'ai', platform: 'stock', ratio: 'auto' });
        remaining -= gate.cost;
        setGenItems((prev) => prev.map((g) => (g.ts === ts ? { ...g, ...res, processing: false } : g)));
        setGenProgress((p) => (p ? { ...p, done: p.done + 1 } : p));
        return true;
      } catch (err) {
        // Surface the real reason on the card — the old code swallowed
        // it and every failed card just said "Failed to generate."
        const message = err?.message || 'Generation failed.';
        if (!firstError) firstError = message;
        setGenItems((prev) => prev.map((g) => (g.ts === ts ? { ...g, processing: false, failed: true, error: message } : g)));
        setGenProgress((p) => (p ? { ...p, done: p.done + 1 } : p));
        return false;
      }
    };
    // Bounded-parallel like the manual engine: the old strictly
    // sequential loop made 35 prompts take 35 vision calls in a row.
    for (let start = 0; start < n; start += PARALLEL_AUTO) {
      if (stopRequestedRef.current || !mountedRef.current) break;
      const batch = await Promise.allSettled(
        placeholders.slice(start, start + PARALLEL_AUTO).map((_, k) => generateAt(start + k)),
      );
      ok += batch.filter((r) => r.status === 'fulfilled' && r.value).length;
    }
    // Anything still spinning never started (stop / unmount / out of
    // credits broke the loop) — resolve it instead of leaving a
    // permanent spinner.
    if (stopRequestedRef.current || !mountedRef.current) {
      setGenItems((prev) => prev.map((g) => (
        placeholders.some((p) => p.ts === g.ts) && g.processing
          ? { ...g, processing: false, failed: true, error: stopRequestedRef.current ? 'Stopped — not charged.' : 'Stopped.' }
          : g
      )));
    }
    setGenerating(false);
    setGenProgress(null);
    if (stopRequestedRef.current) {
      if (ok > 0) {
        setDone(true);
        toast.warn(`Stopped — ${ok} prompt(s) generated, no further charges.`);
      } else {
        toast.warn('Stopped — no prompts generated.');
      }
    } else if (ok > 0) {
      setDone(true);
      if (ok === n) toast.success(`${ok} prompt(s) generated!`);
      else toast.warn(`${ok} of ${n} prompt(s) generated — ${n - ok} failed. Tap Retry on the failed cards.`);
    } else {
      toast.error(firstError || 'Generation failed. Try again.');
    }
  }

  async function handleRetryOne(ts) {
    if (generating) return;
    const pre = gate.preflight();
    if (pre.loading) { toast.error('Still checking your access — please try again in a moment.'); return; }
    if (!pre.allowed) { gateError(toast, gate, pre, navigate); return; }
    setGenItems((prev) => prev.map((g) => (g.ts === ts ? { ...g, processing: true, failed: false, error: '' } : g)));
    try {
      // D4: the old code always passed index 1 ("prompt #1 of N")
      // whatever card was retried — pass the card's real position.
      const idx = genItems.findIndex((g) => g.ts === ts);
      const total = genItems.length || 1;
      const res = await generateOne(idx + 1, total);
      if (!mountedRef.current) return;
      await gate.charge({ mode: 'auto', model: 'ai', platform: 'stock', ratio: 'auto' });
      setGenItems((prev) => prev.map((g) => (g.ts === ts ? { ...g, ...res, processing: false } : g)));
      setDone(true);
    } catch (err) {
      const message = err?.message || 'Retry failed.';
      setGenItems((prev) => prev.map((g) => (g.ts === ts ? { ...g, processing: false, failed: true, error: message } : g)));
      toast.error(message);
    }
  }

  async function handleCopy(text, id) {
    // D5: the old code fired clipboard.writeText without awaiting it
    // and toasted 'Copied!' unconditionally — a denied clipboard
    // permission looked like a success. Toast only on success.
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
      toast.success('Copied!');
    } catch {
      toast.error('Copy failed.');
    }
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

  async function handleCopyAll() {
    if (!allPrompts.length) { toast.warn('No prompts yet.'); return; }
    try {
      await navigator.clipboard.writeText(allPrompts.map((p) => p.prompt).join('\n\n'));
      toast.success('All prompts copied!');
    } catch {
      toast.error('Copy failed.');
    }
  }

  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  const lastIsLatest = lastAssistant && messages.length > 0 && messages[messages.length - 1] === lastAssistant;
  const effectiveOptions = lastAssistant && !lastAssistant.isError && (!Array.isArray(lastAssistant.options) || !lastAssistant.options.length)
    ? ['__skip__']
    : (lastAssistant?.options || []);
  const showOptions = started && phase === 'qa' && !thinking && !lastAssistant?.isError && lastIsLatest && effectiveOptions.length > 0;
  const showRetry = started && phase === 'qa' && !thinking && lastAssistant?.isError && lastIsLatest;
  const showSkip = started && phase === 'qa' && !thinking && !generating && messages.filter((m) => m.role === 'user').length >= 1 && !lastAssistant?.isError;

  return (
    <>
      <SiteMeta
        title="Auto Engine - AI Prompt Generator"
        description="Guided Auto Engine: answer step-by-step questions and get full-length production-ready microstock prompts one by one. Midjourney, DALL·E, SDXL, FLUX prompts with IP checks."
        keywords={['auto prompt engine', 'guided ai prompt generator', 'midjourney prompt builder', 'bulk ai prompts', 'microstock prompt automation']}
        path="/tools/prompt-generator/auto"
      />
      <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100">
        <ToolNav />
        <Topbar hideSidebarToggle withToolNav />
        <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
          <AdSlot slotId="tools-top" />
          <div className="w-full max-w-3xl mx-auto px-4 py-6">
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
                Guided mode — pick a master prompt, press Start, answer questions with buttons, enter count, get prompts one by one.
              </p>
            </div>
          </header>

          <div className="flex flex-wrap items-center gap-2 mb-5">
            <Link to="/tools/prompt-generator" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[11px] font-bold border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-green-400 hover:text-green-600 transition-colors">
              <Wand2 size={12} /> Manual Engine
            </Link>
            <Link to="/tools/prompt-generator/auto" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[11px] font-bold bg-green-500 text-white shadow-sm">
              <Sparkles size={12} /> Auto Engine
            </Link>
          </div>

          {/* Master prompt picker + Start */}
          <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-5 sm:p-6 mb-5 shadow-sm">
            <div className="mb-3">
              <label className="block text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 mb-1.5">Your topic (optional)</label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. green neon background"
                disabled={thinking || generating || started}
                className="w-full px-3 py-2.5 rounded-lg bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-800 dark:text-gray-100 placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-green-500/50 disabled:opacity-50"
              />
              <p className="text-[10px] text-gray-400 mt-1">Type any topic — the guided questions and prompts follow it. Pick “Custom topic” below for a fully generic flow, or leave empty and let the AI ask you for one.</p>
            </div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 mb-2">Master Prompt</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <button
                  type="button"
                  onClick={() => setPickerOpen((v) => !v)}
                  disabled={thinking || generating || (started && phase !== 'qa') || !masterPrompts.length}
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
                  disabled={!selected || thinking || gate.loading}
                  className="inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold transition-colors"
                >
                  {thinking ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Start
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={thinking || generating}
                  className="inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:border-green-400 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <RotateCcw size={13} /> Restart
                </button>
              )}
            </div>
            {selected?.description && (
              <p className="text-[11px] text-gray-500 mt-2 leading-relaxed">{selected.description}</p>
            )}
            {masterPromptsError && (
              <div className="mt-2 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/10 px-3 py-2">
                <p className="text-[11px] font-bold text-red-600 dark:text-red-400">Couldn&apos;t load master prompts: {masterPromptsError}</p>
                <button type="button" onClick={() => setMpRetry((c) => c + 1)} className="mt-1 text-[10px] font-bold text-red-600 dark:text-red-400 underline">Retry loading</button>
              </div>
            )}
            {!masterPromptsError && !masterPrompts.length && (
              <p className="text-[11px] text-gray-400 mt-2">Loading master prompts…</p>
            )}
            {gate.cost > 0 ? (
              <p className="text-[11px] text-gray-500 mt-2 leading-relaxed">
                Pricing: each question step costs <b>{gate.cost} credits</b> (max {MAX_QA_STEPS} steps per session) and each generated prompt costs <b>{gate.cost} credits</b>.
              </p>
            ) : (
              <p className="text-[11px] text-gray-500 mt-2 leading-relaxed">Free of charge.</p>
            )}
          </section>

          {/* Conversation */}
          {started && elapsedMs > 0 && (
            <p className="text-[10px] font-bold text-green-600 dark:text-green-400 mb-2">Elapsed {formatElapsedMs(elapsedMs)}</p>
          )}
          {started && (
            <section className="space-y-3 mb-5">
              {messages.map((m, i) => m.role === 'user' ? (
                <div key={i} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-md px-4 py-2.5 bg-green-600 text-white text-[12px] font-semibold">
                    {m.content}
                  </div>
                </div>
              ) : m.isError ? (
                <div key={i} className="rounded-2xl rounded-bl-md px-4 py-3 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800">
                  <p className="text-[12px] font-bold text-red-600 dark:text-red-400">Step failed: {m.error}</p>
                  <p className="text-[10px] text-red-500/80 mt-0.5">No credit was charged for this step.</p>
                </div>
              ) : (
                <React.Fragment key={i}>
                  <div className="rounded-2xl rounded-bl-md px-4 py-3 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-sm">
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
                        <div key={pi} className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-4 shadow-sm">
                          <div className="flex items-center justify-between mb-1.5 gap-2">
                            <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400">Prompt {pi + 1}</span>
                            <button type="button" onClick={() => handleCopy(p.prompt, `auto-${i}-${pi}`)} className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 hover:underline shrink-0">
                              {copiedId === `auto-${i}-${pi}` ? <Check size={11} /> : <Copy size={11} />} Copy
                            </button>
                          </div>
                          <p className="text-[11px] leading-relaxed text-gray-700 dark:text-gray-300">{p.prompt}</p>
                          {p.negativePrompt && (
                            <p className="text-[10px] leading-relaxed text-gray-400 mt-1.5">Negative: {p.negativePrompt}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </React.Fragment>
              ))}
              {thinking && (
                <div className="rounded-2xl rounded-bl-md px-4 py-3 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 flex items-center gap-2 shadow-sm">
                  <Loader2 size={14} className="animate-spin text-green-500" />
                  <span className="text-[11px] font-bold text-gray-500">AI thinking...</span>
                </div>
              )}
              <div ref={bottomRef} />
            </section>
          )}

          {/* Option buttons — questions only, never Continue */}
          {showOptions && (
            <section className="mb-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 mb-2">Choose one</p>
              <div className="flex flex-wrap gap-2 max-h-64 overflow-y-auto p-1">
                {effectiveOptions.filter((o) => o !== '__skip__').map((opt, i) => (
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
              {showSkip && (
                <button type="button" onClick={handleSkipToCount} className="mt-2 text-[10px] font-bold text-gray-400 hover:text-green-600 hover:underline">
                  Skip questions — enter prompt count →
                </button>
              )}
            </section>
          )}

          {/* Retry failed step (no credit was charged) */}
          {showRetry && (
            <section className="mb-5">
              <button
                type="button"
                onClick={handleRetryStep}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold transition-colors"
              >
                <RotateCcw size={12} /> Retry this step
              </button>
            </section>
          )}

          {/* Count box */}
          {started && phase === 'count' && (
            <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-5 sm:p-6 mb-5 shadow-sm">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 mb-1">How many prompts do you need?</p>
              {summary && <p className="text-[11px] text-gray-500 mb-2 leading-relaxed">{summary}</p>}
              <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                <input
                  type="number"
                  min={1}
                  max={50}
                  placeholder="10"
                  value={countNum}
                  onChange={(e) => setCountNum(e.target.value)}
                  disabled={generating}
                  className="w-full sm:w-28 px-4 py-2.5 rounded-xl bg-white dark:bg-gray-900 border-2 border-gray-300 dark:border-gray-600 text-sm font-extrabold text-center text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:border-green-500 focus:ring-2 focus:ring-green-500/20 disabled:opacity-50 shadow-sm"
                />
                <button
                  type="button"
                  onClick={handleGenerateCount}
                  disabled={generating || thinking}
                  className="inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold transition-colors shadow-sm"
                >
                  {generating ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                  Generate{Number(countNum) > 0 && gate.cost > 0 ? ` (${Math.max(1, Math.min(50, Number(countNum) || 5))} × ${gate.cost} credit${gate.cost > 1 ? 's' : ''})` : ''}
                </button>
                {generating && (
                  <button
                    type="button"
                    onClick={handleStopGeneration}
                    className="inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs font-bold transition-colors shadow-sm"
                  >
                    Stop
                  </button>
                )}
              </div>
              {generating && genProgress && (
                <p className="text-[10px] font-bold text-green-600 dark:text-green-400 mt-2">
                  Generating… {genProgress.done} of {genProgress.total} prompts — press Stop to halt, no further charges.
                </p>
              )}
              {gate.cost > 0 && (
                <p className="text-[10px] text-gray-400 mt-2">Each generated prompt costs {gate.cost} credits — charged only when it succeeds. Question steps cost {gate.cost} credits each.</p>
              )}
            </section>
          )}

          {/* Generated prompts one-by-one */}
          {genItems.length > 0 && (
            <section className="mb-5">
              <div className="grid gap-3 md:grid-cols-2">
                {genItems.map((g) => (
                  <div key={g.ts} className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-4 shadow-sm">
                    {g.processing ? (
                      <div className="flex flex-col items-center justify-center py-4 gap-2">
                        <div className="w-5 h-5 border-2 border-green-500 border-t-transparent rounded-full animate-spin" />
                        <span className="text-[10px] font-bold text-green-600 dark:text-green-400">Generating...</span>
                      </div>
                    ) : g.failed ? (
                      <div className="flex flex-col items-center justify-center py-4 gap-2 text-center">
                        <p className="text-[10px] font-bold text-red-500">Failed to generate.</p>
                        {g.error && (
                          <p className="text-[10px] leading-relaxed text-red-400 dark:text-red-300 break-words px-2">{g.error}</p>
                        )}
                        <button type="button" onClick={() => handleRetryOne(g.ts)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-bold">
                          <RotateCcw size={10} /> Retry
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between mb-1.5 gap-2">
                          <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400 truncate">Prompt</span>
                          <button type="button" onClick={() => handleCopy(g.prompt, `gen-${g.ts}`)} className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 hover:underline shrink-0">
                            {copiedId === `gen-${g.ts}` ? <Check size={11} /> : <Copy size={11} />} Copy
                          </button>
                        </div>
                        <p className="text-[11px] leading-relaxed text-gray-700 dark:text-gray-300">{g.prompt}</p>
                        {g.negativePrompt && (
                          <p className="text-[10px] leading-relaxed text-gray-400 mt-1.5">Negative: {g.negativePrompt}</p>
                        )}
                        <div className="mt-2">
                          <span className="px-1.5 py-0.5 rounded bg-violet-50 dark:bg-violet-900/20 text-violet-600 dark:text-violet-300 border border-violet-200 dark:border-violet-800 text-[9px] font-bold">AI polished</span>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Export */}
          {allPrompts.length > 0 && (
            <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-5 sm:p-6 mb-5 shadow-sm">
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
            <section className="rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 p-8 text-center">
              <BookOpen size={24} className="mx-auto mb-2 text-gray-300 dark:text-gray-600" />
              <p className="text-[11px] text-gray-400 leading-relaxed max-w-md mx-auto">
                Pick a master prompt above and press <b>Start</b>.
                The AI will ask questions — answer by clicking the buttons.
                When the questions end, a count box appears — enter a number and press Generate to get prompts one by one. (উপরে থেকে প্রম্পট বেছে Start চাপুন।)
              </p>
            </section>
          )}
        </div>
          <AdSlot slotId="tools-bottom" />
          <Footer />
        </main>
      </div>
    </>
  );
}
