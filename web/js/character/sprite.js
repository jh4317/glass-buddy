// SpriteRenderer — layered SVG buddy (placeholder art you can replace).
// Face parts (eyes / mouth / fx) are swapped per emotion; body motion is CSS.
// To use your own illustration: keep the same structure (data-zone="head" / "body",
// .eyes, .mouth, .fx groups) or swap the <image> layers in MASCOT for PNGs.

// Anime-style chibi in the app's palette: ink line art, white suit, black hair, cobalt eyes.
const INK = '#17171c';
const NAVY = '#0b0b14';   // hair / feet: black, matching the window chrome
const SIGNAL = '#1f3bff'; // cobalt accent (ears, badge, irises)
const SKIN = '#fdeee4';
const L = 122, R = 198, EY = 204; // eye centers
const MX = 160, MY = 250;          // mouth center

// Big glossy anime eye: white, cobalt gradient iris, dark pupil, two highlights,
// a heavy upper lash line with a flick at the outer corner, and a faint lower lash.
const openEye = (cx, s = 1) => {
  const out = cx < 160 ? -1 : 1; // outer corner side
  return `
  <ellipse cx="${cx}" cy="${EY}" rx="${15 * s}" ry="${20 * s}" fill="#fff"/>
  <ellipse cx="${cx}" cy="${EY + 1 * s}" rx="${12.5 * s}" ry="${18 * s}" fill="url(#gb-iris)"/>
  <ellipse cx="${cx}" cy="${EY + 2 * s}" rx="${5.5 * s}" ry="${8.5 * s}" fill="${NAVY}"/>
  <ellipse cx="${cx}" cy="${EY + 11 * s}" rx="${8 * s}" ry="${4 * s}" fill="#8b9bff" opacity=".55"/>
  <circle cx="${cx - 5 * s}" cy="${EY - 8 * s}" r="${5.2 * s}" fill="#fff"/>
  <circle cx="${cx + 5 * s}" cy="${EY + 8 * s}" r="${2.3 * s}" fill="#fff" opacity=".9"/>
  <path d="M${cx - 17 * s} ${EY - 10 * s} Q${cx} ${EY - 27 * s} ${cx + 17 * s} ${EY - 10 * s}" fill="none" stroke="${INK}" stroke-width="${5.5 * s}" stroke-linecap="round"/>
  <path d="M${cx + out * 16 * s} ${EY - 11 * s} L${cx + out * 23 * s} ${EY - 16 * s}" stroke="${INK}" stroke-width="${4 * s}" stroke-linecap="round"/>
  <path d="M${cx - 8 * s} ${EY + 21 * s} Q${cx} ${EY + 23 * s} ${cx + 8 * s} ${EY + 21 * s}" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" opacity=".55"/>`;
};
// closed eye: ^ (happy) or v (sleepy), with a small lash flick at the outer corner
const arc = (cx, up = true) => {
  const out = cx < 160 ? -1 : 1;
  const y0 = EY + (up ? 4 : -2);
  return `<path d="M${cx - 15} ${y0} Q${cx} ${EY + (up ? -14 : 12)} ${cx + 15} ${y0}" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>
  <path d="M${cx + out * 15} ${y0} L${cx + out * 21} ${y0 + (up ? 3 : -4)}" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>`;
};
const brow = (x1, y1, x2, y2) => `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`;
const star = (x, y, r = 10, c = '#f2c230') => `<path class="spark" d="M${x} ${y - r} L${x + r * 0.3} ${y - r * 0.3} L${x + r} ${y} L${x + r * 0.3} ${y + r * 0.3} L${x} ${y + r} L${x - r * 0.3} ${y + r * 0.3} L${x - r} ${y} L${x - r * 0.3} ${y - r * 0.3} Z" fill="${c}"/>`;

