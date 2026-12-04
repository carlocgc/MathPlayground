# Working in this repository

What the app is and how to add a demo: [README.md](README.md). Roadmap and status: [PLAN.md](PLAN.md).

## Branches

- `main` is release-only. Never commit or push to it directly; it moves by PR from `development`.
- `development` is the integration branch. Work happens on `feature/<slug>` branches → PR into `development`.
- Delete feature branches once merged.

## Publishing (Docker Hub: `carlocgc/mathplayground`, GitHub Pages)

Four workflows in `.github/workflows/`, and the trigger is the whole rule:

| Event | Workflow | Publishes |
|---|---|---|
| PR into `development` or `main` | `pr-build.yml` | none — tests + image build only |
| Push/merge to `development` | `dev-image.yml` | `:dev` (overwritten every merge) |
| Push of tag `vX.Y.Z` | `release-docker.yml` | `:vX.Y.Z` and `:latest`, plus a GitHub release |
| Push of tag `vX.Y.Z` | `pages.yml` | `public/` to https://carlocgc.github.io/MathPlayground/ |

Rules:

- **A release is a tag, not a merge.** Merging to `main` publishes nothing. After the merge, tag the merge commit on `main` and push the tag:
  ```bash
  git checkout main && git pull
  git tag -a vX.Y.Z -m "vX.Y.Z" && git push origin vX.Y.Z
  ```
- The release and Pages workflows refuse tags that are not `vX.Y.Z` or that point at a commit not on `origin/main`. Don't work around it.
- Semver: patch for fixes, minor for new demos or features, major for breaking the URL/route scheme or the Docker port.
- Never move or delete a pushed version tag; cut a new patch instead. `:latest` must always equal the newest version tag.
- Tagging and pushing tags is outward-facing: only when the user asks for a release.
- Pages deploys need the `github-pages` environment to allow tags `v*` (Settings → Environments). Its default rule only allows the default branch, and tag deploys then fail.
- Secrets `DOCKERHUB_USERNAME` / `DOCKERHUB_TOKEN` live in the GitHub repo settings. Never put credentials in files or commands.

## Verify by running it

A green test run only covers `vec.js`. Demos break in ways only the page shows, so after a change:

- `.claude/launch.json` → `static` serves `public/` on :8000. Open the changed demo, press Run/Reset, drag a point, read `#readout` back with `javascript_tool`, and check the console for errors.
- Modules are cached by the browser: after editing, reload with the cache bypassed or you test the old file.
- Before a release, pull the published image and load a 2D and a 3D demo from it; a page that serves is not a page that works.

## Code conventions

- No build step and no npm dependencies at runtime. Three.js is vendored in `public/vendor/` (version in README); upgrading means replacing those files from the npm tarball.
- Demo math goes through `public/js/lib/vec.js`, not Three's vector methods, so the learner reads the real formula. Three.js only draws.
- One file per demo in `public/js/demos/`, registered in `demos/index.js`. Update the README demo list in the same change.
- LF line endings (`.gitattributes` enforces it).
