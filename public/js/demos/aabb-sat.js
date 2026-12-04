import { v2, add, sub, scale, dot, rotate2, fromAngle, rad, f, fv } from '../lib/vec.js';
import { C } from '../lib/view2d.js';

const corners = (b) => [v2(1, 1), v2(-1, 1), v2(-1, -1), v2(1, -1)].map((k) => add(b.c, rotate2(v2(k.x * b.h.x, k.y * b.h.y), b.a)));
const project = (pts, ax) => { const d = pts.map((q) => dot(q, ax)); return [Math.min(...d), Math.max(...d)]; };
const aabb = (pts) => [v2(Math.min(...pts.map((q) => q.x)), Math.min(...pts.map((q) => q.y))), v2(Math.max(...pts.map((q) => q.x)), Math.max(...pts.map((q) => q.y)))];

// Separating Axis Theorem for two oriented boxes: test the 2 edge normals of each.
function sat(A, B) {
  const pa = corners(A), pb = corners(B);
  const axes = [['A.x', fromAngle(A.a)], ['A.y', fromAngle(A.a + Math.PI / 2)], ['B.x', fromAngle(B.a)], ['B.y', fromAngle(B.a + Math.PI / 2)]];
  let mtv = null;
  const rows = axes.map(([name, ax]) => {
    const ia = project(pa, ax), ib = project(pb, ax), overlap = Math.min(ia[1], ib[1]) - Math.max(ia[0], ib[0]);
    if (overlap > 0 && (!mtv || overlap < mtv.overlap)) mtv = { ax, overlap, name };
    return { name, ax, ia, ib, overlap };
  });
  const hit = rows.every((r) => r.overlap > 0);
  if (hit) { const dir = dot(sub(B.c, A.c), mtv.ax) < 0 ? -1 : 1; mtv.push = scale(mtv.ax, mtv.overlap * dir); } // push B away from A
  return { pa, pb, rows, hit, mtv: hit ? mtv : null };
}

