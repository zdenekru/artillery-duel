// Zoom + pan for the game view (used on touch screens: pinch to zoom, drag to pan).
// x, y = top-left corner of the visible part of the world, z = zoom (1 = whole map).
// The HUD is not affected; only the world is magnified.

import { W, H } from './config.js';

export const MAX_ZOOM = 3;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Camera {
  constructor() {
    this.reset();
  }

  reset() {
    this.z = 1;
    this.x = 0;
    this.y = 0;
    this.goal = null;          // {x, y} world point to glide towards (centre of view)
  }

  get zoomed() { return this.z > 1.001; }

  clamp() {
    this.z = clamp(this.z, 1, MAX_ZOOM);
    this.x = clamp(this.x, 0, W - W / this.z);
    this.y = clamp(this.y, 0, H - H / this.z);
  }

  // Screen (canvas pixel) -> world pixel.
  toWorld(sx, sy) {
    return { x: this.x + sx / this.z, y: this.y + sy / this.z };
  }

  // Set zoom so that world point (wx, wy) ends up at screen point (sx, sy).
  place(z, wx, wy, sx, sy) {
    this.z = clamp(z, 1, MAX_ZOOM);
    this.x = wx - sx / this.z;
    this.y = wy - sy / this.z;
    this.clamp();
    this.goal = null;
  }

  panBy(dsx, dsy) {
    this.x -= dsx / this.z;
    this.y -= dsy / this.z;
    this.clamp();
    this.goal = null;
  }

  // Glide so that (wx, wy) is in the centre (only matters when zoomed in).
  follow(wx, wy) {
    if (this.zoomed) this.goal = { x: wx, y: wy };
  }

  update(dt) {
    if (!this.goal || !this.zoomed) { this.goal = null; return; }
    const tx = this.goal.x - W / this.z / 2, ty = this.goal.y - H / this.z / 2;
    const k = 1 - Math.exp(-dt * 6);
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k;
    const ox = this.x, oy = this.y;
    this.clamp();
    if (Math.abs(tx - this.x) < 0.5 && Math.abs(ty - this.y) < 0.5) this.goal = null;
    else if (ox !== this.x && oy !== this.y) this.goal = null;   // pinned in a corner
  }
}
