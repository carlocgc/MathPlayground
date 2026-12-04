import { v3, add, sub, rad, deg, f, fv } from '../lib/vec.js';
import { makeCamera, project, corners, EDGES } from '../lib/camera.js';
import { THREE, C3, V } from '../lib/view3d.js';

const W = 256, H = 160; // virtual screen in pixels
const CUBES = [v3(-2, 0.6, -1), v3(1.8, 0.6, 1.2), v3(0.3, 0.6, -3.5)];
const CUBE_V = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => v3(x * 0.6, y * 0.6, z * 0.6))));
const CUBE_E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

export default {
  dim: '3d',
  hint: 'Bottom right: what the virtual camera sees, projected by hand.',
  description: `
<p>Every 3D game turns world positions into screen pixels with the same chain of transforms. The wireframe pyramid is a virtual camera's <b>view frustum</b>; the inset shows its picture, computed point by point with the formulas below.</p>
<h4>1. World → view</h4>
<pre>d = P - camPos
view = (d·right, d·up, -(d·forward))</pre>
<p>The look-at basis (see the cross product demo) re-expresses the point in camera terms. The camera looks down −z.</p>
<h4>2. View → clip (projection matrix)</h4>
<pre>f = 1 / tan(fov / 2)
clip.x = view.x * f / aspect
clip.y = view.y * f
clip.z = (view.z (far+near) + 2·far·near) / (near - far)
clip.w = -view.z</pre>
<h4>3. Perspective divide → NDC → screen</h4>
<pre>ndc = clip.xyz / clip.w        // -1..1 inside the frustum
screen.x = (ndc.x + 1) / 2 * width
screen.y = (1 - ndc.y) / 2 * height</pre>
<p>Dividing by <code>w</code> (the distance) is what makes far things small.</p>
<h4>Depth precision</h4>
<p>Depth is stored as <code>ndc.z</code>, which is <b>not linear</b>: half of the whole depth range is used up by distance <code>2·far·near / (far + near)</code>. Push <i>near</i> toward 0 and almost all precision sits right in front of the lens, leaving distant surfaces fighting over the same depth values — the z-fighting flicker you see on overlapping faces. Rule of thumb: raise near as far as you can.</p>`,
  params: [
    { key: 'pos', label: 'Camera pos', type: 'vec3', value: v3(7, 4, 6) },
    { key: 'target', label: 'Look at', type: 'vec3', value: v3(0, 0.8, 0) },
    { key: 'fov', label: 'FOV (°)', type: 'number', value: 50, min: 10, max: 120, step: 1 },
    { key: 'near', label: 'Near', type: 'number', value: 1, min: 0.05, max: 5, step: 0.05 },
    { key: 'far', label: 'Far', type: 'number', value: 16, min: 5, max: 40, step: 0.5 },
    { key: 'probe', label: 'Probe point P', type: 'vec3', value: v3(0.5, 1.5, 0.5) },
    { key: 'orbit', label: 'Orbit (°/s)', type: 'number', value: 25, min: -90, max: 90, step: 1 },
  ],
  create(view) {
    const s = {};
    view.camera.position.set(-9, 9, 14);
    for (const c of CUBES) { const m = view.add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), new THREE.MeshStandardMaterial({ color: 0x5fb3ff }))); m.position.copy(V(c)); }
    const probe = view.add(new THREE.Mesh(new THREE.SphereGeometry(0.12), new THREE.MeshBasicMaterial({ color: 0xffc857 })));
    const body = view.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshBasicMaterial({ color: 0xdfe3ec })));
    const edges = EDGES.map(() => view.line(C3.c)), rays = [0, 1, 2, 3].map(() => view.line(C3.muted)), sight = view.line(C3.b, true);
    const lb = view.label('#ffc857');
    // Inset: the virtual camera's picture. Lives in the label layer so the view removes it on dispose.
    const inset = Object.assign(document.createElement('canvas'), { width: W, height: H });
    inset.style.cssText = `position:absolute;width:${W}px;height:${H}px;right:10px;bottom:10px;border:1px solid #3a4155;border-radius:6px;background:#0b0d12`;
    view.labelLayer.append(inset);
    const ic = inset.getContext('2d');
    const cam = (p) => makeCamera({ pos: s.pos, target: p.target, fov: rad(p.fov), aspect: W / H, near: p.near, far: p.far });
    const px = (ndc) => [(ndc.x + 1) / 2 * W, (1 - ndc.y) / 2 * H];

    return {
      reset(p) { s.pos = { ...p.pos }; s.t = 0; },
      step(p, dt) {
        s.t += dt;
        const a = rad(p.orbit) * s.t, o = sub(p.pos, p.target);
        s.pos = add(p.target, v3(o.x * Math.cos(a) + o.z * Math.sin(a), o.y, -o.x * Math.sin(a) + o.z * Math.cos(a)));
      },
      draw(p) {
        const c = cam(p), k = corners(c);
        EDGES.forEach(([a, b], i) => edges[i].set(k[a], k[b]));
        rays.forEach((r, i) => r.set(c.pos, k[i]));
        body.position.copy(V(c.pos)); probe.position.copy(V(p.probe));
        sight.set(c.pos, p.probe); lb.set(p.probe, 'P');
        ic.fillStyle = '#0b0d12'; ic.fillRect(0, 0, W, H);
        ic.strokeStyle = '#5fb3ff'; ic.lineWidth = 1.5;
        for (const ctr of CUBES) for (const [a, b] of CUBE_E) {
          const A = project(c, add(ctr, CUBE_V[a])), B = project(c, add(ctr, CUBE_V[b]));
          if (!A.inFront || !B.inFront) continue; // shortcut: drop edges crossing the near plane instead of clipping them
          ic.beginPath(); ic.moveTo(...px(A.ndc)); ic.lineTo(...px(B.ndc)); ic.stroke();
        }
        const P = project(c, p.probe);
        if (P.inFront) { const [x, y] = px(P.ndc); ic.fillStyle = '#ffc857'; ic.beginPath(); ic.arc(x, y, 4, 0, 7); ic.fill(); }
        ic.fillStyle = '#8a93a8'; ic.font = '11px monospace'; ic.fillText('virtual camera view', 6, 14);
      },
      readout(p) {
        const c = cam(p), P = project(c, p.probe), fl = 1 / Math.tan(rad(p.fov) / 2), [sx, sy] = px(P.ndc);
        const inside = P.inFront && Math.abs(P.ndc.x) <= 1 && Math.abs(P.ndc.y) <= 1 && Math.abs(P.ndc.z) <= 1;
        const half = 2 * p.far * p.near / (p.far + p.near);
        return `view  = (d·right, d·up, -d·fwd) = <b>${fv(P.view)}</b>      f = 1/tan(${f(p.fov / 2, 1)}°) = ${f(fl, 3)}
clip  = (${f(P.clip.x)}, ${f(P.clip.y)}, ${f(P.clip.z)}, w = ${f(P.clip.w)})
NDC   = clip / w = <b>${fv(P.ndc, 3)}</b>   → screen (${f(sx, 0)}, ${f(sy, 0)}) px of ${W}×${H}   ${inside ? '<span class="good">inside frustum</span>' : '<span class="bad">outside frustum</span>'}
depth = (ndc.z + 1) / 2 = ${f((P.ndc.z + 1) / 2, 4)} at distance ${f(-P.view.z)}
half of all depth values are used by distance ${f(half)} (of ${f(p.far)})  → ${f(100 * half / p.far, 1)}% of the range${p.near < 0.2 ? '  <span class="warn">tiny near plane: poor depth precision</span>' : ''}`;
      },
    };
  },
};
