import { v2, f } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const T = 1.5; // seconds shown in the chart
const COLS = { naive: C.bad, exp: C.good };

export default {
  dim: '2d',
  hint: 'Change the two frame rates: the red curves split apart, the green ones stay on top of each other. Run animates both.',
  description: `
<p>The classic smoothing one-liner moves a fixed <b>fraction per frame</b>:</p>
<pre>x = lerp(x, target, 0.1)   // every frame</pre>
<p>At 30 fps that runs 30 times a second, at 144 fps 144 times, so the camera, UI or follower is almost five times snappier on a fast PC. Multiplying by dt (<code>lerp(x, target, 6·dt)</code>) is closer, but still wrong at low frame rates and it overshoots once 6·dt > 1.</p>
<h4>Exponential decay</h4>
<pre>x = lerp(x, target, 1 - exp(-λ·dt))</pre>
<p>Each frame keeps <code>exp(-λ·dt)</code> of the remaining distance. Two frames of dt keep <code>exp(-λ·dt)²</code> = <code>exp(-λ·2dt)</code>, exactly what one frame of 2dt keeps, so the curve is the same at any frame rate; faster frame rates just sample it more often.</p>
<pre>λ = -ln(1 - k) · 60            // match "k per frame at 60 fps"
λ = ln(2) / halfLife           // or: half the distance every halfLife seconds</pre>
<h4>Fixed timestep</h4>
<p>Physics usually goes further: step the simulation at a fixed dt with an accumulator, and interpolate between the last two states for drawing. Then every frame rate runs the exact same simulation (see <i>Verlet ropes &amp; cloth</i>).</p>`,
  params: [
    { key: 'fpsA', label: 'Frame rate A (fps)', type: 'number', value: 30, min: 5, max: 240, step: 1 },
    { key: 'fpsB', label: 'Frame rate B (fps)', type: 'number', value: 144, min: 5, max: 240, step: 1 },
    { key: 'k', label: 'k per frame (tuned at 60 fps)', type: 'number', value: 0.1, min: 0.01, max: 0.5, step: 0.01 },
    { key: 'period', label: 'Target moves every (s)', type: 'number', value: 2, min: 0.5, max: 5, step: 0.1 },
  ],
  create(view) {
    const s = {};
    const lambda = (p) => -Math.log(1 - p.k) * 60;
    // fraction of the distance still left after n frames at this fps
    const left = (p, kind, fps, n) => (kind === 'naive' ? (1 - p.k) ** n : Math.exp(-lambda(p) * n / fps));
    const sims = (p) => [['naive', p.fpsA], ['naive', p.fpsB], ['exp', p.fpsA], ['exp', p.fpsB]];

    return {
      reset(p) { s.t = 0; s.target = 8; s.flip = p.period; s.d = sims(p).map(([kind, fps]) => ({ kind, fps, x: -8, acc: 0 })); },
      step(p, dt) {
        s.t += dt;
        if (s.t >= s.flip) { s.target = -s.target; s.flip += p.period; }
        sims(p).forEach(([kind, fps], i) => {
          const d = s.d[i]; d.kind = kind; d.fps = fps; d.acc += dt;
          const h = 1 / fps;
          while (d.acc >= h) { // run this follower at its own frame rate, whatever the real one is
            d.acc -= h;
            d.x += (s.target - d.x) * (kind === 'naive' ? p.k : 1 - Math.exp(-lambda(p) * h));
          }
        });
      },
      draw(p) {
        view.clear();
        // lanes
        const laneY = [8, 6.6, 4.4, 3];
        view.text(v2(-9.5, 9.2), 'x = lerp(x, target, k)', COLS.naive);
        view.text(v2(-9.5, 5.6), 'x = lerp(x, target, 1 - exp(-λ·dt))', COLS.exp);
        s.d.forEach((d, i) => {
          view.line(v2(-8, laneY[i]), v2(8, laneY[i]), '#2c3140', 1);
          view.circle(v2(s.target, laneY[i]), 0.35, { stroke: C.b, width: 1.5 });
          view.circle(v2(d.x, laneY[i]), 0.3, { fill: COLS[d.kind] });
          view.text(v2(8.6, laneY[i]), `${d.fps} fps`, COLS[d.kind], 0, 4);
        });
        // chart: distance left vs time after the target jumps, one step per frame
        const x0 = -8, x1 = 8, y0 = -8.5, y1 = 0.5, X = (t) => x0 + (x1 - x0) * t / T, Y = (v) => y0 + (y1 - y0) * v;
        view.poly([v2(x0, y0), v2(x1, y0), v2(x1, y1), v2(x0, y1)], { fill: 'rgba(13,15,20,.85)', stroke: '#2c3140', width: 1 });
        for (let t = 0; t <= T + 1e-9; t += 0.5) { view.line(v2(X(t), y0), v2(X(t), y1), '#1c2029', 1); view.text(v2(X(t), y0), `${t}s`, C.muted, -8, 16); }
        view.text(v2(x0, y1), 'distance left after the target moves', C.muted, 4, -6);
        view.text(v2(x1, y1), `thick: ${p.fpsA} fps   thin: ${p.fpsB} fps`, C.muted, -190, 18);
        sims(p).forEach(([kind, fps], i) => {
          const pts = [];
          for (let n = 0; n / fps <= T; n++) { const v = left(p, kind, fps, n); pts.push(v2(X(n / fps), Y(v)), v2(X(Math.min(T, (n + 1) / fps)), Y(v))); }
          for (let j = 1; j < pts.length; j++) view.line(pts[j - 1], pts[j], COLS[kind], i % 2 ? 1.5 : 3);
        });
        if (s.t > 0) { const tc = (s.t - (s.flip - p.period)); if (tc <= T) view.line(v2(X(tc), y0), v2(X(tc), y1), C.b, 1, [4, 4]); }
      },
      readout(p) {
        const half = (fps) => Math.log(2) / (-Math.log(1 - p.k) * fps); // naive half-life in seconds
        const l = lambda(p), at = (fps) => 1 - Math.exp(-l / fps);
        return `naive: k = ${f(p.k)} per frame → half-life ${f(half(p.fpsA) * 1000, 0)} ms at ${p.fpsA} fps, ${f(half(p.fpsB) * 1000, 0)} ms at ${p.fpsB} fps <span class="bad">(×${f(p.fpsB / p.fpsA, 1)} snappier)</span>
exp:   λ = -ln(1 - ${f(p.k)}) · 60 = ${f(l, 3)}/s → half-life ln2/λ = <b>${f(Math.LN2 / l * 1000, 0)} ms</b> at any fps
       per-frame factor 1 - exp(-λ·dt): ${f(at(p.fpsA), 4)} at ${p.fpsA} fps, ${f(at(p.fpsB), 4)} at ${p.fpsB} fps
after 0.5 s: naive leaves ${f(left(p, 'naive', p.fpsA, Math.round(p.fpsA / 2)) * 100, 1)}% / ${f(left(p, 'naive', p.fpsB, Math.round(p.fpsB / 2)) * 100, 1)}%, exp leaves ${f(Math.exp(-l * 0.5) * 100, 1)}% at both`;
      },
    };
  },
};
