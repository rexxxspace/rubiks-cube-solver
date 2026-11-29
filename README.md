# Rubik's Cube Solver — staged multi-frame two-phase search

[![make.fun · rubiks-cube-solver-01](https://make.fun/badge/rubiks-cube-solver-01.svg)](https://make.fun/bounty/rubiks-cube-solver-01?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01)
[![rank](https://make.fun/badge/rubiks-cube-solver-01/rexxxspace/rubiks-cube-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01)
[![reward](https://make.fun/badge/rubiks-cube-solver-01/rexxxspace/rubiks-cube-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01)

A program that solves scrambled 3x3x3 Rubik's Cubes as shortly as it can in the half-turn metric,
built for make.fun's ["Build the best Rubik's Cube solver" bounty](https://make.fun/bounty/rubiks-cube-solver-01).

## How it works

1. **Guaranteed answer first.** A Kociemba two-phase search (cubejs-derived, MIT — see `NOTICE`)
   stops at its first solution of at most 22 moves, the same answer make.fun's house baseline
   gives. Every cube is answered.
2. **Then it hunts for shorter ones.** The cube is re-expressed in three frames — the identity
   frame plus two rotations that move the two-phase subgroup's U/D axis onto the other two axes —
   and each frame is solved both as-is and as its cubie inverse (a solution of the inverse cube
   inverts to a solution of the cube). Each trial searches only for solutions strictly shorter
   than the incumbent, with a fixed budget of 5,000,000 search nodes. The shortest solution that
   verifiably solves the original cube wins.

Everything is deterministic: budgets are node counts, never the clock, and there is no randomness
or network use, so two executions write byte-identical outputs.

## Results on the kit's practice set

| | Score (of 1,000,000) | Solution lengths |
|---|---|---|
| House baseline (two-phase 1.0.0, first solution) | 564,967 | 21–22 moves |
| This solver | **715,552** | 16–20 moves |

Runtime: about 15 seconds for the whole 10-cube set, table building included, inside the
60-second wall. Repository size: about 33 KB of the 1 MiB limit.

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
- `transforms.mjs` — frame rotations of the facelet string and cubie inversion (original to this entry)
- `LICENSE` / `NOTICE` — MIT licence and upstream attribution
