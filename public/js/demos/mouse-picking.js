import { v3, add, sub, scale, dot, norm, len, rad, deg, f, fv } from '../lib/vec.js';
import { makeCamera } from '../lib/camera.js';
import { THREE, C3, V } from '../lib/view3d.js';

const SPHERES = [v3(-3, 1, -2), v3(2.5, 1, -3.5), v3(1, 1, 2.5)];

export default {
  dim: '3d',
  hint: 'Hover to pick, click to send the unit there (Run walks it). Then orbit: the clicked ray stays drawn from where the camera was.',
  description: `
<p>Clicking on a 3D world means running the camera's projection backwards: a pixel isn't a point, it's a <b>ray</b> of every point that lands on that pixel.</p>
<h4>Pixel → NDC</h4>
<pre>ndc.x = (px / width) · 2 - 1
ndc.y = 1 - (py / height) · 2      // screen y points down</pre>
<h4>NDC → world ray</h4>
<pre>h   = tan(fov / 2)                 // half-height of the view at distance 1
dir = normalize(forward
              + right · ndc.x · h · aspect
              + up    · ndc.y · h)
origin = camera position</pre>
<p>This is the camera demo's projection read in reverse: at distance 1 in front of the camera, the screen spans ±h·aspect across and ±h up. An engine does the same with the inverse view-projection matrix (unproject (ndc.x, ndc.y, -1) and (…, 1) and subtract).</p>
<h4>Ray → hit</h4>
<pre>ground (y = 0):  t = -origin.y / dir.y
sphere:          solve |o + t·d - c|² = r²   (see Ray intersections)</pre>
<p>Keep the smallest positive t. With an orthographic camera every ray is parallel and only the origin moves.</p>`,
  params: [
    { key: 'r', label: 'Sphere radius', type: 'number', value: 1, min: 0.3, max: 2, step: 0.1 },
    { key: 'speed', label: 'Unit speed', type: 'number', value: 4, min: 0.5, max: 10, step: 0.5 },
  ],
  create(view) {
    const s = { mouse: null };
    view.camera.position.set(7, 9, 11);
    const balls = SPHERES.map((c) => { const m = view.add(new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshStandardMaterial({ color: C3.a }))); m.position.copy(V(c)); return m; });
    const ring = view.add(new THREE.Mesh(new THREE.RingGeometry(0.25, 0.4, 32), new THREE.MeshBasicMaterial({ color: C3.b, side: THREE.DoubleSide })));
    ring.rotation.x = -Math.PI / 2;
    const flag = view.add(new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.6, 16), new THREE.MeshBasicMaterial({ color: C3.y })));
    const unit = view.add(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1, 20), new THREE.MeshStandardMaterial({ color: C3.c })));
    const camDot = view.add(new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), new THREE.MeshBasicMaterial({ color: C3.white })));
    const ray = view.line(C3.b), lbl = view.label('#ffc857');

    // Pixel → world ray, written out with the camera's own basis.
    function pick(p) {
      const el = view.renderer.domElement, { w, h } = view.size, c = view.camera;
      const cam = makeCamera({ pos: v3(c.position.x, c.position.y, c.position.z), target: v3(view.controls.target.x, view.controls.target.y, view.controls.target.z), fov: rad(c.fov), aspect: w / h, near: c.near, far: c.far });
      const ndc = { x: (s.mouse.x / w) * 2 - 1, y: 1 - (s.mouse.y / h) * 2 }, th = Math.tan(cam.fov / 2);
      const d = norm(add(cam.fwd, add(scale(cam.right, ndc.x * th * cam.aspect), scale(cam.up, ndc.y * th))));
      const o = cam.pos, hits = [];
      if (d.y < -1e-6) hits.push({ what: 'ground', t: -o.y / d.y });
      SPHERES.forEach((ctr, i) => { // |o + t·d - c|² = r², with |d| = 1
        const m = sub(o, ctr), b = dot(m, d), cc = dot(m, m) - p.r * p.r, disc = b * b - cc;
        if (disc >= 0) { const t = -b - Math.sqrt(disc); if (t > 0) hits.push({ what: `sphere ${i + 1}`, i, t }); }
      });
      hits.sort((a, b) => a.t - b.t);
      const hit = hits[0] && { ...hits[0], pos: add(o, scale(d, hits[0].t)) };
      return { px: s.mouse, ndc, d, o, hits, hit };
    }

    const el = view.renderer.domElement;
    const at = (e) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    el.addEventListener('pointermove', (e) => { s.mouse = at(e); });
    el.addEventListener('pointerleave', () => { s.mouse = null; });
    el.addEventListener('pointerdown', (e) => { s.down = at(e); });
    el.addEventListener('pointerup', (e) => { // a click, not the end of an orbit drag
      const u = at(e);
      if (!s.down || Math.hypot(u.x - s.down.x, u.y - s.down.y) > 4 || !s.pick?.hit) return;
      const hp = s.pick.hit.pos;
      s.goal = s.pick.hit.what === 'ground' ? hp : v3(hp.x, 0, hp.z);
      s.frozen = { o: s.pick.o, hit: hp };
    });

    return {
      reset() { s.unit = v3(-1, 0, 5); s.goal = null; s.frozen = null; },
      step(p, dt) {
        if (!s.goal) return;
        const to = sub(s.goal, s.unit), dist = len(to), stepLen = p.speed * dt;
        s.unit = dist <= stepLen ? s.goal : add(s.unit, scale(to, stepLen / dist));
      },
      draw(p) {
        balls.forEach((b) => { b.scale.setScalar(p.r); b.material.color.setHex(C3.a); });
        s.pick = s.mouse ? pick(p) : null;
        const hit = s.pick?.hit;
        ring.visible = hit?.what === 'ground';
        if (ring.visible) ring.position.set(hit.pos.x, 0.02, hit.pos.z);
        if (hit && hit.i !== undefined) balls[hit.i].material.color.setHex(C3.b);
        lbl.set(hit ? hit.pos : v3(), hit ? `${hit.what}  t = ${f(hit.t)}` : '');
        flag.visible = !!s.goal;
        if (s.goal) flag.position.set(s.goal.x, 0.3, s.goal.z);
        unit.position.set(s.unit.x, 0.5, s.unit.z);
        ray.obj.visible = camDot.visible = !!s.frozen;
        if (s.frozen) { ray.set(s.frozen.o, s.frozen.hit); camDot.position.copy(V(s.frozen.o)); }
      },
      readout() {
        const k = s.pick;
        if (!k) return `pixel = (move the mouse over the scene)
dir = normalize(fwd + right·ndc.x·h·aspect + up·ndc.y·h)
hits: none yet
hit = origin + dir·t`; // same height as the live readout, so the canvas is fitted to it
        return `pixel = (${f(k.px.x, 0)}, ${f(k.px.y, 0)}) of ${view.size.w}×${view.size.h}   →   ndc = (${f(k.ndc.x, 3)}, ${f(k.ndc.y, 3)})
dir = normalize(fwd + right·${f(k.ndc.x, 3)}·h·aspect + up·${f(k.ndc.y, 3)}·h) = ${fv(k.d, 3)}   (h = tan(fov/2) = ${f(Math.tan(rad(view.camera.fov) / 2), 3)})
${k.hits.length ? k.hits.map((x, i) => `${i ? '' : '<b>'}${x.what}: t = ${f(x.t)}${i ? '' : '</b>'}`).join('   ') : 'no hit: the ray points at the sky'}
${k.hit ? `hit = origin + dir·t = <b>${fv(k.hit.pos)}</b>   (${f(deg(Math.asin(-k.d.y)), 1)}° below horizontal)` : ''}${s.goal ? `   unit ${f(len(sub(s.goal, s.unit)))} from the flag` : ''}`;
      },
    };
  },
};
