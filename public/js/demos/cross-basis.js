import { v3, add, sub, scale, dot, cross, norm, len, rad, f, fv } from '../lib/vec.js';
import { THREE, C3 } from '../lib/view3d.js';

export default {
  dim: '3d',
  hint: 'Try World up = (0,0,1) or move the ship straight above the target.',
  description: `
<p>To make something <b>look at</b> a target (a camera, a turret, a ship) you need three perpendicular axes: forward, right and up. Two cross products build them from one direction and a rough "world up".</p>
<h4>Formula</h4>
<pre>fwd   = normalize(target - pos)
right = normalize(cross(fwd, worldUp))
up    = cross(right, fwd)       // already unit length</pre>
<p><code>worldUp</code> is only a hint; the real <code>up</code> is recomputed so all three axes are exactly 90° apart. Those three vectors are the columns of the object's rotation matrix.</p>
<h4>Right-handed vs left-handed</h4>
<p>Swapping the cross order flips <code>right</code> to point left. Engines differ (Unity is left-handed, OpenGL/Three.js right-handed), which is a classic porting bug.</p>
<h4>Pitfall: gimbal-style flip</h4>
<p>When <code>fwd</code> is parallel to <code>worldUp</code> (looking straight up or down), <code>cross(fwd, worldUp)</code> is zero and the basis is undefined: cameras snap or spin. Fixes: pick a different worldUp in that case, or use quaternions.</p>`,
  params: [
    { key: 'target', label: 'Target', type: 'vec3', value: v3(0, 1, 0) },
    { key: 'pos', label: 'Ship pos', type: 'vec3', value: v3(5, 3, 3) },
    { key: 'worldUp', label: 'World up', type: 'vec3', value: v3(0, 1, 0) },
    { key: 'speed', label: 'Orbit (°/s)', type: 'number', value: 30, min: -180, max: 180, step: 1 },
    { key: 'bob', label: 'Vertical bob', type: 'number', value: 3, min: 0, max: 8, step: 0.1 },
  ],
  create(view) {
    const s = {};
    view.camera.position.set(9, 9, 13); // pull back so the whole orbit fits
    const target = view.add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 16), new THREE.MeshStandardMaterial({ color: 0xffc857 })));
    const ship = view.add(new THREE.Group());
    const hull = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.2, 4), new THREE.MeshStandardMaterial({ color: 0xa0aec8, flatShading: true }));
    hull.rotation.x = -Math.PI / 2; // cone tip along -z, Three's "forward"
    ship.add(hull);
    const aR = view.arrow(C3.x), aU = view.arrow(C3.y), aF = view.arrow(C3.z), aW = view.arrow(C3.muted);
    const sight = view.line(C3.muted, true);
    const lR = view.label('#ff6b6b'), lU = view.label('#5fd38a'), lF = view.label('#5fb3ff'), lW = view.label('#8a93a8');
    const basis = new THREE.Matrix4();

    const calc = (p) => {
      const fwd = norm(sub(p.target, s.pos));
      const rx = cross(fwd, p.worldUp), rl = len(rx);
      const right = norm(rx), up = cross(right, fwd);
      return { fwd, rx, rl, right, up, degenerate: rl < 0.05 };
    };

    return {
      reset(p) { s.pos = { ...p.pos }; s.t = 0; },
      step(p, dt) {
        s.t += dt;
        const off = sub(p.pos, p.target), a = rad(p.speed) * s.t;
        s.pos = add(p.target, v3(off.x * Math.cos(a) + off.z * Math.sin(a), off.y + Math.sin(s.t * 0.8) * p.bob, -off.x * Math.sin(a) + off.z * Math.cos(a)));
      },
      draw(p) {
        const r = calc(p);
        target.position.set(p.target.x, p.target.y, p.target.z);
        ship.position.set(s.pos.x, s.pos.y, s.pos.z);
        if (!r.degenerate) { // columns: right, up, back (-fwd) → rotation matrix
          basis.makeBasis(new THREE.Vector3(r.right.x, r.right.y, r.right.z), new THREE.Vector3(r.up.x, r.up.y, r.up.z), new THREE.Vector3(-r.fwd.x, -r.fwd.y, -r.fwd.z));
          ship.quaternion.setFromRotationMatrix(basis);
        }
        hull.material.color.set(r.degenerate ? 0xff6b6b : 0xa0aec8);
        aR.set(s.pos, scale(r.right, 1.5)); aU.set(s.pos, scale(r.up, 1.5)); aF.set(s.pos, scale(r.fwd, 1.5));
        aW.set(s.pos, scale(norm(p.worldUp), 1));
        sight.set(s.pos, p.target);
        lR.set(add(s.pos, scale(r.right, 1.7)), 'right'); lU.set(add(s.pos, scale(r.up, 1.7)), 'up');
        lF.set(add(s.pos, scale(r.fwd, 1.7)), 'fwd'); lW.set(add(s.pos, scale(norm(p.worldUp), 1.1)), 'worldUp');
      },
      readout(p) {
        const r = calc(p);
        return `fwd   = norm(target - pos) = ${fv(r.fwd, 3)}
right = norm(cross(fwd, worldUp)) = norm(${fv(r.rx, 3)}) = <b>${fv(r.right, 3)}</b>   |cross| = ${f(r.rl, 3)}
up    = cross(right, fwd) = <b>${fv(r.up, 3)}</b>
checks: right·up = ${f(dot(r.right, r.up), 3)}  right·fwd = ${f(dot(r.right, r.fwd), 3)}  up·fwd = ${f(dot(r.up, r.fwd), 3)}  (all 0 = orthogonal)
${r.degenerate ? '<span class="bad">fwd is (nearly) parallel to worldUp: cross ≈ 0, basis undefined → ship freezes / flips</span>' : '<span class="good">basis OK</span>'}`;
      },
    };
  },
};
