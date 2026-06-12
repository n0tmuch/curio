# CURIO
A tactile escape-room mystery told through mechanical puzzle boxes. Browser-based, single static page. Each box is a freely-rotatable Three.js diorama with a data-driven puzzle graph; solving boxes reveals the story of the Clockmaker's vanishing, fragment by fragment. "Great" = the boxes feel physical (inertia, foley, warm light), every puzzle is provably solvable, and dropping a generated image into assets/gen/ upgrades the art with zero code changes.

## Architecture map
- `index.html` — the single page; everything boots from `src/main.js` (Vite, ES modules)
- `src/core/` — PURE logic, no three.js imports (this is what tests cover):
  `puzzleGraph.js` (graph state machine), `solver.js` (completability prover),
  `inventory.js` (6 slots/combine), `alignment.js` (dot-product + 0.5s hold), `save.js`, `hints.js`
- `src/boxes/graphs/*.json` — puzzle graphs (nodes = mechanisms/items/clues, edges = `requires`).
  Schema doc at top of `solver.js`. Every mechanism node carries its own 3-tier hints.
- `src/boxes/*.js` — procedural geometry + hotspot wiring per box (lathe/bevel/tube only, no model files)
- `src/engine/` — renderer + post (vignette/DoF/dust), `cameraRig.js` (inertial orbit; feel-variant params live here)
- `src/audio/audio.js` — Tone.js only; seeded per-box tune, +1 instrument layer per solved mechanism; all foley synthesized
- `src/assets.js` — hot-swap: tries `assets/gen/<name>.png` per ART-REQUESTS.md, falls back to procedural canvas texture
- Signature verb: viewpoint alignment = camera dir vs target dir dot-product within tolerance held 0.5s → lock + chime
- Feel variants A/B/C: hidden panel on backtick (desktop) / triple-tap top-left (mobile)
- GOTCHA: keep core/ free of DOM/three so `node --test` runs it directly

## Rules
- Single static page; no backend; no paid services; no image-gen API calls — art upgrades arrive by hand via assets/gen/
- All geometry procedural; all audio synthesized (Tone.js/WebAudio)
- Every box graph must pass the solver tests (completable, no dead ends, clues before need, 8–12 steps, required mechanism mix)
- Run `npm test` before every commit — new mechanics/features get a test
- Bump version in `package.json` + log every change in `CHANGELOG.md`
- Never break: localStorage saves, 60fps target, mobile touch, mute button

## Deploy policy
- [x] Preview every green build: push to main → GitHub Actions runs tests, builds, deploys GitHub Pages
- Production = the Pages URL (static game; preview and prod are the same surface)
- Live: https://n0tmuch.github.io/curio/ (repo: github.com/n0tmuch/curio)

## Session contract
- [x] Tier 1 (iterative): every turn ships a complete reversible increment; tests gate commits; changelog logs changes

## Scope ladder
- MVP (rung 1): Music Box, Orrery, Navigator's Chest + shelf + hints + story thread — DEPLOYED before rung 2
- Rung 2: Dollhouse, Clock, Reliquary + mystery resolution. Do not start until MVP is live.

## Model & cost
- Main model: Fable 5 for design/debugging/architecture; delegate mechanical searches to cheap subagents

## Commands
- test: `npm test` (node --test over src/core via tests/)
- dev: `npm run dev`   build: `npm run build`
- deploy: push to main (Actions handles Pages)
