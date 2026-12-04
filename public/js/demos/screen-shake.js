import { v2, add, sub, rotate2, deg, rad, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';
import { makeNoise } from '../lib/noise.js';

const SOURCES = ['Perlin noise', 'random each frame'];
const HIST = 4; // seconds of history in the chart
const SCENE = [ // a few crates and a player, so the shake has something to move
  [v2(-6, -3), v2(1.5, 1.5)], [v2(-3.5, -3.2), v2(1, 1.3)], [v2(4, -2.8), v2(2, 1.7)], [v2(7, -3.5), v2(1, 1)], [v2(0, 3), v2(3, 0.4)],
];

export default {
  dim: '2d',
  hint: 'Run fires explosions every couple of seconds. Compare the shake curves and the noise source.',
  description: `
<p>Good <b>screen shake</b> sells impact without making players sick. The common recipe stores one number, <b>trauma</b>, and derives everything from it.</p>
<h4>Trauma</h4>
<pre>on hit:     trauma = min(1, trauma + amount)
every frame: trauma = max(0, trauma - decay·dt)</pre>
<p>Hits stack, and it fades linearly on its own. Gameplay only ever adds trauma; the camera decides what it looks like.</p>
<h4>Shake = trauma²</h4>
<pre>shake  = trauma^power          // power 2 or 3
offset = maxOffset · shake · noise(seed, t·frequency)
angle  = maxAngle  · shake · noise(seed', t·frequency)</pre>
<p>Squaring makes small hits barely noticeable and big ones violent, and the fade-out eases off instead of stopping abruptly. Power 1 feels mushy. Rotation sells the impact more than translation.</p>
<h4>Noise, not random</h4>
<p>A fresh random offset every frame jitters at the frame rate — harsh, and it changes with fps. Sampling smooth (Perlin) noise over time gives a shake you can tune with one <b>frequency</b> and that looks the same at 30 or 144 fps.</p>`,
  params: [
    { key: 'hit', label: 'Trauma per hit', type: 'number', value: 0.6, min: 0.05, max: 1, step: 0.05 },
    { key: 'every', label: 'Hit every (s)', type: 'number', value: 2, min: 0.3, max: 5, step: 0.1 },
    { key: 'decay', label: 'Decay per second', type: 'number', value: 0.8, min: 0.1, max: 3, step: 0.05 },
    { key: 'power', label: 'Shake = trauma^', type: 'number', value: 2, min: 1, max: 4, step: 0.5 },
    { key: 'maxOff', label: 'Max offset', type: 'number', value: 1.2, min: 0, max: 4, step: 0.05 },
    { key: 'maxAng', label: 'Max angle (°)', type: 'number', value: 6, min: 0, max: 30, step: 0.5 },
    { key: 'freq', label: 'Frequency', type: 'number', value: 12, min: 1, max: 40, step: 0.5 },
    { key: 'source', label: 'Noise source', type: 'select', value: SOURCES[0], options: SOURCES },
  ],
  create(view) {
    const s = {}, noise = makeNoise(7);
    const sample = (p, ch) => (p.source === SOURCES[0] ? noise.perlin(s.t * p.freq, ch * 17.3) * 2 : Math.random() * 2 - 1); // perlin ≈ ±0.5, so ×2

    return {
      reset() { s.t = 0; s.trauma = 0; s.next = 0.2; s.hist = []; s.off = v2(); s.ang = 0; },
      step(p, dt) {
        s.t += dt;
        if (s.t >= s.next) { s.trauma = Math.min(1, s.trauma + p.hit); s.next = s.t + p.every; s.flash = 0.15; }
        s.trauma = Math.max(0, s.trauma - p.decay * dt);
        s.flash = Math.max(0, (s.flash || 0) - dt);
        const shake = s.trauma ** p.power;
        s.off = v2(p.maxOff * shake * sample(p, 1), p.maxOff * shake * sample(p, 2));
        s.ang = rad(p.maxAng) * shake * sample(p, 3);
        s.hist.push({ t: s.t, tr: s.trauma, sh: shake, x: s.off.x / (p.maxOff || 1) });
        while (s.hist.length && s.hist[0].t < s.t - HIST) s.hist.shift();
      },
      draw(p) {
        const cam = (q) => rotate2(sub(q, s.off), -s.ang); // world → shaken camera
        const box = (c, h) => [v2(-1, -1), v2(1, -1), v2(1, 1), v2(-1, 1)].map((k) => cam(add(c, v2(k.x * h.x / 2, k.y * h.y / 2))));
        view.clear();
        view.poly([cam(v2(-30, -4)), cam(v2(30, -4)), cam(v2(30, -12)), cam(v2(-30, -12))], { fill: '#1b1e27', stroke: '#3a4155', width: 2 });
        for (const [c, h] of SCENE) view.poly(box(c, h), { fill: '#2c3140', stroke: '#56607a', width: 1.5 });
        view.circle(cam(v2(-1, -3.3)), 0.6, { fill: C.a });
        if (s.flash > 0) view.circle(cam(v2(2.5, -2)), 1 + 12 * (0.15 - s.flash), { fill: `rgba(255,200,87,${s.flash * 4})` });
        // chart, unshaken: it's the HUD
        const x0 = -9.5, x1 = -1.5, y0 = 5, y1 = 9, X = (t) => x0 + (x1 - x0) * (1 - (s.t - t) / HIST), Y = (v) => y0 + (y1 - y0) * v;
        view.poly([v2(x0, y0), v2(x1, y0), v2(x1, y1), v2(x0, y1)], { fill: 'rgba(13,15,20,.85)', stroke: '#2c3140', width: 1 });
        for (let i = 1; i < s.hist.length; i++) {
          const a = s.hist[i - 1], b = s.hist[i];
          view.line(v2(X(a.t), Y(a.tr)), v2(X(b.t), Y(b.tr)), C.b, 1.5);
          view.line(v2(X(a.t), Y(a.sh)), v2(X(b.t), Y(b.sh)), C.bad, 1.5);
          view.line(v2(X(a.t), Y(0.5 + a.x / 2)), v2(X(b.t), Y(0.5 + b.x / 2)), 'rgba(95,179,255,.6)', 1);
        }
        view.text(v2(x0, y1), 'trauma', C.b, 4, -4); view.text(v2(x0, y1), 'shake', C.bad, 64, -4); view.text(v2(x0, y1), 'offset.x', C.a, 116, -4);
      },
      readout(p) {
        const shake = s.trauma ** p.power;
        return `trauma = ${f(s.trauma, 3)}   (−${f(p.decay)}/s, +${f(p.hit)} per hit, capped at 1)
shake = trauma^${f(p.power, 1)} = <b>${f(shake, 3)}</b>
offset = ${f(p.maxOff)} · ${f(shake, 3)} · noise = ${fv(s.off, 3)}   angle = ${f(p.maxAng, 1)}° · ${f(shake, 3)} · noise = ${f(deg(s.ang), 2)}°
${p.source === SOURCES[0] ? `noise sampled at t·${f(p.freq, 1)}: smooth, frame-rate independent` : '<span class="warn">random each frame: jitters at the frame rate</span>'}`;
      },
    };
  },
};
