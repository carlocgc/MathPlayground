import { v3, dot, norm, scale, rad, f, fv } from '../lib/vec.js';
import { THREE, C3 } from '../lib/view3d.js';

export default {
  dim: '3d',
  hint: 'Hover a face to inspect N·L. Drag to orbit.',
  description: `
<p>The simplest real-time lighting — <b>Lambert diffuse</b> — is one dot product per surface point.</p>
<h4>Formula</h4>
<pre>N = surface normal (unit)
L = direction <i>towards</i> the light (unit)
diffuse = max(0, dot(N, L))
colour  = base * (ambient + (1 - ambient) * diffuse)</pre>
<p>Facing the light: N·L = 1, full brightness. Edge-on: 0. Facing away: negative, clamped to 0 (in shadow).</p>
<h4>Half-Lambert</h4>
<p><code>diffuse = dot(N, L) * 0.5 + 0.5</code> remaps −1..1 to 0..1 so the dark side keeps some shape. Popularised by Valve for characters.</p>
<p>Each face here is shaded flat with its own normal; the colours are computed in JavaScript with <code>vec.js</code>, not by a Three.js light, so what you see is exactly the formula.</p>
<h4>Pitfalls</h4>
<p>L must point <i>to</i> the light, not from it (sign flip = inside-out lighting). Both vectors must be unit length, or brightness scales with their length.</p>`,
  params: [
    { key: 'light', label: 'Light dir L', type: 'vec3', value: v3(1, 1, 0.5) },
    { key: 'ambient', label: 'Ambient', type: 'number', value: 0.08, min: 0, max: 1, step: 0.01 },
    { key: 'half', label: 'Half-Lambert', type: 'bool', value: false },
    { key: 'detail', label: 'Sphere detail', type: 'number', value: 1, min: 0, max: 4, step: 1 },
    { key: 'speed', label: 'Orbit (°/s)', type: 'number', value: 45, min: -360, max: 360, step: 1 },
  ],
  create(view) {
    const s = {};
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const mesh = view.add(new THREE.Mesh(new THREE.BufferGeometry(), mat));
    mesh.position.y = 1.5;
    const sun = view.add(new THREE.Mesh(new THREE.SphereGeometry(0.2), new THREE.MeshBasicMaterial({ color: 0xffe08a })));
    const lArrow = view.arrow(C3.b), nArrow = view.arrow(C3.c), lAtFace = view.arrow(C3.b);
    const lbL = view.label('#ffc857'), lbN = view.label('#c792ea');
    const centre = v3(0, 1.5, 0);
    let faces = [], detail = -1;

    const build = (d) => {
      mesh.geometry.dispose();
      const g = new THREE.IcosahedronGeometry(1.5, d).toNonIndexed(); // non-indexed = each face owns its 3 verts
      const pos = g.attributes.position;
      faces = [];
      for (let i = 0; i < pos.count; i += 3) {
        const a = v3(pos.getX(i), pos.getY(i), pos.getZ(i)), b = v3(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1)), c = v3(pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
        const ctr = scale(v3(a.x + b.x + c.x, a.y + b.y + c.y, a.z + b.z + c.z), 1 / 3);
        faces.push({ n: norm(ctr), ctr }); // on a sphere the face normal points out through its centre
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.count * 3), 3));
      mesh.geometry = g;
      detail = d;
    };

    // Hover picking
    const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let hoverOn = false;
    const el = view.renderer.domElement;
    el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); hoverOn = true; });
    el.addEventListener('pointerleave', () => { hoverOn = false; });

    const shade = (p, n, L) => {
      const nl = dot(n, L);
      const diffuse = p.half ? nl * 0.5 + 0.5 : Math.max(0, nl);
      return { nl, diffuse, b: p.ambient + (1 - p.ambient) * diffuse };
    };

    return {
      reset(p) { s.L = norm(p.light); s.hover = null; },
      step(p, dt) { // rotate L around the y axis
        const a = rad(p.speed) * dt, c = Math.cos(a), sn = Math.sin(a);
        s.L = norm(v3(s.L.x * c + s.L.z * sn, s.L.y, -s.L.x * sn + s.L.z * c));
      },
      draw(p) {
        if (p.detail !== detail) build(Math.round(p.detail));
        const col = mesh.geometry.attributes.color;
        faces.forEach((fc, i) => {
          const { b } = shade(p, fc.n, s.L);
          for (let k = 0; k < 3; k++) col.setXYZ(i * 3 + k, 1.0 * b, 0.62 * b, 0.32 * b);
        });
        col.needsUpdate = true;

        const sunPos = v3(s.L.x * 4, 1.5 + s.L.y * 4, s.L.z * 4);
        sun.position.set(sunPos.x, sunPos.y, sunPos.z);
        lArrow.set(centre, scale(s.L, 3)); lbL.set(sunPos, 'light');

        s.hover = null;
        if (hoverOn) { ray.setFromCamera(mouse, view.camera); const hit = ray.intersectObject(mesh)[0]; if (hit) s.hover = Math.floor(hit.faceIndex); }
        const fc = faces[s.hover];
        if (fc) {
          const at = v3(fc.ctr.x, fc.ctr.y + 1.5, fc.ctr.z);
          nArrow.set(at, fc.n); lAtFace.set(at, s.L);
          lbN.set(v3(at.x + fc.n.x, at.y + fc.n.y, at.z + fc.n.z), `N·L = ${f(dot(fc.n, s.L))}`);
        } else { nArrow.set(centre, v3()); lAtFace.set(centre, v3()); lbN.set(centre, ''); }
      },
      readout(p) {
        const fc = faces[s.hover];
        const head = `L = norm(${fv(p.light)}) → now ${fv(s.L, 3)}   ambient = ${f(p.ambient)}   ${p.half ? 'half-Lambert' : 'Lambert'}`;
        if (!fc) return `${head}\nHover a face to see its numbers.`;
        const r = shade(p, fc.n, s.L);
        return `${head}
N = ${fv(fc.n, 3)}
N·L = ${f(fc.n.x, 3)}*${f(s.L.x, 3)} + ${f(fc.n.y, 3)}*${f(s.L.y, 3)} + ${f(fc.n.z, 3)}*${f(s.L.z, 3)} = <b>${f(r.nl, 3)}</b>  ${r.nl < 0 ? '<span class="bad">(facing away)</span>' : ''}
diffuse = ${p.half ? `N·L*0.5+0.5` : 'max(0, N·L)'} = ${f(r.diffuse, 3)}
brightness = ${f(p.ambient)} + ${f(1 - p.ambient)}*${f(r.diffuse, 3)} = <b>${f(r.b, 3)}</b>`;
      },
    };
  },
};
