<div align="center">

<img src="public/favicon.svg" width="88" alt="">

# MathPlayground

**Game-development math you can see, drag and run.**

Interactive 2D and 3D demos: each one explains a concept, lets you edit its numbers live, plays a
small gameplay scenario, and shows the formula with the current values filled in.

**[Try it live →](https://carlocgc.github.io/MathPlayground/)**

[![PR build](https://github.com/carlocgc/MathPlayground/actions/workflows/pr-build.yml/badge.svg)](https://github.com/carlocgc/MathPlayground/actions/workflows/pr-build.yml)
[![Live site](https://github.com/carlocgc/MathPlayground/actions/workflows/pages.yml/badge.svg)](https://carlocgc.github.io/MathPlayground/)
[![Development image](https://github.com/carlocgc/MathPlayground/actions/workflows/dev-image.yml/badge.svg)](https://github.com/carlocgc/MathPlayground/actions/workflows/dev-image.yml)

[![Release](https://img.shields.io/docker/v/carlocgc/mathplayground?sort=semver&label=release)](https://hub.docker.com/r/carlocgc/mathplayground)
[![Docker image](https://img.shields.io/docker/image-size/carlocgc/mathplayground/latest?label=docker%20image)](https://hub.docker.com/r/carlocgc/mathplayground)
[![Three.js r187](https://img.shields.io/badge/three.js-r187-049EF4)](https://threejs.org/)
[![No build step](https://img.shields.io/badge/build-none-brightgreen)](#development)
[![Status: early release](https://img.shields.io/badge/status-early%20release-yellow)](PLAN.md)

<img src="docs/images/dot-fov.png" width="900" alt="The vision cone demo: a guard's field-of-view wedge turns red as the player stands inside it, with the dot product test worked out in numbers below the canvas and the concept description and parameters on the right.">

</div>

## Demos

| Concept | Demo | | What Run plays |
|---|---|---|---|
| Vectors | Length & normalize | 2D | Raw, normalised and clamped input race: why diagonals were 41% faster |
| Angles & time | atan2 & shortest turn | 2D | A turret tracks a target across the ±180° seam; wrapped vs naive turning |
| Angles & time | Frame-rate independence | 2D | Per-frame lerp vs exponential decay at two frame rates, with the decay curves |
| Dot product | Vision cone | 2D | A guard sweeps its view while the player sneaks past |
| Dot product | Projection on a rail | 2D | A dolly camera follows a wandering target along a track |
| Dot product | Reflection / bounce | 2D | A ball bounces off walls; restitution 0 turns it into wall sliding |
| Dot product | Diffuse lighting | 3D | A light orbits a low-poly sphere; hover a face for its N·L |
| Cross product | Turn left or right | 2D | A homing missile steers onto a moving target |
| Cross product | Triangle normal & culling | 3D | A spinning triangle shows winding order and back-face culling |
| Cross product | Look-at basis | 3D | A ship orbits a target, building its right/up/forward axes |
| Transforms | 2D rotation matrices | 2D | A ship spins under T·R·S; reorder to see it orbit or shear |
| Transforms | Local vs world space | 2D | A tank drives while its turret tracks a target in local space |
| Transforms | Quaternions & slerp | 3D | Euler lerp vs slerp side by side, with nose trails and gimbal lock |
| Transforms | Camera & projection | 3D | A virtual camera orbits; an inset shows its picture projected by hand, step by step |
| Transforms | Matrices & inverse | 2D | A sprite spins under a 3×3 matrix; the inverse maps the pick point into local space to test hits |
| Transforms | Look-at & swing-twist | 3D | A head tracks an orbiting target, its rotation split into swing and twist and clamped to joint limits |
| Camera | Mouse picking (screen → world) | 3D | Hover to unproject the mouse into a ray; click to send a unit to the hit |
| Camera | Camera follow & dead zone | 2D | A scripted run-and-jump under a dead-zone, look-ahead, smoothed camera |
| Interpolation | Lerp & easing | 2D | Eight easing curves graphed and played from A to B |
| Interpolation | Bezier & Catmull-Rom | 2D | An object follows the curve, with De Casteljau and arc-length speed |
| Interpolation | Springs & damping | 2D | Lerp, damped spring and SmoothDamp chase a jumping target, with a distance chart |
| Motion & physics | Circular motion (trig) | 2D | A point orbits (with a moon) while its sine wave scrolls |
| Motion & physics | Euler vs Verlet | 2D | Three integrators orbit a star; explicit Euler spirals away |
| Motion & physics | Ballistics & intercept | 2D | A turret solves the launch angle, leads a moving target and fires |
| Motion & physics | Collision impulses | 2D | A cue ball breaks a rack; momentum and energy tracked per frame |
| Motion & physics | Spin & friction | 2D | A tumbling box lands on a ramp: impulses at the corners with Coulomb friction |
| Motion & physics | Verlet ropes & cloth | 2D | Rope, tearable cloth and a soft box built from particles and stick constraints |
| AI & animation | Steering & flocking | 2D | Seek, arrive, flee, wander and boids flocking around a target |
| AI & animation | Inverse kinematics | 2D | Two-bone (law of cosines) and FABRIK arms reach for a wandering target |
| AI & animation | A* pathfinding | 2D | The search replays node by node; compare heuristics, weights and Dijkstra |
| AI & animation | Flow fields | 2D | One Dijkstra cost field steers a whole crowd to the goal |
| Game feel | Jump arcs & coyote time | 2D | Gravity from jump height and time to apex; a late press saved by coyote time |
| Game feel | Screen shake & trauma | 2D | Explosions add trauma; shake = trauma², sampled from noise, charted live |
| Game feel | Stick dead zones | 2D | A drifting stick through axial, radial and scaled radial dead zones, with response curves |
| Collision | AABB & SAT collision | 2D | Box B wanders through A, pushed out by the minimum translation vector |
| Collision | Ray intersections | 3D | A laser sweeps a sphere, plane and triangle; nearest hit wins |
| Collision | Barycentric coordinates | 2D | P wanders through a triangle shaded by interpolated vertex colours |
| Collision | Grid raycast (DDA) | 2D | A fan of DDA rays sweeps a tile map, drawn as a first-person view |
| Collision | Frustum culling | 3D | A camera pans over 81 objects; the six plane tests cull the rest |
| Collision | Broadphase: spatial grid | 2D | Bouncing balls; pair tests with a uniform grid vs brute force |
| Collision | Tunnelling & swept collision | 2D | A fast bullet skips a thin wall; the swept slab test catches it |
| Collision | Collide and slide | 2D | A character projects its movement onto walls and stops cleanly in a corner |
| Rendering | Normal mapping | 2D | A normal-mapped tile spins under a point light; toggle TBN to see the bug |
| Rendering | SDFs & raymarching | 2D | SDF shapes merge while a ray sphere-traces to the surface |
| Procedural | Hex grids | 2D | Cube coordinates, rounding, distance, lines and rings; a walker follows the line |
| Procedural | Random sampling | 2D | r·rand vs r·√rand vs Poisson disc, with ring density |
| Procedural | Noise terrain | 3D | Perlin fBm terrain scrolls past; per-octave breakdown at a probe |

Every demo has the same layout: a description with the formula, where games use it and common
pitfalls; parameters that update the scene as you type; draggable points in 2D and an orbit
camera in 3D; **Run / Pause / Reset**; a **Defaults** button that restores every parameter; and a
readout of the maths for the current frame.

<div align="center">
<img src="docs/images/dot-lighting.png" width="900" alt="The diffuse lighting demo: a flat-shaded sphere lit by an orbiting light, with the Lambert formula and parameters on the right.">
</div>

## Running it

The latest release is live at **https://carlocgc.github.io/MathPlayground/**. To host it yourself:

```bash
docker compose up -d
```

Open `http://localhost:8080`. Set `PORT=9000` in a `.env` file beside `docker-compose.yml` to change
the port. Add `--build` to build from a checkout instead of pulling.

Or without compose:

```bash
docker run -d --name mathplayground -p 8080:80 --restart unless-stopped carlocgc/mathplayground:latest
```

Images: `carlocgc/mathplayground:latest` is the newest release, `:vX.Y.Z` pins one, and `:dev` is
rebuilt from `development` on every merge. Built for `linux/amd64` and `linux/arm64`.

It is a static site served by nginx: no database, no volume, nothing to back up.

## Development

No build step: plain ES modules in `public/`.

```bash
python -m http.server 8000 --directory public   # then open http://localhost:8000
node --test tests/*.test.mjs                     # math library tests
```

- `public/js/lib/vec.js`, `quat.js`, `noise.js`, `camera.js` — the math the demos use (vectors, quaternions, Perlin noise, camera projection), written out by hand to be read.
- `public/js/lib/view2d.js`, `view3d.js` — drawing helpers (Canvas 2D, Three.js).
- `public/js/demo-shell.js` — parameter form, Run/Reset, frame loop, readout.
- `public/js/demos/*.js` — one file per demo, registered in `demos/index.js`.
- `public/vendor/` — Three.js r187 (MIT), copied from the npm package. Nothing loads from a CDN.
- `public/og-image.png` — the 1200×630 link-preview image named in the Open Graph tags in `index.html`. Those tags use absolute GitHub Pages URLs, because link crawlers ignore relative ones. To regenerate it, take a screenshot of a demo at a window size of 1200×630 (for example, headless Chrome or Edge with `--window-size=1200,630 --screenshot`).

### Adding a demo

Create `public/js/demos/<id>.js` and list it in `demos/index.js`:

```js
export default {
  dim: '2d' | '3d', description: '<p>HTML</p>', hint: 'optional',
  params: [{ key, label, type: 'number'|'vec2'|'vec3'|'bool'|'select', value, min, max, step, options }],
  create(view, api) {           // api.setParam(key, value) writes back to the form (drag handles)
    return { reset(p), step(p, dt) /* return false to stop */, draw(p), readout(p) /* HTML */ };
  },
};
```

`draw` and `readout` run every frame, `step` only while running. Editing a parameter while paused
calls `reset`.

Branching and release rules are in [CLAUDE.md](CLAUDE.md); the roadmap of further concepts is in
[PLAN.md](PLAN.md).
