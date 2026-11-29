// Touch controls for phones and tablets.
//
// - The on-screen bar (#touch in index.html) presses the same virtual keys as
//   the keyboard: data-hold buttons act like a held key (angle, power, drive),
//   data-press buttons like a single key press (fire, weapon, unit, pause).
// - Dragging a finger on the game screen aims: the direction from your unit
//   sets the angle, the distance sets the power. Tapping one of your own units
//   selects it.

import { W, H, AIM_RANGE } from './config.js';

export class TouchControls {
  constructor({ bar, canvas, input, sfx, getGame, canAim, onLayout }) {
    this.bar = bar;
    this.canvas = canvas;
    this.input = input;
    this.sfx = sfx;
    this.getGame = getGame;
    this.canAim = canAim;
    this.onLayout = onLayout;
    this.active = false;       // touch mode switched on (first touch or coarse pointer)
    this.aim = null;           // {x, y} finger position in game pixels while aiming
    this.aimPointer = null;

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

  wireBar() {
    const release = b => {
      if (!b.classList.contains('held')) return;
      b.classList.remove('held');
      this.input.keys.delete(b.dataset.hold);
    };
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
        if (!this.input.enabled()) return;
        this.input.onPress?.(b.dataset.press, { shiftKey: false, preventDefault() {} });
      });
      // Keyboard / screen reader activation.
      b.addEventListener('click', e => {
        if (e.detail !== 0) return;
        if (this.input.enabled()) this.input.onPress?.(b.dataset.press, { shiftKey: false, preventDefault() {} });
      });
    }

    const fs = this.bar.querySelector('#fs-btn');
    const root = document.documentElement;
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    if (!request || !(document.fullscreenEnabled || document.webkitFullscreenEnabled)) {
      fs.hidden = true;
    } else {
      fs.addEventListener('click', async () => {
        try {
          if (document.fullscreenElement || document.webkitFullscreenElement) {
            await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
          } else {
            await request.call(root);
            await screen.orientation?.lock?.('landscape');
          }
        } catch { /* not allowed on this device - fine */ }
      });
    }
  }

  toGame(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  }

  wireCanvas() {
    const c = this.canvas;
    c.addEventListener('pointerdown', e => {
      // Mouse drag-aiming only in touch mode (e.g. ?touch=1 for testing on a PC).
      if (!this.active || this.aimPointer !== null || !this.canAim()) return;
      const g = this.getGame(), pt = this.toGame(e);
      const own = g.units.find(u => u.alive && u.player === g.cur &&
        Math.abs(pt.x - u.x) <= u.def.w / 2 + 5 && pt.y >= u.y - u.def.h - 7 && pt.y <= u.y + 5);
      if (own && own !== g.activeUnit) { g.selectUnit(own); return; }
      if (own) return;                       // tapping the active unit does nothing
      this.aimPointer = e.pointerId;
      c.setPointerCapture?.(e.pointerId);
      this.aimAt(pt);
    });
    c.addEventListener('pointermove', e => {
      if (e.pointerId !== this.aimPointer) return;
      if (!this.canAim()) { this.endAim(); return; }
      this.aimAt(this.toGame(e));
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      c.addEventListener(ev, e => { if (e.pointerId === this.aimPointer) this.endAim(); });
    }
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

  endAim() {
    this.aimPointer = null;
    this.aim = null;
  }

  // Called every frame from the main loop.
  update(visible, idle) {
    if (this.bar.hidden === visible) {
      this.bar.hidden = !visible;
      if (!visible) this.releaseAll();
      this.onLayout();
    }
    this.bar.classList.toggle('idle', idle);
    if (idle && this.aimPointer !== null) this.endAim();
  }

  releaseAll() {
    for (const b of this.bar.querySelectorAll('button.held')) {
      b.classList.remove('held');
      this.input.keys.delete(b.dataset.hold);
    }
    this.endAim();
  }
}
