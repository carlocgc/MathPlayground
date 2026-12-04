import { v3, add, sub, scale, dot, cross, norm, len, rad, f, fv } from '../lib/vec.js';
import { THREE, C3 } from '../lib/view3d.js';

const rotY = (p, a) => v3(p.x * Math.cos(a) + p.z * Math.sin(a), p.y, -p.x * Math.sin(a) + p.z * Math.cos(a));

export default {
  dim: '3d',
  hint: 'Orbit the camera behind the triangle to see it culled.',
  description: `
<p>The 3D cross product of two vectors gives a third vector <b>perpendicular to both</b>. Take two edges of a triangle and you get its <b>surface normal</b>.</p>
<h4>Formula</h4>
<pre>cross(a, b) = (a.y*b.z - a.z*b.y,
               a.z*b.x - a.x*b.z,
               a.x*b.y - a.y*b.x)
|cross(a, b)| = |a||b|sin(θ)

e1 = B - A,  e2 = C - A
N  = normalize(cross(e1, e2))
area = |cross(e1, e2)| / 2</pre>
<h4>Winding order</h4>
<p>Order matters: <code>cross(b, a) = -cross(a, b)</code>. Vertices listed counter-clockwise (as seen from the front) give a normal pointing at the viewer — the right-hand rule. Toggle <i>Flip winding</i> to swap B and C.</p>
<h4>Back-face culling</h4>
<pre>toCam = cameraPos - A
visible = dot(N, toCam) > 0</pre>
<p>GPUs skip triangles facing away, roughly halving the work for closed meshes. Here the triangle turns red and dashed when it would be culled.</p>
<h4>Pitfalls</h4>
<p>Degenerate triangles (all three points on a line) give a zero cross product — normalising it gives NaN unless you guard it.</p>`,
  params: [
    { key: 'A', label: 'Vertex A', type: 'vec3', value: v3(-2, 0.5, 0) },
    { key: 'B', label: 'Vertex B', type: 'vec3', value: v3(2, 0.5, 0) },
    { key: 'C', label: 'Vertex C', type: 'vec3', value: v3(0, 3, 0) },
    { key: 'flip', label: 'Flip winding', type: 'bool', value: false },
    { key: 'spin', label: 'Spin (°/s)', type: 'number', value: 45, min: -360, max: 360, step: 1 },
  ],
  create(view) {
    const s = {};
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true });
    view.add(new THREE.Mesh(geo, mat));
    const edges = [view.line(C3.white), view.line(C3.white), view.line(C3.white)];
    const e1 = view.arrow(C3.x), e2 = view.arrow(C3.y), nA = view.arrow(C3.c), camLine = view.line(C3.muted, true);
    const lb = ['A', 'B', 'C'].map(() => view.label()), lbN = view.label('#c792ea');

    const calc = (p) => {
      let [A, B, C] = [p.A, p.B, p.C].map((v) => rotY(v, s.ang));
      if (p.flip) [B, C] = [C, B];
      const E1 = sub(B, A), E2 = sub(C, A), X = cross(E1, E2), N = norm(X);
      const cam = v3(view.camera.position.x, view.camera.position.y, view.camera.position.z);
      const toCam = sub(cam, A), facing = dot(N, toCam);
      return { A, B, C, E1, E2, X, N, toCam, facing, area: len(X) / 2, ctr: scale(add(add(A, B), C), 1 / 3) };
    };

    return {
      reset() { s.ang = 0; },
      step(p, dt) { s.ang += rad(p.spin) * dt; },
      draw(p) {
        const r = calc(p);
        const pos = geo.attributes.position;
        [r.A, r.B, r.C].forEach((v, i) => pos.setXYZ(i, v.x, v.y, v.z));
        pos.needsUpdate = true; geo.computeBoundingSphere();
        const front = r.facing > 0;
        mat.color.set(front ? 0x5fd38a : 0xff6b6b); mat.opacity = front ? 0.55 : 0.15;
        edges[0].set(r.A, r.B); edges[1].set(r.B, r.C); edges[2].set(r.C, r.A);
        e1.set(r.A, r.E1); e2.set(r.A, r.E2);
        nA.set(r.ctr, scale(r.N, 1.5));
        camLine.set(r.ctr, add(r.ctr, scale(norm(r.toCam), 2)));
        [r.A, r.B, r.C].forEach((v, i) => lb[i].set(v, p.flip ? ['A', 'C', 'B'][i] : ['A', 'B', 'C'][i]));
        lbN.set(add(r.ctr, scale(r.N, 1.6)), 'N');
      },
      readout(p) {
        const r = calc(p);
        return `e1 = B - A = ${fv(r.E1)}     e2 = C - A = ${fv(r.E2)}
cross(e1, e2) = (${f(r.E1.y)}*${f(r.E2.z)} - ${f(r.E1.z)}*${f(r.E2.y)},  ${f(r.E1.z)}*${f(r.E2.x)} - ${f(r.E1.x)}*${f(r.E2.z)},  ${f(r.E1.x)}*${f(r.E2.y)} - ${f(r.E1.y)}*${f(r.E2.x)})
              = ${fv(r.X)}     area = |cross|/2 = ${f(r.area)}
N = normalize = <b>${fv(r.N, 3)}</b>   ${r.area < 1e-6 ? '<span class="bad">degenerate triangle!</span>' : ''}
N·toCam = ${f(r.facing)}  → ${r.facing > 0 ? '<span class="good">front face, drawn</span>' : '<span class="bad">back face, culled</span>'}`;
      },
    };
  },
};
