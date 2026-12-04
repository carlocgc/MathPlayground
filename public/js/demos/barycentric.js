import { v2, add, sub, cross2, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const RGB = [[255, 107, 107], [95, 211, 138], [95, 179, 255]];

// Weights of p relative to triangle a, b, c: each is the area of the sub-triangle opposite that vertex / total area.
function bary(p, a, b, c) {
  const area = cross2(sub(b, a), sub(c, a));
  if (Math.abs(area) < 1e-9) return null;
  const wa = cross2(sub(b, p), sub(c, p)) / area, wb = cross2(sub(c, p), sub(a, p)) / area;
  return { wa, wb, wc: 1 - wa - wb, area };
}
const mixRGB = (w) => RGB[0].map((_, i) => Math.round(Math.max(0, Math.min(255, w.wa * RGB[0][i] + w.wb * RGB[1][i] + w.wc * RGB[2][i]))));

export default {
  dim: '2d',
  hint: 'Drag the corners and P.',
  description: `
<p><b>Barycentric coordinates</b> describe a point by how much of each triangle corner it contains. They answer "is this point inside?" and "what value should it have here?" — the GPU uses them for every pixel of every triangle.</p>
<h4>Weights from areas</h4>
<pre>area(a,b,c) = cross(b - a, c - a) / 2
wA = area(P, B, C) / area(A, B, C)
wB = area(P, C, A) / area(A, B, C)
wC = 1 - wA - wB
P = wA·A + wB·B + wC·C</pre>
<p>Each weight is the share of the sub-triangle <i>opposite</i> that corner. At corner A, wA = 1; on the far edge, wA = 0.</p>
<h4>Inside test</h4>
<p>P is inside exactly when all three weights are ≥ 0. Each weight's sign is an edge test: which side of that edge P is on (the 2D cross product again). Rasterisers test millions of pixels this way.</p>
<h4>Interpolation</h4>
<pre>value(P) = wA·value(A) + wB·value(B) + wC·value(C)</pre>
<p>Colours, UVs, normals, depth: anything stored per vertex is blended across the face with these weights. The triangle is shaded exactly this way, per pixel.</p>
<h4>Winding</h4>
<p>The signed area is positive for counter-clockwise corners, negative for clockwise — the same winding the triangle-normal demo uses for culling. The weights still work either way.</p>`,
  params: [
    { key: 'A', label: 'A', type: 'vec2', value: v2(-7, -5) },
    { key: 'B', label: 'B', type: 'vec2', value: v2(7, -3) },
    { key: 'C', label: 'C', type: 'vec2', value: v2(-1, 6) },
    { key: 'P', label: 'P', type: 'vec2', value: v2(0, -1) },
  ],
  create(view, api) {
    const s = {};
    for (const [k, col] of [['A', C.bad], ['B', C.good], ['C', C.a]]) view.handle(() => s.p[k], (v) => api.setParam(k, v), col);
    view.handle(() => s.P, (v) => api.setParam('P', v), C.text);

    return {
      reset(p) { s.p = p; s.P = { ...p.P }; s.t = 0; },
      step(p, dt) { s.t += dt; s.P = add(p.P, v2(Math.sin(s.t * 0.8) * 6, Math.sin(s.t * 1.3) * 4)); },
      draw(p) {
        s.p = p;
        view.clear();
        view.field((q) => { const w = bary(q, p.A, p.B, p.C); return w && w.wa >= 0 && w.wb >= 0 && w.wc >= 0 ? mixRGB(w) : null; }, 3);
        view.poly([p.A, p.B, p.C], { stroke: C.text, width: 1.5 });
        for (const k of ['A', 'B', 'C']) view.line(s.P, p[k], 'rgba(13,15,20,.8)', 1.5, [4, 3]);
        const w = bary(s.P, p.A, p.B, p.C);
        [['A', C.bad], ['B', C.good], ['C', C.a]].forEach(([k, col]) => view.point(p[k], col, k, 6));
        if (w) { const c = mixRGB(w); view.circle(s.P, 8, { fill: `rgb(${c})`, stroke: '#fff', width: 2, px: true }); view.text(s.P, `(${f(w.wa)}, ${f(w.wb)}, ${f(w.wc)})`, C.text, 12, -10); }
      },
      readout(p) {
        const w = bary(s.P, p.A, p.B, p.C);
        if (!w) return '<span class="bad">degenerate triangle: zero area</span>';
        const inside = w.wa >= 0 && w.wb >= 0 && w.wc >= 0, uv = v2(w.wb, w.wc); // UVs A=(0,0), B=(1,0), C=(0,1)
        const re = add(add(v2(w.wa * p.A.x, w.wa * p.A.y), v2(w.wb * p.B.x, w.wb * p.B.y)), v2(w.wc * p.C.x, w.wc * p.C.y));
        return `signed area ×2 = cross(B - A, C - A) = ${f(w.area)}  → ${w.area > 0 ? 'counter-clockwise' : 'clockwise'}
wA = ${f(w.wa, 3)}   wB = ${f(w.wb, 3)}   wC = 1 - wA - wB = ${f(w.wc, 3)}   → ${inside ? '<span class="good">inside</span>' : `<span class="bad">outside</span> (${['wA', 'wB', 'wC'].filter((_, i) => [w.wa, w.wb, w.wc][i] < 0).join(', ')} &lt; 0)`}
check: wA·A + wB·B + wC·C = ${fv(re)} = P ${fv(s.P)}
interpolated colour rgb(${mixRGB(w).join(', ')})   UV (A=(0,0), B=(1,0), C=(0,1)) = ${fv(uv, 3)}`;
      },
    };
  },
};
