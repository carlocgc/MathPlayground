import { v2, add, sub, scale, lerp, len, norm, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const KEYS = ['P0', 'P1', 'P2', 'P3'];
const MODES = ['Bezier (cubic)', 'Catmull-Rom'];

// Cubic Bezier and its derivative (Bernstein form).
const bez = (P, t) => { const u = 1 - t; return add(add(scale(P[0], u * u * u), scale(P[1], 3 * u * u * t)), add(scale(P[2], 3 * u * t * t), scale(P[3], t * t * t))); };
const bezD = (P, t) => { const u = 1 - t; return add(add(scale(sub(P[1], P[0]), 3 * u * u), scale(sub(P[2], P[1]), 6 * u * t)), scale(sub(P[3], P[2]), 3 * t * t)); };
// Catmull-Rom segment between p1 and p2, with neighbours p0 and p3.
const cr = (p0, p1, p2, p3, t) => scale(add(add(scale(p1, 2), scale(sub(p2, p0), t)), add(scale(add(add(scale(p0, 2), scale(p1, -5)), sub(scale(p2, 4), p3)), t * t), scale(add(sub(scale(p1, 3), p0), sub(p3, scale(p2, 3))), t * t * t))), 0.5);
// Whole Catmull-Rom chain through all 4 points: t in [0,1] spans 3 segments; ends duplicate their point.
const chain = (P, t) => {
  const n = P.length - 1, x = Math.min(t * n, n - 1e-9), i = Math.floor(x), q = (k) => P[Math.max(0, Math.min(n, k))];
  return cr(q(i - 1), q(i), q(i + 1), q(i + 2), x - i);
};

export default {
  dim: '2d',
  hint: 'Drag the four control points.',
  description: `
<p>Splines are how games describe smooth paths: camera rails, racing lines, patrol routes, projectile arcs, UI animation curves, roads.</p>
<h4>Cubic Bezier</h4>
<pre>B(t) = (1-t)³P0 + 3(1-t)²t P1 + 3(1-t)t² P2 + t³P3</pre>
<p>Starts at P0, ends at P3, and is <i>pulled toward</i> P1 and P2 without passing through them. The grey lines show <b>De Casteljau's construction</b>: lerp between neighbouring points, then lerp the results, three times — the curve is nested lerps.</p>
<h4>Catmull-Rom</h4>
<pre>tangent at Pi = (Pi+1 - Pi-1) / 2</pre>
<p>Passes <i>through</i> every point, with each tangent set by the neighbours. Ideal when a designer places waypoints and the path must hit them.</p>
<h4>t is not distance</h4>
<p>Moving <code>t</code> at a constant rate makes the object speed up where points are far apart and crawl where they bunch. For constant speed, build an <b>arc-length table</b> (sample the curve, accumulate distances) and look up <code>t</code> from distance travelled — toggle <i>Constant speed</i>.</p>
<h4>Facing along the path</h4>
<p>The derivative <code>B'(t)</code> is the velocity: normalise it for the direction the object should face.</p>`,
  params: [
    { key: 'P0', label: 'P0', type: 'vec2', value: v2(-8, -4) },
    { key: 'P1', label: 'P1', type: 'vec2', value: v2(-5, 5) },
    { key: 'P2', label: 'P2', type: 'vec2', value: v2(3, -5) },
    { key: 'P3', label: 'P3', type: 'vec2', value: v2(8, 3) },
    { key: 'mode', label: 'Curve', type: 'select', value: MODES[0], options: MODES },
    { key: 't', label: 't (scrub)', type: 'number', value: 0.35, min: 0, max: 1, step: 0.01 },
    { key: 'speed', label: 'Speed (units/s)', type: 'number', value: 6, min: 0.5, max: 20, step: 0.1 },
    { key: 'constant', label: 'Constant speed', type: 'bool', value: false },
  ],
  create(view, api) {
    const s = {};
    for (const k of KEYS) view.handle(() => s.p[k], (v) => api.setParam(k, v), C.a);
    const pts = (p) => KEYS.map((k) => p[k]);
    const at = (p, t) => (p.mode === MODES[0] ? bez(pts(p), t) : chain(pts(p), t));
    const table = (p) => { const T = [0]; let prev = at(p, 0); for (let i = 1; i <= 200; i++) { const q = at(p, i / 200); T.push(T[i - 1] + len(sub(q, prev))); prev = q; } return T; };
    const tFromDist = (T, d) => { let i = T.findIndex((x) => x >= d); if (i <= 0) return i === 0 ? 0 : 1; return (i - 1 + (d - T[i - 1]) / (T[i] - T[i - 1] || 1)) / 200; };

    return {
      reset(p) { s.p = p; s.t = p.t; s.dist = null; },
      step(p, dt) {
        const T = table(p), L = T[200];
        if (s.t >= 1) { s.t = 0; s.dist = 0; }
        if (p.constant) { s.dist = Math.min(L, (s.dist ?? T[Math.round(s.t * 200)]) + p.speed * dt); s.t = tFromDist(T, s.dist); }
        else s.t = Math.min(1, s.t + (p.speed / L) * dt); // same average speed, uneven actual speed
        return s.t < 1;
      },
      draw(p) {
        s.p = p;
        const P = pts(p), bz = p.mode === MODES[0];
        view.clear();
        view.line(P[0], P[1], '#3a4155', 1, [4, 4]); view.line(P[1], P[2], '#3a4155', 1, [4, 4]); view.line(P[2], P[3], '#3a4155', 1, [4, 4]);
        let prev = at(p, 0);
        for (let i = 1; i <= 120; i++) { const q = at(p, i / 120); view.line(prev, q, C.c, 3); prev = q; }
        for (let i = 0; i <= 20; i++) view.circle(at(p, i / 20), 2.5, { fill: '#8a93a8', px: true }); // even t steps: uneven spacing
        if (bz) { // De Casteljau at t
          let L = P;
          while (L.length > 1) { const N = L.slice(1).map((q, i) => lerp(L[i], q, s.t)); for (let i = 1; i < N.length; i++) view.line(N[i - 1], N[i], '#56607a', 1); N.forEach((q) => view.circle(q, 3, { fill: '#56607a', px: true })); L = N; }
        } else {
          P.forEach((q, i) => { const tan = scale(sub(P[Math.min(3, i + 1)], P[Math.max(0, i - 1)]), 0.5); view.arrow(q, add(q, scale(tan, 0.5)), C.y); });
        }
        const pos = at(p, s.t), next = at(p, Math.min(1, s.t + 0.002)), prv = at(p, Math.max(0, s.t - 0.002)), dir = norm(sub(next, prv));
        view.arrow(pos, add(pos, scale(dir, 1.5)), C.b);
        view.point(pos, C.b, '', 8);
        P.forEach((q, i) => view.point(q, C.a, `P${i}`));
      },
      readout(p) {
        const P = pts(p), t = s.t, u = 1 - t, T = table(p), pos = at(p, t);
        const vel = p.mode === MODES[0] ? bezD(P, t) : scale(sub(at(p, Math.min(1, t + 1e-3)), at(p, Math.max(0, t - 1e-3))), 1 / 2e-3);
        const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
        return `t = ${f(t, 3)}   position = <b>${fv(pos)}</b>
${p.mode === MODES[0] ? `Bernstein weights: (1-t)³ = ${f(w[0], 3)}, 3(1-t)²t = ${f(w[1], 3)}, 3(1-t)t² = ${f(w[2], 3)}, t³ = ${f(w[3], 3)}   (sum ${f(w.reduce((a, b) => a + b), 2)})` : `segment ${Math.min(2, Math.floor(t * 3))} of 3 (P${Math.min(2, Math.floor(t * 3))} → P${Math.min(3, Math.floor(t * 3) + 1)}), local t = ${f(Math.min(1, t * 3 - Math.min(2, Math.floor(t * 3))), 3)}`}
|dB/dt| = ${f(len(vel))}  → moving t evenly gives speed ∝ this, so it ${p.constant ? 'is compensated by the arc-length table' : 'varies along the curve'}
curve length ≈ ${f(T[200])} (200-sample table)`;
      },
    };
  },
};
