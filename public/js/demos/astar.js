import { v2, f } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const W = 18, H = 14; // cells of 1 world unit, centred on the origin
const HEUR = ['manhattan', 'euclidean', 'octile', 'zero (Dijkstra)'];
const SQ2 = Math.SQRT2;
const cellOf = (p) => ({ i: Math.max(0, Math.min(W - 1, Math.floor(p.x + W / 2))), j: Math.max(0, Math.min(H - 1, Math.floor(p.y + H / 2))) });
const centre = (i, j) => v2(i - W / 2 + 0.5, j - H / 2 + 0.5);
const hash = (i, j, seed) => { let h = (i * 374761393 + j * 668265263 + seed * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

function heuristic(name, dx, dy) {
  dx = Math.abs(dx); dy = Math.abs(dy);
  if (name === HEUR[0]) return dx + dy;
  if (name === HEUR[1]) return Math.sqrt(dx * dx + dy * dy);
  if (name === HEUR[2]) return dx + dy + (SQ2 - 2) * Math.min(dx, dy); // straight moves, then diagonals
  return 0;
}

// A* over the grid. Records when each cell was discovered and closed so the search can be replayed.
function search(wall, S, G, heur, weight, diag) {
  const n = W * H, g = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1);
  const seen = new Int32Array(n).fill(-1), closedAt = new Int32Array(n).fill(-1), open = [];
  const id = (c) => c.j * W + c.i, h = (k) => heuristic(heur, k % W - G.i, Math.floor(k / W) - G.j);
  const s0 = id(S), goal = id(G);
  g[s0] = 0; seen[s0] = 0; open.push(s0);
  let order = 0;
  while (open.length) {
    let bi = 0; // shortcut: linear scan for the lowest f; a binary heap pays off on maps much bigger than 252 cells
    for (let k = 1; k < open.length; k++) {
      const a = open[k], b = open[bi], fa = g[a] + weight * h(a), fb = g[b] + weight * h(b);
      if (fa < fb - 1e-9 || (Math.abs(fa - fb) < 1e-9 && h(a) < h(b))) bi = k; // ties: prefer closer to the goal
    }
    const cur = open.splice(bi, 1)[0];
    if (closedAt[cur] >= 0) continue;
    closedAt[cur] = ++order;
    if (cur === goal) break;
    const ci = cur % W, cj = Math.floor(cur / W);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if ((!di && !dj) || (!diag && di && dj)) continue;
      const ni = ci + di, nj = cj + dj, nk = nj * W + ni;
      if (ni < 0 || nj < 0 || ni >= W || nj >= H || wall[nk] || closedAt[nk] >= 0) continue;
      if (di && dj && (wall[cj * W + ni] || wall[nj * W + ci])) continue; // no cutting corners
      const ng = g[cur] + (di && dj ? SQ2 : 1);
      if (ng < g[nk]) { g[nk] = ng; from[nk] = cur; if (seen[nk] < 0) seen[nk] = order; open.push(nk); }
    }
  }
  const path = [];
  if (closedAt[goal] >= 0) for (let k = goal; k >= 0; k = from[k]) path.unshift(k);
  return { g, seen, closedAt, path, expanded: order, cost: g[goal], hOf: h };
}

