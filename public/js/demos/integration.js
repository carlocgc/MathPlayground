import { v2, add, sub, scale, len, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const METHODS = [
  { key: 'euler', name: 'explicit Euler', col: C.bad },
  { key: 'semi', name: 'semi-implicit Euler', col: C.good },
  { key: 'verlet', name: 'Verlet', col: C.a },
];

export default {
  dim: '2d',
  hint: 'Raise the time step to see the methods diverge.',
  description: `
<p>Physics engines move objects by <b>integrating</b>: given acceleration, update velocity and position one small time step <code>h</code> at a time. The order of two lines decides whether an orbit holds or flies apart.</p>
<h4>Explicit Euler</h4>
<pre>x += v * h
v += a(x_old) * h</pre>
<p>Uses the old velocity for position. Energy grows every step: the orbit spirals outwards.</p>
<h4>Semi-implicit (symplectic) Euler</h4>
<pre>v += a(x) * h
x += v * h      // new velocity</pre>
<p>Swap the two lines and energy stays bounded. Same cost; what most game engines use.</p>
<h4>Verlet</h4>
<pre>x_next = 2x - x_prev + a(x) * h²</pre>
<p>Stores the previous position instead of velocity. Very stable, and constraints (cloth, ropes, ragdolls) are easy: just move the points. Velocity is implied by <code>x - x_prev</code>.</p>
<h4>Fixed time step</h4>
<p>All three run at a fixed <code>h</code>, independent of frame rate, using an accumulator: add the frame's dt, then take whole steps while it holds at least <code>h</code>. Variable steps make physics non-deterministic and can explode on a slow frame.</p>
<p>Gravity here: <code>a = -GM * x / |x|³</code> toward the star at the origin.</p>`,
  params: [
    { key: 'x0', label: 'Start pos', type: 'vec2', value: v2(6, 0) },
    { key: 'v0', label: 'Start vel', type: 'vec2', value: v2(0, 2.6) },
    { key: 'GM', label: 'Gravity GM', type: 'number', value: 40, min: 5, max: 150, step: 1 },
    { key: 'h', label: 'Time step h (s)', type: 'number', value: 0.08, min: 0.005, max: 0.3, step: 0.005 },
    { key: 'rate', label: 'Sim speed ×', type: 'number', value: 3, min: 0.25, max: 10, step: 0.25 },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.p.x0, (v) => api.setParam('x0', v), C.text);
    const acc = (p, x) => { const r = len(x); return r < 0.3 ? v2() : scale(x, -p.GM / (r * r * r)); };
    const energy = (p, x, v) => 0.5 * (v.x * v.x + v.y * v.y) - p.GM / Math.max(len(x), 1e-6);
    const vel = (b, p) => (b.key === 'verlet' ? scale(sub(b.x, b.xp), 1 / p.h) : b.v);

    function stepBody(b, p) {
      const h = p.h;
      if (b.dead) return;
      if (b.key === 'euler') { const a = acc(p, b.x); b.x = add(b.x, scale(b.v, h)); b.v = add(b.v, scale(a, h)); }
      else if (b.key === 'semi') { b.v = add(b.v, scale(acc(p, b.x), h)); b.x = add(b.x, scale(b.v, h)); }
      else { const xn = add(sub(scale(b.x, 2), b.xp), scale(acc(p, b.x), h * h)); b.xp = b.x; b.x = xn; }
      b.trail.push(b.x); if (b.trail.length > 3000) b.trail.shift();
      if (len(b.x) < 0.3 || len(b.x) > 60) b.dead = true;
    }

    return {
      reset(p) {
        s.p = p; s.acc = 0; s.t = 0;
        // Verlet needs a previous position: one step back using the start velocity.
        s.bodies = METHODS.map((m) => ({ ...m, x: { ...p.x0 }, v: { ...p.v0 }, xp: add(sub(p.x0, scale(p.v0, p.h)), scale(acc(p, p.x0), 0.5 * p.h * p.h)), trail: [p.x0], E0: energy(p, p.x0, p.v0) }));
      },
      step(p, dt) {
        s.acc += dt * p.rate;
        while (s.acc >= p.h) { s.bodies.forEach((b) => stepBody(b, p)); s.acc -= p.h; s.t += p.h; }
      },
      draw(p) {
        s.p = p;
        view.clear();
        view.circle(v2(), 0.3, { fill: '#ffe08a' });
        view.text(v2(), 'star', '#ffe08a', 10, 4);
        for (const b of s.bodies) {
          for (let i = 1; i < b.trail.length; i++) view.line(b.trail[i - 1], b.trail[i], b.col, 1.5);
          view.point(b.x, b.col, b.dead ? `${b.name} ✗` : b.name, 5);
        }
        view.arrow(p.x0, add(p.x0, p.v0), C.muted, 'v0');
      },
      readout(p) {
        const lines = s.bodies.map((b) => {
          const E = energy(p, b.x, vel(b, p)), drift = (E - b.E0) / Math.abs(b.E0) * 100;
          return `<span style="color:${b.col}">${b.name.padEnd(20)}</span> r = ${f(len(b.x)).padStart(6)}   energy ${f(E, 3).padStart(7)}   drift ${drift >= 0 ? '+' : ''}${f(drift, 1)}%${b.dead ? '  (crashed / escaped)' : ''}`;
        });
        return `sim time ${f(s.t, 1)} s   steps of h = ${f(p.h, 3)} s   circular speed at start = sqrt(GM/r) = ${f(Math.sqrt(p.GM / len(p.x0)))}
${lines.join('\n')}`;
      },
    };
  },
};
