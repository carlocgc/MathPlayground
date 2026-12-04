import { v2, add, sub, scale, dot, len, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const TX = 10, TY = 6; // table half size
const VTIP = 0.25;
const COLS = ['#ffc857', '#5fb3ff', '#ff6b6b', '#c792ea', '#5fd38a', '#ff9f5f', '#7fd1d1', '#e06c9f', '#b0b860', '#8a93a8'];

export default {
  dim: '2d',
  hint: 'Drag the cue ball and its velocity tip, then Run.',
  description: `
<p>When two balls collide, the physics engine applies an <b>impulse</b>: an instant change in velocity along the line between their centres, sized so momentum is conserved and the bounciness is right.</p>
<h4>Detect</h4>
<pre>d = b.pos - a.pos
colliding = |d| &lt; a.r + b.r
n = d / |d|                  // collision normal</pre>
<h4>Resolve</h4>
<pre>vRel = dot(b.vel - a.vel, n)     // &lt; 0: moving together
j = -(1 + e) · vRel / (1/ma + 1/mb)
a.vel -= j / ma · n
b.vel += j / mb · n</pre>
<p>Only the velocity <i>along n</i> changes; the sideways part is untouched — that is why a glancing hit sends balls off at an angle. <code>e = 1</code> is perfectly elastic: total momentum <i>and</i> kinetic energy are kept. Lower <code>e</code> loses energy, never momentum.</p>
<h4>Separate</h4>
<p>Discrete steps let balls overlap a little, so also push them apart along <code>n</code>, split by inverse mass. Skipping it makes stacks sink into each other.</p>
<p>Make the cue ball heavier and watch momentum carry through the rack.</p>`,
  params: [
    { key: 'pos', label: 'Cue ball pos', type: 'vec2', value: v2(-7, 0.15) },
    { key: 'vel', label: 'Cue velocity', type: 'vec2', value: v2(16, 0) },
    { key: 'mass', label: 'Cue mass', type: 'number', value: 1, min: 0.2, max: 5, step: 0.1 },
    { key: 'e', label: 'Restitution e', type: 'number', value: 0.95, min: 0, max: 1, step: 0.01 },
    { key: 'friction', label: 'Rolling friction', type: 'number', value: 0.35, min: 0, max: 3, step: 0.01 },
    { key: 'rows', label: 'Rack rows', type: 'number', value: 4, min: 1, max: 5, step: 1 },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.balls[0].pos, (v) => api.setParam('pos', v), C.text);
    view.handle(() => add(s.balls[0].pos, scale(s.balls[0].vel, VTIP)), (v) => api.setParam('vel', scale(sub(v, s.balls[0].pos), 1 / VTIP)), C.a);
    const momentum = () => s.balls.reduce((a, b) => add(a, scale(b.vel, b.m)), v2());
    const energy = () => s.balls.reduce((a, b) => a + 0.5 * b.m * dot(b.vel, b.vel), 0);

    function collide(a, b, e) {
      const d = sub(b.pos, a.pos), dist = len(d), rr = a.r + b.r;
      if (dist >= rr || dist === 0) return;
      const n = scale(d, 1 / dist), ia = 1 / a.m, ib = 1 / b.m, push = (rr - dist) / (ia + ib);
      a.pos = sub(a.pos, scale(n, push * ia)); b.pos = add(b.pos, scale(n, push * ib)); // separate
      const vRel = dot(sub(b.vel, a.vel), n);
      if (vRel >= 0) return; // already moving apart
      const j = -(1 + e) * vRel / (ia + ib);
      a.vel = sub(a.vel, scale(n, j * ia)); b.vel = add(b.vel, scale(n, j * ib));
      s.last = { at: add(a.pos, scale(n, a.r)), n, vRel, j, a, b, ia, ib };
    }

    return {
      reset(p) {
        const r = 0.45, rows = Math.round(p.rows);
        s.balls = [{ pos: { ...p.pos }, vel: { ...p.vel }, m: p.mass, r: r * Math.sqrt(p.mass), col: '#f0f0f0' }];
        for (let i = 0; i < rows; i++) for (let k = 0; k <= i; k++) s.balls.push({ pos: v2(3 + i * r * 1.75, (k - i / 2) * r * 2.02), vel: v2(), m: 1, r, col: COLS[(s.balls.length - 1) % COLS.length] });
        s.last = null; s.p0 = momentum(); s.E0 = energy(); s.t = 0;
      },
      step(p, dt) {
        s.t += dt;
        for (let k = 0; k < 4; k++) {
          const h = dt / 4;
          for (const b of s.balls) {
            b.pos = add(b.pos, scale(b.vel, h));
            b.vel = scale(b.vel, Math.exp(-p.friction * h));
            if (Math.abs(b.pos.x) > TX - b.r && b.pos.x * b.vel.x > 0) b.vel.x *= -p.e;
            if (Math.abs(b.pos.y) > TY - b.r && b.pos.y * b.vel.y > 0) b.vel.y *= -p.e;
          }
          for (let i = 0; i < s.balls.length; i++) for (let j = i + 1; j < s.balls.length; j++) collide(s.balls[i], s.balls[j], p.e);
        }
        return s.t < 1 || s.balls.some((b) => len(b.vel) > 0.02);
      },
      draw() {
        view.clear();
        view.poly([v2(-TX, -TY), v2(TX, -TY), v2(TX, TY), v2(-TX, TY)], { fill: 'rgba(40,80,55,.45)', stroke: '#8a93a8', width: 3 });
        for (const b of s.balls) view.circle(b.pos, b.r, { fill: b.col, stroke: '#0d0f14', width: 1 });
        const c = s.balls[0];
        if (s.t === 0) view.arrow(c.pos, add(c.pos, scale(c.vel, VTIP)), C.a, 'v');
        if (s.last) {
          const L = s.last;
          view.arrow(L.at, add(L.at, scale(L.n, 1.2)), C.good, 'n');
          view.arrow(L.b.pos, add(L.b.pos, scale(L.n, Math.min(3, L.j * L.ib * 0.15))), C.bad, 'Δv');
        }
      },
      readout(p) {
        const P = momentum(), E = energy(), L = s.last;
        return `momentum Σ m·v = ${fv(P)}  (start ${fv(s.p0)})     kinetic energy Σ ½mv² = ${f(E)}  (start ${f(s.E0)}, ${f(100 * E / (s.E0 || 1), 0)}%)
${L ? `last hit: n = ${fv(L.n, 3)}   vRel = dot(vb - va, n) = ${f(L.vRel)}
j = -(1 + ${f(p.e)}) · ${f(L.vRel)} / (${f(L.ia, 2)} + ${f(L.ib, 2)}) = <b>${f(L.j)}</b>   Δva = ${fv(scale(L.n, -L.j * L.ia))}   Δvb = ${fv(scale(L.n, L.j * L.ib))}` : 'no collision yet'}`;
      },
    };
  },
};
