import { v2, add, sub, scale, len, norm, rotate2, clamp, rad, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const OPS = ['union', 'smooth union', 'intersection', 'subtract (box − circle)'];
const sdCircle = (p, c, r) => len(sub(p, c)) - r;
function sdBox(p, c, h, a) {
  const q = rotate2(sub(p, c), -a), d = v2(Math.abs(q.x) - h.x, Math.abs(q.y) - h.y);
  return len(v2(Math.max(d.x, 0), Math.max(d.y, 0))) + Math.min(Math.max(d.x, d.y), 0);
}
function smoothMin(a, b, k) { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); }

export default {
  dim: '2d',
  hint: 'Drag the ray origin and aim point. Colours show distance to the nearest surface.',
  description: `
<p>A <b>signed distance function</b> (SDF) returns, for any point, the distance to the nearest surface: positive outside, negative inside, zero on the edge. Shapes become formulas, and combining them is one line each.</p>
<h4>Primitives</h4>
<pre>circle(p) = |p - c| - r
box(p)    = q = |p| - h
            length(max(q, 0)) + min(max(q.x, q.y), 0)</pre>
<h4>Combining</h4>
<pre>union        = min(a, b)
intersection = max(a, b)
subtract     = max(a, -b)
smooth union = min(a, b) blended over distance k</pre>
<p>Smooth union melts shapes together like clay — impossible with polygons, trivial with SDFs. Used for font rendering, soft shadows, UI shapes, and whole scenes in shaders.</p>
<h4>Raymarching (sphere tracing)</h4>
<pre>t = 0
repeat: d = sdf(origin + dir·t)
        if d &lt; ε: hit
        t += d</pre>
<p>The SDF says a circle of radius <code>d</code> around the point is empty, so the ray can safely jump that far. The circles show each step: big jumps in open space, tiny ones near surfaces. In 3D, the same loop renders an entire scene from one function per pixel.</p>`,
  params: [
    { key: 'cc', label: 'Circle centre', type: 'vec2', value: v2(1.5, 1.5) },
    { key: 'cr', label: 'Circle radius', type: 'number', value: 2.5, min: 0.3, max: 6, step: 0.1 },
    { key: 'bc', label: 'Box centre', type: 'vec2', value: v2(4, -1) },
    { key: 'bh', label: 'Box half size', type: 'vec2', value: v2(2.5, 1.5) },
    { key: 'ba', label: 'Box angle (°)', type: 'number', value: 20, min: -180, max: 180, step: 1 },
    { key: 'op', label: 'Combine', type: 'select', value: OPS[1], options: OPS },
    { key: 'k', label: 'Smoothness k', type: 'number', value: 1.5, min: 0.05, max: 4, step: 0.05 },
    { key: 'O', label: 'Ray origin', type: 'vec2', value: v2(-11, -6) },
    { key: 'aim', label: 'Ray aims at', type: 'vec2', value: v2(2, 0) },
  ],
  create(view, api) {
    const s = {};
    for (const [k, col] of [['O', C.b], ['aim', C.c], ['cc', C.a], ['bc', C.a]]) view.handle(() => (k === 'cc' ? s.cc : s.p[k]), (v) => api.setParam(k, v), col);

    const sdf = (p, q) => {
      const a = sdCircle(q, s.cc, p.cr), b = sdBox(q, p.bc, p.bh, rad(p.ba));
      if (p.op === OPS[0]) return Math.min(a, b);
      if (p.op === OPS[1]) return smoothMin(a, b, p.k);
      if (p.op === OPS[2]) return Math.max(a, b);
      return Math.max(b, -a);
    };
    const march = (p) => {
      const dir = norm(sub(p.aim, p.O)), steps = [];
      let t = 0;
      for (let i = 0; i < 64; i++) {
        const q = add(p.O, scale(dir, t)), d = sdf(p, q);
        steps.push({ q, d, t });
        if (d < 0.01) return { dir, steps, hit: true, t };
        t += d;
        if (t > 60) break;
      }
      return { dir, steps, hit: false, t };
    };

    return {
      reset(p) { s.p = p; s.cc = { ...p.cc }; s.t = 0; },
      step(p, dt) { s.t += dt; s.cc = add(p.cc, v2(Math.cos(s.t * 0.8) * 2.5 - 2.5, Math.sin(s.t * 0.8) * 2)); },
      draw(p) {
        s.p = p;
        view.clear();
        view.field((q) => {
          const d = sdf(p, q), band = 0.78 + 0.22 * Math.cos(d * Math.PI * 4), fade = 0.35 + 0.65 * Math.exp(-Math.abs(d) * 0.18);
          if (Math.abs(d) < 0.06) return [235, 235, 240];
          const base = d > 0 ? [215, 140, 75] : [90, 160, 235];
          return base.map((c) => c * band * fade);
        }, 4);
        const m = march(p);
        for (const st of m.steps) view.circle(st.q, Math.max(Math.abs(st.d), 0.02), { stroke: 'rgba(255,255,255,.45)', width: 1 });
        view.line(p.O, add(p.O, scale(m.dir, m.t)), C.b, 2);
        for (const st of m.steps) view.circle(st.q, 2.5, { fill: C.b, px: true });
        if (m.hit) view.point(add(p.O, scale(m.dir, m.t)), C.bad, 'hit', 5);
        view.point(p.O, C.b, 'origin', 6);
      },
      readout(p) {
        const m = march(p), q = p.O, a = sdCircle(q, s.cc, p.cr), b = sdBox(q, p.bc, p.bh, rad(p.ba));
        const first = m.steps.slice(0, 6).map((st, i) => `#${i} d=${f(st.d)}`).join('  ');
        return `at origin: circle = ${f(a)}   box = ${f(b)}   ${p.op} → <b>${f(sdf(p, q))}</b>
march: ${first}${m.steps.length > 6 ? ' …' : ''}
${m.hit ? `<span class="good">hit</span> after ${m.steps.length} steps at distance ${f(m.t)}, point ${fv(add(p.O, scale(m.dir, m.t)))}` : `<span class="bad">miss</span> after ${m.steps.length} steps`}${m.steps.length > 30 ? '  <span class="warn">grazing the surface: many tiny steps</span>' : ''}`;
      },
    };
  },
};
