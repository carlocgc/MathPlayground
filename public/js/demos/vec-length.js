import { v2, add, scale, len, norm, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const TIP = 3; // input arrow is drawn ×3 so it is easy to grab

export default {
  dim: '2d',
  hint: 'Drag the input arrow tip, like tilting a stick.',
  description: `
<p>Player input is a direction, and how you turn it into movement decides whether going diagonally is faster.</p>
<h4>Length and normalisation</h4>
<pre>|v| = sqrt(v.x² + v.y²)
normalize(v) = v / |v|     // length 1, same direction</pre>
<p>Keyboard input W + D gives <code>(1, 1)</code>, whose length is √2 ≈ 1.41. Multiply that by speed and the player moves <b>41% faster diagonally</b> — the classic bug in many early games.</p>
<h4>Three ways to read input</h4>
<pre>raw        velocity = input * speed
normalised velocity = normalize(input) * speed
clamped    velocity = input * min(1, 1/|input|) * speed</pre>
<p><b>Normalise</b> for digital input (keys): every direction moves at full speed. <b>Clamp</b> for analogue sticks: diagonals are capped at 1 but a half-tilted stick still walks slowly. Normalising a stick throws that away.</p>
<h4>Pitfalls</h4>
<p>Normalising <code>(0, 0)</code> divides by zero — check the length first (vec.js returns zero). Comparing distances? Use <code>|v|²</code> and skip the square root.</p>`,
  params: [
    { key: 'input', label: 'Input', type: 'vec2', value: v2(1, 1) },
    { key: 'speed', label: 'Speed', type: 'number', value: 3, min: 0.5, max: 8, step: 0.1 },
    { key: 'time', label: 'Run time (s)', type: 'number', value: 2.5, min: 0.5, max: 5, step: 0.1 },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => scale(s.p.input, TIP), (v) => api.setParam('input', scale(v, 1 / TIP)), C.a);

    const calc = (p) => {
      const l = len(p.input), n = norm(p.input), k = l > 1 ? 1 / l : 1;
      return { l, n, clamped: scale(p.input, k), runners: [
        { name: 'raw', vel: scale(p.input, p.speed), col: C.bad },
        { name: 'normalised', vel: scale(n, p.speed), col: C.good },
        { name: 'clamped', vel: scale(p.input, k * p.speed), col: C.b },
      ] };
    };

    return {
      reset(p) { s.p = p; s.t = 0; },
      step(p, dt) { s.t = Math.min(p.time, s.t + dt); return s.t < p.time; },
      draw(p) {
        s.p = p;
        const r = calc(p);
        view.clear();
        view.circle(v2(), TIP, { stroke: '#2c3140', width: 1 }); // unit circle (×3)
        view.text(v2(TIP * 0.72, -TIP * 0.72), '|v| = 1', C.muted, 4, 14);
        const perp = r.n.x || r.n.y ? v2(-r.n.y, r.n.x) : v2(0, 1);
        r.runners.forEach((rn, i) => {
          const start = scale(perp, (i - 1) * 0.8), at = add(start, scale(rn.vel, s.t));
          view.line(start, at, rn.col, 1, [3, 4]);
          view.point(at, rn.col, `${rn.name} ${f(len(rn.vel) * s.t)}`, 6);
        });
        view.arrow(v2(), scale(p.input, TIP), C.a, `input ${fv(p.input)}`);
        view.arrow(v2(), scale(r.n, TIP), C.good);
      },
      readout(p) {
        const r = calc(p);
        return `|input| = sqrt(${f(p.input.x)}² + ${f(p.input.y)}²) = <b>${f(r.l, 3)}</b>
normalize(input) = input / ${f(r.l, 3)} = ${fv(r.n, 3)}      clamped = ${fv(r.clamped, 3)}
speed  raw: ${f(r.l * p.speed)}   normalised: ${f(r.l > 0 ? p.speed : 0)}   clamped: ${f(Math.min(1, r.l) * p.speed)}   units/s
${r.l > 1.001 ? `<span class="bad">raw input is ${f((r.l - 1) * 100, 0)}% too fast</span>` : r.l < 0.999 && r.l > 0 ? '<span class="warn">partial tilt: normalising would make it full speed</span>' : r.l === 0 ? '<span class="warn">zero input: nothing to normalise</span>' : '<span class="good">unit length</span>'}
t = ${f(s.t, 2)} s`;
      },
    };
  },
};
