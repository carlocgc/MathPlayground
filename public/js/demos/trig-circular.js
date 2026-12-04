import { v2, add, sub, rad, deg, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

export default {
  dim: '2d',
  hint: 'Drag the centre, or drag the point to set the phase.',
  description: `
<p><code>cos</code> and <code>sin</code> turn an angle into a point on a circle. Feed them a growing angle and you get orbits, spinning blades, bobbing pickups, swaying trees and pulsing lights.</p>
<h4>Circular motion</h4>
<pre>θ = ω·t + φ          // angular speed ω, phase φ
x = cx + r·cos(θ)
y = cy + r·sin(θ)</pre>
<p>The red and green lines are the <code>cos</code> and <code>sin</code> parts. Plot <code>sin(θ)</code> over time and you get the wave on the right: one turn of the circle is one wavelength.</p>
<h4>Variations</h4>
<p><b>Ellipse</b>: different radii for x and y. <b>Orbit of an orbit</b>: a moon circles the point that circles the centre, by adding a second cos/sin to the first. <b>Bobbing</b>: use only the <code>sin</code> part on y. <b>Phase</b> offsets let many objects share one formula without moving in lockstep.</p>
<h4>Back again: atan2</h4>
<pre>θ = atan2(y - cy, x - cx)</pre>
<p>Recovers the angle from a position — used for aiming, and for this demo's drag handle.</p>
<h4>Pitfalls</h4>
<p>JavaScript, C# and shader <code>sin/cos</code> take radians. Use <code>ω·dt</code> per frame (not a fixed step) or speed depends on frame rate.</p>`,
  params: [
    { key: 'c', label: 'Centre', type: 'vec2', value: v2(-5, 0) },
    { key: 'r', label: 'Radius r', type: 'number', value: 4, min: 0.5, max: 8, step: 0.1 },
    { key: 'w', label: 'Speed ω (°/s)', type: 'number', value: 90, min: -360, max: 360, step: 1 },
    { key: 'phase', label: 'Phase φ (°)', type: 'number', value: 30, min: -180, max: 180, step: 1 },
    { key: 'ratio', label: 'Ellipse ry/rx', type: 'number', value: 1, min: 0.2, max: 2, step: 0.05 },
    { key: 'moon', label: 'Moon', type: 'bool', value: true },
    { key: 'mr', label: 'Moon radius', type: 'number', value: 1.2, min: 0.3, max: 3, step: 0.1 },
    { key: 'mw', label: 'Moon ω (°/s)', type: 'number', value: 360, min: -720, max: 720, step: 1 },
  ],
  create(view, api) {
    const s = {};
    const pos = (p, th) => add(p.c, v2(p.r * Math.cos(th), p.r * p.ratio * Math.sin(th)));
    view.handle(() => s.p.c, (v) => api.setParam('c', v), C.a);
    view.handle(() => pos(s.p, s.th), (v) => { const d = sub(v, s.p.c); api.setParam('phase', Math.round(deg(Math.atan2(d.y / s.p.ratio, d.x)))); }, C.b);

    return {
      reset(p) { s.p = p; s.t = 0; s.th = rad(p.phase); },
      step(p, dt) { s.t += dt; s.th = rad(p.w) * s.t + rad(p.phase); },
      draw(p) {
        s.p = p;
        const P = pos(p, s.th), x0 = p.c.x + p.r + 2, ry = p.r * p.ratio;
        view.clear();
        const ring = []; for (let i = 0; i <= 64; i++) ring.push(pos(p, (i / 64) * Math.PI * 2));
        view.poly(ring, { stroke: '#3a4155', width: 1 });
        view.line(v2(p.c.x - p.r, p.c.y), v2(p.c.x + p.r, p.c.y), '#262b38', 1); view.line(v2(p.c.x, p.c.y - ry), v2(p.c.x, p.c.y + ry), '#262b38', 1);
        view.line(p.c, P, C.muted, 1);
        view.line(p.c, v2(P.x, p.c.y), C.x, 3); view.line(v2(P.x, p.c.y), P, C.y, 3);
        view.text(v2((p.c.x + P.x) / 2, p.c.y), 'r·cos θ', C.x, -20, 16);
        view.text(v2(P.x, (p.c.y + P.y) / 2), 'r·sin θ', C.y, 6, 0);
        // sine wave: value now at x0, older values to the right (4 s of history, computed analytically)
        view.line(v2(x0, p.c.y), v2(x0 + 10, p.c.y), '#262b38', 1);
        let prev = null;
        for (let i = 0; i <= 120; i++) { const u = i / 120 * 4, q = v2(x0 + u * 2.5, p.c.y + ry * Math.sin(s.th - rad(p.w) * u)); if (prev) view.line(prev, q, C.y, 2); prev = q; }
        view.line(P, v2(x0, P.y), C.y, 1, [3, 4]);
        view.point(v2(x0, P.y), C.y, 'sin θ', 4);
        view.text(v2(x0 + 10, p.c.y), 'time ago →', C.muted, -60, 16);
        if (p.moon) {
          const mth = rad(p.mw) * s.t, M = add(P, v2(p.mr * Math.cos(mth), p.mr * Math.sin(mth)));
          view.circle(P, p.mr, { stroke: '#2c3140', width: 1 });
          view.point(M, C.c, 'moon', 4);
        }
        view.point(p.c, C.a, '', 4);
        view.point(P, C.b, 'P', 7);
      },
      readout(p) {
        const P = pos(p, s.th), d = sub(P, p.c), th = ((deg(s.th) % 360) + 540) % 360 - 180;
        return `θ = ω·t + φ = ${f(p.w, 0)}°/s * ${f(s.t, 2)} s + ${f(p.phase, 0)}° = <b>${f(th, 1)}°</b>   (${f(rad(th), 3)} rad)
cos θ = ${f(Math.cos(s.th), 3)}   sin θ = ${f(Math.sin(s.th), 3)}
P = (${f(p.c.x)} + ${f(p.r)}*${f(Math.cos(s.th), 3)},  ${f(p.c.y)} + ${f(p.r * p.ratio)}*${f(Math.sin(s.th), 3)}) = <b>${fv(P)}</b>
atan2(${f(d.y / p.ratio)}, ${f(d.x)}) = ${f(deg(Math.atan2(d.y / p.ratio, d.x)), 1)}°   period = 360/|ω| = ${p.w ? f(360 / Math.abs(p.w)) : '∞'} s`;
      },
    };
  },
};
