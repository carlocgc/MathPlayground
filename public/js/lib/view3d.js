// Three.js scene with orbit camera plus small helpers that take plain {x,y,z} vectors.
// Three is only used for drawing; the demos do their math with lib/vec.js.
import * as THREE from 'three';
import { OrbitControls } from '../../vendor/OrbitControls.js';
import { frameSize } from './frame.js';

export { THREE };
export const V = (v) => new THREE.Vector3(v.x, v.y, v.z);
export const C3 = { x: 0xff6b6b, y: 0x5fd38a, z: 0x5fb3ff, a: 0x5fb3ff, b: 0xffc857, c: 0xc792ea, muted: 0x56607a, white: 0xdfe3ec };

export class View3D {
  constructor(host) {
    this.host = host;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(devicePixelRatio || 1);
    host.append(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0d0f14);
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
    this.camera.position.set(6, 5, 9);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.grid = this.add(new THREE.GridHelper(20, 20, 0x3a4155, 0x1c2029));
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x223344, 1.2));
    this.labelLayer = document.createElement('div');
    host.append(this.labelLayer);
    this.labels = [];
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
  }

  resize() {
    const prev = this.size;
    this.size = frameSize(this.host, prev);
    if (prev && prev.w === this.size.w && prev.h === this.size.h) return; // stage shrank: clip, don't rescale
    const { w, h } = this.size;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.height = `${h}px`; // may be taller than the stage, which clips it
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  add(obj) { this.scene.add(obj); return obj; }

  // Reusable arrow: a.set(from, vec). Hidden when vec is ~zero.
  arrow(color = C3.a) {
    const h = this.add(new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, color, 0.3, 0.18));
    return {
      obj: h,
      set(from, vec) {
        const l = Math.hypot(vec.x, vec.y, vec.z);
        h.visible = l > 1e-6;
        if (!h.visible) return;
        h.position.copy(V(from));
        h.setDirection(V(vec).divideScalar(l));
        h.setLength(l, Math.min(0.3, l * 0.35), Math.min(0.18, l * 0.2));
      },
    };
  }

  // Reusable segment: l.set(a, b)
  line(color = C3.muted, dashed = false) {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const m = dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.2, gapSize: 0.15 }) : new THREE.LineBasicMaterial({ color });
    const ln = this.add(new THREE.Line(g, m));
    return {
      obj: ln,
      set(a, b) {
        g.attributes.position.setXYZ(0, a.x, a.y, a.z);
        g.attributes.position.setXYZ(1, b.x, b.y, b.z);
        g.attributes.position.needsUpdate = true;
        g.computeBoundingSphere();
        if (dashed) ln.computeLineDistances();
      },
    };
  }

  // HTML text pinned to a 3D point: lb.set(pos, text)
  label(color = '#dfe3ec') {
    const el = document.createElement('div');
    el.className = 'label3d'; el.style.color = color;
    this.labelLayer.append(el);
    const lb = { el, pos: new THREE.Vector3(), set(p, t) { this.pos.set(p.x, p.y, p.z); if (el.textContent !== t) el.textContent = t; } };
    this.labels.push(lb);
    return lb;
  }

  render() {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    const { w, h } = this.size, v = new THREE.Vector3();
    for (const lb of this.labels) {
      v.copy(lb.pos).project(this.camera);
      const visible = v.z < 1 && lb.el.textContent;
      lb.el.style.display = visible ? '' : 'none';
      if (visible) lb.el.style.transform = `translate(${(v.x + 1) / 2 * w}px, ${(1 - v.y) / 2 * h}px) translate(-50%, -130%)`;
    }
  }

  dispose() {
    this.ro.disconnect();
    this.controls.dispose();
    this.scene.traverse((o) => { o.geometry?.dispose(); [].concat(o.material || []).forEach((m) => m.dispose()); });
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labelLayer.remove();
  }
}
