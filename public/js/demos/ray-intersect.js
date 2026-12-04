import { v3, add, sub, scale, dot, cross, norm, rad, f, fv } from '../lib/vec.js';
import { THREE, C3, V } from '../lib/view3d.js';

const TRI = [v3(-1, 0.2, -5), v3(3, 0.2, -5), v3(1, 4, -5)];

// Each returns { t, n } for the nearest hit in front of the origin, or null. d must be unit length.
function raySphere(o, d, c, r) {
  const oc = sub(o, c), b = dot(oc, d), cc = dot(oc, oc) - r * r, disc = b * b - cc;
  const out = { b, cc, disc };
  if (disc < 0) return { ...out, hit: null };
  let t = -b - Math.sqrt(disc);
  if (t < 0) t = -b + Math.sqrt(disc); // origin inside the sphere
  return { ...out, hit: t < 0 ? null : { t, n: norm(sub(add(o, scale(d, t)), c)) } };
}
function rayPlane(o, d, n, h) {
  const denom = dot(n, d), out = { denom };
  if (Math.abs(denom) < 1e-6) return { ...out, hit: null }; // parallel
  const t = (h - dot(n, o)) / denom;
  return { ...out, t, hit: t > 0 ? { t, n: denom < 0 ? n : scale(n, -1) } : null };
}
function rayTriangle(o, d, [a, b, c]) { // Möller–Trumbore
  const e1 = sub(b, a), e2 = sub(c, a), pv = cross(d, e2), det = dot(e1, pv);
  if (Math.abs(det) < 1e-8) return { det, hit: null };
  const inv = 1 / det, tv = sub(o, a), u = dot(tv, pv) * inv, qv = cross(tv, e1), v = dot(d, qv) * inv, t = dot(e2, qv) * inv;
  const ok = u >= 0 && v >= 0 && u + v <= 1 && t > 0;
  return { det, u, v, t, hit: ok ? { t, n: norm(cross(e1, e2)) } : null };
}

