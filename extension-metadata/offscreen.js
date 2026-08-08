// CSV Tree offscreen keep-awake document.
// Runs outside contributor-site CSP, so Adobe cannot block the audio signal.
let audioContext = null;
let oscillator = null;
let gain = null;
let pingTimer = null;

async function startAudio() {
  if (audioContext && oscillator) {
    try { await audioContext.resume(); } catch {}
    return;
  }

  const AudioCtx = self.AudioContext || self.webkitAudioContext;
  if (!AudioCtx) return;

  audioContext = new AudioCtx();
  oscillator = audioContext.createOscillator();
  gain = audioContext.createGain();

  oscillator.type = 'sine';
  oscillator.frequency.value = 18000;
  gain.gain.value = 0.0001;

  oscillator.connect(gain).connect(audioContext.destination);
  oscillator.start();
  try { await audioContext.resume(); } catch {}

  if (!pingTimer) {
    pingTimer = setInterval(() => {
      try { chrome.runtime.sendMessage({ cmd: 'mdg_offscreen_ping' }).catch(() => {}); } catch {}
    }, 20000);
  }
}

async function stopAudio() {
  try { oscillator?.stop?.(); } catch {}
  try { await audioContext?.close?.(); } catch {}
  if (pingTimer) clearInterval(pingTimer);
  audioContext = null;
  oscillator = null;
  gain = null;
  pingTimer = null;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.cmd === 'mdg_offscreen_start') {
    startAudio().then(() => sendResponse({ ok: true })).catch((e) => sendResponse({ ok: false, error: e?.message || String(e) }));
    return true;
  }
  if (msg?.cmd === 'mdg_offscreen_stop') {
    stopAudio().then(() => sendResponse({ ok: true })).catch(() => sendResponse({ ok: true }));
    return true;
  }
});