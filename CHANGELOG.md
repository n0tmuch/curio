# Changelog

## 0.4.0 — 2026-06-11
- Generated art installed (owner, via Gemini/Nano Banana Pro): 3 panel decals, 3 story cards, title hero — hot-swapped over procedural versions.
- Fixed caseGeometry bevel expansion: bodies were 0.08 wider/deeper than requested, burying flush-mounted parts (side decals, rose-front engraving, brass trim, sextant housing) inside the wood — and the Music Box's final crank port inside the lid, untappable.
- Navigator: scrimshaw + sail engravings now sit tangent to the lid dome instead of floating above it.

## 0.3.1 — 2026-06-11
- Docs: record live Pages URL in CLAUDE.md. MVP is live.

## 0.3.0 — 2026-06-11
- Full playable MVP: Three.js stage (warm key light, dust motes, vignette + DoF, ACES), inertial orbit camera with eased detail views, generic box runtime (taps, slide-drag panels, ratchet dials, item pickup/apply/combine, viewpoint-alignment lock with progress ring).
- Procedural geometry for all three boxes; engraved decals glow brighter per solved mechanism.
- Tone.js audio: seeded per-box music-box tune, +1 instrument layer per solved mechanism, full song on opening; synthesized foley (clunk/click/slide/ratchet/chime/pickup); clock-tick room tone; mute.
- UI: title screen, shelf trophy scene, parchment clue/story/hint cards, 6-slot inventory with combine, completion card with clipboard share + 0-hint badge, hidden feel panel (` or triple-tap corner) with A/B/C variants.
- Art hot-swap: assets/gen/ placeholders + ART-REQUESTS.md (7 prompts; drop-in upgrade, no code change).
- Browser smoke verification (scripts/verify.mjs): 60fps, clean console, full completion flow.

## 0.2.0 — 2026-06-11
- Pure-logic core: puzzle-graph state machine, automated solver/validator, alignment detector (dot-product + 0.5s hold), 6-slot inventory, 3-tier hints, localStorage save store.
- Puzzle graphs for Music Box (12 steps), Orrery (12), Navigator's Chest (11) — each with alignment, clue-derived dial code, item-combine, hidden sliding panel, story fragment, per-mechanism 3-tier hints.
- 38 tests: solver proofs (completable, no dead ends, full coverage, clue-before-need, slot cap) + alignment/inventory/hints/save units.

## 0.1.0 — 2026-06-11
- Project bootstrap: CLAUDE.md (Tier 1, preview-every-green-build), git init, scaffold.
