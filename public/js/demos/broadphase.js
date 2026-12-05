import { v2, f } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const MODES = ['uniform grid', 'brute force'];
const BOX = v2(9.5, 9.5); // half-size of the arena

export default {
  dim: '2d',
  hint: 'Raise the count and compare the pair tests. Ball 0 (yellow) shows which balls it actually checks.',
  description: `
<p>Checking every pair of N objects is N(N−1)/2 tests: 4,950 for 100 balls, 499,500 for 1,000. A <b>broadphase</b> throws away pairs that are obviously far apart, so the exact (narrowphase) test only runs on nearby pairs.</p>
<h4>Uniform grid / spatial hash</h4>
<pre>cell(p) = (floor(p.x / size), floor(p.y / size))
insert every object into its cell
for each object: test only objects in its cell and the 8 around it</pre>
<p>If the cell is at least as big as the largest object, two touching objects are always in the same or neighbouring cells. Store cells in a hash map keyed by <code>(cx, cy)</code> and the world can be unbounded: a <b>spatial hash</b>.</p>
<h4>Choosing the cell size</h4>
<p>Too small: objects span many cells, lots of bookkeeping. Too big: each cell holds many objects and you're back towards brute force. About the size of a typical object is a good start. When sizes vary wildly, use a quadtree or a bounding volume hierarchy (BVH) instead.</p>
<p>Other broadphases: <b>sort and sweep</b> (sort by min x, only overlapping x-ranges can collide) and dynamic AABB trees, which most physics engines use.</p>`,
  params: [
    { key: 'n', label: 'Balls', type: 'number', value: 120, min: 2, max: 600, step: 1 },
    { key: 'r', label: 'Radius', type: 'number', value: 0.3, min: 0.05, max: 1, step: 0.05 },
    { key: 'cell', label: 'Cell size', type: 'number', value: 1, min: 0.2, max: 6, step: 0.1 },
    { key: 'mode', label: 'Broadphase', type: 'select', value: MODES[0], options: MODES },
    { key: 'grid', label: 'Draw grid', type: 'bool', value: true },
  ],
  create(view) {
    const s = {};
    const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

    function spawn(p) {
      const r = rng(42);
      s.b = Array.from({ length: p.n }, () => ({ x: (r() * 2 - 1) * (BOX.x - 1), y: (r() * 2 - 1) * (BOX.y - 1), vx: (r() * 2 - 1) * 3, vy: (r() * 2 - 1) * 3 }));
    }

    // Returns pair tests done, the colliding pairs, and the balls ball 0 was tested against.
    function collide(p) {
      const b = s.b, n = b.length, size = Math.max(p.cell, 2 * p.r), r2 = (2 * p.r) ** 2;
      let tests = 0; const hits = [], checked0 = [];
      const test = (i, j) => {
        tests++;
        if (i === 0) checked0.push(j); else if (j === 0) checked0.push(i);
        const dx = b[i].x - b[j].x, dy = b[i].y - b[j].y;
        if (dx * dx + dy * dy < r2) hits.push([i, j]);
      };
      if (p.mode === MODES[1]) {
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) test(i, j);
      } else {
        const cells = new Map(), key = (cx, cy) => `${cx},${cy}`;
        b.forEach((o, i) => { const k = key(Math.floor(o.x / size), Math.floor(o.y / size)); (cells.get(k) || cells.set(k, []).get(k)).push(i); });
        b.forEach((o, i) => {
          const cx = Math.floor(o.x / size), cy = Math.floor(o.y / size);
          for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
            for (const j of cells.get(key(cx + dx, cy + dy)) || []) if (j > i) test(i, j); // j > i: each pair once
          }
        });
        s.cells = cells.size;
      }
      s.size = size;
      return { tests, hits, checked0 };
    }

    return {
      reset(p) { spawn(p); s.res = collide(p); },
      step(p, dt) {
        if (s.b.length !== p.n) spawn(p);
        for (const o of s.b) {
          o.x += o.vx * dt; o.y += o.vy * dt;
          if (Math.abs(o.x) > BOX.x - p.r) { o.vx = -o.vx; o.x = Math.sign(o.x) * (BOX.x - p.r); }
          if (Math.abs(o.y) > BOX.y - p.r) { o.vy = -o.vy; o.y = Math.sign(o.y) * (BOX.y - p.r); }
        }
      },
      draw(p) {
        if (s.b.length !== p.n) spawn(p);
        s.res = collide(p);
        const { hits, checked0 } = s.res, b = s.b;
        view.clear();
        view.poly([v2(-BOX.x, -BOX.y), v2(BOX.x, -BOX.y), v2(BOX.x, BOX.y), v2(-BOX.x, BOX.y)], { stroke: '#3a4155', width: 1.5 });
        if (p.mode === MODES[0]) {
          const z = s.size, c0x = Math.floor(b[0].x / z), c0y = Math.floor(b[0].y / z);
          view.poly([v2((c0x - 1) * z, (c0y - 1) * z), v2((c0x + 2) * z, (c0y - 1) * z), v2((c0x + 2) * z, (c0y + 2) * z), v2((c0x - 1) * z, (c0y + 2) * z)], { fill: 'rgba(255,200,87,.12)' });
          if (p.grid && BOX.x / z < 60) {
            for (let x = Math.ceil(-BOX.x / z) * z; x <= BOX.x; x += z) view.line(v2(x, -BOX.y), v2(x, BOX.y), 'rgba(95,179,255,.18)', 1);
            for (let y = Math.ceil(-BOX.y / z) * z; y <= BOX.y; y += z) view.line(v2(-BOX.x, y), v2(BOX.x, y), 'rgba(95,179,255,.18)', 1);
          }
        }
        for (const j of checked0) view.line(b[0], b[j], 'rgba(255,200,87,.45)', 1);
        const hot = new Set(hits.flat());
        b.forEach((o, i) => view.circle(o, p.r, { fill: i === 0 ? C.b : hot.has(i) ? C.bad : '#3f6f9f' }));
      },
      readout(p) {
        const n = s.b.length, all = (n * (n - 1)) / 2, { tests, hits, checked0 } = s.res;
        return `brute force: N(N−1)/2 = ${n}·${n - 1}/2 = ${all} pair tests
${p.mode === MODES[0] ? `grid: cell = max(${f(p.cell)}, 2r) = ${f(s.size)}, ${s.cells} occupied cells → <b>${tests}</b> pair tests (${f((100 * tests) / Math.max(1, all), 1)}% of brute force)${p.cell < 2 * p.r ? ' <span class="warn">(cell raised to 2r so neighbours are enough)</span>' : ''}` : `<b>${tests}</b> pair tests`}
colliding pairs: ${hits.length}   ball 0 tested against ${checked0.length} of ${n - 1}`;
      },
    };
  },
};
