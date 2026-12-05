// Tiny, explicit vector math. Written out by hand so learners can read exactly what each demo computes.
// 2D vectors are {x, y}; 3D vectors are {x, y, z}. All functions return new objects.

export const v2 = (x = 0, y = 0) => ({ x, y });
export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });

const is3 = (a) => a.z !== undefined;

export const add = (a, b) => is3(a) ? v3(a.x + b.x, a.y + b.y, a.z + b.z) : v2(a.x + b.x, a.y + b.y);
export const sub = (a, b) => is3(a) ? v3(a.x - b.x, a.y - b.y, a.z - b.z) : v2(a.x - b.x, a.y - b.y);
export const scale = (a, s) => is3(a) ? v3(a.x * s, a.y * s, a.z * s) : v2(a.x * s, a.y * s);

// a·b = |a||b|cos(θ)
export const dot = (a, b) => a.x * b.x + a.y * b.y + (is3(a) ? a.z * b.z : 0);

export const len = (a) => Math.sqrt(dot(a, a));

// Zero vector stays zero instead of becoming NaN.
export const norm = (a) => { const l = len(a); return l > 1e-9 ? scale(a, 1 / l) : scale(a, 0); };

// 3D cross: perpendicular to both, length = |a||b|sin(θ), direction by right-hand rule.
export const cross = (a, b) => v3(
  a.y * b.z - a.z * b.y,
  a.z * b.x - a.x * b.z,
  a.x * b.y - a.y * b.x,
);

// 2D "cross" = z of the 3D cross. > 0: b is counter-clockwise (left) of a; < 0: clockwise (right).
export const cross2 = (a, b) => a.x * b.y - a.y * b.x;

export const lerp = (a, b, t) => add(a, scale(sub(b, a), t));
export const angle2 = (a) => Math.atan2(a.y, a.x);
export const fromAngle = (r) => v2(Math.cos(r), Math.sin(r));
export const rotate2 = (a, r) => v2(a.x * Math.cos(r) - a.y * Math.sin(r), a.x * Math.sin(r) + a.y * Math.cos(r));

export const deg = (r) => r * 180 / Math.PI;
export const rad = (d) => d * Math.PI / 180;
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
// Angle into [-π, π): the shortest signed turn. JS % keeps the sign of the dividend, so use floor.
export const wrapAngle = (r) => r - 2 * Math.PI * Math.floor((r + Math.PI) / (2 * Math.PI));

// Number formatting for readouts.
export const f = (x, d = 2) => (Math.abs(x) < 0.005 ? 0 : x).toFixed(d);
export const fv = (a, d = 2) => is3(a) ? `(${f(a.x, d)}, ${f(a.y, d)}, ${f(a.z, d)})` : `(${f(a.x, d)}, ${f(a.y, d)})`;
