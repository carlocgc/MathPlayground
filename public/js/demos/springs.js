import { v2, add, sub, scale, len, lerp, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const WAYPOINTS = [v2(6, -2), v2(-1, 5), v2(-7, -4), v2(4, 4)];
const START = v2(-9, 5);
const HIST = 4; // seconds of history in the chart

// Unity-style SmoothDamp (Game Programming Gems 4): critically damped, frame-rate independent.
function smoothDamp(cur, target, vel, smoothTime, dt) {
  const omega = 2 / smoothTime, x = omega * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = sub(cur, target), temp = scale(add(vel, scale(change, omega)), dt);
  return { pos: add(target, scale(add(change, temp), e)), vel: scale(sub(vel, scale(temp, omega)), e) };
}

export default {
  dim: '2d',
  hint: 'Run makes the target jump between points; drag it while paused.',
  description: `
<p>A camera, a UI panel or a pet following the player shouldn't snap. Three common ways to chase a target, each with a different feel.</p>
<h4>Exponential smoothing</h4>
<pre>x = lerp(x, target, 1 - exp(-rate * dt))</pre>
<p>Simple and stable, but velocity jumps the instant the target moves, so it starts abruptly.</p>
<h4>Damped spring</h4>
<pre>a = k (target - x) - c v      // stiffness k, damping c
v += a * dt;  x += v * dt</pre>
<p>Has momentum, so it can overshoot and wobble. The <b>damping ratio</b> <code>ζ = c / (2√k)</code> decides: ζ &lt; 1 underdamped (bouncy), ζ = 1 <b>critically damped</b> (fastest with no overshoot), ζ &gt; 1 overdamped (sluggish). Springs are great for juicy UI and recoil.</p>
<h4>SmoothDamp</h4>
<p>A critically damped spring solved in closed form from a single <i>smooth time</i>. Frame-rate independent and never overshoots: the standard for follow cameras (Unity's <code>SmoothDamp</code>).</p>
<p>The chart shows each follower's distance to the target over the last ${HIST} seconds.</p>`,
  params: [
    { key: 'target', label: 'Target', type: 'vec2', value: v2(6, -2) },
    { key: 'rate', label: 'Lerp rate', type: 'number', value: 5, min: 0.5, max: 20, step: 0.1 },
    { key: 'k', label: 'Spring k', type: 'number', value: 40, min: 1, max: 200, step: 1 },
    { key: 'c', label: 'Spring damping c', type: 'number', value: 4, min: 0, max: 30, step: 0.1 },
    { key: 'smooth', label: 'Smooth time (s)', type: 'number', value: 0.35, min: 0.05, max: 2, step: 0.01 },
    { key: 'every', label: 'Jump every (s)', type: 'number', value: 2, min: 0.5, max: 5, step: 0.1 },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.T, (v) => api.setParam('target', v), C.text);
    const F = [{ name: 'lerp', col: C.a }, { name: 'spring', col: C.bad }, { name: 'SmoothDamp', col: C.good }];

    return {
      reset(p) {
        s.T = { ...p.target }; s.t = 0; s.wp = 0; s.hist = [];
        s.f = F.map((x) => ({ ...x, pos: START, vel: v2(), trail: [START] }));
      },
      step(p, dt) {
        s.t += dt;
        if (s.t >= (s.wp + 1) * p.every) { s.wp++; s.T = WAYPOINTS[s.wp % WAYPOINTS.length]; }
        const [l, sp, sd] = s.f;
        l.pos = lerp(l.pos, s.T, 1 - Math.exp(-p.rate * dt));
        for (let i = 0; i < 4; i++) { const h = dt / 4, a = sub(scale(sub(s.T, sp.pos), p.k), scale(sp.vel, p.c)); sp.vel = add(sp.vel, scale(a, h)); sp.pos = add(sp.pos, scale(sp.vel, h)); }
        Object.assign(sd, smoothDamp(sd.pos, s.T, sd.vel, p.smooth, dt));
        for (const x of s.f) { x.trail.push(x.pos); if (x.trail.length > 240) x.trail.shift(); }
        s.hist.push({ t: s.t, d: s.f.map((x) => len(sub(s.T, x.pos))) });
        while (s.hist.length && s.hist[0].t < s.t - HIST) s.hist.shift();
      },
      draw() {
        view.clear();
        s.f.forEach((x, k) => {
          for (let i = 1; i < x.trail.length; i++) view.line(x.trail[i - 1], x.trail[i], x.col, 1.5);
          view.point(x.pos, x.col, '', 7); view.text(x.pos, x.name, x.col, 10, -8 + k * 14); // staggered: followers overlap at rest
        });
        view.circle(s.T, 0.5, { stroke: C.text, width: 2 });
        // strip chart in screen space, bottom left
        const { ctx, h } = view, X = 12, Y = h - 102, W = 260, H = 90, max = Math.max(1, ...s.hist.flatMap((e) => e.d));
        ctx.fillStyle = 'rgba(27,30,39,.92)'; ctx.fillRect(X, Y, W, H); ctx.strokeStyle = '#2c3140'; ctx.strokeRect(X, Y, W, H);
        s.f.forEach((x, k) => {
          ctx.strokeStyle = x.col; ctx.lineWidth = 1.5; ctx.beginPath();
          s.hist.forEach((e, i) => { const px = X + W - (s.t - e.t) / HIST * W, py = Y + H - 6 - e.d[k] / max * (H - 16); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
          ctx.stroke();
        });
        ctx.fillStyle = '#8a93a8'; ctx.font = '11px monospace'; ctx.fillText('distance to target', X + 6, Y + 13);
      },
      readout(p) {
        const z = p.c / (2 * Math.sqrt(p.k)), w0 = Math.sqrt(p.k);
        const regime = z < 0.98 ? `<span class="warn">underdamped</span> — overshoot ≈ ${f(100 * Math.exp(-z * Math.PI / Math.sqrt(1 - z * z)), 0)}%` : z <= 1.02 ? '<span class="good">critically damped</span>' : 'overdamped — slow, no overshoot';
        return `spring: ω0 = √k = ${f(w0)} rad/s   ζ = c / (2√k) = ${f(p.c)} / ${f(2 * w0)} = <b>${f(z, 3)}</b>  → ${regime}
         critical damping for this k: c = 2√k = ${f(2 * w0)}
lerp:  factor per frame at 60 fps = 1 - exp(-${f(p.rate)}/60) = ${f(1 - Math.exp(-p.rate / 60), 3)}
SmoothDamp: ω = 2 / smoothTime = ${f(2 / p.smooth)}
distances: ${s.f.map((x) => `${x.name} ${f(len(sub(s.T, x.pos)))}`).join('   ')}   target ${fv(s.T)}`;
      },
    };
  },
};
