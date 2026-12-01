// SpriteRenderer — layered SVG buddy (placeholder art you can replace).
// Face parts (eyes / mouth / fx) are swapped per emotion; body motion is CSS.
// To use your own illustration: keep the same structure (data-zone="head" / "body",
// .eyes, .mouth, .fx groups) or swap the <image> layers in MASCOT for PNGs.

// Flat style matching the app: neutral ink outlines, white, navy, one signal orange.
const INK = '#17171c';
const NAVY = '#0b0b14';   // hair / feet: black, matching the window chrome
const SIGNAL = '#1f3bff'; // cobalt accent (ears, badge)
const L = 124, R = 196, EY = 200; // eye centers
const MX = 160, MY = 242;          // mouth center

const openEye = (cx, s = 1) => `
  <ellipse cx="${cx}" cy="${EY}" rx="${11 * s}" ry="${15 * s}" fill="${INK}"/>
  <circle cx="${cx + 4 * s}" cy="${EY - 6 * s}" r="${4.2 * s}" fill="#fff"/>
  <circle cx="${cx - 4 * s}" cy="${EY + 7 * s}" r="${2 * s}" fill="#fff" opacity=".8"/>`;
const arc = (cx, up = true) => `<path d="M${cx - 12} ${EY + (up ? 4 : -2)} Q${cx} ${EY + (up ? -12 : 10)} ${cx + 12} ${EY + (up ? 4 : -2)}" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`;
const brow = (x1, y1, x2, y2) => `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`;
const star = (x, y, r = 10, c = '#f2c230') => `<path class="spark" d="M${x} ${y - r} L${x + r * 0.3} ${y - r * 0.3} L${x + r} ${y} L${x + r * 0.3} ${y + r * 0.3} L${x} ${y + r} L${x - r * 0.3} ${y + r * 0.3} L${x - r} ${y} L${x - r * 0.3} ${y - r * 0.3} Z" fill="${c}"/>`;

const EYES = {
  idle: openEye(L) + openEye(R),
  happy: arc(L) + arc(R),
  excited: openEye(L, 1.18) + openEye(R, 1.18) + star(L + 5, EY - 7, 4, '#fff') + star(R + 5, EY - 7, 4, '#fff'),
  sleepy: arc(L, false) + arc(R, false),
  worried: openEye(L, 0.85) + openEye(R, 0.85) + brow(108, 178, 136, 170) + brow(184, 170, 212, 178),
  shy: `<path d="M112 192 L132 200 L112 208" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M208 192 L188 200 L208 208" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
  annoyed: `<path d="M110 202 L138 202" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M182 202 L210 202" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`
    + brow(108, 176, 136, 186) + brow(184, 186, 212, 176),
  cheer: arc(L) + arc(R),
};

const MOUTH = {
  idle: `<path d="M150 ${MY - 2} Q${MX} ${MY + 8} 170 ${MY - 2}" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`,
  happy: `<path d="M146 ${MY - 4} Q${MX} ${MY + 20} 174 ${MY - 4} Z" fill="#ff4f5e" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>`,
  excited: `<ellipse cx="${MX}" cy="${MY + 4}" rx="13" ry="11" fill="#ff4f5e" stroke="${INK}" stroke-width="3.5"/><ellipse cx="${MX}" cy="${MY + 9}" rx="7" ry="4" fill="#ffb3ba"/>`,
  sleepy: `<ellipse cx="${MX}" cy="${MY + 2}" rx="5" ry="6" fill="#ffb3ba" stroke="${INK}" stroke-width="3"/>`,
  worried: `<path d="M146 ${MY + 4} Q153 ${MY - 4} ${MX} ${MY + 4} Q167 ${MY + 12} 174 ${MY + 4}" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`,
  shy: `<path d="M150 ${MY + 2} Q155 ${MY - 3} ${MX} ${MY + 2} Q165 ${MY + 7} 170 ${MY + 2}" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>`,
  annoyed: `<path d="M150 ${MY + 4} Q${MX} ${MY - 4} 170 ${MY + 4}" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`,
  cheer: `<path d="M142 ${MY - 6} Q${MX} ${MY + 26} 178 ${MY - 6} Z" fill="#ff4f5e" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>`,
};

