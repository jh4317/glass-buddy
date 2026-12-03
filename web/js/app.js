// Boot: wire store ↔ UI ↔ character ↔ reactions.
import { store } from './schedule.js';
import { initUI } from './ui.js';
import { CharacterController } from './character/index.js';
import { startReactions, isNight, buildBriefing } from './reactions.js';
import { t, onLang } from './i18n.js';
import { initAgent } from './agent.js';

const SETTINGS_KEY = 'glassbuddy.settings.v1';
// Live2D's official "Haru" sample (Live2D Free Material License), served from jsDelivr.
const DEFAULT_MODEL = 'https://cdn.jsdelivr.net/gh/Live2D/CubismWebSamples@develop/Samples/Resources/Haru/Haru.model3.json';

function loadSettings() {
  // tts: read the buddy's lines aloud (off by default; browsers only allow speech after a tap)
  const base = { renderer: 'sprite', modelUrl: DEFAULT_MODEL, hidden: false, tts: false };
  try { return { ...base, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; } catch { return base; }
}
function saveSettings(s) { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* ignore */ } }

const phone = document.getElementById('phone');
const settings = loadSettings();

const ch = new CharacterController({
  stage: document.getElementById('stage'),
  bubble: document.getElementById('bubble'),
  line: document.getElementById('bline'),
  voice: document.getElementById('bsay'),
  phone,
  fxLayer: document.getElementById('fx-layer'),
});
ch.speakAloud = !!settings.tts;

let reactions = null;
const ui = initUI({
  phone,
  settings,
  onSettings(patch) {
    Object.assign(settings, patch);
    if (!settings.modelUrl) settings.modelUrl = DEFAULT_MODEL;
    saveSettings(settings);
    ch.speakAloud = !!settings.tts;
    // only reload the character when something about it changed (not for the voice toggle)
    if (['renderer', 'modelUrl', 'hidden'].some((k) => k in patch)) applyRenderer();
  },
  onContextChange() {
    reactions?.refreshBriefing();
    ch.syncView();
  },
});

// renderer status line (kept as key + vars so it re-translates on language change)
let status = ['rs.sprite', {}];
const setStatus = (key, vars = {}) => { status = [key, vars]; ui.setRendererStatus(t(key, vars)); };
onLang(() => setStatus(...status));

ch.onEmotion = (e) => ui.setBuddyTitle(e);
ch.onFallback = (err) => {
  ui.toast(t('toast.fallback'), 3600);
  setStatus('rs.fail', { msg: err.message });
};

let applying = Promise.resolve();
function applyRenderer() {
  applying = applying.then(async () => {
    if (settings.hidden) {
      if (ch.kind !== 'hidden') ch.hide();
      setStatus('rs.hidden');
      return;
    }
    setStatus(settings.renderer === 'live2d' ? 'rs.loading' : 'rs.sprite');
    const kind = await ch.use(settings.renderer, { modelUrl: settings.modelUrl });
    if (kind === settings.renderer) setStatus(kind === 'live2d' ? 'rs.live2d' : 'rs.sprite');
    ui.setBuddyName(kind === 'live2d' ? 'Haru' : '');
    reactions?.refreshBriefing();
    ch.syncView();
  });
  return applying;
}

// the agent console works even while the character is still loading
const agent = initAgent({ ui, ch });

ch.baseline = isNight() ? 'sleepy' : 'idle';
// Fill the briefing card now; loading Live2D from the CDN can take a few seconds.
if (!settings.hidden) ch.setBriefing(buildBriefing(store, store.bucket(ui.currentBucketId())));
await applyRenderer();
reactions = startReactions(ch, store, { getBucket: () => store.bucket(ui.currentBucketId()) });
ch.syncView();

// handy for poking at it from DevTools
window.glassBuddy = { store, ch, ui, settings, agent };
