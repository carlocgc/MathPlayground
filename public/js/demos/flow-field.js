import { v2, add, sub, scale, norm, len, f } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const W = 20, H = 14; // cells of 1 world unit, centred on the origin
const MAP = [ // # = wall, row 0 is the top
  '....................',
  '..........#.........',
  '..####....#....###..',
  '.....#....#......#..',
  '.....#...........#..',
  '.....#######.....#..',
  '..............#.....',
  '...#..........#.....',
  '...#....#######.....',
  '...#................',
  '...#####.......###..',
  '..........#.........',
  '..........#.........',
  '....................',
];
const SQ2 = Math.SQRT2;
const wall = (i, j) => i < 0 || j < 0 || i >= W || j >= H || MAP[H - 1 - j][i] === '#';
const cellOf = (p) => ({ i: Math.max(0, Math.min(W - 1, Math.floor(p.x + W / 2))), j: Math.max(0, Math.min(H - 1, Math.floor(p.y + H / 2))) });
const centre = (i, j) => v2(i - W / 2 + 0.5, j - H / 2 + 0.5);

export default {
  dim: '2d',
  hint: 'Drag the goal. Run sends the crowd; agents that arrive start again from the edges.',
  description: `
<p>Pathfinding one A* search per unit gets expensive when hundreds of units share a destination (RTS armies, tower-defence creeps, zombie hordes). A <b>flow field</b> does one search for everyone.</p>
<h4>1. Integration field: cost to the goal</h4>
<pre>cost[goal] = 0
Dijkstra outwards from the goal:
  cost[n] = min(cost[n], cost[c] + step)   // 1 straight, √2 diagonal</pre>
<p>It's the A* demo's search run backwards from the goal with no heuristic and no early exit, so it fills the whole map: every cell learns its distance to the goal around walls.</p>
<h4>2. Flow field: which way is downhill</h4>
<pre>flow[c] = direction to the neighbour with the lowest cost</pre>
<h4>3. Agents just read their cell</h4>
<pre>desired  = flow[cellOf(agent)] · maxSpeed
velocity = velocity + (desired - velocity) · steer
+ separation from nearby agents</pre>
<p>Moving any number of agents costs one lookup each. The field only changes when the goal or the walls change. The price is memory per goal and blocky paths; smoothing the flow (bilinear blend of neighbouring cells) or line-of-sight shortcuts help.</p>`,
  params: [
    { key: 'goal', label: 'Goal', type: 'vec2', value: v2(6.5, -4.5) },
    { key: 'n', label: 'Agents', type: 'number', value: 60, min: 1, max: 300, step: 1 },
    { key: 'speed', label: 'Max speed', type: 'number', value: 3, min: 0.5, max: 8, step: 0.5 },
    { key: 'diag', label: 'Diagonal steps', type: 'bool', value: true },
    { key: 'show', label: 'Show', type: 'select', value: 'cost + arrows', options: ['cost + arrows', 'arrows', 'cost', 'agents only'] },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.p.goal, (v) => api.setParam('goal', v), C.good);

    const dirs = (diag) => (diag ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]]);
    function field(p) {
      const g = cellOf(p.goal), cost = new Float64Array(W * H).fill(Infinity), done = new Uint8Array(W * H);
      const open = [[g.i, g.j]]; cost[g.j * W + g.i] = 0; let visits = 0;
      while (open.length) { // Dijkstra; the grid is small, so a linear scan for the cheapest open cell is fine
        let bi = 0;
        for (let k = 1; k < open.length; k++) if (cost[open[k][1] * W + open[k][0]] < cost[open[bi][1] * W + open[bi][0]]) bi = k;
        const [i, j] = open.splice(bi, 1)[0], c = j * W + i;
        if (done[c]) continue;
        done[c] = 1; visits++;
        for (const [dx, dy] of dirs(p.diag)) {
          const ni = i + dx, nj = j + dy;
          if (wall(ni, nj) || (dx && dy && (wall(i + dx, j) || wall(i, j + dy)))) continue; // no cutting corners
          const nc = cost[c] + (dx && dy ? SQ2 : 1);
          if (nc < cost[nj * W + ni]) { cost[nj * W + ni] = nc; open.push([ni, nj]); }
        }
      }
      const flow = Array.from({ length: W * H }, (_, c) => {
        const i = c % W, j = Math.floor(c / W);
        if (wall(i, j) || !Number.isFinite(cost[c]) || cost[c] === 0) return v2();
        let best = null, bc = cost[c];
        for (const [dx, dy] of dirs(p.diag)) {
          const ni = i + dx, nj = j + dy;
          if (wall(ni, nj) || (dx && dy && (wall(i + dx, j) || wall(i, j + dy)))) continue;
          if (cost[nj * W + ni] < bc) { bc = cost[nj * W + ni]; best = [dx, dy]; }
        }
        return best ? norm(v2(best[0], best[1])) : v2();
      });
      return { cost, flow, visits, g };
    }

    let seed = 1;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    function spawn() { // a random open cell on the map edge, away from the goal
      for (let k = 0; k < 500; k++) {
        const side = Math.floor(rnd() * 4), t = rnd();
        const i = side < 2 ? Math.floor(t * W) : side === 2 ? 0 : W - 1, j = side < 2 ? (side ? H - 1 : 0) : Math.floor(t * H);
        if (!wall(i, j) && Number.isFinite(s.F.cost[j * W + i]) && s.F.cost[j * W + i] > 4) return { pos: add(centre(i, j), v2(rnd() - 0.5, rnd() - 0.5)), vel: v2() };
      }
      return { pos: centre(0, 0), vel: v2() }; // no reachable edge cell (goal walled in): park in a corner
    }

    return {
      reset(p) { s.p = p; seed = 1; s.F = field(p); s.a = Array.from({ length: p.n }, spawn); s.arrived = 0; },
      step(p, dt) {
        while (s.a.length < p.n) s.a.push(spawn());
        s.a.length = p.n;
        for (const a of s.a) {
          const { i, j } = cellOf(a.pos), fl = s.F.flow[j * W + i];
          let push = v2();
          for (const b of s.a) { const d = sub(a.pos, b.pos), l = len(d); if (b !== a && l < 0.6 && l > 1e-6) push = add(push, scale(d, (0.6 - l) / l)); }
          const desired = add(scale(fl, p.speed), scale(push, 4));
          a.vel = add(a.vel, scale(sub(desired, a.vel), Math.min(1, 8 * dt)));
          const next = add(a.pos, scale(a.vel, dt)), ni = cellOf(v2(next.x, a.pos.y)), nj = cellOf(v2(a.pos.x, next.y));
          if (!wall(ni.i, ni.j)) a.pos.x = next.x; else a.vel.x = 0; // slide along walls one axis at a time
          if (!wall(nj.i, nj.j)) a.pos.y = next.y; else a.vel.y = 0;
          const c = cellOf(a.pos);
          if (c.i === s.F.g.i && c.j === s.F.g.j) { Object.assign(a, spawn()); s.arrived++; }
        }
      },
      draw(p) {
        s.p = p;
        const g = cellOf(p.goal);
        if (!s.F || s.F.g.i !== g.i || s.F.g.j !== g.j || s.F.diag !== p.diag) { s.F = field(p); s.F.diag = p.diag; }
        const { cost, flow } = s.F, showCost = p.show.includes('cost'), showArrows = p.show.includes('arrows');
        let max = 0; for (const c of cost) if (Number.isFinite(c)) max = Math.max(max, c);
        view.clear();
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
          const ctr = centre(i, j), sq = [v2(-0.5, -0.5), v2(0.5, -0.5), v2(0.5, 0.5), v2(-0.5, 0.5)].map((q) => add(ctr, q)), c = cost[j * W + i];
          if (wall(i, j)) { view.poly(sq, { fill: '#3a4155' }); continue; }
          if (showCost && Number.isFinite(c)) { const t = c / (max || 1); view.poly(sq, { fill: `rgb(${30 + 120 * t},${70 + 40 * (1 - t)},${110 - 60 * t})` }); }
          view.poly(sq, { stroke: '#1c2029', width: 1 });
          const fl = flow[j * W + i];
          if (showArrows && (fl.x || fl.y)) view.arrow(sub(ctr, scale(fl, 0.3)), add(ctr, scale(fl, 0.3)), 'rgba(223,227,236,.55)', null, 1.2);
        }
        view.circle(centre(g.i, g.j), 0.45, { fill: C.good });
        for (const a of s.a) view.circle(a.pos, 0.22, { fill: C.b });
      },
      readout(p) {
        const { cost, visits, g } = s.F, h = cellOf(s.a[0]?.pos || p.goal), c0 = cost[h.j * W + h.i];
        return `goal cell (${g.i}, ${g.j}): Dijkstra reached ${visits} of ${W * H} cells once, for every agent
agent 0 in cell (${h.i}, ${h.j}): cost to goal = ${Number.isFinite(c0) ? f(c0) : 'unreachable'}   flow = (${f(s.F.flow[h.j * W + h.i].x)}, ${f(s.F.flow[h.j * W + h.i].y)})
${p.n} agents × 1 lookup per frame, instead of ${p.n} separate A* searches   arrived: ${s.arrived}`;
      },
    };
  },
};
