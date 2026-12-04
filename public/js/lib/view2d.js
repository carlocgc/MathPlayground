// Canvas 2D drawing in world units, y-up (like most game math), origin at centre.
// All draw calls take world coordinates; sizes in px are noted as such.
import { frameSize } from './frame.js';

export const C = { x: '#ff6b6b', y: '#5fd38a', a: '#5fb3ff', b: '#ffc857', c: '#c792ea', muted: '#56607a', text: '#dfe3ec', good: '#5fd38a', bad: '#ff6b6b' };

export class View2D {
  constructor(host, span = 20) {
    this.span = span; // world units visible across the shorter side
    this.host = host;
    this.canvas = document.createElement('canvas');
    host.append(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.handles = [];
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.bindPointer();
  }

  resize() {
    const prev = this.size, dpr = devicePixelRatio || 1;
    this.size = frameSize(this.host, prev);
    if (prev && prev.w === this.size.w && prev.h === this.size.h) return; // stage shrank: clip, don't rescale
    this.w = this.size.w; this.h = this.size.h;
    this.canvas.style.height = `${this.h}px`;
    this.canvas.width = Math.max(1, this.w * dpr); this.canvas.height = Math.max(1, this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.scale = Math.min(this.w, this.h) / this.span;
  }

  sx(p) { return { x: this.w / 2 + p.x * this.scale, y: this.h / 2 - p.y * this.scale }; }
  world(x, y) { return { x: (x - this.w / 2) / this.scale, y: (this.h / 2 - y) / this.scale }; }

  clear() {
    const { ctx, w, h } = this;
    ctx.fillStyle = '#0d0f14'; ctx.fillRect(0, 0, w, h);
    const tl = this.world(0, 0), br = this.world(w, h);
    ctx.lineWidth = 1;
    for (let x = Math.ceil(tl.x); x <= br.x; x++) this.#gl(this.sx({ x, y: 0 }).x, true, x === 0);
    for (let y = Math.ceil(br.y); y <= tl.y; y++) this.#gl(this.sx({ x: 0, y }).y, false, y === 0);
  }
  #gl(v, vertical, axis) {
    const { ctx } = this;
    ctx.strokeStyle = axis ? '#3a4155' : '#1c2029';
    ctx.beginPath();
    if (vertical) { ctx.moveTo(v, 0); ctx.lineTo(v, this.h); } else { ctx.moveTo(0, v); ctx.lineTo(this.w, v); }
    ctx.stroke();
  }

  line(a, b, color = C.muted, width = 2, dash) {
    const { ctx } = this, A = this.sx(a), B = this.sx(b);
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash || []);
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
    ctx.setLineDash([]);
  }

  arrow(from, to, color = C.a, label, width = 2.5) {
    const { ctx } = this, A = this.sx(from), B = this.sx(to);
    const ang = Math.atan2(B.y - A.y, B.x - A.x), len = Math.hypot(B.x - A.x, B.y - A.y), head = Math.min(12, len * 0.4);
    this.line(from, to, color, width);
    if (len > 1) {
      ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(B.x, B.y);
      ctx.lineTo(B.x - head * Math.cos(ang - 0.4), B.y - head * Math.sin(ang - 0.4));
      ctx.lineTo(B.x - head * Math.cos(ang + 0.4), B.y - head * Math.sin(ang + 0.4));
      ctx.fill();
    }
    if (label) this.text(to, label, color, 8, -8);
  }

  circle(c, r, { fill, stroke, width = 2, px = false } = {}) {
    const { ctx } = this, S = this.sx(c);
    ctx.beginPath(); ctx.arc(S.x, S.y, px ? r : r * this.scale, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }

  point(p, color = C.text, label, r = 5) {
    this.circle(p, r, { fill: color, px: true });
    if (label) this.text(p, label, color, 8, -8);
  }

  poly(pts, { fill, stroke, width = 2 } = {}) {
    const { ctx } = this;
    ctx.beginPath();
    pts.forEach((p, i) => { const S = this.sx(p); i ? ctx.lineTo(S.x, S.y) : ctx.moveTo(S.x, S.y); });
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }

  // Pie slice: centre, facing angle (rad, CCW from +x), half-angle (rad), radius (world).
  wedge(c, angle, half, radius, style) {
    const pts = [c];
    for (let i = 0; i <= 32; i++) {
      const a = angle - half + (2 * half * i) / 32;
      pts.push({ x: c.x + Math.cos(a) * radius, y: c.y + Math.sin(a) * radius });
    }
    this.poly(pts, style);
  }

  text(p, str, color = C.text, dx = 0, dy = 0, font = '13px ui-monospace, Consolas, monospace') {
    const { ctx } = this, S = this.sx(p);
    ctx.font = font; ctx.fillStyle = color; ctx.fillText(str, S.x + dx, S.y + dy);
  }

  // Per-pixel image: fn(worldPos) returns [r, g, b] (0..255) or null for transparent.
  // Evaluated once per `step`×`step` screen block and scaled up, so it stays cheap enough per frame.
  field(fn, step = 4) {
    const cols = Math.ceil(this.w / step), rows = Math.ceil(this.h / step);
    this.off ??= document.createElement('canvas');
    if (this.off.width !== cols || this.off.height !== rows) { this.off.width = cols; this.off.height = rows; this.img = null; }
    const oc = this.off.getContext('2d');
    this.img ??= oc.createImageData(cols, rows);
    const d = this.img.data;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const c = fn(this.world((i + 0.5) * step, (j + 0.5) * step)), k = (j * cols + i) * 4;
      if (c) { d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255; } else d[k + 3] = 0;
    }
    oc.putImageData(this.img, 0, 0);
    this.ctx.drawImage(this.off, 0, 0, cols * step, rows * step);
  }

  // Draggable point. get() returns world pos, set(pos) receives the new one.
  handle(get, set, color = C.text) { this.handles.push({ get, set, color }); }

  render() { // called after the demo's draw(): handles on top
    for (const h of this.handles) this.circle(h.get(), 9, { stroke: h.color, width: 1.5, px: true });
  }

  bindPointer() {
    const c = this.canvas;
    const hit = (e) => {
      const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      let best = null, bd = 16;
      for (const h of this.handles) { const S = this.sx(h.get()), d = Math.hypot(S.x - x, S.y - y); if (d < bd) { bd = d; best = h; } }
      return { h: best, pos: this.world(x, y) };
    };
    c.onpointerdown = (e) => { const { h } = hit(e); if (h) { this.drag = h; c.setPointerCapture(e.pointerId); } };
    c.onpointermove = (e) => {
      const { h, pos } = hit(e);
      if (this.drag) this.drag.set({ x: +pos.x.toFixed(2), y: +pos.y.toFixed(2) });
      c.style.cursor = this.drag || h ? 'grab' : 'default';
    };
    c.onpointerup = c.onpointercancel = () => { this.drag = null; };
  }

  dispose() { this.ro.disconnect(); this.canvas.remove(); }
}
