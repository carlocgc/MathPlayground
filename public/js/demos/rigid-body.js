import { v2, add, sub, scale, dot, cross2, rotate2, rad, deg, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const FLOOR_Y = -8, KNEE_X = 2; // the ramp meets the floor at (KNEE_X, FLOOR_Y)
const omegaCross = (w, r) => v2(-w * r.y, w * r.x); // ω × r in 2D

export default {
  dim: '2d',
  hint: 'Drag the box start and its velocity tip, then Run. Compare friction to tan(ramp angle).',
  description: `
<p>The billiards demo only handled the push <i>along</i> the contact normal. Real objects also spin, and friction pushes <i>along</i> the surface. Both come from the same impulse idea, applied at the contact point instead of the centre.</p>
<h4>Velocity at a point</h4>
<pre>r = contact - centre
v_point = v + ω × r        // ω × r = (-ω·r.y, ω·r.x) in 2D</pre>
<p>A spinning box's corner can be moving fast even when its centre is still.</p>
<h4>Normal impulse</h4>
<pre>vn = dot(v_point, n)               // &lt; 0: moving into the surface
k  = 1/m + cross(r, n)² / I
jn = -(1 + e)·vn / k</pre>
<p>The <code>cross(r, n)²/I</code> term is new: a hit off-centre spends part of the impulse on spin, so the box bounces less and starts to tumble. <code>I = m(w² + h²)/12</code> for a box.</p>
<h4>Friction impulse (Coulomb)</h4>
<pre>vt = dot(v_point, t)                // sliding speed
jt = -vt / (1/m + cross(r, t)² / I)
clamp |jt| ≤ μ·jn</pre>
<p>Friction can at most cancel sliding, and at most <code>μ</code> times the normal push. On a ramp the box stays put while <code>μ ≥ tan(angle)</code>; below that it slides.</p>
<h4>Applying it</h4>
<pre>v += j / m
ω += cross(r, j) / I</pre>`,
  params: [
    { key: 'pos', label: 'Box start', type: 'vec2', value: v2(-5.6, -3.3) },
    { key: 'vel', label: 'Start velocity', type: 'vec2', value: v2(1.5, 0) },
    { key: 'tilt', label: 'Start angle (°)', type: 'number', value: -25, min: -180, max: 180, step: 1 },
    { key: 'spin', label: 'Start spin (°/s)', type: 'number', value: 0, min: -720, max: 720, step: 10 },
    { key: 'size', label: 'Box size', type: 'vec2', value: v2(2.4, 1.4) },
    { key: 'ramp', label: 'Ramp angle (°)', type: 'number', value: 25, min: 0, max: 60, step: 1 },
    { key: 'mu', label: 'Friction μ', type: 'number', value: 0.6, min: 0, max: 1.5, step: 0.01 },
    { key: 'e', label: 'Restitution e', type: 'number', value: 0.2, min: 0, max: 1, step: 0.01 },
    { key: 'gravity', label: 'Gravity', type: 'number', value: 9.8, min: 0, max: 30, step: 0.1 },
    { key: 'rotate', label: 'Allow rotation', type: 'bool', value: true },
  ],
  create(view, api) {
    const s = {};
    const VT = 0.5; // velocity handle: tip at pos + vel·VT
    view.handle(() => s.b.c, (v) => api.setParam('pos', v), C.a);
    view.handle(() => add(s.b.c, scale(s.b.v, VT)), (v) => api.setParam('vel', scale(sub(v, s.b.c), 1 / VT)), C.b);

    const planes = (p) => { const a = rad(p.ramp); return [{ o: v2(KNEE_X, FLOOR_Y), n: v2(0, 1) }, { o: v2(KNEE_X, FLOOR_Y), n: v2(Math.sin(a), Math.cos(a)) }]; };
    const corners = (b) => [v2(1, 1), v2(-1, 1), v2(-1, -1), v2(1, -1)].map((k) => add(b.c, rotate2(v2(k.x * b.h.x, k.y * b.h.y), b.a)));

    // Corners below a surface this substep, with what the impulse solver needs.
    function findContacts(p, b, pls) {
      const out = [], iI = p.rotate ? 1 / b.I : 0;
      for (const pl of pls) for (const q of corners(b)) {
        const depth = -dot(sub(q, pl.o), pl.n);
        if (depth <= 0 || (pl.n.y < 1 && q.x > KNEE_X)) continue; // the ramp only exists left of the knee
        const r = sub(q, b.c), n = pl.n, t = v2(n.y, -n.x), vn = dot(add(b.v, omegaCross(b.w, r)), n);
        out.push({ q, r, n, t, depth, vn, iI, kn: 1 / b.m + cross2(r, n) ** 2 * iI, kt: 1 / b.m + cross2(r, t) ** 2 * iI,
          target: vn < -1 ? -p.e * vn : 0, jn: 0, jt: 0 }); // no bounce at crawling speed: lets it settle
      }
      return out;
    }

    // Sequential impulses: each pass nudges every contact's *running total*, so corners share the load
    // and friction is clamped against the total normal push, not one corner's slice of it.
    function solveContacts(p, b, cs, pls) {
      const apply = (c, J) => { b.v = add(b.v, scale(J, 1 / b.m)); b.w += cross2(c.r, J) * c.iI; };
      for (let it = 0; it < 8; it++) for (const c of cs) {
        const vp = add(b.v, omegaCross(b.w, c.r));
        const jn = Math.max(0, c.jn + (c.target - dot(vp, c.n)) / c.kn); // can push, never pull
        apply(c, scale(c.n, jn - c.jn)); c.jn = jn;
        const vt = dot(add(b.v, omegaCross(b.w, c.r)), c.t), lim = p.mu * c.jn;
        const free = c.jt - vt / c.kt, jt = Math.max(-lim, Math.min(lim, free));
        apply(c, scale(c.t, jt - c.jt)); c.jt = jt; c.slipping = Math.abs(free) > lim + 1e-9 && Math.abs(vt) > 0.02; c.vt = vt;
      }
      for (const pl of pls) { // push out of each surface once, by its deepest corner
        const d = Math.max(0, ...cs.filter((c) => c.n === pl.n).map((c) => c.depth));
        b.c = add(b.c, scale(pl.n, d * 0.8));
      }
    }

    return {
      reset(p) {
        const h = scale(p.size, 0.5), m = p.size.x * p.size.y;
        s.b = { c: { ...p.pos }, v: { ...p.vel }, a: rad(p.tilt), w: rad(p.spin), h, m, I: m * (p.size.x ** 2 + p.size.y ** 2) / 12 };
        s.contacts = []; s.t = 0; s.h = 1 / 480;
      },
      step(p, dt) {
        const b = s.b, N = 8, h = dt / N;
        s.h = h;
        s.t += dt;
        for (let k = 0; k < N; k++) {
          b.v = add(b.v, v2(0, -p.gravity * h));
          const pls = planes(p), cs = findContacts(p, b, pls);
          solveContacts(p, b, cs, pls);
          if (cs.length || k === N - 1) s.contacts = cs;
          b.c = add(b.c, scale(b.v, h));
          b.a += (p.rotate ? b.w : 0) * h;
        }
      },
      draw(p) {
        const b = s.b, a = rad(p.ramp), top = v2(-20, FLOOR_Y + Math.tan(a) * (KNEE_X + 20));
        view.clear();
        view.poly([top, v2(KNEE_X, FLOOR_Y), v2(20, FLOOR_Y), v2(20, FLOOR_Y - 6), v2(-20, FLOOR_Y - 6)], { fill: '#1b1e27', stroke: '#8a93a8', width: 2 });
        view.poly(corners(b), { fill: 'rgba(95,179,255,.3)', stroke: C.a });
        view.line(b.c, add(b.c, rotate2(v2(b.h.x, 0), b.a)), C.a, 1.5); // shows the spin
        for (const c of s.contacts) {
          if (c.jn) view.arrow(c.q, add(c.q, scale(c.n, Math.min(3, c.jn / s.h * 0.1))), C.good);
          if (c.jt) view.arrow(c.q, add(c.q, scale(c.t, Math.max(-3, Math.min(3, c.jt / s.h * 0.1)))), c.slipping ? C.bad : C.b);
          view.circle(c.q, 3, { fill: C.text, px: true });
        }
        if (!s.t) view.arrow(b.c, add(b.c, scale(b.v, VT)), C.b, 'v');
        view.text(v2(-9.5, FLOOR_Y + 1), `tan(${p.ramp}°) = ${f(Math.tan(a))}`, C.muted);
      },
      readout(p) {
        const b = s.b, c = s.contacts.find((x) => x.jn) || s.contacts[0], KE = 0.5 * b.m * dot(b.v, b.v) + (p.rotate ? 0.5 * b.I * b.w * b.w : 0);
        const slide = p.mu < Math.tan(rad(p.ramp));
        return `centre = ${fv(b.c)}   v = ${fv(b.v)}   ω = ${f(deg(b.w), 0)}°/s
m = ${f(b.m)}   I = m(w²+h²)/12 = ${f(b.I)}   kinetic energy = ${f(KE)}
μ = ${f(p.mu)} ${slide ? '&lt;' : '≥'} tan(${p.ramp}°) = ${f(Math.tan(rad(p.ramp)))} → ${slide ? '<span class="warn">slides down the ramp</span>' : '<span class="good">can rest on the ramp</span>'}
${c && c.r ? `contact r = ${fv(c.r)}: vn = ${f(c.vn)}  jn = ${f(c.jn)}   vt = ${f(c.vt)}  jt = ${f(c.jt)} ${c.slipping ? `<span class="bad">clamped to μ·jn: slipping</span>` : '<span class="good">within μ·jn: sticking</span>'}` : `contacts: ${s.contacts.length}${s.contacts.length ? ' (resting)' : ' — airborne'}`}`;
      },
    };
  },
};
