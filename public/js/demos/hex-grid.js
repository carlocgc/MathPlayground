import { v2, f } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const S3 = Math.sqrt(3);
const cube = (q, r) => ({ q, r, s: -q - r });
const toPixel = (h, size) => v2(size * (S3 * h.q + S3 / 2 * h.r), size * 1.5 * h.r);
const dist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.s - b.s)) / 2;
function round(h) { // round each, then fix the coordinate with the largest rounding error so q + r + s = 0
  let q = Math.round(h.q), r = Math.round(h.r), s = Math.round(h.s);
  const dq = Math.abs(q - h.q), dr = Math.abs(r - h.r), ds = Math.abs(s - h.s);
  if (dq > dr && dq > ds) q = -r - s; else if (dr > ds) r = -q - s; else s = -q - r;
  return { q: q + 0, r: r + 0, s: s + 0 };
}
const fromPixel = (p, size) => cube((S3 / 3 * p.x - p.y / 3) / size, (2 / 3 * p.y) / size);
const line = (a, b) => { const n = dist(a, b); return Array.from({ length: n + 1 }, (_, i) => { const t = n ? i / n : 0; return round(cube(a.q + (b.q - a.q) * t + 1e-6, a.r + (b.r - a.r) * t + 1e-6)); }); };
const ring = (c, k) => { const out = []; for (let q = -k; q <= k; q++) for (let r = Math.max(-k, -q - k); r <= Math.min(k, -q + k); r++) { const h = cube(c.q + q, c.r + r); if (dist(c, h) === k) out.push(h); } return out; };
const key = (h) => `${h.q},${h.r}`;
const fmt = (h) => `(${h.q}, ${h.r}, ${h.s})`;

export default {
  dim: '2d',
  hint: 'Drag A and B. Each hex shows its cube coordinates (q, r, s).',
  description: `
<p>Hex grids give six equal neighbours and no diagonal ambiguity, which is why strategy and board games love them. The trick that makes the maths easy: <b>cube coordinates</b>.</p>
<h4>Cube coordinates</h4>
<p>Give each hex three numbers <code>(q, r, s)</code> with <code>q + r + s = 0</code>. Each step to a neighbour changes two of them by ±1. Store only <code>q, r</code> (axial) and compute <code>s = -q - r</code>.</p>
<h4>Distance</h4>
<pre>dist = (|Δq| + |Δr| + |Δs|) / 2</pre>
<h4>Hex ↔ pixel (pointy-top)</h4>
<pre>x = size (√3·q + √3/2·r)      q = (√3/3·x - y/3) / size
y = size (3/2·r)              r = (2/3·y) / size</pre>
<p>Going from pixel to hex gives fractional coordinates. <b>Cube rounding</b>: round all three, then recompute the one that moved most from the other two so the sum stays 0.</p>
<h4>Lines and rings</h4>
<p>A line is <code>dist + 1</code> evenly spaced lerps between the two cube coordinates, each rounded. A ring of radius k is every hex at distance k. Range, line of sight and area-of-effect all build on these.</p>`,
  params: [
    { key: 'A', label: 'A (world)', type: 'vec2', value: v2(-5, -3) },
    { key: 'B', label: 'B (world)', type: 'vec2', value: v2(6, 4) },
    { key: 'size', label: 'Hex size', type: 'number', value: 1.3, min: 0.6, max: 3, step: 0.05 },
    { key: 'radius', label: 'Grid radius', type: 'number', value: 6, min: 2, max: 12, step: 1 },
    { key: 'ring', label: 'Ring around A', type: 'number', value: 2, min: 0, max: 6, step: 1 },
    { key: 'coords', label: 'Show coords', type: 'bool', value: true },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.p.A, (v) => api.setParam('A', v), C.a);
    view.handle(() => s.p.B, (v) => api.setParam('B', v), C.b);
    const corners = (c, size) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 30); return v2(c.x + size * Math.cos(a), c.y + size * Math.sin(a)); });

    return {
      reset(p) { s.p = p; s.t = 0; },
      step(p, dt) { s.t += dt; },
      draw(p) {
        s.p = p;
        const A = round(fromPixel(p.A, p.size)), B = round(fromPixel(p.B, p.size)), L = line(A, B);
        const onLine = new Set(L.map(key)), onRing = new Set(ring(A, p.ring).map(key));
        const walker = L[Math.floor(s.t * 4) % L.length];
        view.clear();
        const N = p.radius;
        for (let q = -N; q <= N; q++) for (let r = Math.max(-N, -q - N); r <= Math.min(N, -q + N); r++) {
          const h = cube(q, r), c = toPixel(h, p.size), k = key(h);
          const fill = k === key(A) ? 'rgba(95,179,255,.55)' : k === key(B) ? 'rgba(255,200,87,.55)' : onLine.has(k) ? 'rgba(199,146,234,.3)' : null;
          view.poly(corners(c, p.size * 0.97), { fill, stroke: onRing.has(k) ? C.good : '#2c3140', width: onRing.has(k) ? 2.5 : 1 });
          if (p.coords && p.size >= 1) view.text(c, `${q},${r},${-q - r || 0}`, '#56607a', -16, 4, '10px ui-monospace, monospace');
        }
        if (s.t > 0 && walker) view.circle(toPixel(walker, p.size), 0.35 * p.size, { fill: C.text });
        view.point(p.A, C.a, 'A', 4); view.point(p.B, C.b, 'B', 4);
      },
      readout(p) {
        const fa = fromPixel(p.A, p.size), A = round(fa), B = round(fromPixel(p.B, p.size));
        return `A pixel ${`(${f(p.A.x)}, ${f(p.A.y)})`} → fractional (${f(fa.q)}, ${f(fa.r)}, ${f(fa.s)}) → rounded <b>${fmt(A)}</b>
B = <b>${fmt(B)}</b>
distance = (|${A.q - B.q}| + |${A.r - B.r}| + |${A.s - B.s}|) / 2 = <b>${dist(A, B)}</b>   line has ${dist(A, B) + 1} hexes
ring of radius ${p.ring} around A: ${p.ring ? 6 * p.ring : 1} hexes`;
      },
    };
  },
};
