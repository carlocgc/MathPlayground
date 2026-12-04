<div align="center">

# MathPlayground

**Game-development math you can see, drag and run.**

Interactive 2D and 3D demos: each one explains a concept, lets you edit its numbers live, plays a
small gameplay scenario, and shows the formula with the current values filled in.

[![PR build](https://github.com/carlocgc/MathPlayground/actions/workflows/pr-build.yml/badge.svg)](https://github.com/carlocgc/MathPlayground/actions/workflows/pr-build.yml)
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
| Dot product | Vision cone | 2D | A guard sweeps its view while the player sneaks past |
| Dot product | Projection on a rail | 2D | A dolly camera follows a wandering target along a track |
| Dot product | Diffuse lighting | 3D | A light orbits a low-poly sphere; hover a face for its N·L |
| Cross product | Turn left or right | 2D | A homing missile steers onto a moving target |
| Cross product | Triangle normal & culling | 3D | A spinning triangle shows winding order and back-face culling |
| Cross product | Look-at basis | 3D | A ship orbits a target, building its right/up/forward axes |

Every demo has the same layout: a description with the formula, where games use it and common
pitfalls; parameters that update the scene as you type; draggable points in 2D and an orbit
camera in 3D; **Run / Pause / Reset**; and a readout of the maths for the current frame.

<div align="center">
<img src="docs/images/dot-lighting.png" width="900" alt="The diffuse lighting demo: a flat-shaded sphere lit by an orbiting light, with the Lambert formula and parameters on the right.">
</div>

## Running it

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
node --test tests/*.test.mjs                     # vector math tests
```

- `public/js/lib/vec.js` — the vector math every demo uses, written out by hand to be read.
- `public/js/lib/view2d.js`, `view3d.js` — drawing helpers (Canvas 2D, Three.js).
- `public/js/demo-shell.js` — parameter form, Run/Reset, frame loop, readout.
- `public/js/demos/*.js` — one file per demo, registered in `demos/index.js`.
- `public/vendor/` — Three.js r187 (MIT), copied from the npm package. Nothing loads from a CDN.

### Adding a demo

Create `public/js/demos/<id>.js` and list it in `demos/index.js`:

```js
export default {
  dim: '2d' | '3d', description: '<p>HTML</p>', hint: 'optional',
  params: [{ key, label, type: 'number'|'vec2'|'vec3'|'bool', value, min, max, step }],
  create(view, api) {           // api.setParam(key, value) writes back to the form (drag handles)
    return { reset(p), step(p, dt) /* return false to stop */, draw(p), readout(p) /* HTML */ };
  },
};
```

`draw` and `readout` run every frame, `step` only while running. Editing a parameter while paused
calls `reset`.

Branching and release rules are in [CLAUDE.md](CLAUDE.md); the roadmap of further concepts is in
[PLAN.md](PLAN.md).