const EYES = {
  idle: openEye(L) + openEye(R),
  happy: arc(L) + arc(R),
  excited: openEye(L, 1.18) + openEye(R, 1.18) + star(L + 5, EY - 7, 4, '#fff') + star(R + 5, EY - 7, 4, '#fff'),
  sleepy: arc(L, false) + arc(R, false),
  worried: openEye(L, 0.85) + openEye(R, 0.85) + brow(108, 178, 136, 170) + brow(184, 170, 212, 178),
  shy: `<path d="M106 196 L134 204 L106 212" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M214 196 L186 204 L214 212" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  annoyed: `<path d="M106 206 L138 206" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/><path d="M182 206 L214 206" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`
    + brow(106, 178, 136, 188) + brow(184, 188, 214, 178),
  cheer: arc(L) + arc(R),
};

// small anime mouths: dark red inside, pink tongue
const MOUTH_IN = '#c8354a', TONGUE = '#ff8a96';
const MOUTH = {
  idle: `<path d="M153 ${MY - 1} Q${MX} ${MY + 5} 167 ${MY - 1}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
  happy: `<path d="M149 ${MY - 4} Q${MX} ${MY + 15} 171 ${MY - 4} Z" fill="${MOUTH_IN}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M154 ${MY + 3} Q${MX} ${MY - 1} 166 ${MY + 3} Q${MX} ${MY + 9} 154 ${MY + 3}Z" fill="${TONGUE}"/>`,
  excited: `<ellipse cx="${MX}" cy="${MY + 3}" rx="10" ry="9" fill="${MOUTH_IN}" stroke="${INK}" stroke-width="3"/><ellipse cx="${MX}" cy="${MY + 8}" rx="6" ry="3.5" fill="${TONGUE}"/>`,
  sleepy: `<ellipse cx="${MX}" cy="${MY + 2}" rx="4" ry="5" fill="${TONGUE}" stroke="${INK}" stroke-width="2.5"/>`,
  worried: `<path d="M149 ${MY + 4} Q154 ${MY - 3} ${MX} ${MY + 3} Q166 ${MY + 9} 171 ${MY + 2}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
  shy: `<path d="M152 ${MY + 1} Q156 ${MY - 3} ${MX} ${MY + 1} Q164 ${MY + 5} 168 ${MY + 1}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
  annoyed: `<path d="M151 ${MY + 4} Q${MX} ${MY - 3} 169 ${MY + 4}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
  cheer: `<path d="M145 ${MY - 6} Q${MX} ${MY + 22} 175 ${MY - 6} Z" fill="${MOUTH_IN}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M151 ${MY + 5} Q${MX} ${MY} 169 ${MY + 5} Q${MX} ${MY + 13} 151 ${MY + 5}Z" fill="${TONGUE}"/>`,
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
  <defs>
    <linearGradient id="gb-iris" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${NAVY}"/>
      <stop offset=".55" stop-color="${SIGNAL}"/>
      <stop offset="1" stop-color="#6f86ff"/>
    </linearGradient>
  </defs>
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
      <!-- back hair: a bob that frames the face inside the hood -->
      <ellipse cx="160" cy="192" rx="104" ry="98" fill="${NAVY}"/>
      <!-- face: soft cheeks narrowing to a small chin -->
      <path d="M72 188 C72 130 112 112 160 112 C208 112 248 130 248 188 C248 238 220 282 160 290 C100 282 72 238 72 188 Z" fill="${SKIN}"/>
      <!-- side locks over the cheeks -->
      <path d="M70 172 C60 218 62 262 82 300 C84 272 92 242 98 212 C92 196 84 182 70 172 Z" fill="${NAVY}"/>
      <path d="M250 172 C260 218 258 262 238 300 C236 272 228 242 222 212 C228 196 236 182 250 172 Z" fill="${NAVY}"/>
      <!-- pointed bangs -->
      <path d="M62 196 C58 134 104 96 160 96 C216 96 262 134 258 196 Q250 182 244 174 Q236 156 230 150 Q226 164 218 174 Q212 148 204 138 Q198 156 190 172 Q182 144 174 134 Q168 150 160 168 Q152 150 146 134 Q138 144 130 172 Q122 156 116 138 Q108 148 102 174 Q96 156 90 150 Q84 164 76 174 Q70 182 62 196 Z" fill="${NAVY}"/>
      <!-- glossy hair highlights -->
      <g fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".5"><path d="M104 126 Q122 113 142 111"/><path d="M178 111 Q198 113 216 126"/></g>
      <!-- cowlick -->
      <path d="M150 100 C144 84 156 72 168 80" fill="none" stroke="${NAVY}" stroke-width="5" stroke-linecap="round"/>
      <g class="blush">
        <ellipse cx="102" cy="234" rx="17" ry="8" fill="#ff7a8a" opacity=".35"/><ellipse cx="218" cy="234" rx="17" ry="8" fill="#ff7a8a" opacity=".35"/>
        <g stroke="#ff7a8a" stroke-width="2" stroke-linecap="round" opacity=".7"><path d="M94 238 L99 230"/><path d="M101 238 L106 230"/><path d="M108 238 L113 230"/><path d="M210 238 L215 230"/><path d="M217 238 L222 230"/><path d="M224 238 L229 230"/></g>
      </g>
      <path d="M159 228 L161 232" stroke="${INK}" stroke-width="2" stroke-linecap="round" opacity=".45"/>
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
