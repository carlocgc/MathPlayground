import { v2, lerp, add, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const EASE = {
  linear: (t) => t,
  easeInQuad: (t) => t * t,
  easeOutQuad: (t) => 1 - (1 - t) * (1 - t),
  easeInOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  smoothstep: (t) => t * t * (3 - 2 * t),
  easeOutBack: (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
  easeOutElastic: (t) => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1),
  easeOutBounce: (t) => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
};
const FORMULA = {
  linear: 't', easeInQuad: 't²', easeOutQuad: '1 - (1-t)²', easeInOutCubic: 't<.5 ? 4t³ : 1 - (-2t+2)³/2',
  smoothstep: 't²(3 - 2t)', easeOutBack: '1 + 2.7(t-1)³ + 1.7(t-1)²', easeOutElastic: '2^(-10t)·sin((10t-.75)·2π/3) + 1', easeOutBounce: 'piecewise parabolas',
};
const G0 = v2(1, -4), GS = 8; // graph origin and size in world units

export default {
  dim: '2d',
  hint: 'Drag A and B. Scrub t while paused.',
  description: `
<p><b>Lerp</b> (linear interpolation) blends between two values. Almost every animation, tween and camera move in a game is a lerp with a shaped <code>t</code>.</p>
<h4>Lerp</h4>
<pre>lerp(a, b, t) = a + (b - a) * t
t = 0 → a,  t = 1 → b,  t = 0.5 → halfway</pre>
<h4>Easing</h4>
<p>Feed <code>t</code> through a curve first: <code>lerp(a, b, ease(t))</code>. The path stays the same, the <i>timing</i> changes: ease-in starts slow, ease-out lands softly, back overshoots, bounce settles. The graph shows <code>ease(t)</code> against <code>t</code>.</p>
<h4>Smoothing toward a moving target</h4>
<pre>x = lerp(x, target, 1 - exp(-k * dt))</pre>
<p>Common for cameras. Writing <code>lerp(x, target, k * dt)</code> or a fixed <code>0.1</code> per frame instead makes the result depend on frame rate — the game feels different at 30 and 144 fps.</p>
<h4>Pitfalls</h4>
<p>Clamp <code>t</code> to 0..1 unless you want overshoot. Lerping angles across ±180° goes the long way round; lerp rotations with quaternion slerp.</p>`,
  params: [
    { key: 'A', label: 'Start A', type: 'vec2', value: v2(-9, -5) },
    { key: 'B', label: 'End B', type: 'vec2', value: v2(-2, 5) },
    { key: 'ease', label: 'Easing', type: 'select', value: 'easeInOutCubic', options: Object.keys(EASE) },
    { key: 't', label: 't (scrub)', type: 'number', value: 0.35, min: 0, max: 1, step: 0.01 },
    { key: 'duration', label: 'Duration (s)', type: 'number', value: 1.5, min: 0.2, max: 5, step: 0.1 },
    { key: 'ghost', label: 'Show linear', type: 'bool', value: true },
  ],
  create(view, api) {
    const s = {};
    for (const k of ['A', 'B']) view.handle(() => s.p[k], (v) => api.setParam(k, v), C.a);
    const gp = (t, e) => add(G0, v2(t * GS, e * GS));

    return {
      reset(p) { s.p = p; s.t = p.t; s.trail = []; },
      step(p, dt) {
        if (s.t >= 1) { s.t = 0; s.trail = []; }
        s.t = Math.min(1, s.t + dt / p.duration);
        s.trail.push(s.t);
        return s.t < 1;
      },
      draw(p) {
        s.p = p;
        const ease = EASE[p.ease], e = ease(s.t);
        view.clear();
        // graph
        view.poly([G0, gp(1, 0), gp(1, 1), gp(0, 1)], { fill: 'rgba(27,30,39,.9)', stroke: '#2c3140', width: 1 });
        view.line(gp(0, 0), gp(1, 1), '#3a4155', 1, [4, 4]);
        let prev = gp(0, ease(0));
        for (let i = 1; i <= 100; i++) { const t = i / 100, pt = gp(t, ease(t)); view.line(prev, pt, C.c, 2); prev = pt; }
        view.line(gp(s.t, 0), gp(s.t, e), C.muted, 1, [3, 3]);
        view.point(gp(s.t, e), C.c);
        view.text(gp(0, 0), 't →', C.muted, 0, 16); view.text(gp(0, 1), 'ease(t)', C.muted, 0, -6);
        // path
        view.line(p.A, p.B, '#3a4155', 2);
        for (let i = 0; i <= 10; i++) view.circle(lerp(p.A, p.B, ease(i / 10)), 2, { fill: '#56607a', px: true }); // spacing shows the timing
        if (p.ghost) view.point(lerp(p.A, p.B, s.t), 'rgba(138,147,168,.7)', 'linear', 6);
        view.point(lerp(p.A, p.B, e), C.b, p.ease, 9);
        view.point(p.A, C.a, 'A'); view.point(p.B, C.a, 'B');
      },
      readout(p) {
        const e = EASE[p.ease](s.t), pos = lerp(p.A, p.B, e);
        return `t = ${f(s.t, 3)}      ease(t) = ${FORMULA[p.ease]} = <b>${f(e, 3)}</b>
lerp(A, B, ${f(e, 3)}) = A + (B - A) * ${f(e, 3)} = ${fv(p.A)} + ${fv(add(p.B, v2(-p.A.x, -p.A.y)))} * ${f(e, 3)} = <b>${fv(pos)}</b>
${e > 1 || e < 0 ? '<span class="warn">ease(t) outside 0..1: overshoot past the end point</span>' : ''}`;
      },
    };
  },
};