const FX = {
  sleepy: `<text class="zz" x="236" y="104" font-size="28" font-weight="600" fill="${NAVY}" font-family="IBM Plex Mono, monospace">z</text>
           <text class="zz z2" x="258" y="78" font-size="20" font-weight="600" fill="${NAVY}" font-family="IBM Plex Mono, monospace">z</text>`,
  worried: `<path class="drop" d="M250 138 C243 152 241 158 250 163 C259 158 257 152 250 138Z" fill="#d4e4fb" stroke="#1f6fe0" stroke-width="2.5"/>`,
  annoyed: `<g transform="translate(244 112)" stroke="#e5484d" stroke-width="5" stroke-linecap="round" fill="none">
              <path d="M-12 -4 Q-4 -4 -4 -12"/><path d="M4 -12 Q4 -4 12 -4"/><path d="M12 4 Q4 4 4 12"/><path d="M-4 12 Q-4 4 -12 4"/></g>`,
  shy: `<g stroke="${SIGNAL}" stroke-width="3" stroke-linecap="round">
          <path d="M96 218 L102 230"/><path d="M106 218 L112 230"/><path d="M116 218 L122 230"/>
          <path d="M198 218 L204 230"/><path d="M208 218 L214 230"/><path d="M218 218 L224 230"/></g>`,
  excited: `<g>${star(58, 120, 11)}${star(266, 150, 9, SIGNAL)}${star(78, 62, 7, '#1f6fe0')}</g>`,
  cheer: `<g>${star(52, 110, 13)}${star(270, 120, 11, SIGNAL)}${star(90, 40, 8, '#1f6fe0')}${star(236, 46, 9, '#2f9e6e')}</g>`,
  happy: `<path class="spark" d="M262 128 c-4-7-15-4-12 4 c2 6 12 11 12 11 s10-5 12-11 c3-8-8-11-12-4z" fill="${SIGNAL}"/>`,
};

const MASCOT = `
<svg viewBox="0 0 320 480" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Buddy">
  <ellipse class="shadow" cx="160" cy="470" rx="92" ry="9" fill="${INK}" opacity=".14"/>
  <g class="rig"><g class="mot">
    <g class="body" data-zone="body">
      <ellipse cx="118" cy="456" rx="34" ry="14" fill="${NAVY}"/>
      <ellipse cx="202" cy="456" rx="34" ry="14" fill="${NAVY}"/>
      <path d="M82 330 C82 292 120 272 160 272 C200 272 238 292 238 330 L246 430 C248 452 228 462 160 462 C92 462 72 452 74 430 Z" fill="#fff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M118 386 Q160 376 202 386 L196 424 Q160 432 124 424 Z" fill="#ecebe7" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="160" cy="352" r="11" fill="${SIGNAL}" stroke="${INK}" stroke-width="2.5"/>
      <g class="arm-l"><ellipse cx="80" cy="366" rx="19" ry="42" transform="rotate(16 80 366)" fill="#fff" stroke="${INK}" stroke-width="3"/></g>
      <g class="arm-r"><ellipse cx="240" cy="366" rx="19" ry="42" transform="rotate(-16 240 366)" fill="#fff" stroke="${INK}" stroke-width="3"/></g>
    </g>
    <g class="head" data-zone="head">
      <g class="ear-l"><path d="M108 120 C80 60 82 8 108 6 C134 4 140 60 136 118 Z" fill="#fff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M112 106 C97 64 99 28 110 26 C121 26 125 64 125 104 Z" fill="${SIGNAL}"/></g>
      <g class="ear-r"><path d="M212 120 C240 60 238 8 212 6 C186 4 180 60 184 118 Z" fill="#fff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M208 106 C223 64 221 28 210 26 C199 26 195 64 195 104 Z" fill="${SIGNAL}"/></g>
      <circle class="face-anchor" cx="160" cy="192" r="118" fill="#fff" stroke="${INK}" stroke-width="3"/>
      <ellipse cx="160" cy="202" rx="98" ry="90" fill="#f4f1ea"/>
      <path d="M64 186 C66 124 116 98 160 100 C204 98 254 124 256 186 C238 154 216 144 198 150 C188 130 172 126 160 136 C148 126 132 130 122 150 C104 144 82 154 64 186Z" fill="${NAVY}"/>
      <path d="M150 104 C146 90 156 80 166 86" fill="none" stroke="${NAVY}" stroke-width="5" stroke-linecap="round"/>
      <g class="blush"><ellipse cx="104" cy="228" rx="16" ry="8" fill="#ff4f5e" opacity=".22"/><ellipse cx="216" cy="228" rx="16" ry="8" fill="#ff4f5e" opacity=".22"/></g>
      <g class="look"><g class="eyes"></g></g>
      <g class="mouth"></g>
      <g class="fx"></g>
    </g>
  </g></g>
</svg>`;

