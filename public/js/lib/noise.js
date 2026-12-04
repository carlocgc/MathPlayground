// Seeded 2D Perlin (gradient) noise and fractal Brownian motion (fBm).

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10); // 6t^5 - 15t^4 + 10t^3: smooth 1st and 2nd derivative
const mix = (a, b, t) => a + (b - a) * t;

export function makeNoise(seed = 1) {
  // mulberry32: tiny deterministic PRNG so a seed always gives the same terrain
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const perm = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  const P = new Uint8Array(512).map((_, i) => perm[i & 255]);
  const G = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
  const grad = (h, x, y) => { const g = G[h & 7]; return g[0] * x + g[1] * y; };

  // Each lattice corner has a random gradient; the value is the dot of that gradient with the offset to the point,
  // blended with the fade curve. Exactly 0 on every integer lattice point.
  function perlin(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
    const u = fade(xf), v = fade(yf);
    const aa = P[P[X] + Y], ab = P[P[X] + Y + 1], ba = P[P[X + 1] + Y], bb = P[P[X + 1] + Y + 1];
    return mix(mix(grad(aa, xf, yf), grad(ba, xf - 1, yf), u), mix(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u), v);
  }

  // Sum of octaves: each one higher frequency (×lacunarity) and lower amplitude (×persistence). Normalised to ~[-1, 1].
  function fbm(x, y, octaves = 4, persistence = 0.5, lacunarity = 2) {
    let sum = 0, amp = 1, freq = 1, norm = 0;
    for (let o = 0; o < octaves; o++) { sum += perlin(x * freq, y * freq) * amp; norm += amp; amp *= persistence; freq *= lacunarity; }
    return sum / norm;
  }

  return { perlin, fbm };
}
