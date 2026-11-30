// Rubik's Cube solver for make.fun's rubiks-cube-solver-01: a staged, multi-frame two-phase search.
//
// Strategy (all deterministic — budgets are node counts, never the clock; no randomness, no I/O
// beyond /input and /output, so two executions write identical bytes):
//   Stage 1: Kociemba two-phase (cubejs-derived, see NOTICE) stopped at its first solution of at
//            most 22 moves — the same answer make.fun's house baseline gives. Every cube is answered.
//   Stage 2: improvement trials. The cube is re-expressed in all 24 rotation frames, and each frame
//            is solved both as-is and as its cubie inverse (a solution of the inverse cube inverts
//            to a solution of the cube). Different frames decompose differently, so a length one
//            frame cannot reach another often can. Every trial searches only for solutions strictly
//            shorter than the incumbent; the shortest solution that verifiably solves the original
//            cube wins. The three axis frames run first on every cube; cubes still at 18+ after
//            that earn the remaining frames, all under one global node budget for the whole set.
//
// The two-phase search itself prunes phase 1 with three exact projection distances (slice x flip,
// slice x twist, and flip x twist), which reaches several times deeper per node than the classic
// two tables alone.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { ROT, ROTATIONS, rotateFacelets, unrotateMoves, inverseCube, invertMoves } from './transforms.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const TRIAL_BUDGET = 5000000;
const AXIS_TRIALS = 6; // the identity frame and the two axis frames, forward + inverse
const DEEP_TRIALS = 30; // cubes still long after the axis trials earn frames up to this many
const GLOBAL_NODE_CAP = 480000000; // improvement nodes across the whole set
const isId = (M: number[]): boolean => M[0] === 1 && M[4] === 1 && M[8] === 1 && M[1] === 0 && M[3] === 0 && M[2] === 0 && M[6] === 0 && M[5] === 0 && M[7] === 0;

/** The 48 trials of one cube in their fixed order: the three axis frames first (the identity
 *  frame, then the frames that move the two-phase axis onto the other two axes), then every
 *  remaining rotation; forward before inverse within each frame. */
function trialsOf(facelets: string, orig: Cube): { cube: Cube; map: (m: number[]) => number[] }[] {
  const head = [ROT.id, ROT.x90, ROT.z90];
  const rest = ROTATIONS.filter((M) => !head.some((H) => H.every((v, i) => v === M[i])));
  const trials: { cube: Cube; map: (m: number[]) => number[] }[] = [];
  for (const M of [...head, ...rest]) {
    const rotCube = isId(M) ? orig : Cube.fromFacelets(rotateFacelets(facelets, M));
    if (rotCube === null) continue;
    trials.push({ cube: rotCube, map: (m) => (isId(M) ? m : unrotateMoves(m, M)) });
    trials.push({ cube: inverseCube(rotCube), map: (m) => (isId(M) ? invertMoves(m) : unrotateMoves(invertMoves(m), M)) });
  }
  return trials;
}

let globalSpent = 0;

function improve(orig: Cube, trials: { cube: Cube; map: (m: number[]) => number[] }[], best: number[], from: number, to: number, cap: number): number[] {
  let spent = 0;
  for (let v = from; v < Math.min(to, trials.length); v++) {
    if (best.length <= 16 || spent >= cap || globalSpent >= GLOBAL_NODE_CAP) break;
    const { moves, nodes } = solve(trials[v].cube, { maxLength: best.length - 1, nodes: TRIAL_BUDGET, first: false });
    globalSpent += nodes;
    spent += nodes;
    if (moves) {
      const mapped = trials[v].map(moves);
      // Keep a mapped trial only if it really solves the original cube and is shorter.
      if (mapped.length < best.length && orig.clone().apply(mapped).isSolved()) best = mapped;
    }
  }
  return best;
}

initTables();
const jobs: { id: string; orig: Cube; trials: { cube: Cube; map: (m: number[]) => number[] }[]; best: number[] }[] = [];
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const orig = Cube.fromFacelets(facelets);
  if (orig === null) throw new Error('cube.txt names no cube');
  const first = solve(orig, { maxLength: 22, first: true }).moves;
  if (!first) { // cannot happen for a drawn cube; answer empty rather than crash the set
    mkdirSync(join(O, id), { recursive: true });
    writeFileSync(join(O, id, 'solution.txt'), '\n');
    continue;
  }
  jobs.push({ id, orig, trials: trialsOf(facelets, orig), best: first });
}
for (const job of jobs) job.best = improve(job.orig, job.trials, job.best, 0, AXIS_TRIALS, Infinity);
// Deep pass, shortest incumbents first (a move saved there is worth the most): cubes at 18 earn
// up to 70M extra nodes in the remaining frames, cubes at 19+ up to 75M, all under the global cap.
const deepJobs = jobs.filter((j) => j.best.length >= 18).sort((a, b) => a.best.length - b.best.length || (a.id < b.id ? -1 : 1));
for (const job of deepJobs) {
  job.best = improve(job.orig, job.trials, job.best, AXIS_TRIALS, DEEP_TRIALS, job.best.length === 18 ? 70000000 : 75000000);
}
for (const job of jobs) {
  mkdirSync(join(O, job.id), { recursive: true });
  writeFileSync(join(O, job.id, 'solution.txt'), job.best.map(moveName).join(' ') + '\n');
}
