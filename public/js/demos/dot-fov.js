import { v2, sub, add, scale, dot, len, norm, fromAngle, rad, deg, f, fv, clamp } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

export default {
  dim: '2d',
  hint: 'Drag the guard and the player.',
  description: `
<p>A guard can see the player when the player is <b>inside the vision cone</b>: close enough, and within half the field-of-view angle of where the guard faces.</p>
<h4>The dot product</h4>
<pre>a·b = a.x*b.x + a.y*b.y = |a||b|cos(θ)</pre>
<p>With both vectors normalised (length 1) the dot product <i>is</i> <code>cos(θ)</code>: 1 when they point the same way, 0 at 90°, −1 when opposite.</p>
<h4>The test</h4>
<pre>f = guard forward (unit)
d = normalize(player - guard)
seen = dot(f, d) >= cos(fov / 2)
       && |player - guard| <= range</pre>
<p>No <code>acos</code> per frame: precompute <code>cos(fov/2)</code> once and compare cosines. Bigger cosine = smaller angle.</p>
<h4>Also useful</h4>
<p>The sign alone says <b>in front</b> (&gt; 0) or <b>behind</b> (&lt; 0). Games use it for backstab bonuses, "is the enemy facing me", and culling.</p>
<h4>Pitfalls</h4>
<p>Forgetting to normalise <code>d</code> makes the result grow with distance. Range checks can use squared length to skip the square root.</p>`,
  params: [
    { key: 'guard', label: 'Guard pos', type: 'vec2', value: v2(-4, 0) },
    { key: 'facing', label: 'Facing (°)', type: 'number', value: 0, min: -180, max: 180, step: 1 },
    { key: 'fov', label: 'FOV (°)', type: 'number', value: 90, min: 1, max: 360, step: 1 },
    { key: 'range', label: 'Range', type: 'number', value: 8, min: 1, max: 15, step: 0.1 },
    { key: 'player', label: 'Player pos', type: 'vec2', value: v2(2, 2) },
    { key: 'sweep', label: 'Guard sweep (°/s)', type: 'number', value: 40, min: 0, max: 180, step: 1 },
    { key: 'walk', label: 'Player speed', type: 'number', value: 2.5, min: 0, max: 8, step: 0.1 },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.guard, (v) => { s.guard = v; api.setParam('guard', v); }, C.a);
    view.handle(() => s.player, (v) => { s.player = v; s.home = v; api.setParam('player', v); }, C.b);

    const calc = (p) => {
      const fwd = fromAngle(s.facing);
      const d = sub(s.player, s.guard);
      const dist = len(d), dn = norm(d);
      const fd = dot(fwd, dn), cosHalf = Math.cos(rad(p.fov) / 2);
      return { fwd, d, dist, dn, fd, cosHalf, seen: fd >= cosHalf && dist <= p.range };
    };

    return {
      reset(p) { Object.assign(s, { guard: { ...p.guard }, player: { ...p.player }, home: { ...p.player }, facing: rad(p.facing), t: 0, spotted: 0 }); },
      step(p, dt) {
        s.t += dt;
        s.facing = rad(p.facing) + Math.sin(s.t * rad(p.sweep) / rad(60)) * rad(60); // sweep ±60° around the set facing
        s.player = add(s.home, v2(Math.sin(s.t * p.walk / 4) * 5, Math.sin(s.t * p.walk / 2) * 1.5)); // figure-8 sneak path
        if (calc(p).seen) s.spotted += dt;
      },
      draw(p) {
        const r = calc(p);
        view.clear();
        view.circle(s.guard, p.range, { stroke: '#2c3140', width: 1 });
        const col = r.seen ? 'rgba(255,107,107,.28)' : 'rgba(95,211,138,.18)';
        view.wedge(s.guard, s.facing, rad(p.fov) / 2, p.range, { fill: col, stroke: r.seen ? C.bad : C.good, width: 1 });
        view.line(s.guard, s.player, C.muted, 1, [4, 4]);
        view.arrow(s.guard, add(s.guard, scale(r.fwd, 2)), C.a, 'f');
        view.arrow(s.guard, add(s.guard, scale(r.dn, 2)), C.b, 'd');
        view.point(s.guard, C.a, 'guard');
        view.point(s.player, r.seen ? C.bad : C.b, r.seen ? 'player — SEEN!' : 'player', 7);
      },
      readout(p) {
        const r = calc(p);
        const angle = deg(Math.acos(clamp(r.fd, -1, 1)));
        return `f = (cos θ, sin θ)         = ${fv(r.fwd)}
d = norm(player - guard)  = ${fv(r.dn)}   |player-guard| = ${f(r.dist)}
f·d = ${f(r.fwd.x)}*${f(r.dn.x)} + ${f(r.fwd.y)}*${f(r.dn.y)} = <b>${f(r.fd, 3)}</b>   (angle ${f(angle, 1)}°, ${r.fd >= 0 ? 'in front' : 'behind'})
cos(fov/2) = cos(${f(p.fov / 2, 1)}°) = ${f(r.cosHalf, 3)}
${f(r.fd, 3)} >= ${f(r.cosHalf, 3)} ? ${r.fd >= r.cosHalf ? 'yes' : 'no'}   ${f(r.dist)} <= ${f(p.range)} ? ${r.dist <= p.range ? 'yes' : 'no'}   → ${r.seen ? '<span class="bad">SEEN</span>' : '<span class="good">hidden</span>'}
time spotted: ${f(s.spotted, 1)} s`;
      },
    };
  },
};
