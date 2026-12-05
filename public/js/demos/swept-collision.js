import { v2, add, sub, scale, norm, len, clamp, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const METHODS = ['discrete (overlap each frame)', 'swept (ray vs expanded box)'];
const WALL = v2(2, 0), RANGE = 24; // wall centre, how far the bullet flies

export default {
  dim: '2d',
  hint: 'Drag the gun and the aim point. Raise the speed or lower the frame rate until the bullet tunnels.',
  description: `
<p>A discrete simulation only looks at the world once per frame. A bullet that moves further in one frame than the wall is thick can be in front of it one frame and behind it the next, and never overlap it: <b>tunnelling</b>.</p>
<pre>it tunnels when roughly:  speed · dt  >  wall thickness + 2·radius</pre>
<h4>Swept test (continuous collision)</h4>
<p>Test the whole path of this frame instead of its end point. A circle of radius r against a box is the same as the circle's <b>centre</b> against the box grown by r (a Minkowski sum), so it becomes a ray-vs-box <b>slab test</b>:</p>
<pre>for each axis:  t1 = (min - p.x) / d.x,  t2 = (max - p.x) / d.x
tEnter = max of the smaller t's,  tExit = min of the larger ones
hit this frame if tEnter ≤ tExit and 0 ≤ tEnter ≤ 1</pre>
<p><code>tEnter</code> is the <b>time of impact</b> as a fraction of the frame: move the bullet there and respond. (Growing the box by r squares off its rounded corners; exact engines test the corner circles separately.)</p>
<p>Other fixes: a shorter fixed timestep, sub-stepping fast objects, or a plain raycast for bullets. Engines usually offer continuous collision as a per-body flag because it costs more.</p>`,
  params: [
    { key: 'gun', label: 'Gun', type: 'vec2', value: v2(-9, -1) },
    { key: 'aim', label: 'Aim at', type: 'vec2', value: v2(6, 1) },
    { key: 'speed', label: 'Bullet speed (units/s)', type: 'number', value: 60, min: 5, max: 200, step: 1 },
    { key: 'fps', label: 'Frame rate (fps)', type: 'number', value: 30, min: 5, max: 144, step: 1 },
    { key: 'th', label: 'Wall thickness', type: 'number', value: 0.6, min: 0.1, max: 4, step: 0.05 },
    { key: 'r', label: 'Bullet radius', type: 'number', value: 0.25, min: 0.05, max: 1, step: 0.05 },
    { key: 'method', label: 'Collision', type: 'select', value: METHODS[0], options: METHODS },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.p.gun, (v) => api.setParam('gun', v), C.a);
    view.handle(() => s.p.aim, (v) => api.setParam('aim', v), C.b);

    const half = (p) => v2(p.th / 2, 4);
    const overlaps = (p, c) => { // circle vs box: distance to the closest point of the box
      const h = half(p), q = v2(clamp(c.x, WALL.x - h.x, WALL.x + h.x), clamp(c.y, WALL.y - h.y, WALL.y + h.y));
      return len(sub(c, q)) < p.r;
    };
    function slab(p, a, d) { // ray a + t·d against the wall grown by r
      const h = add(half(p), v2(p.r, p.r)); let tE = -Infinity, tX = Infinity;
      for (const ax of ['x', 'y']) {
        const lo = WALL[ax] - h[ax], hi = WALL[ax] + h[ax];
        if (Math.abs(d[ax]) < 1e-12) { if (a[ax] < lo || a[ax] > hi) return null; continue; }
        let t1 = (lo - a[ax]) / d[ax], t2 = (hi - a[ax]) / d[ax];
        if (t1 > t2) [t1, t2] = [t2, t1];
        tE = Math.max(tE, t1); tX = Math.min(tX, t2);
      }
      return tE <= tX && tE >= 0 && tE <= 1 ? { tE, tX } : null;
    }
    // Frame positions along the path, and where (if anywhere) the chosen method stops the bullet.
    function solve(p) {
      const dir = norm(sub(p.aim, p.gun)), stepLen = p.speed / p.fps, n = Math.ceil(RANGE / stepLen);
      const pos = Array.from({ length: n + 1 }, (_, k) => add(p.gun, scale(dir, stepLen * k)));
      let hit = null;
      for (let k = 0; k < n && !hit; k++) {
        if (p.method === METHODS[0]) { if (overlaps(p, pos[k + 1])) hit = { k: k + 1, at: pos[k + 1] }; }
        else { const r = slab(p, pos[k], sub(pos[k + 1], pos[k])); if (r) hit = { k, at: add(pos[k], scale(sub(pos[k + 1], pos[k]), r.tE)), toi: r.tE }; }
      }
      const tunnelled = !hit && pos.some((q, k) => k && slab(p, pos[k - 1], sub(q, pos[k - 1]))); // path crossed the wall unseen
      return { dir, stepLen, pos, hit, tunnelled };
    }

    return {
      reset(p) { s.p = p; s.t = 0; },
      step(p, dt) { s.t += dt; const r = solve(p), end = r.hit ? r.hit.k : r.pos.length - 1; if (s.t * p.fps > end + p.fps * 0.6) s.t = 0; },
      draw(p) {
        s.p = p;
        const r = s.r = solve(p), h = half(p), g = add(h, v2(p.r, p.r));
        view.clear();
        view.poly([v2(WALL.x - h.x, -h.y), v2(WALL.x + h.x, -h.y), v2(WALL.x + h.x, h.y), v2(WALL.x - h.x, h.y)], { fill: '#3a4155', stroke: C.muted, width: 1.5 });
        if (p.method === METHODS[1]) view.poly([v2(WALL.x - g.x, -g.y), v2(WALL.x + g.x, -g.y), v2(WALL.x + g.x, g.y), v2(WALL.x - g.x, g.y)], { stroke: 'rgba(199,146,234,.7)', width: 1 });
        const end = r.hit ? r.hit.k : r.pos.length - 1;
        view.line(p.gun, r.hit ? r.hit.at : r.pos[end], 'rgba(255,200,87,.35)', 1, [4, 4]);
        r.pos.slice(0, end + 1).forEach((q, k) => view.circle(q, p.r, { stroke: 'rgba(95,179,255,.5)', width: 1 }));
        if (r.hit) view.circle(r.hit.at, p.r, { fill: p.method === METHODS[0] ? C.bad : C.good });
        const k = Math.floor(s.t * p.fps);
        if (s.t > 0) view.circle(r.hit && k >= r.hit.k ? r.hit.at : r.pos[Math.min(k, r.pos.length - 1)], p.r, { fill: C.b });
        view.arrow(p.gun, add(p.gun, scale(r.dir, 1.5)), C.a, 'gun', 3);
      },
      readout(p) {
        const r = s.r, need = p.th + 2 * p.r;
        return `step per frame = speed / fps = ${f(p.speed)} / ${p.fps} = <b>${f(r.stepLen, 3)}</b>   vs   thickness + 2r = ${f(need, 3)}   ${r.stepLen > need ? '<span class="warn">steps over the wall</span>' : 'shorter than the wall'}
${p.method === METHODS[0]
    ? (r.hit ? `<span class="good">overlap found in frame ${r.hit.k}</span> at ${fv(r.hit.at)}` : r.tunnelled ? '<span class="bad">tunnelled: no frame overlapped the wall</span>' : 'missed the wall')
    : (r.hit ? `<span class="good">swept hit in frame ${r.hit.k}→${r.hit.k + 1}</span> at time of impact t = ${f(r.hit.toi, 3)} of the frame, position ${fv(r.hit.at)}` : 'the ray misses the grown box: no hit')}
${p.method === METHODS[0] ? 'checks only where the bullet is each frame' : 'checks the whole segment each frame: cannot tunnel'}`;
      },
    };
  },
};
