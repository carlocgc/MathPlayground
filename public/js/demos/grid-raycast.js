import { v2, add, scale, fromAngle, rad, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const X0 = -12, X1 = 12, Y0 = -8, Y1 = 8; // grid extent in cells (1 cell = 1 unit)
const hash = (i, j, seed) => { const x = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453; return x - Math.floor(x); };

// Amanatides & Woo DDA: visit every cell the ray passes through, in order, until a wall.
function cast(o, dir, wall) {
  let cx = Math.floor(o.x), cy = Math.floor(o.y);
  const sx = Math.sign(dir.x), sy = Math.sign(dir.y);
  const tdx = dir.x ? Math.abs(1 / dir.x) : Infinity, tdy = dir.y ? Math.abs(1 / dir.y) : Infinity;
  let tmx = dir.x ? (sx > 0 ? cx + 1 - o.x : o.x - cx) * tdx : Infinity, tmy = dir.y ? (sy > 0 ? cy + 1 - o.y : o.y - cy) * tdy : Infinity;
  const start = { tdx, tdy, tmx, tmy }, cells = [];
  for (let n = 0; n < 200; n++) {
    let t, side;
    if (tmx < tmy) { t = tmx; tmx += tdx; cx += sx; side = 'x'; } else { t = tmy; tmy += tdy; cy += sy; side = 'y'; }
    cells.push({ cx, cy, t, side });
    if (wall(cx, cy)) return { hit: true, t, side, cells, start };
  }
  return { hit: false, t: 200, cells, start };
}

export default {
  dim: '2d',
  hint: 'Drag the eye. Top right: the same rays drawn as a first-person view.',
  description: `
<p>Line of sight on a tile map, voxel picking in Minecraft-likes, and the pseudo-3D of Wolfenstein 3D all need one thing: the exact list of grid cells a ray passes through. <b>DDA</b> (Amanatides &amp; Woo) finds it with additions only.</p>
<h4>Set-up</h4>
<pre>tDelta.x = |1 / dir.x|   // ray length to cross one cell in x
tMax.x   = distance (in t) to the first vertical grid line
(same for y)</pre>
<h4>Stepping</h4>
<pre>loop:
  if tMax.x &lt; tMax.y: cell.x += step.x; t = tMax.x; tMax.x += tDelta.x
  else:               cell.y += step.y; t = tMax.y; tMax.y += tDelta.y
  if wall(cell): hit at distance t</pre>
<p>Always step across whichever grid line is nearer. Never misses a corner cell and never visits one twice — unlike sampling the ray at fixed intervals.</p>
<h4>The raycaster</h4>
<p>Cast one ray per screen column across the field of view and draw a wall slice of height <code>k / distance</code>. Use the <b>perpendicular</b> distance <code>t·cos(rayAngle − viewAngle)</code>, or walls bulge (fisheye) — toggle the correction to see it.</p>`,
  params: [
    { key: 'eye', label: 'Eye', type: 'vec2', value: v2(-6.5, -2.5) },
    { key: 'angle', label: 'View angle (°)', type: 'number', value: 20, min: -180, max: 180, step: 1 },
    { key: 'fov', label: 'FOV (°)', type: 'number', value: 66, min: 20, max: 120, step: 1 },
    { key: 'density', label: 'Wall density', type: 'number', value: 0.16, min: 0, max: 0.5, step: 0.01 },
    { key: 'seed', label: 'Map seed', type: 'number', value: 3, min: 1, max: 99, step: 1 },
    { key: 'fisheye', label: 'Fisheye fix', type: 'bool', value: true },
    { key: 'turn', label: 'Turn (°/s)', type: 'number', value: 30, min: -180, max: 180, step: 1 },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.p.eye, (v) => api.setParam('eye', v), C.b);
    const wallFn = (p) => {
      const ex = Math.floor(p.eye.x), ey = Math.floor(p.eye.y);
      return (i, j) => i < X0 || i >= X1 || j < Y0 || j >= Y1 || (!(Math.abs(i - ex) <= 1 && Math.abs(j - ey) <= 1) && hash(i, j, p.seed) < p.density);
    };

    return {
      reset(p) { s.p = p; s.ang = rad(p.angle); },
      step(p, dt) { s.ang += rad(p.turn) * dt; },
      draw(p) {
        s.p = p;
        const wall = wallFn(p), main = cast(p.eye, fromAngle(s.ang), wall);
        view.clear();
        for (let i = X0; i < X1; i++) for (let j = Y0; j < Y1; j++) if (wall(i, j)) view.poly([v2(i, j), v2(i + 1, j), v2(i + 1, j + 1), v2(i, j + 1)], { fill: '#3a4155' });
        view.poly([v2(X0, Y0), v2(X1, Y0), v2(X1, Y1), v2(X0, Y1)], { stroke: '#8a93a8', width: 2 });
        // FOV rays
        const N = 90, half = rad(p.fov) / 2, cols = [];
        for (let k = 0; k < N; k++) {
          const a = s.ang + half - (2 * half * k) / (N - 1), r = cast(p.eye, fromAngle(a), wall);
          cols.push({ ...r, a });
          if (k % 6 === 0) view.line(p.eye, add(p.eye, scale(fromAngle(a), r.t)), 'rgba(255,200,87,.18)', 1);
        }
        for (const c of main.cells) view.poly([v2(c.cx, c.cy), v2(c.cx + 1, c.cy), v2(c.cx + 1, c.cy + 1), v2(c.cx, c.cy + 1)], { fill: 'rgba(199,146,234,.25)' });
        view.line(p.eye, add(p.eye, scale(fromAngle(s.ang), main.t)), C.b, 2);
        for (const c of main.cells) view.circle(add(p.eye, scale(fromAngle(s.ang), c.t)), 3, { fill: c.side === 'x' ? C.x : C.y, px: true });
        view.point(p.eye, C.b, 'eye', 6);
        // first-person strip, screen space
        const { ctx, w } = view, PW = 300, PH = 150, PX = w - PW - 12, PY = 12;
        ctx.fillStyle = '#20242e'; ctx.fillRect(PX, PY, PW, PH / 2); ctx.fillStyle = '#15181f'; ctx.fillRect(PX, PY + PH / 2, PW, PH / 2);
        cols.forEach((c, k) => {
          const d = p.fisheye ? c.t * Math.cos(c.a - s.ang) : c.t, hh = Math.min(PH, PH * 0.9 / Math.max(d, 0.01));
          const shade = Math.max(40, 220 - d * 12) * (c.side === 'y' ? 0.75 : 1);
          ctx.fillStyle = `rgb(${shade * 0.55},${shade * 0.7},${shade})`;
          ctx.fillRect(PX + (k * PW) / N, PY + (PH - hh) / 2, PW / N + 1, hh);
        });
        ctx.strokeStyle = '#3a4155'; ctx.strokeRect(PX, PY, PW, PH);
      },
      readout(p) {
        const dir = fromAngle(s.ang), r = cast(p.eye, dir, wallFn(p)), st = r.start;
        const steps = r.cells.slice(0, 6).map((c) => `${c.side}→(${c.cx},${c.cy}) t=${f(c.t)}`).join('  ');
        return `dir = ${fv(dir, 3)}   start cell (${Math.floor(p.eye.x)}, ${Math.floor(p.eye.y)})
tDelta = (${f(st.tdx)}, ${f(st.tdy)})   first tMax = (${f(st.tmx)}, ${f(st.tmy)})
steps: ${steps}${r.cells.length > 6 ? ' …' : ''}
${r.hit ? `<span class="good">hit wall</span> at cell (${r.cells.at(-1).cx}, ${r.cells.at(-1).cy}) after ${r.cells.length} steps, distance ${f(r.t)}` : 'no hit'}`;
      },
    };
  },
};
