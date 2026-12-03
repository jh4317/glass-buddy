// CharacterController — owns the active renderer (sprite or Live2D), emotion state,
// touch input (tap / pat / poke / long-press / rapid taps), speech bubble and effects.
import { SpriteRenderer } from './sprite.js';
import { Live2DRenderer } from './live2d.js';
import { t } from '../i18n.js';
import { speak, stopSpeaking } from '../speech.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];

// character lines come from i18n (Korean / English)
const LINES = {
  get pat() { return t('line.pat'); },
  get poke() { return t('line.poke'); },
  get annoyed() { return t('line.annoyed'); },
  get shy() { return t('line.shy'); },
  get sleepyPat() { return t('line.sleepyPat'); },
};
const CONFETTI = ['#1f3bff', '#0b0b14', '#e6eaff', '#1f3bff', '#0b0b14'];

export class CharacterController {
  constructor({ stage, bubble, line = null, voice = null, phone, fxLayer }) {
    // line: the docked buddy's speech row; bubble: the floating balloon used when expanded;
    // voice: a screen-reader-only live region that gets each line once, as plain text
    Object.assign(this, { stage, bubble, line, voice, phone, fxLayer });
    this.baseline = 'idle';
    this.renderer = null;
    this.kind = null;
    this.onEmptyTap = null;
    this.onSwipeUp = null;
    this.onFallback = null;
    this.onInteract = null;
    this._taps = [];
    this._briefing = '';
    this._inReaction = false;
    this.speakAloud = false; // voice feedback (settings.tts)
    this._bindInput();
  }

  // Remove the character entirely (no canvas, no Live2D downloads). Reactions become no-ops.
  hide() {
    clearTimeout(this._emoTimer);
    clearTimeout(this._sayTimer);
    this._emoTimer = null;
    this._inReaction = false;
    this.bubble.classList.remove('show');
    if (this.speakAloud) stopSpeaking();
    if (this.voice) this.voice.textContent = '';
    if (this.line) {
      this.line.replaceChildren();
      this.line.dataset.text = '';
      this.line.classList.remove('open', 'stale');
      this._setMore(false);
    }
    this.fxLayer.replaceChildren();
    this.renderer?.destroy();
    this.renderer = null;
    this.kind = 'hidden';
    return this.kind;
  }

  async use(kind, opts = {}) {
    if (kind === 'hidden') return this.hide();
    this.renderer?.destroy();
    this.renderer = null;
    if (kind === 'live2d') {
      const r = new Live2DRenderer(this.stage, opts);
      try {
        await r.load();
        this.renderer = r;
        this.kind = 'live2d';
      } catch (err) {
        console.warn('[GlassBuddy] Live2D fallback:', err);
        this.onFallback?.(err);
        return this.use('sprite');
      }
    } else {
      const r = new SpriteRenderer(this.stage);
      await r.load();
      this.renderer = r;
      this.kind = 'sprite';
    }
    this._show(this.baseline);
    return this.kind;
  }

  /* ───── emotion state ───── */
  _show(e) {
    if (!this.renderer) return;
    this.renderer.setEmotion(e);
    this.onEmotion?.(e);
  }
  setBaseline(e) {
    if (this.baseline === e) return;
    this.baseline = e;
    if (!this._emoTimer) this._show(e);
  }
  emote(e, ms = 2800) {
    if (!this.renderer) return;
    this._show(e);
    clearTimeout(this._emoTimer);
    this._emoTimer = setTimeout(() => { this._emoTimer = null; this._show(this.baseline); }, ms);
  }
  motion(name) { this.renderer?.playMotion(name); }
  setFocus(f) { this.renderer?.setFocus?.(f); setTimeout(() => this.bubble.classList.contains('show') && this._placeBubble(), 650); }