export default {
  dim: '2d',
  hint: 'Drag the box centres. Set both angles to 0 for plain AABB.',
  description: `
<p>Most game collision is two steps: a cheap <b>broad phase</b> (axis-aligned bounding boxes) to rule out pairs, then an exact <b>narrow phase</b> such as the Separating Axis Theorem.</p>
<h4>AABB (axis-aligned bounding box)</h4>
<pre>overlap = a.min.x &lt;= b.max.x && a.max.x &gt;= b.min.x
       && a.min.y &lt;= b.max.y && a.max.y &gt;= b.min.y</pre>
<p>Four comparisons. The dashed rectangles are each box's AABB: they can overlap while the real boxes don't.</p>
<h4>Separating Axis Theorem (SAT)</h4>
<p>Two convex shapes do <b>not</b> collide if there is a line you can project both onto where their shadows don't overlap. For boxes you only need to try each box's edge normals (4 axes in 2D):</p>
<pre>for each axis a:
  [minA, maxA] = min/max of dot(corner, a) over A's corners
  [minB, maxB] = same for B
  if they don't overlap: separated, stop</pre>
<p>The shadows are drawn along the four axis lines at the edge of the view.</p>
<h4>Resolving</h4>
<p>If every axis overlaps, the axis with the <b>smallest overlap</b> gives the minimum translation vector (MTV): push B along it by that amount and the boxes just touch. Turn on <i>Resolve</i> and Run.</p>
<p>AABB is SAT with the axes fixed to world x and y.</p>`,
  params: [
    { key: 'Ac', label: 'A centre', type: 'vec2', value: v2(-2, 0) },
    { key: 'Ah', label: 'A half size', type: 'vec2', value: v2(2.5, 1.2) },
    { key: 'Aa', label: 'A angle (°)', type: 'number', value: 15, min: -180, max: 180, step: 1 },
    { key: 'Bc', label: 'B centre', type: 'vec2', value: v2(2.5, 1.5) },
    { key: 'Bh', label: 'B half size', type: 'vec2', value: v2(1.5, 1) },
    { key: 'Ba', label: 'B angle (°)', type: 'number', value: 40, min: -180, max: 180, step: 1 },
    { key: 'resolve', label: 'Resolve (Run)', type: 'bool', value: true },
  ],
  create(view, api) {
    const s = {};
    view.handle(() => s.A.c, (v) => api.setParam('Ac', v), C.a);
    view.handle(() => s.B.c, (v) => api.setParam('Bc', v), C.b);

    return {
      reset(p) { s.A = { c: { ...p.Ac }, h: p.Ah, a: rad(p.Aa) }; s.B = { c: { ...p.Bc }, h: p.Bh, a: rad(p.Ba) }; s.t = 0; s.home = { ...p.Bc }; s.contact = null; },
      step(p, dt) {
        s.t += dt;
        const goal = add(s.home, v2(Math.sin(s.t * 0.7) * -5, Math.sin(s.t * 1.1) * 1.5)); // B wanders through A
        s.B.c = add(s.B.c, scale(sub(goal, s.B.c), Math.min(1, dt * 4)));
        s.B.a += rad(25) * dt;
        // Show the contact found before the push-out: afterwards the boxes just touch, overlap is ~0
        // and the state would flip between colliding and separated every frame.
        s.contact = sat(s.A, s.B);
        if (p.resolve && s.contact.mtv) s.B.c = add(s.B.c, s.contact.mtv.push);
      },
      draw(p) {
        s.A.h = p.Ah; s.B.h = p.Bh;
        const g = sat(s.A, s.B), r = s.contact || g; // g: where the boxes are now, r: what this step's test found
        view.clear();
        for (const [pts, col] of [[g.pa, C.a], [g.pb, C.b]]) { const [lo, hi] = aabb(pts); view.poly([lo, v2(hi.x, lo.y), hi, v2(lo.x, hi.y)], { stroke: col, width: 1 }); }
        view.poly(g.pa, { fill: r.hit ? 'rgba(255,107,107,.25)' : 'rgba(95,179,255,.25)', stroke: C.a });
        view.poly(g.pb, { fill: r.hit ? 'rgba(255,107,107,.25)' : 'rgba(255,200,87,.25)', stroke: C.b });
        r.rows.forEach((row, i) => { // shadows on each axis, drawn on a line pushed out to the side
          const off = scale(v2(-row.ax.y, row.ax.x), i % 2 ? 8 : -8.5), at = (t) => add(off, scale(row.ax, t));
          view.line(at(-14), at(14), '#262b38', 1);
          view.line(at(row.ia[0]), at(row.ia[1]), C.a, 5);
          view.line(add(at(row.ib[0]), scale(v2(-row.ax.y, row.ax.x), 0.25)), add(at(row.ib[1]), scale(v2(-row.ax.y, row.ax.x), 0.25)), C.b, 5);
          view.text(at(row.ia[1]), `${row.name} ${row.overlap > 0 ? '' : '✗ gap'}`, row.overlap > 0 ? C.muted : C.good, 6, 4);
        });
        if (r.mtv) view.arrow(s.B.c, add(s.B.c, r.mtv.push), C.bad, 'MTV', 3);
        view.point(s.A.c, C.a, 'A', 4); view.point(s.B.c, C.b, 'B', 4);
      },
      readout(p) {
        const r = s.contact || sat(s.A, s.B);
        return r.rows.map((row) => `${row.name} axis ${fv(row.ax)}:  A [${f(row.ia[0])}, ${f(row.ia[1])}]  B [${f(row.ib[0])}, ${f(row.ib[1])}]  overlap ${row.overlap > 0 ? f(row.overlap) : `<span class="good">gap ${f(-row.overlap)} → separated</span>`}`).join('\n')
          + `\n${r.hit ? `<span class="bad">colliding</span> — smallest overlap on ${r.mtv.name}: MTV = ${fv(r.mtv.push)}${s.contact && p.resolve ? ' → B pushed out' : ''}` : '<span class="good">no collision (a separating axis exists)</span>'}`;
      },
    };
  },
};
