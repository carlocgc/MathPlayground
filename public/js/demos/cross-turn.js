import { v2, sub, add, scale, dot, len, norm, cross2, fromAngle, rotate2, rad, deg, clamp, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

export default {
  dim: '2d',
  hint: 'Drag the missile and the target. Run fires the missile.',
  description: `
<p>A homing missile needs one decision each frame: <b>turn left or right?</b> The 2D cross product answers it.</p>
<h4>2D cross product</h4>
<pre>cross(a, b) = a.x*b.y - a.y*b.x
            = |a||b|sin(θ)</pre>
<p>It is the <code>z</code> of the 3D cross product of <code>(a.x, a.y, 0)</code> and <code>(b.x, b.y, 0)</code>. Positive → <code>b</code> is counter-clockwise (<b>left</b>) of <code>a</code>; negative → clockwise (<b>right</b>); zero → parallel (dead ahead or directly behind).</p>
<h4>Steering</h4>
<pre>h = heading (unit), d = normalize(target - pos)
side  = sign(cross(h, d))           // which way
angle = acos(clamp(dot(h, d)))      // how far
heading = rotate(h, side * min(turnRate*dt, angle))</pre>
<p>Dot tells you <i>how much</i> to turn, cross tells you <i>which way</i>. Clamping to <code>angle</code> stops the missile overshooting and wobbling.</p>
<h4>Also used for</h4>
<p>Which side of a line/wall a point is on, polygon winding (clockwise or not), point-in-triangle tests, AI "flank left or right".</p>
<h4>Pitfall</h4>
<p>When the target is exactly behind, cross is 0 and the sign is undefined — pick a default side.</p>`,
  params: [
    { key: 'pos', label: 'Missile pos', type: 'vec2', value: v2(-6, -5) },
    { key: 'heading', label: 'Heading (°)', type: 'number', value: 0, min: -180, max: 180, step: 1 },
    { key: 'target', label: 'Target pos', type: 'vec2', value: v2(4, 3) },
    { key: 'speed', label: 'Missile speed', type: 'number', value: 5, min: 0.5, max: 15, step: 0.1 },
    { key: 'turn', label: 'Turn rate (°/s)', type: 'number', value: 120, min: 5, max: 720, step: 1 },
    { key: 'evade', label: 'Target moves', type: 'bool', value: true },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.pos, (v) => { s.pos = v; api.setParam('pos', v); }, C.a);
    view.handle(() => s.target, (v) => { s.target = v; api.setParam('target', v); }, C.b);

    const calc = () => {
      const d = norm(sub(s.target, s.pos)), c = cross2(s.h, d), dt = dot(s.h, d);
      return { d, c, dt, angle: Math.acos(clamp(dt, -1, 1)) };
    };

    return {
      reset(p) { Object.assign(s, { pos: { ...p.pos }, target: { ...p.target }, h: fromAngle(rad(p.heading)), t: 0, trail: [], hit: false }); },
      step(p, dt) {
        if (s.hit) return false;
        s.t += dt;
        if (p.evade) s.target = add(p.target, v2(Math.cos(s.t * 0.9) * 3 - 3, Math.sin(s.t * 1.4) * 2.5));
        const { c, angle } = calc();
        const side = c > 1e-6 ? 1 : c < -1e-6 ? -1 : (angle > 1 ? 1 : 0); // directly behind: default to left
        s.h = norm(rotate2(s.h, side * Math.min(rad(p.turn) * dt, angle)));
        s.pos = add(s.pos, scale(s.h, p.speed * dt));
        s.trail.push(s.pos); if (s.trail.length > 400) s.trail.shift();
        if (len(sub(s.target, s.pos)) < 0.4 || s.t > 30) { s.hit = len(sub(s.target, s.pos)) < 0.4; return false; }
      },
      draw() {
        const r = calc();
        view.clear();
        for (let i = 1; i < s.trail.length; i++) view.line(s.trail[i - 1], s.trail[i], 'rgba(95,179,255,.35)', 2);
        view.line(s.pos, s.target, C.muted, 1, [4, 4]);
        // Half-plane tint: left side of the heading is green, right is red.
        const L = rotate2(s.h, Math.PI / 2);
        view.poly([s.pos, add(s.pos, scale(add(s.h, L), 4)), add(s.pos, scale(add(scale(s.h, -1), L), 4))], { fill: 'rgba(95,211,138,.10)' });
        view.poly([s.pos, add(s.pos, scale(sub(s.h, L), 4)), add(s.pos, scale(sub(scale(s.h, -1), L), 4))], { fill: 'rgba(255,107,107,.10)' });
        view.arrow(s.pos, add(s.pos, scale(s.h, 2.5)), C.a, 'h');
        view.arrow(s.pos, add(s.pos, scale(r.d, 2)), C.b, 'd');
        view.text(add(s.pos, scale(L, 2.5)), 'left (+)', C.good, -20, 0);
        view.text(add(s.pos, scale(L, -2.5)), 'right (−)', C.bad, -20, 0);
        view.circle(s.target, 0.4, { stroke: C.b });
        view.point(s.target, C.b, s.hit ? 'HIT!' : 'target', 6);
        view.point(s.pos, C.a, 'missile');
      },
      readout() {
        const r = calc();
        const side = r.c > 1e-6 ? '<span class="good">LEFT</span>' : r.c < -1e-6 ? '<span class="bad">RIGHT</span>' : '<span class="warn">straight / behind</span>';
        return `h = ${fv(s.h, 3)}     d = norm(target - pos) = ${fv(r.d, 3)}
cross(h, d) = h.x*d.y - h.y*d.x = ${f(s.h.x, 3)}*${f(r.d.y, 3)} - ${f(s.h.y, 3)}*${f(r.d.x, 3)} = <b>${f(r.c, 3)}</b>  → turn ${side}
dot(h, d)   = ${f(r.dt, 3)}  → angle to target ${f(deg(r.angle), 1)}° (${r.dt >= 0 ? 'ahead' : 'behind'})
${s.hit ? '<span class="good">Target hit.</span>' : ''}`;
      },
    };
  },
};
