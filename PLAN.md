# MathPlayground — plan

## Context
Learning tool for game-dev math: interactive 2D/3D demos, each with a concept description, editable parameters, live update, and a Run button that plays a gameplay scenario. Browser-based, self-hosted on a home server via Docker.

Decisions taken: Three.js vendored (no CDN, no build step); scenes update live as you edit/drag, Run plays the animated scenario.

## Approach
Static site, plain ES modules, no build. nginx:alpine serves it. Each demo is one self-contained module following a small contract; a shared shell renders the sidebar, description, param form, Run/Reset buttons and a live math readout.

Math is written out explicitly in our own `vec.js` (not Three's `Vector3.dot`) so the learner can read the exact code used. Three.js only draws.

### Layout
```
public/
  index.html            sidebar + demo panel, import map for 'three'
  css/app.css
  js/app.js             hash router (#dot-fov), loads demo module, builds UI
  js/demo-shell.js      param form from schema, Run/Reset, rAF loop, readout
  js/lib/vec.js         vec2/vec3: add, sub, scale, len, norm, dot, cross, cross2
  js/lib/view2d.js      Canvas2D world coords: grid, axes, arrow, point, label, drag handles
  js/lib/view3d.js      Three scene + OrbitControls, grid, arrow, label helpers
  js/demos/index.js     registry: [{id, title, category, dim, load: () => import(...)}]
  js/demos/*.js         one file per demo
  vendor/three.module.min.js, three.core.min.js, OrbitControls.js
tests/vec.test.mjs      node --test self-check for vec.js
Dockerfile, docker-compose.yml, .dockerignore, README.md, PLAN.md
```

### Demo contract (`js/demos/*.js`)
```js
export default {
  title, dim: '2d' | '3d',
  description: `<p>HTML: concept, formula, game use</p>`,
  params: [ { key, label, type: 'number'|'vec2'|'vec3'|'bool', value, min, max, step } ],
  create(view) -> {
    draw(p),            // live: called on any param/drag change
    reset(p),           // Run/Reset restores sim state
    step(p, dt),        // Run: advances the scenario; return false to stop
    readout(p)          // string/HTML, formula with numbers substituted
  }
}
```
Draggable points in 2D write back into the matching vec2 param field (two-way).

### First demos (dot + cross)
| id | dim | Concept | Run scenario |
|---|---|---|---|
| `dot-fov` | 2D | `dot(fwd, norm(toTarget)) >= cos(fov/2)` vision cone; sign = in front/behind | Guard patrols, player walks a path; cone turns red on detection |
| `dot-projection` | 2D | Scalar projection `dot(v, n̂)`: distance along a rail, closest point on line | Bead slides along rail tracking the dragged point |
| `dot-lighting` | 3D | Lambert `max(0, N·L)` per face of a low-poly sphere | Light orbits; face colours update, N·L shown for hovered face |
| `cross-turn` | 2D | 2D cross `a.x*b.y - a.y*b.x` sign = turn left/right | Homing missile steers toward moving target with turn-rate limit |
| `cross-normal` | 3D | Triangle normal `cross(B-A, C-A)`, winding order, backface test `N·toCamera` | Triangle spins; flips to "culled" when facing away |
| `cross-basis` | 3D | Look-at basis: `right = cross(fwd, worldUp)`, `up = cross(right, fwd)`; degenerate when fwd ∥ up | Ship orbits a target, drawing its RGB local axes |

### Roadmap (not built now; listed in README + sidebar as "coming")
Vectors/length/normalize · lerp & easing · reflection (bounce `v - 2(v·n)n`) · 2D rotation & transform matrices · TRS hierarchies / local vs world space · quaternions, slerp, gimbal lock · ray–plane / ray–sphere / ray–triangle intersection · AABB & SAT collision · trig circular/orbital motion · Bezier & Catmull-Rom splines · integration (Euler vs semi-implicit vs Verlet) · noise for terrain.

## Tasks
1. **Scaffold** — `git init`, branch `development`, write `PLAN.md` (copy of this), `README.md` (run/host instructions), `.gitignore`.
   Accept: repo exists, docs present.
2. **Vendor Three.js** — `npm pack three` (latest) into scratch, copy `build/three.module.min.js`, `build/three.core.min.js`, `examples/jsm/controls/OrbitControls.js` to `public/vendor/`; import map `{"three": "./vendor/three.module.min.js"}`. Record version in README. *Needs approval to download the npm tarball.*
3. **`vec.js` + test** — pure functions on `{x,y}` / `{x,y,z}`. `tests/vec.test.mjs` with `node:test` covering dot/cross/norm/cross2 incl. zero-vector normalize returns zero.
   Accept: `node --test tests` passes.
4. **Shell** — `index.html`, `app.css`, `app.js`, `demo-shell.js`, `demos/index.js`. Sidebar grouped by category, hash routing, form built from params, Run/Pause/Reset, readout panel, resize handling, dispose previous demo (stop rAF, `renderer.dispose()`).
   Accept: switching demos repeatedly leaks no loops; form edits call `draw`.
5. **`view2d.js` / `view3d.js`** — 2D: y-up world coords, auto-fit, grid, arrow, drag handles (pointer events). 3D: renderer, camera, OrbitControls, grid, `arrow(from, vec, color)` via `ArrowHelper`, text labels via CSS overlay.
6. **Six demos** as in table, each with description (concept, formula, where games use it, common pitfalls e.g. forgetting to normalize).
7. **Docker** — `Dockerfile`: `FROM nginx:alpine` + `COPY public /usr/share/nginx/html`; `docker-compose.yml` mapping `8080:80`, `restart: unless-stopped`.
   Accept: `docker compose up -d` serves the app at `http://<host>:8080`.

## Verification
- `node --test tests` for vec math.
- Serve `public/` locally (`python -m http.server` or the Docker image), open in the built-in browser pane, click through all six demos: edit fields, drag points, Run/Pause/Reset, check console for errors.
- `docker build` + `docker compose up`, load the page from the container.

Skipped on purpose: TypeScript/build tooling, saving param presets, URL-shareable params, mobile layout polish.

## Status (2026-12-04)
- Tasks 1–7 implemented. CI: pr-build, dev-image (`:dev`), release-docker (`vX.Y.Z` + `:latest`); rules in CLAUDE.md.
- Three.js r187 has no minified build in the npm package; vendored unminified `three.module.js` + `three.core.js` (~2 MB, loaded only by 3D demos).
- `mountDemo` is synchronous; `app.js` resolves demo + view imports first and drops stale loads (fast clicking can't mix two demos).
- Verified in browser: all six demos load, Run/Reset work, readouts update, 2D drag writes back to the form, no console errors.
- NOT verified: Docker image build/run (Docker daemon was not running). Local dev server config in `.claude/launch.json` (python http.server on :8000).

## Status (roadmap demos)
- All 12 roadmap concepts implemented as demos on `feature/roadmap-demos` (18 demos total); sidebar "Coming soon" removed.
- New libs: `quat.js` (axis-angle, mul, Euler→quat, rotate, slerp) and `noise.js` (seeded Perlin + fBm), covered by `tests/quat-noise.test.mjs`.
- Shell gained a `select` param type; `View3D` exposes `grid` so a demo can hide it.
- Verified in browser: every demo loads, Run changes state, no console errors; select inputs and drag write-back checked on lerp, splines and SAT.

## Status (more demos)
- 13 more demos on `feature/more-demos` (31 total): camera & projection, frustum culling, steering, springs, ballistics, IK, hex grids, grid raycast (DDA), random sampling, collision impulses, barycentric, SDF raymarching, normal mapping.
- New lib `camera.js` (look-at camera, projection to clip/NDC, frustum corners and planes), covered by `tests/camera.test.mjs`. `View2D.field(fn, step)` draws per-pixel colour fields (barycentric, SDF, normal mapping).
- `#stage canvas` CSS stretches every canvas in the stage: overlay canvases (camera-projection inset) need an explicit width/height style.
- Verified: each demo instantiated, stepped 120 frames and drawn in the page (readouts change, no NaN, no errors); desktop screenshots via headless Edge. Ballistics default speed raised to 15 so the default shot is in range.

## Status (mobile + GitHub link)
- Below 900px the sidebar is a sticky top bar with a **Demos** button (`#menu`, `aria-expanded`) that opens the list. Picking a demo closes it and scrolls to the top. Parameters are shown before the description.
- GitHub icon link next to the title at every width.
- Verified at 375×812: the stage starts 103px down (it was 1,471px), no horizontal overflow, and the menu opens, navigates and closes. The desktop layout is unchanged.
- Known limit: the canvas captures touch (needed for dragging), so the page can't be scrolled by swiping on the stage.

## Status (batch 3: 38 demos)
- Seven more demos on `feature/demos-batch-3`:
  - Verlet ropes & cloth
  - Spin & friction (rigid body)
  - Matrices & inverse
  - Look-at & swing-twist (3D)
  - A* pathfinding
  - Jump arcs & coyote time, Screen shake & trauma (new "Game feel" category)
- Rigid body uses sequential impulses: accumulated normal/friction impulses per contact across 8 passes, with friction clamped to μ × the accumulated normal impulse. Solving each corner once on its own let friction leak and the box crept down the ramp even with μ > tan θ.
- Rigid-body contact arrows and readout show frame-averaged force (Σ impulse / dt), smoothed across frames. Showing the last substep flickered, because which corner touches flips between substeps. Slipping is judged on whole-box totals: per-corner frictions can cancel each other.
- Verlet uses a fixed 1/60 s step with an accumulator, because the velocity it infers from the previous position assumes the same dt every frame.
- Verified:
  - Each demo was stepped 240 frames in the page: no NaN or errors, worst case 2.4 ms/frame (cloth).
  - Loaded through the shell with Run toggled, and checked with headless Edge screenshots.
  - Rigid body: μ = 0.6 holds on a 25° ramp; μ = 0.45 and 0.3 slide.
  - Jump: landing, late press and zero-coyote cases.

## Status (batch 4: 47 demos)
- Nine more demos on `feature/demos-batch-4`, in two new categories (Angles & time, Camera) and three existing ones:
  - atan2 & shortest turn, Frame-rate independence
  - Mouse picking (3D), Camera follow & dead zone
  - Stick dead zones (Game feel)
  - Broadphase, Tunnelling & swept collision, Collide and slide (Collision)
  - Flow fields (AI)
- `vec.js` gained `wrapAngle` (shortest signed turn, floor-based because JS `%` keeps the sign), with a test.
- Collide and slide counts iterations as slides allowed: after N slides it tests once more and refuses a still-blocked move, so 1 iteration still slides along a single wall.
- The canvas is fitted to a demo's first readout (#8), so a demo whose idle readout is shorter than its live one must pad it to the same height; mouse picking does this. Otherwise the stage shrinks under a canvas sized for the short version and clips the scene.
- Verified:
  - Each demo was loaded and run in the page, with readouts changing and no NaN or console errors. Headless Edge screenshots were taken of the 2D demos.
  - Swept collision: the default shot tunnels with the discrete test; the swept test hits at x = 1.45 (wall face − r).
  - Mouse picking: hover and click work with the real mouse, and the unit walks toward the flag. The pane throttled animation to 3 fps, so the walk was checked from the demo state, not watched at full speed.