  /* ───── speech: docked line or floating bubble ───── */
  // HUD-style "typed" message: every character is in the layout from the start
  // (so the box doesn't resize), and fades in one after another. The per-character spans
  // are hidden from screen readers; the plain text goes to the `voice` live region instead.
  _typed(text) {
    const wrap = document.createElement('span');
    wrap.setAttribute('aria-hidden', 'true');
    wrap.append(...[...text].map((c, i) => {
      const s = document.createElement('span');
      s.className = 'tw';
      s.textContent = c;
      s.style.animationDelay = `${i * 14}ms`;
      return s;
    }));
    return wrap;
  }
  _docked() { return !!this.line && !this.phone.classList.contains('buddy-max'); }
  _isHero() { return this._docked() && this.phone.dataset.view === 'home'; }
  _renderLine(text, { animate = true } = {}) {
    const line = this.line;
    line.dataset.text = text;
    if (animate) {
      const sr = document.createElement('span');
      sr.className = 'sr-only';
      sr.textContent = text;
      line.replaceChildren(this._typed(text), sr);
    } else {
      line.textContent = text;
    }
  }
  /** Update the resting schedule briefing displayed in the home buddy hero. */
  setBriefing(text) {
    this._briefing = text || '';
    // No renderer is needed to show text: the briefing appears while Live2D is still loading.
    if (!this.line || this.kind === 'hidden') return;
    if (!this._inReaction && this._docked()) {
      if (this.line.dataset.text !== this._briefing) {
        this._renderLine(this._briefing, { animate: false });
        this.line.classList.remove('open');
        this.line.classList.toggle('stale', !this._isHero());
        this._setMore(false);
        this._syncLine();
      }
    }
  }
  /** Sync line clamping, resting briefing, and Live2D framing when switching views or buddy modes. */
  syncView() {
    this.renderer?.resize?.();
    if (!this.line) return;
    if (this._isHero()) {
      this.line.classList.remove('open', 'stale');
      this._setMore(false);
      if (!this._inReaction && this._briefing && this.line.dataset.text !== this._briefing) {
        this._renderLine(this._briefing, { animate: false });
      }
      return;
    }
    this._syncLine();
  }
  // silent: show the line but don't read it aloud (the caller speaks it itself)
  say(text, ms = 3800, { isBriefing = false, silent = false } = {}) {
    if (!this.renderer) return;
    clearTimeout(this._sayTimer);
    this._inReaction = !isBriefing;
    if (this.voice) this.voice.textContent = text;
    if (this.speakAloud && !silent) speak(text, { pitch: 1.2 }); // a slightly higher buddy voice
    if (this._docked()) {
      // docked: the line stays after its moment (dimmed on sub-tabs, or returns to the live briefing on home)
      this.bubble.classList.remove('show');
      const line = this.line;
      this._renderLine(text, { animate: true });
      line.classList.remove('stale', 'open');
      this._setMore(false); // measured again below, or when the dock is next shown
      this._syncLine();
      this._sayTimer = setTimeout(() => {
        this._inReaction = false;
        if (this._isHero() && this._briefing && !isBriefing) {
          this._renderLine(this._briefing, { animate: false });
          line.classList.remove('stale', 'open');
          this._setMore(false);
          this._syncLine();
        } else if (!this._isHero()) {
          line.classList.add('stale');
        }
      }, ms);
      return;
    }
    this.bubble.replaceChildren(this._typed(text));
    this._placeBubble();
    this.bubble.classList.add('show');
    this._sayTimer = setTimeout(() => {
      this._inReaction = false;
      this.bubble.classList.remove('show');
    }, ms);
  }
  // Re-check whether the line is clamped. Runs after each line and whenever the line's box
  // changes size (the dock coming back from collapsed, the screen width changing).
  _syncLine() {
    const line = this.line;
    if (!line.clientHeight || this._isHero()) { // collapsed / expanded / home hero: no 2-line clamp toggle
      if (line.classList.contains('open')) line.classList.remove('open');
      if (this._isHero()) this._setMore(false);
      return;
    }
    if (line.classList.contains('open')) return;
    this._setMore(line.scrollHeight > line.clientHeight + 1);
  }
  // a clamped line becomes a button that opens the full text (mouse, touch and keyboard)
  _setMore(more) {
    const line = this.line;
    line.classList.toggle('more', more);
    if (more) {
      line.setAttribute('role', 'button');
      line.tabIndex = 0;
      line.setAttribute('aria-expanded', String(line.classList.contains('open')));
      line.setAttribute('aria-label', line.dataset.text || '');
    } else {
      for (const a of ['role', 'tabindex', 'aria-expanded', 'aria-label']) line.removeAttribute(a);
    }
  }
  // tap a clamped line to read all of it; it stays fresh while open
  _toggleLine() {
    const line = this.line;
    if (!line.classList.contains('more')) return;
    const open = line.classList.toggle('open');
    line.setAttribute('aria-expanded', String(open));
    clearTimeout(this._sayTimer);
    if (open) line.classList.remove('stale');
    else this._sayTimer = setTimeout(() => line.classList.add('stale'), 2000);
  }
  _placeBubble() {
    const a = this.renderer.getHeadAnchor();
    const pr = this.phone.getBoundingClientRect();
    const bw = this.bubble.offsetWidth;
    const bh = this.bubble.offsetHeight;
    const hx = a.x - pr.left;
    const hy = a.y - pr.top;
    const left = Math.max(12, Math.min(pr.width - bw - 12, hx - bw / 2 + a.w * 0.18));
    // never cover the top app bar
    const top = Math.max(70, Math.min(pr.height - bh - 12, hy - bh - 14));
    this.bubble.style.left = `${left}px`;
    this.bubble.style.top = `${top}px`;
    const tail = Math.max(22, Math.min(bw - 22, hx - left));
    this.bubble.style.setProperty('--tail-x', `${tail}px`);
  }

