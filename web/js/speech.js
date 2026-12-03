// Text-to-speech for the buddy and the agent console.
// 1. The local voice server (tools/tts_server.py, MeloTTS) through dev-server.py's /api/tts,
//    when it's running: natural Korean / English voices, generated on this PC.
// 2. Otherwise the browser's Web Speech API (no network, no keys; quality depends on the OS).
// Not every webview has either (e.g. Android's), so callers check `ttsSupported`.
import { getLang } from './i18n.js';

const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
// The voice server is reached through dev-server.py's /api/tts in the browser, and through the
// app's tts_status / tts_speak commands in the PC app (tauri.localhost has no /api).
// Android's webview has no system voice and no server, so voice stays hidden there.
const tauri = () => (typeof window !== 'undefined' ? window.__TAURI__?.core : null);
const inApp = !!tauri();
const hasAudio = typeof Audio !== 'undefined';
const serverPossible = hasAudio && (inApp || (typeof location !== 'undefined' && /^https?:$/.test(location.protocol)));
export const ttsSupported = !!synth || (serverPossible && !inApp);

let voices = [];
function loadVoices() { voices = synth?.getVoices() || []; }
if (synth) {
  loadVoices();
  synth.addEventListener?.('voiceschanged', loadVoices); // Chrome fills the list asynchronously
}

// Prefer a natural / neural voice for the language when the system has one.
function pickVoice(lang) {
  const mine = voices.filter((v) => (v.lang || '').toLowerCase().startsWith(lang));
  return mine.find((v) => /natural|neural|online/i.test(v.name)) || mine[0] || null;
}

// Make on-screen text read well aloud: deadline labels, separators, quotes, ellipses.
export function forSpeech(text, lang = getLang()) {
  let s = String(text)
    .replace(/\bD-DAY\b/gi, lang === 'ko' ? '디데이' : 'D-day')
    .replace(/\bD-(\d+)\b/gi, (_, n) => (lang === 'ko' ? `${n}일 전` : `${n} days left`))
    .replace(/\bD\+(\d+)\b/gi, (_, n) => (lang === 'ko' ? `${n}일 지남` : `${n} days over`));
  if (lang === 'ko') {
    // clock times: 17:00 -> 17시, 04:21 -> 4시 21분
    s = s.replace(/\b(\d{1,2}):(\d{2})\b/g, (_, h, m) => (m === '00' ? `${+h}시` : `${+h}시 ${+m}분`));
  }
  return s
    .replace(/[·•]/g, ', ')
    .replace(/["“”…]/g, ' ') // keep apostrophes: "I'll", "don't"
    .replace(/\s+/g, ' ')
    .replace(/\s+,/g, ',')
    .trim();
}

/* ───── voice server (MeloTTS) ───── */
let server = null; // null = not checked yet
let checkedAt = 0;
async function serverUp() {
  if (!serverPossible) return false;
  // re-check now and then: it may be started or stopped while the app is open
  if (server !== null && Date.now() - checkedAt < (server ? 300_000 : 30_000)) return server;
  checkedAt = Date.now();
  try {
    if (inApp) {
      server = (await tauri().invoke('tts_status')) === true;
    } else {
      const r = await fetch('/api/tts/status', { cache: 'no-store' });
      server = r.ok && (await r.json()).ok === true;
    }
  } catch { server = false; }
  return server;
}
if (serverPossible) serverUp(); // warm the check so the first line doesn't wait for it

let seq = 0;        // bumps on every speak / stop, so a slow response can't talk over a newer line
let audio = null;
let audioUrl = null;
let pending = null; // AbortController for the request in flight

// every way a clip ends (finished, failed, stopped, replaced) frees its WAV blob
function releaseAudio() {
  if (audio) { audio.pause(); audio.removeAttribute('src'); }
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audio = null;
  audioUrl = null;
}

async function fetchWav(text, lang, speed) {
  if (inApp) {
    // can't be aborted; a stale result is dropped by the seq check below
    const buf = await tauri().invoke('tts_speak', { text, lang, speed });
    return new Blob([buf], { type: 'audio/wav' });
  }
  pending = new AbortController();
  const r = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, lang, speed }),
    signal: pending.signal,
  });
  if (!r.ok) throw new Error(`voice server ${r.status}`);
  return r.blob();
}

async function speakServer(text, lang, speed, my) {
  const blob = await fetchWav(text, lang, speed);
  if (my !== seq) return;
  audioUrl = URL.createObjectURL(blob);
  audio = new Audio(audioUrl);
  const mine = audio;
  const done = () => { if (audio === mine) releaseAudio(); };
  audio.addEventListener('ended', done, { once: true });
  audio.addEventListener('error', done, { once: true });
  try {
    await audio.play();
  } catch (e) {
    done();
    throw e;
  }
}

function speakBrowser(text, lang, rate, pitch) {
  if (!synth) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang === 'ko' ? 'ko-KR' : 'en-US';
  const v = pickVoice(lang);
  if (v) u.voice = v;
  u.rate = rate;
  u.pitch = pitch;
  synth.speak(u);
}

/**
 * Speak `text` now, interrupting anything still being said. Returns false if it can't.
 * `pitch` only applies to the browser voice; the server voice is kept natural.
 */
export function speak(text, { rate = 1.05, pitch = 1, recheck = false } = {}) {
  if (!ttsSupported || !text) return false;
  const lang = getLang() === 'ko' ? 'ko' : 'en';
  const said = forSpeech(text, lang);
  if (!said) return false; // nothing left to say (only quotes / ellipses)
  if (recheck) server = null; // e.g. voice just turned on: look for a server started meanwhile
  stopSpeaking();
  const my = seq;
  (async () => {
    if (await serverUp()) {
      try {
        if (my === seq) await speakServer(said, lang, rate, my);
        return;
      } catch (e) {
        // stopped, superseded, or blocked until the user taps (autoplay rules): stay quiet
        if (e.name === 'AbortError' || e.name === 'NotAllowedError' || my !== seq) return;
        server = false; // server went away: use the browser voice until the next check
        checkedAt = Date.now();
      }
    }
    if (my === seq) speakBrowser(said, lang, rate, pitch);
  })();
  return true;
}

export function stopSpeaking() {
  seq += 1;
  pending?.abort();
  pending = null;
  releaseAudio();
  synth?.cancel();
}
