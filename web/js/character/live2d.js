// Live2DRenderer — renders a Cubism 3/4 model (.model3.json) with PixiJS + pixi-live2d-display.
// Same interface as SpriteRenderer, so the controller can swap them freely.
//
// Optional per-model mapping: put `emotions.json` next to the .model3.json:
// {
//   "emotions": { "happy": { "expression": "f01", "motion": ["TapBody", 0] }, "sleepy": { "expression": "f03" } },
//   "motions":  { "pat": ["TapHead"], "bounce": ["TapBody"], "shake": ["Shake"] },
//   "hitAreas": { "HitAreaHead": "head", "HitAreaBody": "body" }
// }

const CDN = {
  // Cubism Core is distributed by Live2D Inc. under their own license.
  core: 'https://cubism.live2d.com/sdk-web/cubismcore/live2dcubismcore.min.js',
  pixi: 'https://cdn.jsdelivr.net/npm/pixi.js@6.5.10/dist/browser/pixi.min.js',
  l2d: 'https://cdn.jsdelivr.net/npm/pixi-live2d-display@0.4.0/dist/cubism4.min.js',
};

const scriptCache = new Map();
function loadScript(src) {
  if (!scriptCache.has(src)) {
    scriptCache.set(src, new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.crossOrigin = 'anonymous';
      s.onload = resolve;
      s.onerror = () => { scriptCache.delete(src); s.remove(); reject(new Error(`Could not load ${src}`)); };
      document.head.appendChild(s);
    }));
  }
  return scriptCache.get(src);
}

const DEFAULT_MOTIONS = {
  pat: ['TapHead', 'Tap', 'Flick', 'TapBody'],
  bounce: ['TapBody', 'Tap', 'Shake'],
  jump: ['TapBody', 'Tap', 'Shake'],
  shake: ['Shake', 'FlickHead', 'Flick', 'TapBody'],
  wiggle: ['Flick', 'Shake', 'TapBody'],
};

export class Live2DRenderer {
  constructor(stage, { modelUrl } = {}) {
    this.stage = stage;
    this.kind = 'live2d';
    this.modelUrl = modelUrl;
    this.focused = false;
    this.map = { emotions: {}, motions: {}, hitAreas: {}, layout: {} };
  }

  async load() {
    if (!this.modelUrl) throw new Error('No Live2D model URL set');
    await loadScript(CDN.core);
    await loadScript(CDN.pixi);
    await loadScript(CDN.l2d);
    const PIXI = window.PIXI;
    if (!PIXI?.live2d) throw new Error('pixi-live2d-display failed to initialise');

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'char live2d';
    this.stage.appendChild(this.canvas);
    this.app = new PIXI.Application({
      view: this.canvas,
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      resizeTo: this.stage,
    });

    try {
      this.model = await PIXI.live2d.Live2DModel.from(this.modelUrl, { autoInteract: false });
    } catch (err) {
      this.destroy();
      throw new Error(`Live2D model failed to load: ${err?.message || err}`);
    }
    this.app.stage.addChild(this.model);
    this.model.scale.set(1);
    this.baseW = this.model.width;
    this.baseH = this.model.height;

    await this._loadMapping();
    this.resize();
    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(this.stage);
  }

