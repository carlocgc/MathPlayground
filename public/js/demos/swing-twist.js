import { v3, scale, dot, cross, len, norm, rad, deg, f, fv } from '../lib/vec.js';
import { q, qAxisAngle, qMul, qNorm, qRotate } from '../lib/quat.js';
import { THREE, C3 } from '../lib/view3d.js';

const FWD = v3(0, 0, 1), UP = v3(0, 1, 0); // the head looks down +z; the twist axis is its forward
const qConj = (a) => q(-a.x, -a.y, -a.z, a.w);
const qPos = (a) => (a.w < 0 ? q(-a.x, -a.y, -a.z, -a.w) : a); // q and -q are the same rotation: pick w ≥ 0
const angleOf = (a) => 2 * Math.acos(Math.min(1, Math.abs(a.w)));

// Shortest rotation taking unit vector a onto unit vector b.
function fromTo(a, b) {
  const d = dot(a, b);
  if (d < -0.99999) { const ax = norm(Math.abs(a.x) < 0.9 ? cross(a, v3(1, 0, 0)) : cross(a, v3(0, 1, 0))); return q(ax.x, ax.y, ax.z, 0); } // opposite: 180° about any perpendicular
  const c = cross(a, b);
  return qNorm(q(c.x, c.y, c.z, 1 + d));
}

// Split r into swing (moves the axis) · twist (spins about the axis).
function swingTwist(r, axis) {
  const p = scale(axis, dot(v3(r.x, r.y, r.z), axis)); // vector part projected onto the axis
  const twist = len(p) < 1e-9 && Math.abs(r.w) < 1e-9 ? q() : qNorm(q(p.x, p.y, p.z, r.w));
  return { swing: qMul(r, qConj(twist)), twist };
}

// Limit a rotation's angle, keeping its axis.
function clampAngle(r, max, axisHint) {
  r = qPos(r);
  const a = angleOf(r);
  if (a <= max) return { q: r, angle: a, clamped: false };
  const v = v3(r.x, r.y, r.z), ax = len(v) > 1e-9 ? norm(v) : axisHint;
  return { q: qAxisAngle(ax, max), angle: a, clamped: true };
}

function makeHead(view, color, wire) {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color, wireframe: wire, transparent: wire, opacity: wire ? 0.5 : 1, flatShading: true });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), mat));
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.9, 12), mat); nose.rotation.x = Math.PI / 2; nose.position.z = 1.1; g.add(nose);
  const ear = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.6, 0.15), mat); ear.position.y = 1; g.add(ear); // marks local up, so twist is visible
  return view.add(g);
}

