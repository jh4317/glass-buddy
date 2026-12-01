// CharacterController — owns the active renderer (sprite or Live2D), emotion state,
// touch input (tap / pat / poke / long-press / rapid taps), speech bubble and effects.
import { SpriteRenderer } from './sprite.js';
import { Live2DRenderer } from './live2d.js';
import { t } from '../i18n.js';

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
  constructor({ stage, bubble, phone, fxLayer }) {
    Object.assign(this, { stage, bubble, phone, fxLayer });
    this.baseline = 'idle';
    this.renderer = null;
    this.kind = null;
    this.onEmptyTap = null;
    this.onSwipeUp = null;
    this.onFallback = null;
    this.onInteract = null;
    this._taps = [];
    this._bindInput();
  }

  // Remove the character entirely (no canvas, no Live2D downloads). Reactions become no-ops.
  hide() {
    clearTimeout(this._emoTimer);
    clearTimeout(this._sayTimer);
    this._emoTimer = null;
    this.bubble.classList.remove('show');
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

  /* ───── speech bubble ───── */
  say(text, ms = 3800) {
    if (!this.renderer) return;
    // HUD-style "typed" message: every character is in the layout from the start
    // (so the bubble doesn't resize), and fades in one after another
    this.bubble.setAttribute('aria-label', text);
    this.bubble.replaceChildren(...[...text].map((c, i) => {
      const s = document.createElement('span');
      s.className = 'tw';
      s.textContent = c;
      s.style.animationDelay = `${i * 14}ms`;
      return s;
    }));
    this._placeBubble();
    this.bubble.classList.add('show');
    clearTimeout(this._sayTimer);
    this._sayTimer = setTimeout(() => this.bubble.classList.remove('show'), ms);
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
