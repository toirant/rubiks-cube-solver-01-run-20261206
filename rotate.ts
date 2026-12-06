// rotate.ts — whole-cube rotations, for searching the two-phase algorithm
// from a different axis.
//
// The phase-1 subgroup is tied to the U/D axis: only U and D may turn a
// quarter in phase 2. A cube that is awkward on the U/D axis can be easy on
// the R/L or F/B axis, so the solver tries the cube rotated so that another
// axis plays the role of U/D, solves the rotated cube, and maps the moves
// back. A rotation is a proper 3D rotation of the cube; it is applied to
// the facelet string by 3D coordinates, which keeps every cubie's
// orientation right, and a move of a face in the rotated frame is the same
// turn of the face that rotation took there.

import { fromFacelets, toFacelets, type Cube } from './cube.ts';

// Face normals, row directions and column directions for faces U, R, F, D,
// L, B. A facelet's 3D position is normal + (row - 1) * rowDir +
// (col - 1) * colDir, with row and col 0..2 in the facelet string's order.
const NORMALS: number[][] = [
  [0, 1, 0], // U
  [1, 0, 0], // R
  [0, 0, 1], // F
  [0, -1, 0], // D
  [-1, 0, 0], // L
  [0, 0, -1], // B
];
const ROW_DIRS: number[][] = [
  [0, 0, 1],
  [0, -1, 0],
  [0, -1, 0],
  [0, 0, -1],
  [0, -1, 0],
  [0, -1, 0],
];
const COL_DIRS: number[][] = [
  [1, 0, 0],
  [0, 0, -1],
  [1, 0, 0],
  [1, 0, 0],
  [0, 0, 1],
  [-1, 0, 0],
];

/** A facelet is a sticker of a cubie: it is identified by the cubie's 3D
 * position and the face the sticker is on (the two stickers of one edge
 * share a cubie position but sit on different faces). A rotation moves the
 * cubie to R(position) and its sticker to the face R(face). */

/** Cubie position of each of the 54 facelet slots. */
const FACELET_POS: number[][] = [];
for (let f = 0; f < 6; f++) {
  for (let i = 0; i < 9; i++) {
    const row = (i / 3) | 0;
    const col = i % 3;
    FACELET_POS.push([
      NORMALS[f][0] + (row - 1) * ROW_DIRS[f][0] + (col - 1) * COL_DIRS[f][0],
      NORMALS[f][1] + (row - 1) * ROW_DIRS[f][1] + (col - 1) * COL_DIRS[f][1],
      NORMALS[f][2] + (row - 1) * ROW_DIRS[f][2] + (col - 1) * COL_DIRS[f][2],
    ]);
  }
}

/** Face of each of the 54 facelet slots. */
const FACELET_FACE: number[] = [];
for (let f = 0; f < 6; f++) for (let i = 0; i < 9; i++) FACELET_FACE.push(f);

type Vec3 = [number, number, number];

export interface Rotation {
  /** perm[old] = new: the facelet at slot `old` moves to slot `perm[old]`. */
  perm: number[];
  /**
   * invFace[G] = the face in the original cube that a turn of face G in the
   * rotated cube corresponds to (same power, same clockwise sense).
   */
  invFace: number[];
  /**
   * faceMap[F] = the face the rotation takes face F to. After the facelets
   * are permuted, each face's centre shows the colour of the face that
   * rotated into it; renaming every colour c to faceMap[c] puts the centres
   * back in place, which is what the cubie model needs.
   */
  faceMap: number[];
}

function makeRotation(rot: (v: Vec3) => Vec3): Rotation {
  const keyOf = (pos: number[], face: number): string =>
    `${pos[0]},${pos[1]},${pos[2]},${face}`;
  const indexByKey = new Map<string, number>();
  for (let i = 0; i < 54; i++) indexByKey.set(keyOf(FACELET_POS[i], FACELET_FACE[i]), i);
  // Face map: face F (normal n) moves to the face whose normal is rot(n).
  const normalToFace = new Map<string, number>();
  NORMALS.forEach((n, i) => normalToFace.set(keyOf(n, -1), i));
  const faceMap = NORMALS.map((n) => {
    const r = rot(n as Vec3);
    const f = normalToFace.get(keyOf(r, -1));
    if (f === undefined) throw new Error('rotation maps a face off the cube');
    return f;
  });
  const perm = new Array(54);
  for (let old = 0; old < 54; old++) {
    const [x, y, z] = FACELET_POS[old] as Vec3;
    const [nx, ny, nz] = rot([x, y, z]);
    const next = indexByKey.get(keyOf([nx, ny, nz], faceMap[FACELET_FACE[old]]));
    if (next === undefined) throw new Error('rotation maps a facelet off the cube');
    perm[old] = next;
  }
  const invFace = new Array(6);
  for (let f = 0; f < 6; f++) invFace[faceMap[f]] = f;
  return { perm, invFace, faceMap };
}

/** 90 degrees clockwise about the F axis, as seen looking at F. U/D axis becomes R/L. */
export const ROT_A = makeRotation(([x, y, z]) => [y, -x, z]);
/** 90 degrees clockwise about the R axis, as seen looking at R. U/D axis becomes F/B. */
export const ROT_B = makeRotation(([x, y, z]) => [x, -z, y]);

/** The cube as seen after the whole cube is turned by `rot`. */
export function rotateCube(cube: Cube, rot: Rotation): Cube {
  const s = toFacelets(cube);
  const out = new Array(54);
  for (let old = 0; old < 54; old++) out[rot.perm[old]] = s[old];
  // Rename colours by the face map so the centres sit in their own faces.
  const renamed = out.map((ch) => 'URFDLB'[rot.faceMap['URFDLB'.indexOf(ch)]]).join('');
  const c = fromFacelets(renamed);
  if (c === null) throw new Error('rotation produced an invalid cube');
  return c;
}

/** A move in the rotated frame as the same turn in the original frame. */
export function unrotateMove(m: number, rot: Rotation): number {
  return rot.invFace[(m / 3) | 0] * 3 + (m % 3);
}
