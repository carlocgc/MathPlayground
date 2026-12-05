import { v2, add, sub, scale, clamp, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const CAM = v2(9, 5.5); // camera view size (world units)
const PLATFORMS = [[-14, -4, 30], [-6, -0.5, 4], [1, 2.5, 4], [7, -1, 5], [-12, 2, 3]]; // x, y, width

export default {
  dim: '2d',
  hint: 'Run plays a scripted run-and-jump. Paused, drag the player. The bright box is what the player sees.',
  description: `
<p>A camera that is glued to the player shakes with every step and jump. Three small ideas fix most of it.</p>
<h4>Dead zone</h4>
<pre>if player.x > cam.x + zone.w/2: target.x = player.x - zone.w/2
if player.x < cam.x - zone.w/2: target.x = player.x + zone.w/2   // same for y</pre>
<p>Inside the box the camera doesn't move at all, so small hops and turnarounds don't jiggle the screen. Platformers often use a taller box, so jumps don't scroll vertically.</p>
<h4>Look-ahead</h4>
<pre>lead   = damp(lead, velocity.x · lookAhead, λ, dt)
target = target + (lead, 0)</pre>
<p>Shifting the target the way the player is moving shows more of what's coming. The lead is smoothed too, or it snaps when the player turns round.</p>
<h4>Smoothing</h4>
<pre>cam = cam + (target - cam) · (1 - exp(-dt / τ))</pre>
<p>Frame-rate independent exponential smoothing (see <i>Frame-rate independence</i>): the camera covers 63% of the remaining distance every τ seconds. τ = 0 is a hard lock.</p>`,
  params: [
    { key: 'player', label: 'Player', type: 'vec2', value: v2(-2, -3.5) },
    { key: 'zoneW', label: 'Dead zone width', type: 'number', value: 3, min: 0, max: 8, step: 0.1 },
    { key: 'zoneH', label: 'Dead zone height', type: 'number', value: 3.5, min: 0, max: 5, step: 0.1 },
    { key: 'look', label: 'Look-ahead (s of velocity)', type: 'number', value: 0.4, min: 0, max: 1.5, step: 0.05 },
    { key: 'tau', label: 'Smoothing τ (s)', type: 'number', value: 0.25, min: 0, max: 1.5, step: 0.01 },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.p.player, (v) => api.setParam('player', v), C.a);
    const damp = (a, b, tau, dt) => (tau <= 0 ? b : a + (b - a) * (1 - Math.exp(-dt / tau)));

    // Where the camera wants to be: the dead zone pushed by the player, plus the smoothed lead.
    function target(p) {
      const z = v2(p.zoneW / 2, p.zoneH / 2), c = s.zoneC;
      return v2(clamp(c.x, p.player.x - z.x, p.player.x + z.x), clamp(c.y, p.player.y - z.y, p.player.y + z.y));
    }
    function follow(p, dt) {
      s.zoneC = target(p);
      s.lead = damp(s.lead, s.vel.x * p.look, 0.5, dt);
      const goal = add(s.zoneC, v2(s.lead, 0));
      s.cam = v2(damp(s.cam.x, goal.x, p.tau, dt), damp(s.cam.y, goal.y, p.tau, dt));
    }

    return {
      reset(p) { s.p = p; s.t = 0; s.vel = v2(); s.lead = 0; s.zoneC = { ...p.player }; s.cam = { ...p.player }; s.last = { ...p.player }; },
      step(p, dt) {
        s.t += dt;
        // scripted run: back and forth along the floor, with a jump every 1.6 s
        const x = 9 * Math.sin(s.t * 0.45) - 2, ph = (s.t % 1.6) / 0.8;
        const y = -3.5 + (ph < 1 ? 3.2 * 4 * ph * (1 - ph) : 0);
        api.setParam('player', v2(+x.toFixed(2), +y.toFixed(2)));
        s.vel = scale(sub(p.player, s.last), 1 / dt); s.last = { ...p.player };
        follow(p, dt);
      },
      draw(p) {
        s.p = p;
        const goal = add(s.zoneC, v2(s.lead, 0));
        view.clear();
        for (const [x, y, w] of PLATFORMS) view.poly([v2(x, y), v2(x + w, y), v2(x + w, y - 0.5), v2(x, y - 0.5)], { fill: '#2c3140', stroke: '#3a4155', width: 1 });
        for (let x = -14; x <= 16; x += 3) view.line(v2(x, -4.5), v2(x, -9), '#1c2029', 6); // fence posts, so scrolling is visible
        const box = (c, h, style) => view.poly([v2(c.x - h.x, c.y - h.y), v2(c.x + h.x, c.y - h.y), v2(c.x + h.x, c.y + h.y), v2(c.x - h.x, c.y + h.y)], style);
        // dim everything outside the camera
        const c = s.cam, h = scale(CAM, 0.5), big = 40, dim = { fill: 'rgba(5,6,9,.6)' };
        box(v2(c.x, c.y + h.y + big / 2), v2(big, big / 2), dim); box(v2(c.x, c.y - h.y - big / 2), v2(big, big / 2), dim);
        box(v2(c.x - h.x - big / 2, c.y), v2(big / 2, h.y), dim); box(v2(c.x + h.x + big / 2, c.y), v2(big / 2, h.y), dim);
        box(c, h, { stroke: C.text, width: 2 });
        box(s.zoneC, v2(p.zoneW / 2, p.zoneH / 2), { stroke: C.c, width: 1.5 });
        view.point(goal, C.b, null, 4); view.text(goal, 'target', C.b, 8, 18);
        view.point(c, C.text, null, 3); view.text(c, 'cam', C.text, -34, 18);
        if (Math.abs(s.lead) > 0.05) view.arrow(s.zoneC, goal, C.b, null, 1.5);
        view.poly([v2(-0.4, 0), v2(0.4, 0), v2(0.4, 1), v2(-0.4, 1)].map((q) => add(p.player, q)), { fill: C.a });
      },
      readout(p) {
        const goal = add(s.zoneC, v2(s.lead, 0));
        return `player = ${fv(p.player)}   velocity.x = ${f(s.vel.x)}
dead zone centre = ${fv(s.zoneC)}   ${Math.abs(p.player.x - s.zoneC.x) < p.zoneW / 2 - 1e-3 && Math.abs(p.player.y - s.zoneC.y) < p.zoneH / 2 - 1e-3 ? '<span class="good">player inside: zone holds still</span>' : '<span class="warn">player at the edge: pushing the zone</span>'}
lead = ${f(s.lead)} (${f(p.look)} s × velocity, smoothed)   target = ${fv(goal)}
cam = cam + (target - cam)·(1 - exp(-dt/${f(p.tau)})) = <b>${fv(s.cam)}</b>   lag = ${f(Math.hypot(goal.x - s.cam.x, goal.y - s.cam.y))}`;
      },
    };
  },
};
