import { v2, add, sub, scale, len, norm, clamp, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const MODES = ['none', 'axial', 'radial', 'scaled radial'];
const R = 3.6, IN = v2(-5, 3), OUT = v2(5, 3); // disc radius and centres (world units)

// Raw stick (-1..1 per axis) → game input, written out for each mode.
function apply(p, raw, mode = p.mode) {
  const m = len(raw);
  let out;
  if (mode === 'axial') out = v2(Math.abs(raw.x) < p.dz ? 0 : raw.x, Math.abs(raw.y) < p.dz ? 0 : raw.y);
  else if (mode === 'radial') out = m < p.dz ? v2() : raw;
  else if (mode === 'scaled radial') out = m < p.dz ? v2() : scale(norm(raw), clamp((m - p.dz) / (p.outer - p.dz), 0, 1));
  else out = raw;
  const om = Math.min(1, len(out));
  return om > 0 ? scale(norm(out), om ** p.curve) : v2(); // response curve on the magnitude, direction kept
}

export default {
  dim: '2d',
  hint: 'Drag the stick on the left. Run sweeps it slowly round and out from the centre, with a little drift.',
  description: `
<p>Analog sticks never rest at exactly (0, 0): worn springs and sensor noise leave a small <b>drift</b>, so the character creeps without a dead zone. How you cut it out matters as much as the size.</p>
<h4>Axial: per axis</h4>
<pre>x = |x| < dz ? 0 : x
y = |y| < dz ? 0 : y</pre>
<p>Kills drift, but near each axis one component is zeroed, so diagonals snap to the 4 directions and fine aiming feels sticky.</p>
<h4>Radial</h4>
<pre>out = |v| < dz ? 0 : v</pre>
<p>Round, so every direction behaves the same. But output jumps from 0 straight to dz as you leave the zone: no gentle movement.</p>
<h4>Scaled radial</h4>
<pre>m   = |v|
out = m < dz ? 0 : normalize(v) · (m - dz) / (outer - dz)</pre>
<p>Remaps dz..outer onto 0..1, so output starts at 0 and still reaches 1. The <b>outer</b> dead zone lets worn sticks that never reach the rim still hit full speed. This is the usual default.</p>
<h4>Response curve</h4>
<pre>out = normalize(out) · |out|^curve</pre>
<p>Applied to the magnitude only, so the direction is untouched. Above 1 gives finer control near the centre: common for camera aim.</p>`,
  params: [
    { key: 'stick', label: 'Raw stick', type: 'vec2', value: v2(0.35, 0.12), step: 0.01 },
    { key: 'mode', label: 'Dead zone', type: 'select', value: MODES[3], options: MODES },
    { key: 'dz', label: 'Inner dead zone', type: 'number', value: 0.2, min: 0, max: 0.6, step: 0.01 },
    { key: 'outer', label: 'Outer edge', type: 'number', value: 0.95, min: 0.6, max: 1, step: 0.01 },
    { key: 'curve', label: 'Response curve', type: 'number', value: 1, min: 0.5, max: 3, step: 0.1 },
  ],
  create(view, api) {
    const s = {};
    const toDisc = (c, v) => add(c, scale(v, R));
    view.handle(() => toDisc(IN, s.p.stick), (w) => {
      let v = scale(sub(w, IN), 1 / R);
      if (len(v) > 1) v = norm(v);
      api.setParam('stick', v2(+v.x.toFixed(2), +v.y.toFixed(2)));
    }, C.b);

    const disc = (c, label) => {
      view.circle(c, R, { fill: '#141821', stroke: '#3a4155', width: 1.5 });
      view.line(add(c, v2(-R, 0)), add(c, v2(R, 0)), '#2c3140', 1); view.line(add(c, v2(0, -R)), add(c, v2(0, R)), '#2c3140', 1);
      view.text(add(c, v2(-R, R)), label, C.muted, 0, -8);
    };

    return {
      reset(p) { s.p = p; s.t = 0; s.trail = []; },
      step(p, dt) {
        s.t += dt;
        const r = 0.04 + 0.48 * (1 - Math.cos(s.t * 0.35)), a = s.t * 1.3; // slow spiral out and back in
        const drift = v2(0.04 * Math.sin(s.t * 7.1), 0.04 * Math.cos(s.t * 5.3));
        const raw = add(v2(r * Math.cos(a), r * Math.sin(a)), drift);
        api.setParam('stick', v2(+raw.x.toFixed(3), +raw.y.toFixed(3)));
        s.trail.push(apply(p, p.stick));
        if (s.trail.length > 240) s.trail.shift();
      },
      draw(p) {
        s.p = p;
        view.clear();
        disc(IN, 'raw stick');
        disc(OUT, `game input: ${p.mode}`);
        // dead zone shape on the input disc
        if (p.mode === 'axial') {
          view.poly([v2(-p.dz, -1), v2(p.dz, -1), v2(p.dz, 1), v2(-p.dz, 1)].map((v) => toDisc(IN, v)), { fill: 'rgba(255,107,107,.18)' });
          view.poly([v2(-1, -p.dz), v2(1, -p.dz), v2(1, p.dz), v2(-1, p.dz)].map((v) => toDisc(IN, v)), { fill: 'rgba(255,107,107,.18)' });
        } else if (p.mode !== 'none') view.circle(IN, p.dz * R, { fill: 'rgba(255,107,107,.25)' });
        if (p.mode === 'scaled radial') view.circle(IN, p.outer * R, { stroke: 'rgba(255,200,87,.6)', width: 1 });
        const out = apply(p, p.stick);
        for (const t of s.trail) view.circle(toDisc(OUT, t), 1.5, { fill: 'rgba(95,179,255,.35)', px: true });
        view.arrow(IN, toDisc(IN, p.stick), C.b, null, 2);
        view.arrow(OUT, toDisc(OUT, out), C.a, null, 3);
        // response chart: output magnitude vs input magnitude along the current direction, every mode
        const x0 = -8, x1 = 8, y0 = -9, y1 = -2, X = (v) => x0 + (x1 - x0) * v, Y = (v) => y0 + (y1 - y0) * v;
        view.poly([v2(x0, y0), v2(x1, y0), v2(x1, y1), v2(x0, y1)], { fill: 'rgba(13,15,20,.85)', stroke: '#2c3140', width: 1 });
        view.text(v2(x0, y0), 'input magnitude →', C.muted, 0, 16);
        view.text(v2(x0, y1), 'output magnitude (along the current direction)', C.muted, 4, -6);
        const dir = len(p.stick) > 1e-3 ? norm(p.stick) : v2(1, 0), cols = { none: C.muted, axial: C.c, radial: C.bad, 'scaled radial': C.good };
        for (const m of MODES) {
          let prev = null;
          for (let i = 0; i <= 100; i++) {
            const q = v2(X(i / 100), Y(len(apply(p, scale(dir, i / 100), m))));
            if (prev) view.line(prev, q, cols[m], m === p.mode ? 3 : 1.2);
            prev = q;
          }
          view.text(v2(x1, Y(len(apply(p, dir, m)))), m, cols[m], 6, 4 + 12 * MODES.indexOf(m) - 18);
        }
        view.circle(v2(X(Math.min(1, len(p.stick))), Y(len(out))), 5, { fill: C.b, px: true });
      },
      readout(p) {
        const raw = p.stick, m = len(raw), out = apply(p, raw);
        const why = p.mode === 'axial' && (Math.abs(raw.x) < p.dz) !== (Math.abs(raw.y) < p.dz) && m >= p.dz ? ' <span class="warn">(one axis zeroed: snapped to an axis)</span>'
          : p.mode === 'radial' && m >= p.dz && m < p.dz + 0.05 ? ' <span class="warn">(jumped straight to dz)</span>' : '';
        return `raw = ${fv(raw)}   |raw| = ${f(m, 3)}   dz = ${f(p.dz)}${p.mode === 'scaled radial' ? `   outer = ${f(p.outer)}` : ''}
${p.mode === 'scaled radial' ? `remap: (|raw| - dz) / (outer - dz) = (${f(m, 3)} - ${f(p.dz)}) / ${f(p.outer - p.dz)} = ${f(clamp((m - p.dz) / (p.outer - p.dz), 0, 1), 3)}` : p.mode === 'none' ? 'no dead zone: drift reaches the game' : `${p.mode}: ${m < p.dz ? 'inside the dead zone' : 'outside the dead zone'}`}${p.curve !== 1 ? `   then ^${f(p.curve, 1)}` : ''}
game input = <b>${fv(out, 3)}</b>   |input| = ${f(len(out), 3)}${why}`;
      },
    };
  },
};
