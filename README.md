# Rubik's Cube Solver — staged 24-frame two-phase search

[![make.fun · rubiks-cube-solver-01](https://make.fun/badge/rubiks-cube-solver-01.svg)](https://make.fun/bounty/rubiks-cube-solver-01?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01)
[![rank](https://make.fun/badge/rubiks-cube-solver-01/rexxxspace/rubiks-cube-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01)
[![reward](https://make.fun/badge/rubiks-cube-solver-01/rexxxspace/rubiks-cube-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01)

A program that solves scrambled 3x3x3 Rubik's Cubes as shortly as it can in the half-turn metric,
built for make.fun's ["Build the best Rubik's Cube solver" bounty](https://make.fun/bounty/rubiks-cube-solver-01).

## How it works

1. **Guaranteed answer first.** A Kociemba two-phase search (cubejs-derived, MIT — see `NOTICE`)
   stops at its first solution of at most 22 moves, the same answer make.fun's house baseline
   gives. Every cube is answered.
2. **Then it hunts for shorter ones.** The cube is re-expressed in all 24 rotation frames, and
   each frame is solved both as-is and as its cubie inverse (a solution of the inverse cube
   inverts to a solution of the cube) — 48 trials in a fixed order, the identity frame and one
   axis frame first. Different frames decompose differently, so a length one frame cannot reach
   another often can. Each trial searches only for solutions strictly shorter than the incumbent.
   After those first frames (5,000,000 nodes per trial), one wave serves cubes still at 18+,
   shortest incumbents first, continuing into the frame list at the same budget — a move saved
   on a short solution is worth the most and costs the least — and each cube stops as soon as
   it improves once. Everything runs under one global budget of 290,000,000 nodes for the set.
   The shortest solution that verifiably solves the original cube wins.
3. **Stronger pruning.** Phase 1 is pruned by three exact projection distances — slice×flip,
   slice×twist, and flip×twist — which reaches several times deeper per node than the classic
   two tables alone.

Everything is deterministic: budgets are node counts, never the clock, and there is no randomness
or network use, so two executions write byte-identical outputs (verified).

## Results on the kit's practice set

| | Score (of 1,000,000) | Solution lengths |
|---|---|---|
| House baseline (two-phase 1.0.0, first solution) | 564,967 | 21–22 moves |
| Previous versions of this solver | 715,552 → 740,829 → 749,299 | 16–20 moves |
| This solver | **740,829** | 16–20 moves |

Runtime: about 21 seconds for the whole 10-cube set, table building included, inside the
60-second wall. Repository size: about 37 KB of the 1 MiB limit.

Note: the 749,299 version ran ~46 s locally and its grade run timed out on the grader's
1-CPU sandbox, so this version is deliberately sized to ~21 s — the same score as the
740,829 version, at two-thirds of its time, and the heaviest deep hunt (a second wave
that bought two more 19s for ~18 extra seconds) was cut on purpose.

## Run it

```
mkdir -p out
MAKEFUN_INPUT_DIR=<dir with i001..i010/cube.txt> MAKEFUN_OUTPUT_DIR=out node main.ts
```

Node 22 runs `main.ts` directly (plain JavaScript with erasable type annotations only).
Answers land in `out/<id>/solution.txt`.

## Layout

- `main.ts` — the entry point: the staged search described above
- `cube.mjs` — the cubie model and facelet format (cubejs-derived, MIT, see `NOTICE`)
- `twophase.mjs` — the two-phase coordinates, move/pruning tables and search (cubejs-derived, MIT)
- `transforms.mjs` — frame rotations of the facelet string (all 24 rotations) and cubie inversion (original to this entry)
- `LICENSE` / `NOTICE` — MIT licence and upstream attribution
