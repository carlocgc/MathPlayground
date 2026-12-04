import { v2, sub, add, scale, dot, len, norm, clamp, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

export default {
  dim: '2d',
  hint: 'Drag A, B and the target P.',
  description: `
<p>Dotting a vector with a <b>unit</b> direction gives how far the vector reaches <i>along</i> that direction — its <b>scalar projection</b>.</p>
<h4>Closest point on a rail</h4>
<pre>n = normalize(B - A)      // rail direction
t = dot(P - A, n)         // distance along the rail
t = clamp(t, 0, |B - A|)  // stay on the segment
closest = A + n * t
gap = |P - closest|       // perpendicular distance</pre>
<h4>Where games use it</h4>
<p>Camera dollies and rail shooters following the player; "how far along the track am I" for racing progress; snapping to a line; distance from a point to a wall (capsule/segment collision); splitting velocity into along-wall and into-wall parts for sliding.</p>
<h4>Pitfalls</h4>
<p>If <code>n</code> is not normalised, <code>t</code> is scaled by its length. Unclamped <code>t</code> treats the segment as an infinite line.</p>`,
  params: [
    { key: 'A', label: 'Rail start A', type: 'vec2', value: v2(-7, -3) },
    { key: 'B', label: 'Rail end B', type: 'vec2', value: v2(7, 2) },
    { key: 'P', label: 'Target P', type: 'vec2', value: v2(1, 4) },
    { key: 'clamp', label: 'Clamp to segment', type: 'bool', value: true },
    { key: 'speed', label: 'Dolly speed', type: 'number', value: 4, min: 0.5, max: 20, step: 0.1 },
    { key: 'orbit', label: 'Target wander r', type: 'number', value: 5, min: 0, max: 9, step: 0.1 },
  ],
  create(view, api) {
    const s = {};
    for (const k of ['A', 'B', 'P']) view.handle(() => (k === 'P' ? s.P : s.p[k]), (v) => { if (k === 'P') s.P = v; api.setParam(k, v); }, k === 'P' ? C.b : C.a);

    const calc = (p) => {
      const ab = sub(p.B, p.A), L = len(ab), n = norm(ab), v = sub(s.P, p.A);
      const tRaw = dot(v, n), t = p.clamp ? clamp(tRaw, 0, L) : tRaw;
      const closest = add(p.A, scale(n, t));
      return { n, L, v, tRaw, t, closest, gap: len(sub(s.P, closest)) };
    };

    return {
      reset(p) { Object.assign(s, { p, P: { ...p.P }, ang: 0, bead: null }); },
      step(p, dt) {
        s.ang += dt * 0.7;
        s.P = add(p.P, v2(Math.cos(s.ang) * p.orbit - p.orbit, Math.sin(s.ang * 1.3) * p.orbit * 0.6));
        const { t } = calc(p);
        s.bead ??= t;
        s.bead += clamp(t - s.bead, -p.speed * dt, p.speed * dt); // dolly chases the projected point at limited speed
      },
      draw(p) {
        s.p = p;
        const r = calc(p);
        view.clear();
        if (!p.clamp) view.line(add(p.A, scale(r.n, -30)), add(p.A, scale(r.n, 30)), '#262b38', 1);
        view.line(p.A, p.B, '#8a93a8', 4);
        view.arrow(p.A, s.P, C.c, 'P-A');
        view.arrow(p.A, add(p.A, scale(r.n, 1.5)), C.a, 'n');
        view.arrow(p.A, r.closest, C.good, `t=${f(r.t)}`, 4);
        view.line(s.P, r.closest, C.muted, 1, [4, 4]);
        view.point(r.closest, C.good, 'closest');
        if (s.bead != null) {
          const b = add(p.A, scale(r.n, s.bead));
          view.poly([add(b, v2(-0.4, -0.3)), add(b, v2(0.4, -0.3)), add(b, v2(0.4, 0.3)), add(b, v2(-0.4, 0.3))], { fill: C.b });
          view.text(b, 'dolly cam', C.b, 10, 18);
        }
        view.point(p.A, C.a, 'A'); view.point(p.B, C.a, 'B');
        view.point(s.P, C.b, 'P', 7);
      },
      readout(p) {
        const r = calc(p);
        return `n = norm(B - A) = ${fv(r.n, 3)}     |B - A| = ${f(r.L)}
P - A = ${fv(r.v)}
t = (P-A)·n = ${f(r.v.x)}*${f(r.n.x, 3)} + ${f(r.v.y)}*${f(r.n.y, 3)} = <b>${f(r.tRaw)}</b>${p.clamp && r.t !== r.tRaw ? `  → clamped to <span class="warn">${f(r.t)}</span>` : ''}
closest = A + n*t = ${fv(r.closest)}      gap |P - closest| = ${f(r.gap)}
progress along rail: ${f(100 * r.t / r.L, 0)}%`;
      },
    };
  },
};
