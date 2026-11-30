// Touch controls for phones and tablets.
//
// - The on-screen buttons (#touch in index.html) press the same virtual keys
//   as the keyboard: data-hold buttons act like a held key (angle, power,
//   drive), data-press buttons like a single key press (fire, weapon, unit, pause).
// - One finger on the game screen during your turn aims: the direction from
//   your unit sets the angle, the distance sets the power. Tapping one of your
//   own units selects it. When it is not your turn, one finger pans the view.
// - Two fingers pinch to zoom and pan. (Mouse wheel zooms too, for testing.)

import { W, H, AIM_RANGE } from './config.js';

export class TouchControls {
  constructor({ bar, canvas, input, sfx, renderer, getGame, canView, canAim, onLayout }) {
    this.bar = bar;
    this.canvas = canvas;
    this.input = input;
    this.sfx = sfx;
    this.renderer = renderer;
    this.camera = renderer.camera;
    this.getGame = getGame;
    this.canView = canView;
    this.canAim = canAim;
    this.onLayout = onLayout;
    this.active = false;       // touch mode switched on (first touch or coarse pointer)
    this.aim = null;           // {x, y} finger position in world pixels while aiming
    this.pointers = new Map(); // pointerId -> {x, y} in screen (canvas) pixels
    this.gesture = null;       // 'aim' | 'pan' | 'pinch' | 'tap'

    const coarse = matchMedia?.('(pointer: coarse)');
    if (coarse?.matches || new URLSearchParams(location.search).has('touch')) this.enable();
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.enable(); }, true);

    this.wireBar();
    this.wireCanvas();
  }

  enable() {
    if (this.active) return;
    this.active = true;
    document.documentElement.classList.add('touch');
    this.onLayout();
  }

  // ------------------------------------------------------------ fullscreen

  get fullscreen() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }

  async enterFullscreen() {
    const root = document.documentElement;
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    if (!request || this.fullscreen) return;
    try {
      await request.call(root, { navigationUI: 'hide' });
      await screen.orientation?.lock?.('landscape');
    } catch { /* not allowed on this device (e.g. iPhone Safari) - fine */ }
  }

  async toggleFullscreen() {
    if (!this.fullscreen) return this.enterFullscreen();
    try { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch { /* ignore */ }
  }

  // ------------------------------------------------------------ buttons

  wireBar() {
    const release = b => {
      if (!b.classList.contains('held')) return;
      b.classList.remove('held');
      this.input.keys.delete(b.dataset.hold);
    };
    const press = code => this.input.onPress?.(code, { shiftKey: false, preventDefault() {} });
    for (const b of this.bar.querySelectorAll('button[data-hold]')) {
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        this.sfx.ensure();
        if (!this.input.enabled()) return;
        b.setPointerCapture?.(e.pointerId);
        b.classList.add('held');
        this.input.keys.add(b.dataset.hold);
      });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => release(b));
      b.addEventListener('contextmenu', e => e.preventDefault());
    }
    for (const b of this.bar.querySelectorAll('button[data-press]')) {
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        this.sfx.ensure();
        if (this.input.enabled()) press(b.dataset.press);
      });
      // Keyboard / screen reader activation.
      b.addEventListener('click', e => {
        if (e.detail === 0 && this.input.enabled()) press(b.dataset.press);
      });
    }

    const fs = this.bar.querySelector('#fs-btn');
    const root = document.documentElement;
    if (!(root.requestFullscreen || root.webkitRequestFullscreen) ||
        !(document.fullscreenEnabled || document.webkitFullscreenEnabled)) {
      fs.hidden = true;
    } else {
      fs.addEventListener('click', () => this.toggleFullscreen());
    }
  }

  // ------------------------------------------------------------ game screen

  toScreen(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  }

  wireCanvas() {
    const c = this.canvas, cam = this.camera;

    c.addEventListener('pointerdown', e => {
      // Mouse works too in touch mode (e.g. ?touch=1 for testing on a PC).
      if (!this.active || !this.canView()) return;
      c.setPointerCapture?.(e.pointerId);
      const s = this.toScreen(e);
      this.pointers.set(e.pointerId, s);
      this.renderer.cameraHeld = true;

      if (this.pointers.size === 1) {
        this.last = s;
        this.gesture = 'pan';
        if (!this.canAim()) return;
        const g = this.getGame(), pt = cam.toWorld(s.x, s.y);
        const own = g.units.find(u => u.alive && u.player === g.cur &&
          Math.abs(pt.x - u.x) <= u.def.w / 2 + 5 && pt.y >= u.y - u.def.h - 7 && pt.y <= u.y + 5);
        if (own) {                           // tap a unit of yours to select it
          if (own !== g.activeUnit) g.selectUnit(own);
          this.gesture = 'tap';
          return;
        }
        const u = g.activeUnit;
        this.saved = { unit: u, angle: u.angle, power: u.power };
        this.gesture = 'aim';
        this.aimAt(pt);
      } else if (this.pointers.size === 2) {
        // Second finger: this is a pinch, so undo any aiming the first finger did.
        if (this.gesture === 'aim') this.restoreAim();
        this.aim = null;
        const [a, b] = [...this.pointers.values()];
        this.pinch = {
          d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)),
          z0: cam.z,
          world: cam.toWorld((a.x + b.x) / 2, (a.y + b.y) / 2),
        };
        this.gesture = 'pinch';
      }
    });

    c.addEventListener('pointermove', e => {
      if (!this.pointers.has(e.pointerId)) return;
      const s = this.toScreen(e);
      this.pointers.set(e.pointerId, s);
      if (this.gesture === 'aim') {
        if (this.canAim()) this.aimAt(cam.toWorld(s.x, s.y));
        else { this.aim = null; this.gesture = 'pan'; this.last = s; }
      } else if (this.gesture === 'pan') {
        if (this.last) cam.panBy(s.x - this.last.x, s.y - this.last.y);
        this.last = s;
      } else if (this.gesture === 'pinch' && this.pointers.size >= 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
        const p = this.pinch;
        cam.place(p.z0 * d / p.d0, p.world.x, p.world.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
      }
    });

    const up = e => {
      if (!this.pointers.delete(e.pointerId)) return;
      if (this.pointers.size === 1 && this.gesture === 'pinch') {
        this.gesture = 'pan';                // keep panning with the finger that is left
        this.last = [...this.pointers.values()][0];
      } else if (this.pointers.size === 0) {
        this.gesture = null;
        this.aim = null;
        this.renderer.cameraHeld = false;
      }
    };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(ev, up);

    c.addEventListener('wheel', e => {
      if (!this.active || !this.canView()) return;
      e.preventDefault();
      const s = this.toScreen(e), w = cam.toWorld(s.x, s.y);
      cam.place(cam.z * Math.exp(-e.deltaY * 0.0015), w.x, w.y, s.x, s.y);
    }, { passive: false });
  }

  aimAt(pt) {
    const g = this.getGame(), u = g.activeUnit;
    if (!u) return;
    const px = u.x, py = u.y - u.def.pivotY;
    const dx = pt.x - px, dy = py - pt.y;
    let angle = Math.atan2(dy, dx) * 180 / Math.PI;
    if (angle < 0) angle = dx >= 0 ? 0 : 180;  // finger below the unit: aim flat
    const power = Math.hypot(dx, dy) / AIM_RANGE * 100;
    g.adjustAngle(angle - u.angle);
    g.adjustPower(power - u.power);
    this.aim = pt;
  }

  restoreAim() {
    const g = this.getGame(), sv = this.saved;
    if (!sv || sv.unit !== g.activeUnit) return;
    g.adjustAngle(sv.angle - sv.unit.angle);
    g.adjustPower(sv.power - sv.unit.power);
  }

  // Called every frame from the main loop.
  update(visible, idle) {
    if (this.bar.hidden === visible) {
      this.bar.hidden = !visible;
      if (!visible) this.releaseAll();
      this.onLayout();
    }
    this.bar.classList.toggle('idle', idle);
    if (this.gesture === 'aim' && !this.canAim()) { this.aim = null; this.gesture = 'pan'; this.last = null; }
  }

  releaseAll() {
    for (const b of this.bar.querySelectorAll('button.held')) {
      b.classList.remove('held');
      this.input.keys.delete(b.dataset.hold);
    }
    this.pointers.clear();
    this.gesture = null;
    this.aim = null;
    this.renderer.cameraHeld = false;
  }
}
