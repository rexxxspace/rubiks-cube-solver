// Facelet-coordinate rotations + cubie inverse, for multi-axis / inverse two-phase trials.
import { Cube, FACES } from './cube.mjs';

// Coordinates: x=R, y=U, z=F. Each facelet: position p (on unit cube) + outward normal n.
function faceletCoord(faceIdx, r, c) {
  switch (faceIdx) {
    case 0: return { p: [c - 1, 1, r - 1], n: [0, 1, 0] };        // U: top row = B
    case 1: return { p: [1, 1 - r, 1 - c], n: [1, 0, 0] };        // R: left col = F
    case 2: return { p: [c - 1, 1 - r, 1], n: [0, 0, 1] };        // F
    case 3: return { p: [c - 1, -1, 1 - r], n: [0, -1, 0] };      // D: top row = F
    case 4: return { p: [-1, 1 - r, c - 1], n: [-1, 0, 0] };      // L: left col = B
    case 5: return { p: [1 - c, 1 - r, -1], n: [0, 0, -1] };      // B: left col = R
  }
}
function coordIndex(p, n) {
  const faceIdx = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]]
    .findIndex((v) => v[0] === n[0] && v[1] === n[1] && v[2] === n[2]);
  let r, c;
  switch (faceIdx) {
    case 0: r = p[2] + 1; c = p[0] + 1; break;
    case 1: r = 1 - p[1]; c = 1 - p[2]; break;
    case 2: r = 1 - p[1]; c = p[0] + 1; break;
    case 3: r = 1 - p[2]; c = p[0] + 1; break;
    case 4: r = 1 - p[1]; c = p[2] + 1; break;
    case 5: r = 1 - p[1]; c = 1 - p[0]; break;
  }
  return faceIdx * 9 + r * 3 + c;
}
const COORDS = [];
for (let f = 0; f < 6; f++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) COORDS.push(faceletCoord(f, r, c));

// Proper rotation matrices (row-major, applied to column vectors).
export const ROT = {
  id: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  x90: [1, 0, 0, 0, 0, -1, 0, 1, 0],   // y->z, z->-y : UD axis becomes FB axis
  z90: [0, -1, 0, 1, 0, 0, 0, 0, 1],  // x->y, y->-x : UD axis becomes RL axis
};

/** All 24 proper rotation matrices (signed permutation matrices of determinant +1), in a fixed
 *  order with the identity first. Each one re-expresses the cube with a different face as U, and
 *  the two-phase search finds different solutions in different frames. */
export const ROTATIONS = (() => {
  const det = (M) => M[0] * (M[4] * M[8] - M[5] * M[7]) - M[1] * (M[3] * M[8] - M[5] * M[6]) + M[2] * (M[3] * M[7] - M[4] * M[6]);
  const out = [];
  for (const p of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    for (let s = 0; s < 8; s++) {
      const M = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      for (let r = 0; r < 3; r++) M[r * 3 + p[r]] = (s >> r) & 1 ? -1 : 1;
      if (det(M) === 1) out.push(M);
    }
  }
  return out;
})();
const applyM = (M, v) => [
  M[0] * v[0] + M[1] * v[1] + M[2] * v[2],
  M[3] * v[0] + M[4] * v[1] + M[5] * v[2],
  M[6] * v[0] + M[7] * v[1] + M[8] * v[2],
];
const transpose = (M) => [M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]];

const FACE_NORMALS = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]]; // U R F D L B

/** Rotate a facelet string by matrix M (stickers move with the cube), then rename colours so the
 *  centres are back at their standard faces: colour c becomes the face R moves c's home face to.
 *  The result is the same physical cube re-expressed with a different face as "U" — a valid
 *  standard facelet string (Cube.fromFacelets accepts it). */
export function rotateFacelets(s, M) {
  const out = new Array(54);
  for (let i = 0; i < 54; i++) {
    const { p, n } = COORDS[i];
    const home = applyM(M, FACE_NORMALS[FACES.indexOf(s[i])]);
    const renamed = FACES[FACE_NORMALS.findIndex((v) => v[0] === home[0] && v[1] === home[1] && v[2] === home[2])];
    out[coordIndex(applyM(M, p), applyM(M, n))] = renamed;
  }
  return out.join('');
}

/** Map a solution found in the rotated frame back to the original frame. */
export function unrotateMoves(moves, M, flipPower = false) {
  const Minv = transpose(M);
  return moves.map((m) => {
    const face = (m / 3) | 0, pow = m % 3;
    const n = COORDS[face * 9 + 4].n;
    const back = applyM(Minv, n);
    const f2 = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]]
      .findIndex((v) => v[0] === back[0] && v[1] === back[1] && v[2] === back[2]);
    const p2 = flipPower ? (pow === 1 ? 1 : 2 - pow) : pow;
    return f2 * 3 + p2;
  });
}

/** Reflection through the R-L plane (x -> -x): an improper symmetry (det -1). */
export const MIRROR_X = [-1, 0, 0, 0, 1, 0, 0, 0, 1];
export const ROTX180 = [1, 0, 0, 0, -1, 0, 0, 0, -1];
export const ROTZ180 = [-1, 0, 0, 0, -1, 0, 0, 0, 1];

/** Cubie-level inverse of a Cube. */
export function inverseCube(cube) {
  const inv = new Cube();
  for (let i = 0; i < 8; i++) inv.cp[cube.cp[i]] = i;
  // X.co[to] = -C.co[cp^-1[to]] (mod 3), and inv.cp[to] IS cp^-1[to]
  for (let to = 0; to < 8; to++) inv.co[to] = (3 - (cube.co[inv.cp[to]] % 3)) % 3;
  for (let i = 0; i < 12; i++) inv.ep[cube.ep[i]] = i;
  for (let to = 0; to < 12; to++) inv.eo[to] = cube.eo[inv.ep[to]] % 2;
  return inv;
}

/** Invert a move sequence: reverse order, quarter<->counter-quarter, half stays. */
export function invertMoves(moves) {
  return moves.slice().reverse().map((m) => {
    const face = (m / 3) | 0, pow = m % 3;
    return face * 3 + (pow === 1 ? 1 : pow === 0 ? 2 : 0);
  });
}
export { FACES };