export default {
  dim: '3d',
  hint: 'Run sweeps the laser. Edit origin/direction to aim.',
  description: `
<p>A <b>ray</b> is a start point and a direction: <code>P(t) = o + t·d</code>. Hitscan weapons, mouse picking, line of sight, ground checks and every ray tracer ask the same question: for what <code>t</code> does the ray touch this shape?</p>
<h4>Ray vs sphere</h4>
<pre>|o + t·d - c|² = r²   →   t² + 2bt + cc = 0
b = (o - c)·d,  cc = |o - c|² - r²
disc = b² - cc     // &lt; 0: miss
t = -b - sqrt(disc)  // nearer root</pre>
<h4>Ray vs plane</h4>
<pre>plane: n·P = h
t = (h - n·o) / (n·d)   // n·d = 0: parallel, no hit</pre>
<h4>Ray vs triangle (Möller–Trumbore)</h4>
<p>Solves <code>o + t·d = A + u·e1 + v·e2</code> with two cross products. Hit when <code>u ≥ 0, v ≥ 0, u + v ≤ 1</code>. <code>u, v</code> are barycentric coordinates — the same numbers used to interpolate UVs and colours at the hit.</p>
<h4>Nearest hit</h4>
<p>Test every object, keep the smallest positive <code>t</code>. Real games first test cheap bounding spheres/boxes and only then the exact mesh.</p>`,
  params: [
    { key: 'o', label: 'Ray origin o', type: 'vec3', value: v3(-6, 2, 3) },
    { key: 'd', label: 'Ray dir d', type: 'vec3', value: v3(1, -0.1, -0.6) },
    { key: 'c', label: 'Sphere centre', type: 'vec3', value: v3(1, 1.5, -1) },
    { key: 'r', label: 'Sphere radius', type: 'number', value: 1.5, min: 0.2, max: 4, step: 0.1 },
    { key: 'n', label: 'Plane normal', type: 'vec3', value: v3(0, 1, 0) },
    { key: 'h', label: 'Plane height h', type: 'number', value: 0, min: -3, max: 3, step: 0.1 },
    { key: 'sweep', label: 'Sweep (°)', type: 'number', value: 50, min: 0, max: 180, step: 1 },
  ],
  create(view) {
    const s = {};
    const sphere = view.add(new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshStandardMaterial({ color: 0x5fb3ff, transparent: true, opacity: 0.55 })));
    const plane = view.add(new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ color: 0x5fd38a, transparent: true, opacity: 0.08, side: THREE.DoubleSide })));
    const tg = new THREE.BufferGeometry().setFromPoints(TRI.map(V));
    const tri = view.add(new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xc792ea, transparent: true, opacity: 0.45, side: THREE.DoubleSide })));
    const ray = view.line(C3.b), hitDot = view.add(new THREE.Mesh(new THREE.SphereGeometry(0.12), new THREE.MeshBasicMaterial({ color: 0xff6b6b })));
    const gun = view.add(new THREE.Mesh(new THREE.SphereGeometry(0.18), new THREE.MeshBasicMaterial({ color: 0xffc857 })));
    const nArrow = view.arrow(C3.y), lb = view.label('#ff6b6b');

    const calc = (p) => {
      const d = norm(s.dir), n = norm(p.n);
      const S = raySphere(p.o, d, p.c, p.r), P = rayPlane(p.o, d, n, p.h), T = rayTriangle(p.o, d, TRI);
      const hits = [['sphere', S.hit], ['plane', P.hit], ['triangle', T.hit]].filter((h) => h[1]).sort((a, b) => a[1].t - b[1].t);
      return { d, n, S, P, T, near: hits[0] };
    };

    return {
      reset(p) { s.dir = { ...p.d }; s.t = 0; },
      step(p, dt) { // yaw the direction back and forth around its start
        s.t += dt;
        const a = Math.sin(s.t * 0.8) * rad(p.sweep) / 2, c = Math.cos(a), sn = Math.sin(a), d = p.d;
        s.dir = v3(d.x * c + d.z * sn, d.y, -d.x * sn + d.z * c);
      },
      draw(p) {
        const r = calc(p);
        sphere.position.copy(V(p.c)); sphere.scale.setScalar(p.r);
        plane.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), V(r.n)); plane.position.copy(V(scale(r.n, p.h)));
        gun.position.copy(V(p.o));
        const end = r.near ? add(p.o, scale(r.d, r.near[1].t)) : add(p.o, scale(r.d, 30));
        ray.set(p.o, end);
        hitDot.visible = !!r.near; hitDot.position.copy(V(end));
        if (r.near) { nArrow.set(end, r.near[1].n); lb.set(end, `${r.near[0]}  t=${f(r.near[1].t)}`); } else { nArrow.set(end, v3()); lb.set(end, 'miss'); }
      },
      readout(p) {
        const r = calc(p), { S, P, T } = r;
        const hs = (h) => (h ? `<span class="good">hit t = ${f(h.t)}</span>` : '<span class="bad">miss</span>');
        return `d = normalize = ${fv(r.d, 3)}
sphere:   b = (o-c)·d = ${f(S.b)}   cc = |o-c|² - r² = ${f(S.cc)}   disc = b² - cc = ${f(S.disc)}   → ${hs(S.hit)}
plane:    n·d = ${f(P.denom, 3)}   t = (h - n·o) / n·d = ${P.t === undefined ? '∞ (parallel)' : f(P.t)}   → ${hs(P.hit)}
triangle: det = ${f(T.det, 3)}   u = ${f(T.u ?? 0)}  v = ${f(T.v ?? 0)}  u+v = ${f((T.u ?? 0) + (T.v ?? 0))}   → ${hs(T.hit)}
nearest:  <b>${r.near ? `${r.near[0]} at ${fv(add(p.o, scale(r.d, r.near[1].t)))}` : 'nothing'}</b>`;
      },
    };
  },
};
