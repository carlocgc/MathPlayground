import { v2, add, sub, scale, dot, rotate2, fromAngle, rad, deg, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const HULL = [v2(1.4, 0.8), v2(-1.4, 0.8), v2(-1.4, -0.8), v2(1.4, -0.8)];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export default {
  dim: '2d',
  hint: 'Drag the tank and the target.',
  description: `
<p>Every object has its own <b>local space</b>: "forward" is +x, "left" is +y, no matter where it is in the world. Child objects (a turret on a tank, a sword in a hand) store their position <i>relative to their parent</i>.</p>
<h4>Local → world</h4>
<pre>world = parent.pos + rotate(local, parent.angle)
angle = parent.angle + local.angle</pre>
<p>Chain it down the hierarchy: the muzzle is local to the turret, the turret local to the hull, the hull local to the world. Engines store this as a matrix per node and multiply them (see the matrix demo).</p>
<h4>World → local (the inverse)</h4>
<pre>d = target - tank.pos
local.x = dot(d, forward)   // how far ahead
local.y = dot(d, left)      // how far to the left</pre>
<p>Dotting with the object's own axes reads a world vector in that object's terms. Aiming AI asks "is the target ahead and to my left?" in local space because the question is then just two signs.</p>
<h4>Pitfalls</h4>
<p>Mixing spaces is the #1 transform bug: adding a local offset to a world position without rotating it first puts the turret in the wrong place as soon as the tank turns.</p>`,
  params: [
    { key: 'pos', label: 'Tank pos', type: 'vec2', value: v2(-3, -2) },
    { key: 'heading', label: 'Tank heading (°)', type: 'number', value: 20, min: -180, max: 180, step: 1 },
    { key: 'offset', label: 'Turret offset', type: 'vec2', value: v2(-0.3, 0) },
    { key: 'turret', label: 'Turret angle (°)', type: 'number', value: 30, min: -180, max: 180, step: 1 },
    { key: 'target', label: 'Target', type: 'vec2', value: v2(5, 4) },
    { key: 'speed', label: 'Drive speed', type: 'number', value: 2, min: 0, max: 6, step: 0.1 },
    { key: 'aim', label: 'Turret aims (Run)', type: 'bool', value: true },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.pos, (v) => api.setParam('pos', v), C.a);
    view.handle(() => s.p.target, (v) => api.setParam('target', v), C.b);

    const calc = (p) => {
      const fwd = fromAngle(s.hd), left = v2(-fwd.y, fwd.x);
      const tPos = add(s.pos, rotate2(p.offset, s.hd)), tAng = s.hd + s.tu;
      const muzzle = add(tPos, rotate2(v2(2.2, 0), tAng));
      const d = sub(p.target, s.pos), local = v2(dot(d, fwd), dot(d, left));
      const dT = rotate2(sub(p.target, tPos), -tAng); // target in turret space
      return { fwd, left, tPos, tAng, muzzle, d, local, dT };
    };

    return {
      reset(p) { Object.assign(s, { p, pos: { ...p.pos }, hd: rad(p.heading), tu: rad(p.turret) }); },
      step(p, dt) {
        s.hd += 0.35 * dt; // drive in a wide circle
        s.pos = add(s.pos, scale(fromAngle(s.hd), p.speed * dt));
        if (p.aim) { const { dT } = calc(p); const e = Math.atan2(dT.y, dT.x); s.tu = wrap(s.tu + Math.sign(e) * Math.min(Math.abs(e), rad(90) * dt)); }
      },
      draw(p) {
        s.p = p;
        const r = calc(p);
        view.clear();
        view.arrow(v2(), v2(1.5, 0), 'rgba(255,107,107,.5)', 'world x'); view.arrow(v2(), v2(0, 1.5), 'rgba(95,211,138,.5)', 'world y');
        view.poly(HULL.map((q) => add(s.pos, rotate2(q, s.hd))), { fill: 'rgba(95,179,255,.18)', stroke: C.a });
        view.arrow(s.pos, add(s.pos, scale(r.fwd, 2.5)), C.x, 'fwd');
        view.arrow(s.pos, add(s.pos, scale(r.left, 2.5)), C.y, 'left');
        view.line(s.pos, r.tPos, C.muted, 1, [2, 3]);
        view.circle(r.tPos, 0.55, { fill: 'rgba(199,146,234,.35)', stroke: C.c });
        view.line(r.tPos, r.muzzle, C.c, 5);
        view.point(r.muzzle, C.c, 'muzzle', 4);
        // target's local coordinates drawn along the tank's axes
        const ahead = add(s.pos, scale(r.fwd, r.local.x));
        view.line(s.pos, ahead, C.x, 1, [4, 3]); view.line(ahead, p.target, C.y, 1, [4, 3]);
        view.line(r.muzzle, p.target, 'rgba(255,200,87,.35)', 1, [2, 4]);
        view.point(p.target, C.b, `target local ${fv(r.local, 1)}`, 7);
        view.point(s.pos, C.a, 'tank');
      },
      readout(p) {
        const r = calc(p);
        return `turret world = tank.pos + rotate(offset, ${f(deg(s.hd), 1)}°) = ${fv(s.pos)} + ${fv(rotate2(p.offset, s.hd))} = ${fv(r.tPos)}
turret angle = ${f(deg(s.hd), 1)}° + ${f(deg(s.tu), 1)}° = ${f(deg(r.tAng), 1)}°     muzzle = ${fv(r.muzzle)}
target - tank = ${fv(r.d)}  →  local x = d·fwd = <b>${f(r.local.x)}</b> (${r.local.x >= 0 ? 'ahead' : 'behind'}),  local y = d·left = <b>${f(r.local.y)}</b> (${r.local.y >= 0 ? 'left' : 'right'})
turret error = atan2(${f(r.dT.y)}, ${f(r.dT.x)}) = ${f(deg(Math.atan2(r.dT.y, r.dT.x)), 1)}°`;
      },
    };
  },
};
