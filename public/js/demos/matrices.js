import { v2, rad, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

// 3×3 matrices, row-major [m0 m1 m2 / m3 m4 m5 / m6 m7 m8].
const mul = (A, B) => [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]));
const apply = (M, v, w) => v2(M[0] * v.x + M[1] * v.y + M[2] * w, M[3] * v.x + M[4] * v.y + M[5] * w); // w=1 point, w=0 direction
const det = (M) => M[0] * (M[4] * M[8] - M[5] * M[7]) - M[1] * (M[3] * M[8] - M[5] * M[6]) + M[2] * (M[3] * M[7] - M[4] * M[6]);
function inverse(M) { // adjugate / determinant
  const d = det(M);
  if (Math.abs(d) < 1e-9) return null;
  const [a, b, c, e, g, h, i, j, k] = M;
  return [g * k - h * j, c * j - b * k, b * h - c * g, h * i - e * k, a * k - c * i, c * e - a * h, e * j - g * i, b * i - a * j, a * g - b * e].map((x) => x / d);
}
const T = (t) => [1, 0, t.x, 0, 1, t.y, 0, 0, 1];
const R = (r) => [Math.cos(r), -Math.sin(r), 0, Math.sin(r), Math.cos(r), 0, 0, 0, 1];
const S = (s) => [s.x, 0, 0, 0, s.y, 0, 0, 0, 1];
const rows = (M, d = 2) => [0, 1, 2].map((r) => `[${[0, 1, 2].map((c) => f(M[r * 3 + c], d).padStart(6)).join(' ')} ]`);

const SHAPE = [v2(-1, -1), v2(1, -1), v2(1.6, 0), v2(1, 1), v2(-1, 1)]; // local space: unit box with a nose on +x

export default {
  dim: '2d',
  hint: 'Drag the sprite and the pick point. Run spins the sprite.',
  description: `
<p>Every engine stores transforms as matrices. In 2D that's a <b>3×3</b> matrix, even though points only have two numbers — the third row and column exist so that translation can be a multiplication too.</p>
<h4>Homogeneous coordinates</h4>
<pre>[x']   [a  b  tx] [x]
[y'] = [c  d  ty] [y]
[w ]   [0  0  1 ] [w]</pre>
<p>A <b>point</b> gets <code>w = 1</code>, so <code>tx, ty</code> are added. A <b>direction</b> (velocity, forward vector, normal) gets <code>w = 0</code>, so it rotates and scales but never moves — "forward" doesn't change when the sprite walks.</p>
<h4>Composition</h4>
<pre>M = T · R · S       // scale, then rotate, then translate</pre>
<p>One matrix holds the whole transform, and parent × child matrices give a hierarchy. (The rotation-matrix demo shows what reordering does.)</p>
<h4>The inverse: world → local</h4>
<p><code>M</code> takes local points to the world. <code>M⁻¹</code> goes back. That answers "did I click this rotated, scaled sprite?": convert the click into the sprite's local space, where the sprite is an axis-aligned box from −1 to 1.</p>
<pre>local = M⁻¹ · [click, 1]
inside = |local.x| ≤ 1 and |local.y| ≤ 1</pre>
<h4>The determinant</h4>
<p><code>det(M)</code> is how much the transform scales <b>area</b>. Negative means mirrored (the winding flips). Zero means it squashes everything onto a line — and has no inverse.</p>`,
  params: [
    { key: 'pos', label: 'Translate', type: 'vec2', value: v2(-2, 1) },
    { key: 'angle', label: 'Rotate (°)', type: 'number', value: 30, min: -180, max: 180, step: 1 },
    { key: 'scl', label: 'Scale', type: 'vec2', value: v2(3, 1.8) },
    { key: 'pick', label: 'Pick point', type: 'vec2', value: v2(2.5, -2) },
    { key: 'spin', label: 'Spin (°/s)', type: 'number', value: 40, min: -180, max: 180, step: 1 },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.p.pos, (v) => api.setParam('pos', v), C.a);
    view.handle(() => s.p.pick, (v) => api.setParam('pick', v), C.b);
    const matrix = (p) => mul(mul(T(p.pos), R(rad(p.angle) + s.spin)), S(p.scl));

    return {
      reset(p) { s.p = p; s.spin = 0; },
      step(p, dt) { s.spin += rad(p.spin) * dt; },
      draw(p) {
        s.p = p;
        const M = matrix(p), Mi = inverse(M), local = Mi && apply(Mi, p.pick, 1), inside = local && Math.abs(local.x) <= 1 && Math.abs(local.y) <= 1;
        view.clear();
        for (let k = -1; k <= 1; k += 0.5) { // the sprite's local grid, carried into the world by M
          view.line(apply(M, v2(k, -1), 1), apply(M, v2(k, 1), 1), '#2c3140', 1);
          view.line(apply(M, v2(-1, k), 1), apply(M, v2(1, k), 1), '#2c3140', 1);
        }
        view.poly(SHAPE.map((q) => apply(M, q, 1)), { fill: inside ? 'rgba(95,211,138,.3)' : 'rgba(95,179,255,.18)', stroke: inside ? C.good : C.a });
        const fwd = apply(M, v2(1, 0), 0), up = apply(M, v2(0, 1), 0); // directions: w = 0, no translation
        view.arrow(p.pos, v2(p.pos.x + fwd.x, p.pos.y + fwd.y), C.x, 'x·M (w=0)');
        view.arrow(p.pos, v2(p.pos.x + up.x, p.pos.y + up.y), C.y, 'y·M');
        view.point(p.pick, inside ? C.good : C.b, local ? `local ${fv(local)}` : 'no inverse', 5);
      },
      readout(p) {
        const M = matrix(p), Mi = inverse(M), d = det(M);
        if (!Mi) return `det(M) = ${f(d, 3)} → <span class="bad">singular: the sprite is squashed flat, no inverse exists</span>`;
        const local = apply(Mi, p.pick, 1), inside = Math.abs(local.x) <= 1 && Math.abs(local.y) <= 1;
        const I = mul(M, Mi), err = Math.max(...I.map((x, i) => Math.abs(x - (i % 4 === 0 ? 1 : 0))));
        const Mr = rows(M), Ir = rows(Mi, 3);
        return `M = T·R·S                      M⁻¹
${Mr[0]}          ${Ir[0]}
${Mr[1]}          ${Ir[1]}
${Mr[2]}          ${Ir[2]}
det(M) = ${f(d)} = area scale${d < 0 ? '  <span class="warn">(negative: mirrored)</span>' : ''}      check M·M⁻¹ = I, max error ${err.toExponential(1)}
local = M⁻¹·[${f(p.pick.x)}, ${f(p.pick.y)}, 1] = ${fv(local)}  → ${inside ? '<span class="good">inside the sprite</span>' : '<span class="bad">outside</span>'}`;
      },
    };
  },
};