export default {
  dim: '3d',
  description: `
<p>A character's head should turn to look at things, but not spin round like an owl. Joint limits need a rotation split into two parts you can limit separately: <b>swing</b> (where the forward axis points) and <b>twist</b> (roll around that axis).</p>
<h4>From-to rotation</h4>
<pre>c = cross(a, b),  d = dot(a, b)
q = normalize(c.x, c.y, c.z, 1 + d)</pre>
<p>The shortest rotation turning direction <code>a</code> onto <code>b</code>: aim a head, a turret or a foot at a target. Opposite directions (<code>d = -1</code>) need a fallback axis.</p>
<h4>Swing-twist decomposition</h4>
<pre>p     = dot(q.xyz, axis) · axis          // project onto the twist axis
twist = normalize(p.x, p.y, p.z, q.w)
swing = q · conjugate(twist)
q     = swing · twist</pre>
<p>Twist is the part of the rotation about the axis; swing is everything else and moves the axis itself.</p>
<h4>Limiting</h4>
<pre>angle = 2·acos(|w|)
if angle &gt; limit: rebuild from the same axis with angle = limit</pre>
<p>Clamp swing to a cone and twist to a range, then recombine. The ring shows the swing cone; the wire head is where the target wants it, the solid head is what the neck allows. Ragdoll and IK joints use the same split.</p>`,
  params: [
    { key: 'target', label: 'Look target', type: 'vec3', value: v3(4, 1.5, 3) },
    { key: 'roll', label: 'Roll / twist (°)', type: 'number', value: 50, min: -180, max: 180, step: 1 },
    { key: 'swingMax', label: 'Swing limit (°)', type: 'number', value: 60, min: 0, max: 180, step: 1 },
    { key: 'twistMax', label: 'Twist limit (°)', type: 'number', value: 30, min: 0, max: 180, step: 1 },
    { key: 'speed', label: 'Target orbit (°/s)', type: 'number', value: 45, min: -180, max: 180, step: 1 },
  ],
  create(view) {
    const s = {};
    view.camera.position.set(7, 5, 8);
    const want = makeHead(view, 0xff6b6b, true), got = makeHead(view, 0x5fb3ff, false);
    const ball = view.add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshBasicMaterial({ color: C3.b })));
    const aim = view.line(C3.b, true), fwdArrow = view.arrow(C3.a), ringGeo = new THREE.BufferGeometry();
    const ring = view.add(new THREE.LineLoop(ringGeo, new THREE.LineBasicMaterial({ color: C3.c })));
    const lbl = view.label('#c792ea');

    const solve = (p) => {
      const dir = norm(s.target), look = fromTo(FWD, dir), r = qMul(look, qAxisAngle(FWD, rad(p.roll))); // roll about local forward, then aim
      const { swing, twist } = swingTwist(r, FWD);
      const sw = clampAngle(swing, rad(p.swingMax), UP), tw = clampAngle(twist, rad(p.twistMax), FWD);
      const limited = qMul(sw.q, tw.q), back = qMul(swing, twist);
      const err = Math.min(len(v3(back.x - r.x, back.y - r.y, back.z - r.z)) + Math.abs(back.w - r.w), len(v3(back.x + r.x, back.y + r.y, back.z + r.z)) + Math.abs(back.w + r.w));
      const twistSign = Math.sign(dot(v3(twist.x, twist.y, twist.z), FWD) * twist.w) || 1;
      return { dir, look, r, swing, twist, sw, tw, limited, err, twistSign };
    };
    const setQ = (obj, r) => obj.quaternion.set(r.x, r.y, r.z, r.w);

    return {
      reset(p) { s.target = { ...p.target }; s.t = 0; },
      step(p, dt) { // orbit the target around the vertical axis through the head
        s.t += dt;
        const a = rad(p.speed) * s.t, c = Math.cos(a), sn = Math.sin(a);
        s.target = v3(p.target.x * c + p.target.z * sn, p.target.y, -p.target.x * sn + p.target.z * c);
      },
      draw(p) {
        if (!s.t) s.target = { ...p.target };
        const r = solve(p);
        setQ(want, r.r); setQ(got, r.limited);
        ball.position.set(s.target.x, s.target.y, s.target.z);
        aim.set(v3(), s.target);
        fwdArrow.set(v3(), scale(qRotate(r.limited, FWD), 2.6));
        const pts = [], L = 2.4, a = Math.min(rad(p.swingMax), Math.PI * 0.999); // ring of directions exactly swingMax from forward
        for (let i = 0; i < 64; i++) { const t = i / 64 * Math.PI * 2; pts.push(new THREE.Vector3(Math.sin(a) * Math.cos(t) * L, Math.sin(a) * Math.sin(t) * L, Math.cos(a) * L)); }
        ringGeo.setFromPoints(pts);
        lbl.set(v3(Math.sin(a) * L, 0, Math.cos(a) * L), `swing limit ${p.swingMax}°`);
      },
      readout(p) {
        const r = solve(p);
        return `target dir = ${fv(r.dir)}   fromTo(forward, dir) = ${fv(v3(r.look.x, r.look.y, r.look.z), 3)}, w ${f(r.look.w, 3)}
q = fromTo · roll(${p.roll}°) = (${f(r.r.x, 3)}, ${f(r.r.y, 3)}, ${f(r.r.z, 3)}, ${f(r.r.w, 3)})
twist = (${f(r.twist.x, 3)}, ${f(r.twist.y, 3)}, ${f(r.twist.z, 3)}, ${f(r.twist.w, 3)}) → ${f(r.twistSign * deg(r.tw.angle), 1)}°  ${r.tw.clamped ? `<span class="warn">clamped to ±${p.twistMax}°</span>` : '<span class="good">within limit</span>'}
swing → ${f(deg(r.sw.angle), 1)}°  ${r.sw.clamped ? `<span class="warn">clamped to ${p.swingMax}°</span>` : '<span class="good">within limit</span>'}
check: swing · twist = q, error ${r.err.toExponential(1)}`;
      },
    };
  },
};