export class SpriteRenderer {
  constructor(stage) {
    this.stage = stage;
    this.kind = 'sprite';
    this.emotion = 'idle';
  }

  async load() {
    const el = document.createElement('div');
    el.className = 'char sprite';
    el.innerHTML = MASCOT;
    this.stage.appendChild(el);
    this.el = el;
    this.svg = el.querySelector('svg');
    this.eyes = el.querySelector('.eyes');
    this.look = el.querySelector('.look');
    this.mouth = el.querySelector('.mouth');
    this.fx = el.querySelector('.fx');
    this.mot = el.querySelector('.mot');
    this.headEl = el.querySelector('[data-zone="head"]');
    this.setEmotion('idle');
    this._blink();
  }

  setEmotion(e) {
    this.emotion = EYES[e] ? e : 'idle';
    this.svg.dataset.emotion = this.emotion;
    this.eyes.innerHTML = EYES[this.emotion];
    this.mouth.innerHTML = MOUTH[this.emotion];
    this.fx.innerHTML = FX[this.emotion] || '';
  }

  // motions: bounce | pat | shake | wiggle | jump
  playMotion(name) {
    const m = this.mot;
    m.classList.remove('m-bounce', 'm-pat', 'm-shake', 'm-wiggle', 'm-jump');
    void m.getBoundingClientRect(); // restart animation
    m.classList.add(`m-${name}`);
    clearTimeout(this._motTimer);
    this._motTimer = setTimeout(() => m.classList.remove(`m-${name}`), 1900);
  }

  hitTest(x, y) {
    const t = document.elementFromPoint(x, y);
    if (!t || !this.svg.contains(t)) return null;
    return t.closest('[data-zone]')?.dataset.zone || null;
  }

  getHeadAnchor() {
    // anchor on the face (not the ear tips) so the bubble sits close to the mouth
    const r = this.el.querySelector('.face-anchor').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height * 0.12, w: r.width };
  }

  lookAt(x, y) {
    const r = this.headEl.getBoundingClientRect();
    const dx = (x - (r.left + r.width / 2)) / r.width;
    const dy = (y - (r.top + r.height * 0.6)) / r.height;
    const cx = Math.max(-1, Math.min(1, dx)) * 7;
    const cy = Math.max(-1, Math.min(1, dy)) * 5;
    this.look.style.transform = `translate(${cx}px, ${cy}px)`;
  }

  setFocus() { /* handled by CSS (.phone.focus) */ }

  _blink() {
    const loop = () => {
      this.eyes.classList.add('blink');
      setTimeout(() => this.eyes.classList.remove('blink'), 130);
      if (Math.random() < 0.2) setTimeout(() => { this.eyes.classList.add('blink'); setTimeout(() => this.eyes.classList.remove('blink'), 120); }, 260);
      this._blinkTimer = setTimeout(loop, 2400 + Math.random() * 3200);
    };
    this._blinkTimer = setTimeout(loop, 1800);
  }

  destroy() {
    clearTimeout(this._blinkTimer);
    clearTimeout(this._motTimer);
    this.el?.remove();
  }
}