  /* ───── effects ───── */
  _headPoint() {
    const a = this.renderer.getHeadAnchor();
    const pr = this.phone.getBoundingClientRect();
    return { x: a.x - pr.left, y: a.y - pr.top + a.w * 0.35 };
  }
  confetti(n = 28) {
    if (!this.renderer) return;
    const { x, y } = this._headPoint();
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span');
      s.className = `confetti${Math.random() < 0.35 ? ' round' : ''}`;
      const ang = Math.random() * Math.PI * 2;
      const dist = 90 + Math.random() * 140;
      s.style.cssText = `left:${x}px;top:${y}px;--c:${pick(CONFETTI)};--dx:${Math.cos(ang) * dist}px;--dy:${Math.sin(ang) * dist + 80}px;--rot:${Math.random() * 720 - 360}deg;animation-delay:${Math.random() * 0.12}s`;
      this.fxLayer.appendChild(s);
      setTimeout(() => s.remove(), 1600);
    }
  }
  hearts(x, y, n = 3) {
    const pr = this.phone.getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span');
      s.className = 'heart-pop';
      // small drawn heart (no emoji), tinted with a palette color
      s.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>';
      s.style.setProperty('--c', pick(CONFETTI));
      s.style.cssText = `left:${x - pr.left}px;top:${y - pr.top}px;--dx:${(i - (n - 1) / 2) * 26}px;animation-delay:${i * 0.08}s`;
      this.fxLayer.appendChild(s);
      setTimeout(() => s.remove(), 1300);
    }
  }
  cheer() { this.emote('cheer', 3200); this.motion('jump'); this.confetti(); }

  /* ───── input ───── */
  _react(zone, x, y, { long = false } = {}) {
    const now = Date.now();
    this._taps = this._taps.filter((t) => now - t < 1600);
    this._taps.push(now);
    let kind;
    if (long) kind = 'shy';
    else if (this._taps.length >= 5) { kind = 'annoyed'; this._taps = []; }
    else kind = zone === 'head' ? 'pat' : 'poke';

    if (kind === 'pat') {
      const sleepy = this.baseline === 'sleepy';
      this.emote(sleepy ? 'sleepy' : 'happy');
      this.motion('pat');
      this.hearts(x, y);
      this.say(pick(sleepy ? LINES.sleepyPat : LINES.pat), 2600);
    } else if (kind === 'poke') {
      this.emote('excited');
      this.motion('bounce');
      this.say(pick(LINES.poke), 2600);
    } else if (kind === 'annoyed') {
      this.emote('annoyed', 3200);
      this.motion('shake');
      this.say(pick(LINES.annoyed), 3000);
    } else {
      this.emote('shy', 3200);
      this.motion('wiggle');
      this.hearts(x, y, 2);
      this.say(pick(LINES.shy), 3000);
    }
    this.onInteract?.(kind, zone);
  }

  _bindInput() {
    if (this.line) {
      this.line.addEventListener('click', () => this._toggleLine());
      this.line.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && this.line.classList.contains('more')) { e.preventDefault(); this._toggleLine(); }
      });
      new ResizeObserver(() => this._syncLine()).observe(this.line);
    }
    let down = null;
    this.stage.addEventListener('pointerdown', (e) => {
      if (!this.renderer) return;
      down = { x: e.clientX, y: e.clientY, t: Date.now(), zone: this.renderer.hitTest(e.clientX, e.clientY), long: false };
      if (down.zone) {
        const d = down;
        down.timer = setTimeout(() => { d.long = true; this._react(d.zone, d.x, d.y, { long: true }); }, 550);
      }
    });
    this.stage.addEventListener('pointermove', (e) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) clearTimeout(down.timer);
    });
    const up = (e) => {
      if (!down) return;
      clearTimeout(down.timer);
      const dx = e.clientX - down.x;
      const dy = e.clientY - down.y;
      const d = down;
      down = null;
      if (d.long || e.type === 'pointercancel') return;
      if (dy < -60 && Math.abs(dy) > Math.abs(dx)) { this.onSwipeUp?.(); return; }
      if (Math.hypot(dx, dy) > 12) return;
      if (d.zone) this._react(d.zone, d.x, d.y);
      else this.onEmptyTap?.();
    };
    this.stage.addEventListener('pointerup', up);
    this.stage.addEventListener('pointercancel', up);
    // eyes follow the finger / cursor everywhere on the phone (also over glass)
    let raf = 0;
    this.phone.addEventListener('pointermove', (e) => {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; this.renderer?.lookAt(e.clientX, e.clientY); });
    });
  }
}
