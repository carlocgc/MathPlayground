import { v2, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const GROUND_Y = -4, LEDGE_X = -2, START_X = -9, FALL_Y = -10, SIM_DT = 1 / 240;

// Designer numbers → physics: jump height H reached at time th.
const physics = (p) => ({ g: 2 * p.H / (p.th * p.th), v0: 2 * p.H / p.th });

// Simulate the run: walk off the ledge, press jump `late` ms after leaving it.
function simulate(p) {
  const { g, v0 } = physics(p), plat = p.plat, path = [];
  let x = START_X, y = GROUND_Y, vy = 0, t = 0, leftAt = null, jumped = false, outcome = null, apex = null;
  const pressAt = () => leftAt + p.late / 1000;
  while (t < 6 && !outcome) {
    const onGround = !jumped && x <= LEDGE_X && y >= GROUND_Y;
    if (leftAt === null && x > LEDGE_X) leftAt = t;
    if (!jumped && leftAt !== null && t >= pressAt()) {
      if (t - leftAt <= p.coyote / 1000) { jumped = true; vy = v0; } // coyote time: still allowed to jump
      else jumped = 'late';
    }
    if (!onGround) {
      const grav = vy > 0 ? g : g * p.fall; // heavier on the way down
      const prevVy = vy;
      vy -= grav * SIM_DT; y += vy * SIM_DT;
      if (prevVy > 0 && vy <= 0) apex = v2(x, y);
      if (vy < 0 && y <= plat.y && x >= plat.x && y > plat.y - 0.5) { y = plat.y; outcome = 'landed'; }
      if (y < FALL_Y || (x >= plat.x && y <= plat.y - 0.5)) outcome = 'fell'; // fell, or ran into the platform's side
    }
    x += p.speed * SIM_DT; t += SIM_DT;
    if (Math.round(t / SIM_DT) % 4 === 0) path.push({ t, pos: v2(x, y) });
  }
  path.push({ t, pos: v2(x, y) });
  return { path, outcome: outcome || 'fell', jumped, leftAt, apex, g, v0 };
}

export default {
  dim: '2d',
  hint: 'Drag the far platform. Run plays the jump; try a late press with and without coyote time.',
  description: `
<p>Designers don't think in gravity and launch speed — they think "jump 3 tiles high, reach the top in 0.4 s". Two lines of algebra turn those into physics, so the jump can be tuned in the units that matter.</p>
<h4>Height and time → gravity and launch speed</h4>
<pre>H  = jump height,  th = time to apex
g  = 2·H / th²
v0 = 2·H / th          // = g·th</pre>
<p>From <code>y = v0·t - ½g·t²</code> peaking at <code>t = th</code>. Change the height and the timing stays the same — the feel survives level-design changes.</p>
<h4>Faster fall</h4>
<pre>gravity = vy &gt; 0 ? g : g · fallMultiplier</pre>
<p>A symmetric arc feels floaty. Falling 1.5–3× faster makes jumps snappy. Time to fall back the same height: <code>th / √fallMultiplier</code>.</p>
<h4>Coyote time</h4>
<p>Players press jump a few frames after running off a ledge and swear they pressed it in time. <b>Coyote time</b> lets the jump through if it's within ~80–150 ms of leaving the ground. Players never notice it — only its absence.</p>
<h4>Jump buffering</h4>
<p>The mirror trick: remember a jump pressed shortly <i>before</i> landing and fire it on touchdown. Both are timers, not physics.</p>`,
  params: [
    { key: 'H', label: 'Jump height', type: 'number', value: 3, min: 0.5, max: 8, step: 0.1 },
    { key: 'th', label: 'Time to apex (s)', type: 'number', value: 0.4, min: 0.15, max: 1.2, step: 0.01 },
    { key: 'fall', label: 'Fall multiplier', type: 'number', value: 2, min: 1, max: 4, step: 0.1 },
    { key: 'speed', label: 'Run speed', type: 'number', value: 7, min: 2, max: 15, step: 0.1 },
    { key: 'late', label: 'Press late by (ms)', type: 'number', value: 90, min: 0, max: 300, step: 5 },
    { key: 'coyote', label: 'Coyote time (ms)', type: 'number', value: 120, min: 0, max: 300, step: 5 },
    { key: 'plat', label: 'Far platform', type: 'vec2', value: v2(2, -2) },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.p.plat, (v) => api.setParam('plat', v), C.b);
    const at = (t) => { const P = s.sim.path; let k = 0; while (k < P.length - 1 && P[k + 1].t <= t) k++; return P[k].pos; };

    return {
      reset(p) { s.p = p; s.sim = simulate(p); s.t = 0; },
      step(p, dt) { s.t += dt; return s.t < s.sim.path[s.sim.path.length - 1].t + 0.4; },
      draw(p) {
        s.p = p; s.sim = simulate(p); // cheap: re-plan as the sliders move
        const r = s.sim, ok = r.outcome === 'landed';
        view.clear();
        view.poly([v2(-30, GROUND_Y), v2(LEDGE_X, GROUND_Y), v2(LEDGE_X, -12), v2(-30, -12)], { fill: '#1b1e27', stroke: '#8a93a8' });
        view.poly([v2(p.plat.x, p.plat.y), v2(30, p.plat.y), v2(30, -12), v2(p.plat.x, -12)], { fill: '#1b1e27', stroke: '#8a93a8' });
        if (r.leftAt !== null) { // the coyote window: ground the runner covers after the ledge while a jump still counts
          const w = p.speed * p.coyote / 1000;
          view.poly([v2(LEDGE_X, GROUND_Y), v2(LEDGE_X + w, GROUND_Y), v2(LEDGE_X + w, GROUND_Y - 0.3), v2(LEDGE_X, GROUND_Y - 0.3)], { fill: 'rgba(95,211,138,.5)' });
          const px = LEDGE_X + p.speed * p.late / 1000;
          view.line(v2(px, GROUND_Y + 0.6), v2(px, GROUND_Y - 0.6), r.jumped === true ? C.good : C.bad, 2);
          view.text(v2(px, GROUND_Y - 0.6), 'press', r.jumped === true ? C.good : C.bad, -16, 14);
        }
        for (let k = 1; k < r.path.length; k++) view.line(r.path[k - 1].pos, r.path[k].pos, ok ? 'rgba(95,211,138,.6)' : 'rgba(255,107,107,.6)', 2, [5, 4]);
        if (r.apex) { view.point(r.apex, C.c, `apex +${f(r.apex.y - GROUND_Y, 1)}`, 4); }
        const me = at(s.t);
        view.poly([v2(me.x - 0.35, me.y), v2(me.x + 0.35, me.y), v2(me.x + 0.35, me.y + 1), v2(me.x - 0.35, me.y + 1)], { fill: C.a });
      },
      readout(p) {
        const r = s.sim, tDown = p.th / Math.sqrt(p.fall);
        return `g = 2·H/th² = 2·${f(p.H)}/${f(p.th)}² = <b>${f(r.g)}</b>    v0 = 2·H/th = <b>${f(r.v0)}</b>
rise ${f(p.th)} s, fall back the same height in th/√${f(p.fall, 1)} = ${f(tDown)} s   (total ${f(p.th + tDown)} s, ${f(p.speed * (p.th + tDown))} units of run)
pressed ${p.late} ms after leaving the ledge, coyote window ${p.coyote} ms → ${r.jumped === true ? (p.late > 0 ? '<span class="good">jump allowed (coyote time)</span>' : '<span class="good">jumped on the ledge</span>') : '<span class="bad">too late: already falling</span>'}
result: ${r.outcome === 'landed' ? `<span class="good">landed</span> at ${fv(r.path[r.path.length - 1].pos)}` : '<span class="bad">missed the platform</span>'}`;
      },
    };
  },
};