export default {
  dim: '2d',
  hint: 'Drag start and goal. Run replays the search one node at a time.',
  description: `
<p><b>A*</b> finds the shortest path on a grid or navmesh while exploring as little as possible. It's Dijkstra's algorithm with a hint: an estimate of the distance still to go.</p>
<h4>The score</h4>
<pre>g(n) = cost from the start to n (known)
h(n) = estimated cost from n to the goal (heuristic)
f(n) = g(n) + h(n)
repeat: expand the open node with the lowest f</pre>
<p>Expanded nodes are <b>closed</b> (shaded by g). Their neighbours join the <b>open</b> set (outlined): the frontier.</p>
<h4>Heuristics</h4>
<pre>manhattan  |dx| + |dy|                 4-way grids
euclidean  √(dx² + dy²)                any-angle
octile     |dx|+|dy| + (√2-2)·min(...)  8-way grids
zero       0                           = Dijkstra</pre>
<p>A heuristic that never <b>over</b>estimates (admissible) guarantees the shortest path. The closer it is to the true distance, the fewer nodes are expanded. Manhattan with diagonal moves overestimates: faster, but the path can be longer.</p>
<h4>Weighted A*</h4>
<p><code>f = g + w·h</code> with <code>w &gt; 1</code> trusts the estimate more: far fewer nodes, slightly worse paths. Games often take that deal. <code>w = 0</code> is Dijkstra.</p>`,
  params: [
    { key: 'start', label: 'Start', type: 'vec2', value: v2(-7.5, -4.5) },
    { key: 'goal', label: 'Goal', type: 'vec2', value: v2(7.5, 4.5) },
    { key: 'heur', label: 'Heuristic', type: 'select', value: 'octile', options: HEUR },
    { key: 'weight', label: 'Weight w', type: 'number', value: 1, min: 0, max: 5, step: 0.1 },
    { key: 'diag', label: 'Diagonal moves', type: 'bool', value: true },
    { key: 'density', label: 'Wall density', type: 'number', value: 0.28, min: 0, max: 0.5, step: 0.01 },
    { key: 'seed', label: 'Map seed', type: 'number', value: 4, min: 1, max: 50, step: 1 },
    { key: 'rate', label: 'Nodes per second', type: 'number', value: 25, min: 2, max: 200, step: 1 },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.p.start, (v) => api.setParam('start', v), C.a);
    view.handle(() => s.p.goal, (v) => api.setParam('goal', v), C.b);

    function solve(p) {
      const S = cellOf(p.start), G = cellOf(p.goal), wall = new Uint8Array(W * H);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) wall[j * W + i] = hash(i, j, p.seed) < p.density ? 1 : 0;
      wall[S.j * W + S.i] = wall[G.j * W + G.i] = 0;
      const r = search(wall, S, G, p.heur, p.weight, p.diag);
      const dij = search(wall, S, G, HEUR[3], 1, p.diag); // reference: what the plain shortest-path search costs
      return { ...r, wall, S, G, dij };
    }

    return {
      reset(p) { s.p = p; s.r = solve(p); s.k = s.r.expanded; },
      step(p, dt) {
        if (s.k >= s.r.expanded) s.k = 0; // Run replays from the start
        s.k += p.rate * dt;
        return s.k < s.r.expanded;
      },
      draw(p) {
        s.p = p;
        const r = s.r, k = s.k, done = k >= r.expanded, maxG = Math.max(1, ...Array.from(r.g).filter(Number.isFinite));
        view.clear();
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
          const n = j * W + i, c = centre(i, j), sq = [v2(c.x - 0.5, c.y - 0.5), v2(c.x + 0.5, c.y - 0.5), v2(c.x + 0.5, c.y + 0.5), v2(c.x - 0.5, c.y + 0.5)];
          if (r.wall[n]) { view.poly(sq, { fill: '#3a4155' }); continue; }
          if (r.closedAt[n] >= 0 && r.closedAt[n] <= k) { const t = r.g[n] / maxG; view.poly(sq, { fill: `rgba(${95 + 104 * t}, ${179 - 33 * t}, ${255 - 21 * t}, .35)` }); }
          else if (r.seen[n] >= 0 && r.seen[n] <= k) view.poly(sq, { stroke: 'rgba(199,146,234,.8)', width: 1.5 });
        }
        if (done) for (let n = 1; n < r.path.length; n++) { const a = r.path[n - 1], b = r.path[n]; view.line(centre(a % W, Math.floor(a / W)), centre(b % W, Math.floor(b / W)), C.b, 4); }
        view.point(centre(r.S.i, r.S.j), C.a, 'start', 6);
        view.point(centre(r.G.i, r.G.j), C.b, 'goal', 6);
      },
      readout(p) {
        const r = s.r, sh = r.hOf(r.S.j * W + r.S.i), d = r.dij;
        if (!r.path.length) return `<span class="bad">no path: the goal is walled off</span>   expanded ${r.expanded} nodes`;
        const optimal = Math.abs(r.cost - d.cost) < 1e-6;
        return `start: g = 0   h = ${p.heur}(${r.G.i - r.S.i}, ${r.G.j - r.S.j}) = ${f(sh)}   f = 0 + ${f(p.weight, 1)}·${f(sh)} = ${f(p.weight * sh)}
expanded <b>${Math.min(r.expanded, Math.floor(s.k))}</b> / ${r.expanded} nodes   (Dijkstra expands ${d.expanded})
path: ${r.path.length - 1} moves, cost ${f(r.cost)}   shortest possible ${f(d.cost)} → ${optimal ? '<span class="good">optimal</span>' : `<span class="warn">${f(100 * (r.cost / d.cost - 1), 1)}% longer</span>`}`;
      },
    };
  },
};
