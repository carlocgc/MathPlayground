import { v2, add, scale, fromAngle, deg, rad, wrapAngle, f } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const METHODS = ['shortest (wrapped)', 'naive (target − current)'];

export default {
  dim: '2d',
  hint: 'Drag the target round the left side, across the ±180° seam. Run moves it in a circle.',
  description: `
<p>Turning a direction into an angle, and turning towards an angle, are where most angle bugs live: a turret that spins the long way round, or aims backwards half the time.</p>
<h4>atan2, not atan</h4>
<pre>angle = atan2(dy, dx)   // -180°..180°, every quadrant
angle = atan(dy / dx)   // -90°..90°: wrong whenever dx < 0</pre>
<p><code>dy/dx</code> loses the signs: (1, 1) and (−1, −1) give the same ratio. <code>atan2</code> takes both numbers so it can tell which quadrant you're in, and it doesn't divide by zero when dx = 0.</p>
<h4>Shortest turn: wrap the difference</h4>
<pre>delta = target - current               // can be ±359°
delta = delta - 360° · floor((delta + 180°) / 360°)   // now -180°..180°
current += clamp(delta, -turnRate·dt, turnRate·dt)</pre>
<p>Angles repeat every 360°, so 170° and −170° are only 20° apart, but subtracting them gives 340°. Wrapping the difference into ±180° picks the short way. Use <code>floor</code>, not <code>%</code>: in most languages <code>%</code> keeps the sign and leaves −340° alone.</p>
<p>With vectors you can skip angles completely: the sign of the 2D cross product says left or right (see <i>Turn left or right</i>). Angles are still handy for UI, rotations and turn-rate limits.</p>`,
  params: [
    { key: 'target', label: 'Target', type: 'vec2', value: v2(-6, 2) },
    { key: 'rate', label: 'Turn rate (°/s)', type: 'number', value: 120, min: 10, max: 720, step: 10 },
    { key: 'method', label: 'Turn method', type: 'select', value: METHODS[0], options: METHODS },
    { key: 'atan', label: 'Show atan(dy/dx)', type: 'bool', value: true },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.p.target, (v) => api.setParam('target', v), C.b);
    const goal = (p) => Math.atan2(p.target.y, p.target.x);
    const turn = (p) => (p.method === METHODS[0] ? wrapAngle(goal(p) - s.cur) : goal(p) - s.cur);

    return {
      reset(p) { s.p = p; s.cur = rad(-30); s.t = 0; },
      step(p, dt) {
        s.t += dt;
        const r = Math.hypot(p.target.x, p.target.y) || 6;
        const t = fromAngle(Math.PI * 0.9 + Math.sin(s.t * 0.7) * 0.6); // swings back and forth across 180°
        api.setParam('target', v2(+(t.x * r).toFixed(2), +(t.y * r).toFixed(2)));
        const d = turn(p), max = rad(p.rate) * dt;
        s.cur = wrapAngle(s.cur + Math.max(-max, Math.min(max, d)));
      },
      draw(p) {
        s.p = p;
        view.clear();
        const R = 7, g = goal(p), d = turn(p);
        view.circle(v2(), R, { stroke: '#2c3140', width: 1 });
        for (const a of [0, 90, -90]) view.text(scale(fromAngle(rad(a)), R + 0.6), `${a}°`, C.muted, -12, 4);
        view.line(v2(-R - 1, 0), v2(-R + 1.2, 0), C.bad, 3); // the seam where +180 meets −180
        view.text(v2(-R - 1, 0), '±180° seam', C.bad, -30, -10);
        // turn arc from current to current + delta, the way the turret will actually go
        const pts = [];
        for (let i = 0; i <= 40; i++) pts.push(scale(fromAngle(s.cur + (d * i) / 40), 2.2));
        for (let i = 1; i < pts.length; i++) view.line(pts[i - 1], pts[i], p.method === METHODS[0] ? C.good : C.bad, 2);
        view.arrow(v2(), p.target, C.b, 'target', 1.5);
        if (p.atan && p.target.x !== 0) {
          const wrong = Math.atan(p.target.y / p.target.x);
          if (p.target.x < 0) view.arrow(v2(), scale(fromAngle(wrong), 5), C.bad, 'atan(dy/dx)', 1.5);
        }
        view.circle(v2(), 1, { fill: '#2c3140', stroke: C.a });
        view.arrow(v2(), scale(fromAngle(s.cur), 4), C.a, 'turret', 4);
        view.text(add(v2(), scale(fromAngle(g), 3)), `${f(deg(g), 0)}°`, C.b, 6, 0);
      },
      readout(p) {
        const g = goal(p), raw = g - s.cur, w = wrapAngle(raw), { x, y } = p.target;
        const at = x !== 0 ? deg(Math.atan(y / x)) : NaN;
        return `atan2(${f(y)}, ${f(x)}) = <b>${f(deg(g), 1)}°</b>   atan(dy/dx) = ${Number.isNaN(at) ? 'divides by zero' : `${f(at, 1)}°`}${x < 0 ? ' <span class="bad">(wrong half: dx &lt; 0)</span>' : ''}
current = ${f(deg(s.cur), 1)}°   target − current = ${f(deg(raw), 1)}°   wrapped = <b>${f(deg(w), 1)}°</b>
${p.method === METHODS[0] ? `turning ${w >= 0 ? 'left (CCW)' : 'right (CW)'} ${f(Math.abs(deg(w)), 1)}°: the short way` : Math.abs(raw) > Math.PI ? `<span class="bad">turning ${f(Math.abs(deg(raw)), 1)}° the long way round (${f(360 - Math.abs(deg(raw)), 1)}° the other way)</span>` : 'naive delta is fine here: |delta| ≤ 180°'}`;
      },
    };
  },
};
