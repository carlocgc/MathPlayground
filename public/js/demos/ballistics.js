import { v2, add, sub, scale, len, deg, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const ARCS = ['low', 'high'];

// Launch angles that hit d = target - shooter with speed v under gravity g. Empty when out of range.
function solve(d, v, g) {
  const v2_ = v * v, disc = v2_ * v2_ - g * (g * d.x * d.x + 2 * d.y * v2_);
  if (disc < 0) return { disc, angles: [] };
  const r = Math.sqrt(disc);
  const angles = [Math.atan2(v2_ - r, g * d.x), Math.atan2(v2_ + r, g * d.x)]
    .map((a) => ({ a, t: Math.abs(Math.cos(a)) > 1e-6 ? d.x / (v * Math.cos(a)) : (2 * v * Math.sin(a)) / g }));
  return { disc, angles };
}
const at = (S, v, a, g, t) => add(S, v2(v * Math.cos(a) * t, v * Math.sin(a) * t - 0.5 * g * t * t));

export default {
  dim: '2d',
  hint: 'Drag the turret and target. Give the target a velocity and toggle Lead.',
  description: `
<p>An archer, turret or grenade-throwing AI has to answer: <b>at what angle do I fire to hit that point?</b> With fixed launch speed and gravity, it's a quadratic.</p>
<h4>Launch angle</h4>
<pre>d = target - shooter
disc = v⁴ - g (g·d.x² + 2·d.y·v²)
disc &lt; 0  → out of range
tan θ = (v² ± √disc) / (g·d.x)</pre>
<p>Two answers: a flat, fast <b>low arc</b> and a lobbed <b>high arc</b> (mortar). When <code>disc = 0</code> they merge at maximum range. The faint curve is the <b>envelope</b> of everything this speed can reach.</p>
<h4>Leading a moving target</h4>
<p>Aim where the target <i>will be</i> when the shell arrives. The flight time depends on the aim point, so iterate a few times:</p>
<pre>aim = target
repeat: t = flightTime(aim);  aim = target + targetVel * t</pre>
<p>It converges in a few steps for anything slower than the projectile. Without gravity the same idea is a single quadratic in <code>t</code>.</p>
<h4>Position over time</h4>
<pre>p(t) = shooter + v(cos θ, sin θ)·t + (0, -g t² / 2)</pre>`,
  params: [
    { key: 'S', label: 'Turret', type: 'vec2', value: v2(-10, -5) },
    { key: 'T', label: 'Target', type: 'vec2', value: v2(6, -3) },
    { key: 'v', label: 'Launch speed', type: 'number', value: 15, min: 3, max: 30, step: 0.1 },
    { key: 'g', label: 'Gravity', type: 'number', value: 9.8, min: 1, max: 30, step: 0.1 },
    { key: 'arc', label: 'Arc', type: 'select', value: 'low', options: ARCS },
    { key: 'tv', label: 'Target velocity', type: 'vec2', value: v2(-2, 0) },
    { key: 'lead', label: 'Lead the target', type: 'bool', value: true },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.p.S, (v) => api.setParam('S', v), C.a);
    view.handle(() => s.p.T, (v) => api.setParam('T', v), C.b);

    const plan = (p) => {
      let aim = p.T, sol = solve(sub(aim, p.S), p.v, p.g), iters = [];
      if (p.lead) for (let i = 0; i < 6; i++) {
        const pick = sol.angles[ARCS.indexOf(p.arc)];
        if (!pick) break;
        aim = add(p.T, scale(p.tv, pick.t)); iters.push(aim);
        sol = solve(sub(aim, p.S), p.v, p.g);
      }
      return { aim, sol, pick: sol.angles[ARCS.indexOf(p.arc)], iters };
    };

    return {
      reset(p) { s.p = p; s.t = 0; s.shot = null; s.result = ''; },
      step(p, dt) {
        if (!s.shot) { const pl = plan(p); if (!pl.pick) { s.result = 'out of range'; return false; } s.shot = pl.pick; }
        s.t += dt;
        const ball = at(p.S, p.v, s.shot.a, p.g, s.t), tgt = add(p.T, scale(p.tv, s.t));
        if (len(sub(ball, tgt)) < 0.5) { s.result = 'HIT'; return false; }
        if (s.t > s.shot.t + 0.6) { s.result = `miss by ${f(len(sub(at(p.S, p.v, s.shot.a, p.g, s.shot.t), add(p.T, scale(p.tv, s.shot.t)))))}`; return false; }
      },
      draw(p) {
        s.p = p;
        const pl = plan(p);
        view.clear();
        // reachable envelope: y = v²/2g - g x²/2v² around the turret
        let prev = null;
        for (let x = -30; x <= 30; x += 0.5) { const q = add(p.S, v2(x, p.v * p.v / (2 * p.g) - p.g * x * x / (2 * p.v * p.v))); if (prev) view.line(prev, q, '#2c3140', 1); prev = q; }
        pl.sol.angles.forEach((ang, i) => {
          const pts = []; for (let k = 0; k <= 60; k++) pts.push(at(p.S, p.v, ang.a, p.g, ang.t * k / 60));
          for (let k = 1; k < pts.length; k++) view.line(pts[k - 1], pts[k], i === ARCS.indexOf(p.arc) ? C.c : '#56607a', 2, i === ARCS.indexOf(p.arc) ? null : [4, 4]);
        });
        if (p.lead) { pl.iters.forEach((q) => view.circle(q, 3, { fill: '#56607a', px: true })); view.circle(pl.aim, 0.4, { stroke: C.c }); view.text(pl.aim, 'aim', C.c, 8, -6); }
        if (len(p.tv) > 0) view.arrow(p.T, add(p.T, p.tv), C.b);
        const tgt = add(p.T, scale(p.tv, s.t));
        view.point(tgt, C.b, s.result === 'HIT' ? 'HIT!' : 'target', 8);
        if (s.shot) view.point(at(p.S, p.v, s.shot.a, p.g, s.t), C.text, '', 5);
        if (pl.pick) view.arrow(p.S, add(p.S, v2(Math.cos(pl.pick.a) * 2, Math.sin(pl.pick.a) * 2)), C.a);
        view.point(p.S, C.a, 'turret', 7);
      },
      readout(p) {
        const pl = plan(p), d = sub(pl.aim, p.S);
        const ang = pl.sol.angles.map((a, i) => `${ARCS[i]} ${f(deg(a.a), 1)}° (flight ${f(a.t, 2)} s)`).join('   ');
        return `d = aim - turret = ${fv(d)}   v = ${f(p.v)}   g = ${f(p.g)}
disc = v⁴ - g(g·d.x² + 2·d.y·v²) = ${f(Math.pow(p.v, 4))} - ${f(p.g * (p.g * d.x * d.x + 2 * d.y * p.v * p.v))} = <b>${f(pl.sol.disc)}</b>  ${pl.sol.disc < 0 ? '<span class="bad">out of range</span>' : ''}
angles: ${ang || '—'}
${p.lead ? `lead: ${pl.iters.length} iterations → aim ${fv(pl.aim)}` : 'no lead: aiming at where the target is now'}${s.result ? `\nresult: ${s.result === 'HIT' ? '<span class="good">HIT</span>' : `<span class="bad">${s.result}</span>`}` : ''}`;
      },
    };
  },
};