  // Mapping lookup order:
  //  1. emotions.json next to the model
  //  2. assets/character/live2d/mappings/<ModelName>.json (for models hosted elsewhere)
  async _loadMapping() {
    const modelUrl = new URL(this.modelUrl, location.href);
    const name = modelUrl.pathname.split('/').pop().replace(/\.model3\.json$/i, '');
    const candidates = [
      // only probe next to the model when it's ours (avoids 404 noise on CDNs)
      ...(modelUrl.origin === location.origin ? [new URL('emotions.json', modelUrl)] : []),
      new URL(`assets/character/live2d/mappings/${name}.json`, location.href),
    ];
    for (const url of candidates) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const m = await res.json();
        this.map = { emotions: m.emotions || {}, motions: m.motions || {}, hitAreas: m.hitAreas || {}, layout: m.layout || {} };
        return;
      } catch { /* try next */ }
    }
  }

  // layout.crop: fraction of the model (from the top) to keep in view — e.g. 0.55 shows
  // a full-body model from head to thighs. The kept part fills the area below the glass panels.
  resize() {
    if (!this.model) return;
    const w = this.stage.clientWidth;
    const h = this.stage.clientHeight;
    if (!w || !h) return; // buddy collapsed (display:none): keep the last canvas and scale
    // Pixi's resizeTo only follows window resizes; the stage also changes size when the
    // buddy switches between home hero, compact dock, and expanded window.
    this.app?.resize?.();
    const phone = this.stage.closest('.phone');
    const isMax = !!phone?.classList.contains('buddy-max');
    const isHero = !isMax && phone?.dataset.view === 'home';
    // Expanded: head-to-chest (windowCrop). Home hero: upper body (heroCrop).
    // Sub-tab dock: tight face close-up pulled up past the model's empty top margin (dockCrop).
    const {
      windowCrop = 0.42,
      heroCrop = 0.46,
      heroOffsetY = -0.02,
      dockCrop = 0.21,
      dockOffsetY = -0.08,
    } = this.map.layout || {};
    const crop = isMax ? windowCrop : isHero ? heroCrop : dockCrop;
    const offsetY = isMax ? 0.06 : isHero ? heroOffsetY : dockOffsetY;
    const widthCap = isMax ? 1.6 : isHero ? 2.4 : 4;
    this._crop = crop;
    const y0 = h * offsetY;
    const s = Math.min((h - y0) / (this.baseH * crop), (w * widthCap) / this.baseW);
    this.model.anchor.set(0.5, 0);
    this.model.scale.set(s);
    this.model.x = w / 2;
    this.model.y = y0;
  }

  setFocus(f) { this.focused = f; this.resize(); }

  _groups() { return Object.keys(this.model?.internalModel?.motionManager?.definitions || {}); }
  _expressions() {
    const defs = this.model?.internalModel?.motionManager?.expressionManager?.definitions || [];
    return defs.map((d) => d.Name ?? d.name).filter(Boolean);
  }
  _pickGroup(candidates) {
    const groups = this._groups();
    for (const c of candidates) {
      const g = groups.find((x) => x.toLowerCase() === String(c).toLowerCase());
      if (g) return g;
    }
    return null;
  }

  setEmotion(e) {
    if (!this.model) return;
    this.emotion = e;
    const m = this.map.emotions[e] || {};
    const exp = m.expression ?? this._expressions().find((n) => n.toLowerCase().includes(e));
    if (exp != null) Promise.resolve(this.model.expression(exp)).catch(() => {});
    if (m.motion) Promise.resolve(this.model.motion(m.motion[0], m.motion[1])).catch(() => {});
  }

  playMotion(name) {
    if (!this.model) return;
    const group = this._pickGroup(this.map.motions[name] || DEFAULT_MOTIONS[name] || [name]);
    if (group) Promise.resolve(this.model.motion(group, undefined, 3 /* FORCE */)).catch(() => {});
  }

  _local(x, y) { const r = this.canvas.getBoundingClientRect(); return { x: x - r.left, y: y - r.top, r }; }

  hitTest(x, y) {
    if (!this.model) return null;
    const p = this._local(x, y);
    const hits = this.model.hitTest(p.x, p.y) || [];
    for (const name of hits) {
      if (this.map.hitAreas[name]) return this.map.hitAreas[name];
      return /head|face/i.test(name) ? 'head' : 'body';
    }
    const b = this.model.getBounds();
    // Fall back to a slimmer box so empty canvas corners still count as "empty space".
    const inset = b.width * 0.22;
    if (p.x < b.x + inset || p.x > b.x + b.width - inset || p.y < b.y || p.y > b.y + b.height) return null;
    return (p.y - b.y) / (b.height * (this._crop || this.map.layout?.windowCrop || 0.42)) < 0.5 ? 'head' : 'body';
  }

  getHeadAnchor() {
    const b = this.model.getBounds();
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + b.x + b.width / 2, y: r.top + b.y + b.height * 0.05, w: b.width * 0.5 };
  }

  lookAt(x, y) {
    if (!this.model) return;
    const p = this._local(x, y);
    this.model.focus(p.x, p.y);
  }

  destroy() {
    this._ro?.disconnect();
    try { this.app?.destroy(false, { children: true }); } catch { /* ignore */ }
    this.canvas?.remove();
    this.model = null;
    this.app = null;
  }
}
