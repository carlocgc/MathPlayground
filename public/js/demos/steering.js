import { v2, add, sub, scale, len, norm, dot, fromAngle, angle2, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const MODES = ['seek', 'arrive', 'flee', 'wander', 'flock'];
const BX = 15, BY = 9.5; // wrap-around bounds
const limit = (v, m) => (len(v) > m ? scale(norm(v), m) : v);
const wrap = (p) => v2(((p.x + BX) % (2 * BX) + 2 * BX) % (2 * BX) - BX, ((p.y + BY) % (2 * BY) + 2 * BY) % (2 * BY) - BY);

export default {
  dim: '2d',
  hint: 'Pick a behaviour, press Run, drag the target.',
  description: `
<p><b>Steering behaviours</b> (Craig Reynolds, 1999) move game characters with nothing but vector arithmetic. Each agent has a position and velocity; every frame a behaviour says what velocity it <i>wants</i>, and the difference becomes a force.</p>
<h4>The core</h4>
<pre>desired  = (where I want to go) * maxSpeed
steering = limit(desired - velocity, maxForce)
velocity = limit(velocity + steering * dt, maxSpeed)
position += velocity * dt</pre>
<p>Limiting the force gives smooth turns and momentum for free. The highlighted agent shows <span style="color:#5fb3ff">velocity</span>, <span style="color:#ffc857">desired</span> and <span style="color:#ff6b6b">steering</span>.</p>
<h4>Behaviours</h4>
<p><b>Seek</b>: desired points at the target — overshoots and orbits. <b>Arrive</b>: scale desired speed down inside a slowing radius: <code>speed = maxSpeed * min(1, dist / slowRadius)</code>. <b>Flee</b>: seek in reverse, only when close. <b>Wander</b>: seek a point that drifts around a circle ahead of the agent.</p>
<h4>Flocking (boids)</h4>
<p>Three rules over neighbours within a radius: <b>separation</b> (steer away, weighted by 1/distance), <b>alignment</b> (match their average velocity), <b>cohesion</b> (seek their average position). Weighted and summed, they produce flocks and schools with no leader.</p>`,
  params: [
    { key: 'mode', label: 'Behaviour', type: 'select', value: 'arrive', options: MODES },
    { key: 'target', label: 'Target', type: 'vec2', value: v2(6, 2) },
    { key: 'count', label: 'Agents', type: 'number', value: 12, min: 1, max: 60, step: 1 },
    { key: 'maxSpeed', label: 'Max speed', type: 'number', value: 5, min: 1, max: 12, step: 0.1 },
    { key: 'maxForce', label: 'Max force', type: 'number', value: 6, min: 0.5, max: 30, step: 0.1 },
    { key: 'slow', label: 'Slowing radius', type: 'number', value: 4, min: 0.5, max: 10, step: 0.1 },
    { key: 'sep', label: 'Separation w', type: 'number', value: 1.8, min: 0, max: 5, step: 0.1 },
    { key: 'ali', label: 'Alignment w', type: 'number', value: 1, min: 0, max: 5, step: 0.1 },
    { key: 'coh', label: 'Cohesion w', type: 'number', value: 1, min: 0, max: 5, step: 0.1 },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.p.target, (v) => api.setParam('target', v), C.b);

    // What each agent wants this frame. Returns the desired velocity (and debug points).
    function desired(a, p, i) {
      const d = sub(p.target, a.pos), dist = len(d);
      if (p.mode === 'seek') return scale(norm(d), p.maxSpeed);
      if (p.mode === 'arrive') return scale(norm(d), p.maxSpeed * Math.min(1, dist / p.slow));
      if (p.mode === 'flee') return dist < 6 ? scale(norm(d), -p.maxSpeed) : a.vel;
      if (p.mode === 'wander') {
        const ahead = add(a.pos, scale(norm(a.vel), 2)), w = add(ahead, fromAngle(angle2(a.vel) + a.wa));
        a.dbg = { ahead, w };
        return scale(norm(sub(w, a.pos)), p.maxSpeed);
      }
      // flock
      let sep = v2(), ali = v2(), coh = v2(), n = 0;
      s.agents.forEach((o, j) => {
        if (j === i) return;
        const off = sub(a.pos, o.pos), dd = len(off);
        if (dd > 3.5 || dd === 0) return;
        sep = add(sep, scale(off, 1 / (dd * dd))); ali = add(ali, o.vel); coh = add(coh, o.pos); n++;
      });
      if (!n) return a.vel;
      const want = (v) => (len(v) ? sub(scale(norm(v), p.maxSpeed), a.vel) : v2());
      return add(a.vel, add(add(scale(want(sep), p.sep), scale(want(ali), p.ali)), scale(want(sub(scale(coh, 1 / n), a.pos)), p.coh)));
    }

    return {
      reset(p) {
        s.p = p;
        s.agents = Array.from({ length: Math.round(p.count) }, (_, i) => ({
          pos: v2(-8 + Math.cos(i * 2.4) * (2 + (i % 5)), Math.sin(i * 2.4) * (2 + (i % 5))),
          vel: scale(fromAngle(i * 1.7), 2), wa: 0,
        }));
      },
      step(p, dt) {
        s.agents.forEach((a, i) => {
          if (p.mode === 'wander') a.wa += (Math.random() - 0.5) * 6 * dt;
          a.des = desired(a, p, i);
          a.steer = limit(sub(a.des, a.vel), p.maxForce);
          a.vel = limit(add(a.vel, scale(a.steer, dt)), p.maxSpeed);
        });
        for (const a of s.agents) a.pos = wrap(add(a.pos, scale(a.vel, dt)));
      },
      draw(p) {
        s.p = p;
        view.clear();
        if (p.mode !== 'wander' && p.mode !== 'flock') {
          view.circle(p.target, p.mode === 'flee' ? 6 : p.slow, { stroke: '#2c3140', width: 1 });
          view.point(p.target, C.b, 'target', 7);
        }
        s.agents.forEach((a, i) => {
          const h = len(a.vel) > 1e-3 ? norm(a.vel) : v2(1, 0), side = v2(-h.y, h.x);
          view.poly([add(a.pos, scale(h, 0.6)), add(a.pos, add(scale(h, -0.4), scale(side, 0.3))), add(a.pos, add(scale(h, -0.4), scale(side, -0.3)))],
            { fill: i === 0 ? '#dfe3ec' : 'rgba(95,179,255,.75)' });
        });
        const a = s.agents[0];
        if (a) {
          if (p.mode === 'flock') view.circle(a.pos, 3.5, { stroke: '#2c3140', width: 1 });
          if (a.dbg && p.mode === 'wander') { view.circle(a.dbg.ahead, 1, { stroke: '#3a4155', width: 1 }); view.point(a.dbg.w, C.c, '', 3); }
          view.arrow(a.pos, add(a.pos, scale(a.vel, 0.5)), C.a);
          if (a.des) view.arrow(a.pos, add(a.pos, scale(a.des, 0.5)), C.b);
          if (a.steer) view.arrow(add(a.pos, scale(a.vel, 0.5)), add(add(a.pos, scale(a.vel, 0.5)), scale(a.steer, 0.3)), C.bad);
        }
      },
      readout(p) {
        const a = s.agents[0];
        if (!a) return '';
        const d = a.des || a.vel, st = a.steer || v2();
        return `agent 0  ${p.mode}   |velocity| = ${f(len(a.vel))} / ${f(p.maxSpeed)}
desired  = ${fv(d)}${p.mode === 'arrive' ? `   (speed scaled by min(1, ${f(len(sub(p.target, a.pos)))} / ${f(p.slow)}) = ${f(Math.min(1, len(sub(p.target, a.pos)) / p.slow))})` : ''}
steering = limit(desired - velocity, ${f(p.maxForce)}) = ${fv(st)}   |steering| = ${f(len(st))}
heading vs desired: dot = ${f(dot(norm(a.vel), norm(d)), 3)}${len(st) >= p.maxForce - 1e-6 ? '   <span class="warn">force limited: turning as hard as allowed</span>' : ''}`;
      },
    };
  },
};
