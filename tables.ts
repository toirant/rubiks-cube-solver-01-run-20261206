// tables.ts — combined pruning tables: exact distances from solved in a pair
// of coordinates at once, computed once at startup by breadth-first search.
//
// A single coordinate's distance is a weak guide: the phase-1 tree it leaves
// is far too big to search. The joint distance of two coordinates at once
// (slice with twist, slice with flip, corner permutation with slice
// permutation, edge permutation with slice permutation) is exact in that
// joint space, so it never overestimates the moves still needed, and it
// prunes the search hard enough to be practical. All four tables together
// are about 4 MB; they are built here at startup, never shipped in the repo.

import type { CoordTables } from './coords.ts';
import { SLICE_SOLVED } from './coords.ts';

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_SLICE = 495;
const N_CP = 40320;
const N_EP = 40320;
const N_SP = 24;

/**
 * Joint BFS: distances from (startA, startB) over the move tables of two
 * coordinates. The joint index is a * sizeB + b; a transition applies one
 * move to each coordinate's table. Distances are exact in the joint space.
 */
function bfsJoint(
  sizeA: number,
  sizeB: number,
  nMoves: number,
  moveA: Int32Array,
  moveB: Int32Array,
  startA: number,
  startB: number,
): Int8Array {
  const size = sizeA * sizeB;
  const dist = new Int8Array(size).fill(-1);
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  const start = startA * sizeB + startB;
  dist[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const cur = queue[head++];
    const a = (cur / sizeB) | 0;
    const b = cur % sizeB;
    const d = dist[cur];
    const baseA = a * nMoves;
    const baseB = b * nMoves;
    for (let m = 0; m < nMoves; m++) {
      const nxt = moveA[baseA + m] * sizeB + moveB[baseB + m];
      if (dist[nxt] < 0) {
        dist[nxt] = d + 1;
        queue[tail++] = nxt;
      }
    }
  }
  return dist;
}

export interface PruneTables {
  /** sliceTwist[twist * 495 + slice]: phase-1 distance, twist with slice. */
  sliceTwist: Int8Array;
  /** sliceFlip[flip * 495 + slice]: phase-1 distance, flip with slice. */
  sliceFlip: Int8Array;
  /** cpSlice[cp * 24 + sperms]: phase-2 distance, corners with slice perm. */
  cpSlice: Int8Array;
  /** epSlice[ep8 * 24 + sperms]: phase-2 distance, UD edges with slice perm. */
  epSlice: Int8Array;
}

export function buildPruneTables(t: CoordTables): PruneTables {
  return {
    sliceTwist: bfsJoint(N_TWIST, N_SLICE, 18, t.twistMove, t.sliceMove, 0, SLICE_SOLVED),
    sliceFlip: bfsJoint(N_FLIP, N_SLICE, 18, t.flipMove, t.sliceMove, 0, SLICE_SOLVED),
    cpSlice: bfsJoint(N_CP, N_SP, 10, t.cpMove, t.spermsMove, 0, 0),
    epSlice: bfsJoint(N_EP, N_SP, 10, t.ep8Move, t.spermsMove, 0, 0),
  };
}
