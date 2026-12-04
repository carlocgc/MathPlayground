import { v2, add, sub, scale, dot, len, norm, clamp, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const BOX = [[v2(-9, -6), v2(9, -6)], [v2(9, -6), v2(9, 6)], [v2(9, 6), v2(-9, 6)], [v2(-9, 6), v2(-9, -6)]];
const VTIP = 0.5; // velocity handle drawn at pos + vel * 0.5

// Closest point on segment ab to p (projection clamped to the segment).
const closest = (p, a, b) => { const ab = sub(b, a), t = clamp(dot(sub(p, a), ab) / dot(ab, ab), 0, 1); return add(a, scale(ab, t)); };

// One physics step against every wall. Returns the bounce if one happened.
function move(b, walls, r, e, dt) {
  b.pos = add(b.pos, scale(b.vel, dt));
  let hit = null;
  for (const [a, c] of walls) {
    const cp = closest(b.pos, a, c), d = sub(b.pos, cp);
    if (len(d) < r && dot(b.vel, d) < 0) {
      const n = norm(d), vin = b.vel, vn = dot(vin, n);
      b.vel = sub(vin, scale(n, (1 + e) * vn)); // e = 1 is the pure reflection v - 2(v·n)n
      b.pos = add(cp, scale(n, r));
      hit = { at: cp, vin, n, vn, vout: b.vel };
    }
  }
  return hit;
}

export default {
  dim: '2d',
  hint: 'Drag the ball, its velocity tip, and the ends of the angled wall.',
  description: `
<p>When a ball hits a wall, the part of its velocity going <i>into</i> the wall flips; the part sliding <i>along</i> it is kept. The dot product splits the two.</p>
<h4>Reflection</h4>
<pre>n = wall normal (unit)
into = (v·n) n            // normal component
along = v - into          // tangent component
r = along - into = v - 2(v·n)n</pre>
<h4>Bounciness</h4>
<pre>v' = v - (1 + e)(v·n)n</pre>
<p><code>e = 1</code>: perfect bounce. <code>e = 0</code>: the normal part is removed and the ball slides along the wall — the same formula gives character "wall sliding" in a platformer or FPS.</p>
<h4>Finding the normal</h4>
<p>Here the normal is <code>normalize(ball - closestPointOnWall)</code>, which also handles wall corners. Only bounce when <code>v·n &lt; 0</code> (moving into the wall), or a ball that overlaps for two frames bounces back in.</p>
<h4>Also used for</h4>
<p>Laser and light reflections, ricochets, mirror puzzles, environment mapping in shaders (<code>reflect()</code> in GLSL/HLSL is exactly this formula).</p>`,
  params: [
    { key: 'pos', label: 'Ball pos', type: 'vec2', value: v2(-6, 3) },
    { key: 'vel', label: 'Velocity', type: 'vec2', value: v2(6, -4) },
    { key: 'W1', label: 'Wall start', type: 'vec2', value: v2(-1, -6) },
    { key: 'W2', label: 'Wall end', type: 'vec2', value: v2(7, 0) },
    { key: 'e', label: 'Restitution e', type: 'number', value: 1, min: 0, max: 1, step: 0.01 },
    { key: 'r', label: 'Ball radius', type: 'number', value: 0.5, min: 0.1, max: 2, step: 0.05 },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.ball.pos, (v) => api.setParam('pos', v), C.b);
    view.handle(() => add(s.ball.pos, scale(s.ball.vel, VTIP)), (v) => api.setParam('vel', scale(sub(v, s.ball.pos), 1 / VTIP)), C.a);
    view.handle(() => s.p.W1, (v) => api.setParam('W1', v), C.c);
    view.handle(() => s.p.W2, (v) => api.setParam('W2', v), C.c);
    const walls = (p) => [...BOX, [p.W1, p.W2]];

    // Simulate ahead on a copy to draw the predicted path and find the first bounce.
    const predict = (p) => {
      const b = { pos: s.ball.pos, vel: s.ball.vel }, pts = [b.pos]; let first = null;
      for (let i = 0; i < 400; i++) { const h = move(b, walls(p), p.r, p.e, 0.01); if (h && !first) first = h; if (i % 4 === 0) pts.push(b.pos); }
      return { pts, first };
    };

    return {
      reset(p) { s.p = p; s.ball = { pos: { ...p.pos }, vel: { ...p.vel } }; s.last = null; s.trail = []; },
      step(p, dt) {
        for (let i = 0; i < 4; i++) { const h = move(s.ball, walls(p), p.r, p.e, dt / 4); if (h) s.last = h; } // substeps stop fast balls tunnelling
        s.trail.push(s.ball.pos); if (s.trail.length > 300) s.trail.shift();
      },
      draw(p) {
        s.p = p;
        const pr = predict(p);
        view.clear();
        for (const [a, b] of BOX) view.line(a, b, '#8a93a8', 3);
        view.line(p.W1, p.W2, C.c, 4);
        for (let i = 1; i < pr.pts.length; i++) view.line(pr.pts[i - 1], pr.pts[i], 'rgba(138,147,168,.5)', 1, [3, 5]);
        for (let i = 1; i < s.trail.length; i++) view.line(s.trail[i - 1], s.trail[i], 'rgba(255,200,87,.4)', 2);
        const h = s.last || pr.first;
        if (h) { // decomposition at the bounce point
          const into = scale(h.n, h.vn);
          view.arrow(sub(h.at, scale(h.vin, 0.4)), h.at, C.bad, 'v');
          view.arrow(h.at, add(h.at, scale(h.n, 1.5)), C.good, 'n');
          view.arrow(h.at, add(h.at, scale(h.vout, 0.4)), C.a, 'r');
          view.line(h.at, add(h.at, scale(into, 0.4)), C.bad, 1, [2, 3]);
        }
        view.circle(s.ball.pos, p.r, { fill: C.b });
        view.arrow(s.ball.pos, add(s.ball.pos, scale(s.ball.vel, VTIP)), C.a);
      },
      readout(p) {
        const h = s.last || predict(p).first;
        if (!h) return `v = ${fv(s.ball.vel)}   no bounce predicted`;
        return `${s.last ? 'last bounce' : 'next bounce'}:  v = ${fv(h.vin)}   n = ${fv(h.n, 3)}
v·n = ${f(h.vin.x)}*${f(h.n.x, 3)} + ${f(h.vin.y)}*${f(h.n.y, 3)} = <b>${f(h.vn, 3)}</b>   (negative = moving into the wall)
r = v - (1 + e)(v·n)n = ${fv(h.vin)} - ${f(1 + p.e)}*${f(h.vn, 3)}*${fv(h.n, 3)} = <b>${fv(h.vout)}</b>
speed in ${f(len(h.vin))} → out ${f(len(h.vout))}`;
      },
    };
  },
};
