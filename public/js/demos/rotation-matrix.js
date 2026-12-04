import { v2, rad, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

// 2D affine matrix: columns (a, b) and (c, d) are where the x and y axes go; (tx, ty) is the translation.
//   | a c tx |
//   | b d ty |
//   | 0 0 1  |
const M = (a, b, c, d, tx = 0, ty = 0) => ({ a, b, c, d, tx, ty });
const T = (t) => M(1, 0, 0, 1, t.x, t.y);
const R = (r) => M(Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r));
const S = (s) => M(s.x, 0, 0, s.y);
const mul = (m, n) => M( // m · n: apply n first, then m
  m.a * n.a + m.c * n.b, m.b * n.a + m.d * n.b,
  m.a * n.c + m.c * n.d, m.b * n.c + m.d * n.d,
  m.a * n.tx + m.c * n.ty + m.tx, m.b * n.tx + m.d * n.ty + m.ty);
const apply = (m, p) => v2(m.a * p.x + m.c * p.y + m.tx, m.b * p.x + m.d * p.y + m.ty);

const SHIP = [v2(1.5, 0), v2(-1, 0.9), v2(-0.5, 0), v2(-1, -0.9)];
const ORDERS = { 'T·R·S (usual)': (t, r, s) => mul(t, mul(r, s)), 'R·T·S (orbits origin)': (t, r, s) => mul(r, mul(t, s)), 'T·S·R (shears)': (t, r, s) => mul(t, mul(s, r)) };

export default {
  dim: '2d',
  hint: 'Drag the probe point (in local space) and the translation.',
  description: `
<p>A rotation is a <b>matrix</b> whose columns say where the x and y axes end up. Multiply any point by it and the point turns with them.</p>
<h4>2D rotation</h4>
<pre>| x' |   | cos θ  -sin θ | | x |
| y' | = | sin θ   cos θ | | y |

x' = x cos θ - y sin θ
y' = x sin θ + y cos θ</pre>
<p>Column 1 <code>(cos θ, sin θ)</code> is the rotated x axis (red), column 2 <code>(-sin θ, cos θ)</code> the rotated y axis (green).</p>
<h4>Combining: translate · rotate · scale</h4>
<p>Scale and rotation are 2×2; translation needs a third column, so games use 3×3 matrices in 2D (4×4 in 3D). Matrices compose by multiplication and apply <b>right to left</b>: <code>T·R·S</code> scales, then rotates, then moves. Change the order and the result changes:</p>
<p><b>R·T·S</b> moves first, then rotates around the world origin — the ship orbits. <b>T·S·R</b> scales after rotating, so a non-uniform scale shears the shape.</p>
<h4>Why matrices</h4>
<p>One matrix holds a whole chain of transforms and applies to thousands of vertices at the same cost. The GPU does exactly this for every vertex.</p>`,
  params: [
    { key: 'angle', label: 'Angle θ (°)', type: 'number', value: 30, min: -180, max: 180, step: 1 },
    { key: 'scale', label: 'Scale', type: 'vec2', value: v2(1.5, 1) },
    { key: 'move', label: 'Translate', type: 'vec2', value: v2(3, 1) },
    { key: 'order', label: 'Order', type: 'select', value: 'T·R·S (usual)', options: Object.keys(ORDERS) },
    { key: 'probe', label: 'Probe (local)', type: 'vec2', value: v2(1.5, 0) },
    { key: 'spin', label: 'Spin (°/s)', type: 'number', value: 60, min: -360, max: 360, step: 1 },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.p.move, (v) => api.setParam('move', v), C.a);
    view.handle(() => apply(s.m, s.p.probe), (v) => { // drag in world, store in local: invert the matrix
      const m = s.m, det = m.a * m.d - m.b * m.c;
      if (Math.abs(det) < 1e-6) return;
      const x = v.x - m.tx, y = v.y - m.ty;
      api.setParam('probe', v2(+((m.d * x - m.c * y) / det).toFixed(2), +((-m.b * x + m.a * y) / det).toFixed(2)));
    }, C.b);
    const build = (p) => ORDERS[p.order](T(p.move), R(s.ang), S(p.scale));

    return {
      reset(p) { s.p = p; s.ang = rad(p.angle); s.m = build(p); },
      step(p, dt) { s.ang += rad(p.spin) * dt; },
      draw(p) {
        s.p = p; s.m = build(p);
        const m = s.m, o = v2(m.tx, m.ty);
        view.clear();
        view.poly(SHIP, { stroke: '#3a4155', width: 1 });
        view.arrow(v2(), v2(1, 0), 'rgba(255,107,107,.35)'); view.arrow(v2(), v2(0, 1), 'rgba(95,211,138,.35)');
        view.poly(SHIP.map((q) => apply(m, q)), { fill: 'rgba(95,179,255,.25)', stroke: C.a });
        view.arrow(o, v2(o.x + m.a, o.y + m.b), C.x, 'col 1');
        view.arrow(o, v2(o.x + m.c, o.y + m.d), C.y, 'col 2');
        view.line(v2(), o, C.muted, 1, [3, 4]);
        view.point(apply(m, p.probe), C.b, `P' ${fv(apply(m, p.probe), 1)}`);
      },
      readout(p) {
        const m = s.m, q = p.probe, w = apply(m, q);
        return `θ = ${f(((s.ang * 180 / Math.PI) % 360 + 540) % 360 - 180, 1)}°   cos θ = ${f(Math.cos(s.ang), 3)}   sin θ = ${f(Math.sin(s.ang), 3)}     order ${p.order}
M = | ${f(m.a, 3).padStart(7)} ${f(m.c, 3).padStart(7)} ${f(m.tx).padStart(6)} |
    | ${f(m.b, 3).padStart(7)} ${f(m.d, 3).padStart(7)} ${f(m.ty).padStart(6)} |
P' = M·P = (${f(m.a, 3)}*${f(q.x)} + ${f(m.c, 3)}*${f(q.y)} + ${f(m.tx)},  ${f(m.b, 3)}*${f(q.x)} + ${f(m.d, 3)}*${f(q.y)} + ${f(m.ty)}) = <b>${fv(w)}</b>`;
      },
    };
  },
};
