import { f } from '../lib/vec.js';
import { makeNoise } from '../lib/noise.js';
import { THREE } from '../lib/view3d.js';

const N = 120, SIZE = 20; // grid resolution and world size
const SEA = 0.02; // fBm value of sea level: lower ground is flattened into the sea floor
const PX = 2.3, PZ = 1.7; // probe point (off the integer lattice, where Perlin is always 0)
const BANDS = [ // height (−1..1 of fBm) → colour
  [-1, [0.15, 0.3, 0.55]], [SEA, [0.85, 0.8, 0.55]], [0.08, [0.3, 0.6, 0.25]], [0.35, [0.45, 0.4, 0.35]], [0.55, [0.95, 0.95, 0.97]],
];

export default {
  dim: '3d',
  hint: 'Change octaves and persistence; Run flies over the terrain.',
  description: `
<p>Random numbers per vertex give spiky noise. <b>Gradient (Perlin) noise</b> gives smooth, natural-looking randomness, and stacking several layers of it — <b>fractal Brownian motion (fBm)</b> — gives terrain, clouds, fire, wood grain and camera shake.</p>
<h4>Perlin noise</h4>
<p>Put a random gradient vector at each integer grid corner. For a point, take the <b>dot product</b> of each corner's gradient with the offset from that corner, then blend the four with a smooth curve <code>6t⁵ − 15t⁴ + 10t³</code>. Same input, same output: it's a function, not a random call, so the world regenerates identically from its seed.</p>
<h4>fBm: octaves</h4>
<pre>sum = 0; amp = 1; freq = 1
for each octave:
  sum += noise(x * freq, y * freq) * amp
  freq *= lacunarity   // usually 2: finer detail
  amp  *= persistence  // usually 0.5: weaker detail</pre>
<p>Octave 1 is the mountains, later octaves are hills, then rocks. Persistence controls roughness; lacunarity how fast the detail shrinks.</p>
<h4>Using it</h4>
<p>Height = <code>fbm(x * scale, z * scale) * height</code>; colour by height bands. Scrolling the input (Run) is how infinite worlds stream in: nothing is stored, every chunk is computed from its coordinates.</p>`,
  params: [
    { key: 'seed', label: 'Seed', type: 'number', value: 7, min: 1, max: 999, step: 1 },
    { key: 'scale', label: 'Scale (freq)', type: 'number', value: 0.12, min: 0.02, max: 0.5, step: 0.01 },
    { key: 'octaves', label: 'Octaves', type: 'number', value: 5, min: 1, max: 8, step: 1 },
    { key: 'persistence', label: 'Persistence', type: 'number', value: 0.5, min: 0.1, max: 0.9, step: 0.01 },
    { key: 'lacunarity', label: 'Lacunarity', type: 'number', value: 2, min: 1.2, max: 4, step: 0.1 },
    { key: 'height', label: 'Height', type: 'number', value: 5, min: 0, max: 10, step: 0.1 },
    { key: 'speed', label: 'Fly speed', type: 'number', value: 3, min: 0, max: 15, step: 0.1 },
  ],
  create(view) {
    const s = { key: '' };
    view.grid.visible = false;
    view.camera.position.set(12, 13, 16);
    const sun = view.add(new THREE.DirectionalLight(0xffffff, 1.6)); sun.position.set(5, 10, 3);
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, N, N); geo.rotateX(-Math.PI / 2);
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3));
    view.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true })));
    const water = view.add(new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a5d9a, transparent: true, opacity: 0.6 })));
    const probe = view.label('#ffc857');

    const build = (p) => {
      const key = JSON.stringify([p.seed, p.scale, p.octaves, p.persistence, p.lacunarity, p.height, s.off]);
      if (key === s.key) return; // only rebuild when something changed
      s.key = key;
      if (s.seed !== p.seed) { s.noise = makeNoise(p.seed); s.seed = p.seed; }
      const pos = geo.attributes.position, col = geo.attributes.color, oct = Math.round(p.octaves);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i), n = s.noise.fbm((x + s.off) * p.scale, z * p.scale, oct, p.persistence, p.lacunarity);
        pos.setY(i, Math.max(n, SEA) * p.height); // below sea level is flattened under the water
        const c = BANDS.findLast((b) => n >= b[0])[1];
        col.setXYZ(i, c[0], c[1], c[2]);
      }
      pos.needsUpdate = col.needsUpdate = true;
      geo.computeVertexNormals();
      water.position.y = SEA * p.height + 0.05; // above the floor, not on it: coplanar surfaces z-fight and flicker
    };

    return {
      reset() { s.off = 0; s.key = ''; },
      step(p, dt) { s.off += p.speed * dt; },
      draw(p) {
        build(p);
        const n = s.noise.fbm((PX + s.off) * p.scale, PZ * p.scale, Math.round(p.octaves), p.persistence, p.lacunarity);
        probe.set({ x: PX, y: Math.max(n, SEA) * p.height + 0.3, z: PZ }, `fbm = ${f(n, 3)}`);
      },
      readout(p) {
        const oct = Math.round(p.octaves), x = (PX + s.off) * p.scale, z = PZ * p.scale;
        let amp = 1, freq = 1, sum = 0, norm = 0;
        const rows = [];
        for (let o = 0; o < oct; o++) {
          const v = s.noise.perlin(x * freq, z * freq);
          rows.push(`octave ${o + 1}: freq ${f(freq, 2).padStart(6)}  amp ${f(amp, 3)}  noise ${f(v, 3).padStart(6)}  → ${f(v * amp, 3).padStart(6)}`);
          sum += v * amp; norm += amp; amp *= p.persistence; freq *= p.lacunarity;
        }
        return `probe: x = ${f(PX + s.off)}, z = ${f(PZ)}  (×scale = ${f(x, 3)}, ${f(z, 3)})
${rows.join('\n')}
fbm = ${f(sum, 3)} / ${f(norm, 3)} (sum of amps) = <b>${f(sum / norm, 3)}</b>   height = ${f(Math.max(sum / norm, SEA) * p.height)}`;
      },
    };
  },
};
