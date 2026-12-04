import { v2, add, sub, scale, len, fromAngle, f } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const R = 3, CENTRES = [v2(-7, 0), v2(0, 0), v2(7, 0)];
const NAMES = ['r = R·rand()', 'r = R·√rand()', 'Poisson disc'];
const RINGS = 5;

export default {
  dim: '2d',
  hint: 'Press Run to scatter points. Compare where they bunch up.',
  description: `
<p>Spawning enemies in a radius, scattering trees, bullet spread, loot positions: "pick a random point in a circle" is everywhere, and the obvious way is wrong.</p>
<h4>The bug</h4>
<pre>angle = rand() * 2π
r = R * rand()          // wrong</pre>
<p>Half the points land within R/2 — but that inner disc is only a <b>quarter</b> of the area. Points bunch at the centre (left).</p>
<h4>The fix</h4>
<pre>r = R * sqrt(rand())    // right</pre>
<p>Area grows with r², so take the square root to spread points evenly (middle). Same trick for uniform points on a sphere or in a triangle: work out how area grows, then invert it.</p>
<h4>Poisson disc: random but not clumpy</h4>
<p>Uniform random still makes clusters and gaps, which look wrong for trees or stars. Poisson-disc sampling only accepts a point if no other is closer than a minimum distance (right): natural-looking, evenly spaced, still random. Bridson's algorithm does this fast with a grid; this demo uses plain dart throwing.</p>
<h4>Weighted random</h4>
<p>For loot tables: sum the weights, pick <code>rand() * total</code>, walk the list subtracting weights until it goes below zero.</p>
<p>The readout shows point density per ring, from centre to edge: even sampling gives roughly equal numbers.</p>`,
  params: [
    { key: 'rate', label: 'Points per second', type: 'number', value: 300, min: 10, max: 2000, step: 10 },
    { key: 'max', label: 'Max points', type: 'number', value: 1500, min: 100, max: 5000, step: 100 },
    { key: 'minDist', label: 'Poisson min dist', type: 'number', value: 0.25, min: 0.08, max: 1, step: 0.01 },
  ],
  create(view) {
    const s = {};
    // Random angle, radius R·k: k = rand() is the bug, k = sqrt(rand()) the fix.
    const scaleTo = (k) => scale(fromAngle(Math.random() * 2 * Math.PI), R * k);
    const sample = [() => scaleTo(Math.random()), () => scaleTo(Math.sqrt(Math.random()))];

    const density = (pts) => { // points per unit area in each ring, normalised so uniform = 1
      const n = Array(RINGS).fill(0);
      for (const q of pts) n[Math.min(RINGS - 1, Math.floor(len(q) / R * RINGS))]++;
      return n.map((c, i) => { const area = Math.PI * R * R * (((i + 1) / RINGS) ** 2 - (i / RINGS) ** 2); return pts.length ? c / area / (pts.length / (Math.PI * R * R)) : 0; });
    };

    return {
      reset() { s.pts = [[], [], []]; s.acc = 0; s.rejected = 0; },
      step(p, dt) {
        s.acc += p.rate * dt;
        for (; s.acc >= 1; s.acc--) {
          for (let k = 0; k < 2; k++) if (s.pts[k].length < p.max) s.pts[k].push(sample[k]());
          if (s.pts[2].length < p.max) { // dart throwing: accept only if far enough from every point
            const q = scaleTo(Math.sqrt(Math.random()));
            if (s.pts[2].every((o) => len(sub(o, q)) >= p.minDist)) s.pts[2].push(q); else s.rejected++;
          }
        }
      },
      draw() {
        view.clear();
        CENTRES.forEach((c, k) => {
          view.circle(c, R, { stroke: '#3a4155', width: 1 });
          view.circle(c, R / 2, { stroke: '#262b38', width: 1 });
          const col = [C.bad, C.good, C.a][k];
          for (const q of s.pts[k]) view.circle(add(c, q), 1.6, { fill: col, px: true });
          view.text(add(c, v2(-R, R + 0.6)), NAMES[k], col);
        });
      },
      readout(p) {
        return s.pts.map((pts, k) => {
          const d = density(pts), mean = pts.length ? pts.reduce((a, q) => a + len(q), 0) / pts.length / R : 0;
          return `${NAMES[k].padEnd(14)} n=${String(pts.length).padStart(4)}  mean r/R = ${f(mean, 3)}  density centre→edge: ${d.map((x) => f(x, 2)).join(' ')}`;
        }).join('\n') + `\nuniform target: mean r/R = 0.667, every ring density 1.00     Poisson rejected darts: ${s.rejected}`;
      },
    };
  },
};
