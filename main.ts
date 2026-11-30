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
//            cube wins. The three axis frames run first on every cube. Then two deep waves, all
//            under one global node budget for the whole set:
//              Wave 1 (cheap steps first): cubes still at 18+, shortest incumbents first, run the
//                next frames at the axis budget. A point saved on a short solution is worth the
//                most, and these finds are the cheapest, so a modest wave budget serves them
//                before anything else.
//              Wave 2 (heavy hunt): cubes still at 19+, longest incumbents first, restart from
//                the first frame at a much larger per-trial budget. Some lengths only surface
//                deep inside a trial's search, past where the axis budget cuts it off; this wave
//                pays for those. Once a cube improves, it gets only a short tail of extra nodes
//                before the budget moves on — the next length is exponentially harder.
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
const WAVE1_TRIALS = 30; // wave 1 continues into the frame list up to this many trials
const WAVE1_CAP = 70000000; // per-cube node cap in wave 1
const WAVE1_BUDGET = 150000000; // total nodes wave 1 may spend across the set
const WAVE2_TRIALS = 24; // wave 2 restarts at the first frame and covers this many trials
const WAVE2_BUDGET = 8000000; // per-trial node budget in wave 2
const WAVE2_CAP_LONG = 200000000; // per-cube node cap in wave 2 for cubes at 20+
const WAVE2_CAP = 100000000; // per-cube node cap in wave 2 for cubes at 19
const WAVE2_TAIL = 48000000; // nodes a cube may spend in wave 2 after its first improvement there
const GLOBAL_NODE_CAP = 720000000; // improvement nodes across the whole set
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

function improve(orig: Cube, trials: { cube: Cube; map: (m: number[]) => number[] }[], best: number[], from: number, to: number, cap: number, budget: number = TRIAL_BUDGET, tail: number = Infinity, stop: () => boolean = () => false): number[] {
  let spent = 0;
  let improvedAt: number | null = null;
  for (let v = from; v < Math.min(to, trials.length); v++) {
    if (best.length <= 16 || spent >= cap || globalSpent >= GLOBAL_NODE_CAP || stop()) break;
    if (improvedAt !== null && spent >= improvedAt + tail) break;
    const { moves, nodes } = solve(trials[v].cube, { maxLength: best.length - 1, nodes: budget, first: false });
    globalSpent += nodes;
    spent += nodes;
    if (moves) {
      const mapped = trials[v].map(moves);
      // Keep a mapped trial only if it really solves the original cube and is shorter.
      if (mapped.length < best.length && orig.clone().apply(mapped).isSolved()) {
        best = mapped;
        if (improvedAt === null) improvedAt = spent;
      }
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
// Wave 1, shortest incumbents first (a move saved there is worth the most and costs the least):
// cubes at 18+ continue into the next frames at the axis budget, under a shared wave budget.
const wave1Start = globalSpent;
const wave1Jobs = jobs.filter((j) => j.best.length >= 18).sort((a, b) => a.best.length - b.best.length || (a.id < b.id ? -1 : 1));
for (const job of wave1Jobs) {
  job.best = improve(job.orig, job.trials, job.best, AXIS_TRIALS, WAVE1_TRIALS, WAVE1_CAP, TRIAL_BUDGET, Infinity, () => globalSpent - wave1Start >= WAVE1_BUDGET);
}
// Wave 2, longest incumbents first: cubes still at 19+ restart from the first frame at the heavy
// per-trial budget, chasing lengths that hide deep inside a trial's search.
const wave2Jobs = jobs.filter((j) => j.best.length >= 19).sort((a, b) => b.best.length - a.best.length || (a.id < b.id ? -1 : 1));
for (const job of wave2Jobs) {
  job.best = improve(job.orig, job.trials, job.best, 0, WAVE2_TRIALS, job.best.length >= 20 ? WAVE2_CAP_LONG : WAVE2_CAP, WAVE2_BUDGET, WAVE2_TAIL);
}
for (const job of jobs) {
  mkdirSync(join(O, job.id), { recursive: true });
  writeFileSync(join(O, job.id, 'solution.txt'), job.best.map(moveName).join(' ') + '\n');
}
