import { v3, add, dot, rad, f, fv } from '../lib/vec.js';
import { makeCamera, corners, planes, EDGES } from '../lib/camera.js';
import { THREE, C3, V } from '../lib/view3d.js';

const R = 0.45, GRID = [];
for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) GRID.push(v3(-8 + i * 2, 0.5, -8 + j * 2));
const TESTS = ['bounding sphere', 'centre point only'];

export default {
  dim: '3d',
  hint: 'Green = drawn, grey = culled. Try "centre point only" and watch the edges.',
  description: `
<p>Most of a game world is off-screen at any moment. <b>Frustum culling</b> skips those objects before they cost any GPU time, using six dot products per object.</p>
<h4>A plane as a vector</h4>
<pre>plane: n·p + d = 0     (n: unit normal, pointing inward)
signed distance = n·p + d    // > 0 inside, &lt; 0 outside</pre>
<p>The six planes (near, far, left, right, top, bottom) come from the frustum's corners: two edge vectors and a cross product give each normal.</p>
<h4>Sphere test</h4>
<pre>for each plane:
  if n·centre + d &lt; -radius: culled (fully outside this plane)
visible</pre>
<p>An object is only culled when it is completely behind <i>one</i> plane. Testing just the centre point is cheaper but wrong: objects half on screen vanish early — switch the test to see them pop at the edges.</p>
<h4>In practice</h4>
<p>Engines test bounding spheres or boxes, then group objects in a hierarchy (BVH, octree) so one test can reject a whole region. The test is conservative: some objects near corners pass while invisible, which is fine — never the other way round.</p>`,
  params: [
    { key: 'pos', label: 'Camera pos', type: 'vec3', value: v3(0, 2.5, 6) },
    { key: 'yaw', label: 'Yaw (°)', type: 'number', value: 20, min: -180, max: 180, step: 1 },
    { key: 'pitch', label: 'Pitch (°)', type: 'number', value: -12, min: -60, max: 60, step: 1 },
    { key: 'fov', label: 'FOV (°)', type: 'number', value: 55, min: 10, max: 120, step: 1 },
    { key: 'far', label: 'Far', type: 'number', value: 11, min: 2, max: 25, step: 0.5 },
    { key: 'test', label: 'Test', type: 'select', value: TESTS[0], options: TESTS },
    { key: 'probe', label: 'Inspect object #', type: 'number', value: 31, min: 0, max: 80, step: 1 },
    { key: 'spin', label: 'Spin (°/s)', type: 'number', value: 30, min: -120, max: 120, step: 1 },
  ],
  create(view) {
    const s = {};
    view.camera.position.set(0, 18, 16);
    const geo = new THREE.SphereGeometry(R, 16, 10);
    const balls = GRID.map((c) => { const m = view.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x5fd38a }))); m.position.copy(V(c)); return m; });
    const edges = EDGES.map(() => view.line(C3.c)), rays = [0, 1, 2, 3].map(() => view.line(C3.muted));
    const body = view.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshBasicMaterial({ color: 0xdfe3ec })));
    const lb = view.label('#ffc857');
    const cam = (p) => {
      const y = rad(s.yaw), pt = rad(p.pitch), dir = v3(Math.sin(y) * Math.cos(pt), Math.sin(pt), -Math.cos(y) * Math.cos(pt));
      return makeCamera({ pos: p.pos, target: add(p.pos, dir), fov: rad(p.fov), aspect: 1.6, near: 0.5, far: p.far });
    };
    const calc = (p) => {
      const c = cam(p), pl = planes(c), r = p.test === TESTS[0] ? R : 0;
      const vis = GRID.map((ctr) => pl.every((q) => dot(q.n, ctr) + q.d >= -r));
      return { c, pl, vis };
    };

    return {
      reset(p) { s.yaw = p.yaw; },
      step(p, dt) { s.yaw += p.spin * dt; },
      draw(p) {
        const { c, vis } = calc(p), k = corners(c), pi = Math.round(p.probe);
        EDGES.forEach(([a, b], i) => edges[i].set(k[a], k[b]));
        rays.forEach((r, i) => r.set(c.pos, k[i]));
        body.position.copy(V(c.pos));
        balls.forEach((m, i) => { m.material.color.set(i === pi ? 0xffc857 : vis[i] ? 0x5fd38a : 0x3a4155); });
        lb.set(add(GRID[pi], v3(0, 0.6, 0)), `#${pi}`);
      },
      readout(p) {
        const { pl, vis } = calc(p), pi = Math.round(p.probe), ctr = GRID[pi], r = p.test === TESTS[0] ? R : 0;
        const n = vis.filter(Boolean).length;
        const rows = pl.map((q) => { const sd = dot(q.n, ctr) + q.d; return `${q.name.padEnd(6)} n = ${fv(q.n)}  d = ${f(q.d).padStart(6)}   n·c + d = ${f(sd).padStart(6)} ${sd < -r ? '<span class="bad">outside</span>' : ''}`; });
        return `drawn ${n} of ${GRID.length} objects — ${GRID.length - n} culled (${f(100 * (GRID.length - n) / GRID.length, 0)}% of draw calls saved)
object #${pi} at ${fv(ctr)}, ${p.test === TESTS[0] ? `radius ${R}` : 'point test'} → ${vis[pi] ? '<span class="good">visible</span>' : '<span class="bad">culled</span>'}
${rows.join('\n')}`;
      },
    };
  },
};
