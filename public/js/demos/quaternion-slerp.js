import { v3, add, sub, len, lerp, scale, rad, f, fv } from '../lib/vec.js';
import { qFromEuler, qSlerp, qRotate, qDot } from '../lib/quat.js';
import { THREE, C3 } from '../lib/view3d.js';

const NOSE = v3(0, 0, -1.6); // ship nose in local space (Three's forward is -z)
const LEFT = v3(-3, 1.5, 0), RIGHT = v3(3, 1.5, 0);
const fq = (q) => `(${f(q.x, 3)}, ${f(q.y, 3)}, ${f(q.z, 3)}, ${f(q.w, 3)})`;

function makeShip(view, color) {
  const g = view.add(new THREE.Group());
  const m = new THREE.MeshStandardMaterial({ color, flatShading: true });
  const hull = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.6, 6), m); hull.rotation.x = -Math.PI / 2;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2, 0.06, 0.5), m); wing.position.z = 0.3;
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.4), new THREE.MeshStandardMaterial({ color: 0xffc857 })); fin.position.set(0, 0.3, 0.5);
  g.add(hull, wing, fin);
  return g;
}

function pathLine(view, color) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(65 * 3), 3));
  view.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color })));
  return (pts) => { pts.forEach((p, i) => g.attributes.position.setXYZ(i, p.x, p.y, p.z)); g.attributes.position.needsUpdate = true; g.computeBoundingSphere(); };
}

export default {
  dim: '3d',
  hint: 'Try "To" pitch = 90 for gimbal lock. Left: Euler lerp, right: slerp.',
  description: `
<p>Interpolating rotations is harder than positions. Lerping three Euler angles (yaw, pitch, roll) takes a curved, uneven path and can wobble; <b>quaternion slerp</b> turns along the shortest arc at constant speed.</p>
<h4>Quaternion</h4>
<pre>q = (axis * sin(θ/2), cos(θ/2))   // x, y, z, w
rotate v:  v' = q v q⁻¹
combine:   q = q2 * q1  (q1 first)</pre>
<p>Four numbers, unit length, no singularities. <code>q</code> and <code>-q</code> are the same rotation.</p>
<h4>Slerp</h4>
<pre>d = dot(q0, q1);  if d &lt; 0: q1 = -q1, d = -d   // short way
θ = acos(d)
slerp = q0 * sin((1-t)θ)/sinθ + q1 * sin(tθ)/sinθ</pre>
<p>When <code>d</code> is near 1 the angle is tiny; fall back to a normalised lerp (nlerp) to avoid dividing by ~0.</p>
<h4>Gimbal lock</h4>
<p>With pitch at ±90°, yaw and roll spin around the same axis: one degree of freedom is lost and Euler paths swing wildly. Set <i>To</i> pitch to 90 and watch the left ship. Quaternions don't have this problem, which is why engines store rotations as quaternions and show Euler angles only in the editor.</p>
<p>Both ships' noses leave a trail: the slerp path (right, blue) is the great-circle arc.</p>`,
  params: [
    { key: 'from', label: 'From (yaw,pitch,roll °)', type: 'vec3', value: v3(-60, 20, 0), step: 5 },
    { key: 'to', label: 'To (yaw,pitch,roll °)', type: 'vec3', value: v3(150, -40, 160), step: 5 },
    { key: 't', label: 't (scrub)', type: 'number', value: 0.4, min: 0, max: 1, step: 0.01 },
    { key: 'duration', label: 'Duration (s)', type: 'number', value: 2.5, min: 0.5, max: 8, step: 0.1 },
  ],
  create(view) {
    const s = {};
    const euler = makeShip(view, 0xff6b6b), slerp = makeShip(view, 0x5fb3ff);
    euler.position.set(LEFT.x, LEFT.y, LEFT.z); slerp.position.set(RIGHT.x, RIGHT.y, RIGHT.z);
    const pE = pathLine(view, C3.x), pS = pathLine(view, C3.z);
    const lE = view.label('#ff6b6b'), lS = view.label('#5fb3ff');

    const qE = (p, t) => { const e = lerp(p.from, p.to, t); return qFromEuler(rad(e.x), rad(e.y), rad(e.z)); }; // lerp the three angles
    const qS = (p, t) => qSlerp(qFromEuler(rad(p.from.x), rad(p.from.y), rad(p.from.z)), qFromEuler(rad(p.to.x), rad(p.to.y), rad(p.to.z)), t);
    const path = (fn, p, c) => Array.from({ length: 65 }, (_, i) => add(c, qRotate(fn(p, i / 64), NOSE)));
    const arc = (pts) => pts.reduce((a, q, i) => (i ? a + len(sub(q, pts[i - 1])) : 0), 0);

    return {
      reset(p) { s.t = p.t; },
      step(p, dt) { if (s.t >= 1) s.t = 0; s.t = Math.min(1, s.t + dt / p.duration); return s.t < 1; },
      draw(p) {
        const a = qE(p, s.t), b = qS(p, s.t);
        euler.quaternion.set(a.x, a.y, a.z, a.w); slerp.quaternion.set(b.x, b.y, b.z, b.w);
        s.pathE = path(qE, p, LEFT); s.pathS = path(qS, p, RIGHT);
        pE(s.pathE); pS(s.pathS);
        lE.set(add(LEFT, v3(0, 2, 0)), 'Euler lerp'); lS.set(add(RIGHT, v3(0, 2, 0)), 'quaternion slerp');
      },
      readout(p) {
        const q0 = qFromEuler(rad(p.from.x), rad(p.from.y), rad(p.from.z)), q1 = qFromEuler(rad(p.to.x), rad(p.to.y), rad(p.to.z));
        const d = qDot(q0, q1), th = Math.acos(Math.min(1, Math.abs(d)));
        const st = Math.sin(th) || 1, wa = Math.sin((1 - s.t) * th) / st, wb = Math.sin(s.t * th) / st;
        const e = lerp(p.from, p.to, s.t);
        return `q0 = ${fq(q0)}    q1 = ${fq(q1)}
dot(q0, q1) = ${f(d, 3)}${d < 0 ? ' → negative, use -q1 (short way)' : ''}    θ = acos(|d|) = ${f(th * 180 / Math.PI, 1)}°  (rotation between them: ${f(2 * th * 180 / Math.PI, 1)}°)
t = ${f(s.t, 3)}   slerp weights: q0 * ${f(wa, 3)} + q1 * ${f(wb, 3)} = <b>${fq(qS(p, s.t))}</b>
Euler lerp angles at t: ${fv(e, 1)}
nose path length  Euler: <span class="bad">${f(arc(s.pathE || [v3()]))}</span>   slerp: <span class="good">${f(arc(s.pathS || [v3()]))}</span>${Math.abs(Math.abs(p.to.y) - 90) < 1 || Math.abs(Math.abs(p.from.y) - 90) < 1 ? '\n<span class="warn">pitch ±90°: gimbal lock, yaw and roll are the same axis</span>' : ''}`;
      },
    };
  },
};
