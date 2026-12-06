// coords.ts — Kociemba coordinates and their move tables.
//
// Phase 1 coordinates (all 18 moves allowed):
//   twist: corner orientation, 3^7 = 2187
//   flip:  edge orientation, 2^11 = 2048
//   slice: positions of the 4 UD-slice edges among the 12 slots, C(12,4) = 495
// Phase 2 coordinates (only U, D quarter/half turns and R, L, F, B half turns):
//   cp:    corner permutation, 8! = 40320
//   ep8:   permutation of the 8 non-slice edges, 8! = 40320
//   sperms: permutation of the 4 slice edges, 4! = 24
//
// Every move table is built by taking a representative cube for each
// coordinate value, applying the move, and re-encoding the result.

import { MOVES, cloneCube, solvedCube, type Cube } from './cube.ts';

// Phase 2 uses 10 moves: U, U2, U', D, D2, D', R2, L2, F2, B2.
export const P2_MOVES: number[] = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

function binom(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  if (k === 0 || k === n) return 1;
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return r;
}

// ---- twist: base-3 digits of the first 7 corner orientations ----
export function twistIndex(co: number[]): number {
  let idx = 0;
  for (let i = 0; i < 7; i++) idx = idx * 3 + co[i];
  return idx;
}

function twistCube(idx: number): Cube {
  const c = solvedCube();
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    c.co[i] = idx % 3;
    sum += c.co[i];
    idx = (idx / 3) | 0;
  }
  c.co[7] = (3 - (sum % 3)) % 3;
  return c;
}

// ---- flip: base-2 digits of the first 11 edge orientations ----
export function flipIndex(eo: number[]): number {
  let idx = 0;
  for (let i = 0; i < 11; i++) idx = idx * 2 + eo[i];
  return idx;
}

function flipCube(idx: number): Cube {
  const c = solvedCube();
  let sum = 0;
  for (let i = 10; i >= 0; i--) {
    c.eo[i] = idx % 2;
    sum += c.eo[i];
    idx = (idx / 2) | 0;
  }
  c.eo[11] = sum % 2;
  return c;
}

// ---- slice: combinadic index of the 4 slice-edge positions ----
// Positions p0 < p1 < p2 < p3 of the slice edges (edges 8..11); the index is
// C(p0,1) + C(p1,2) + C(p2,3) + C(p3,4). Solved = positions 8,9,10,11 -> 494.
export function sliceIndex(ep: number[]): number {
  let idx = 0;
  let k = 0;
  for (let i = 0; i < 12; i++) {
    if (ep[i] >= 8) {
      idx += binom(i, k + 1);
      k++;
    }
  }
  return idx;
}

export const SLICE_SOLVED = 494;

function sliceCube(idx: number): Cube {
  const c = solvedCube();
  // Decode: greedily find the largest position p with C(p, k) <= remaining.
  let remaining = idx;
  const pos: number[] = [];
  for (let k = 4; k >= 1; k--) {
    let p = k - 1;
    while (binom(p + 1, k) <= remaining) p++;
    pos.push(p);
    remaining -= binom(p, k);
  }
  pos.sort((a, b) => a - b);
  // Place slice edges 8..11 at those positions; the other edges keep order.
  const others = [0, 1, 2, 3, 4, 5, 6, 7];
  let oi = 0;
  for (let i = 0; i < 12; i++) {
    if (pos.includes(i)) c.ep[i] = 8 + pos.indexOf(i);
    else c.ep[i] = others[oi++];
  }
  return c;
}

// ---- corner permutation: factorial number system ----
export function cpIndex(cp: number[]): number {
  let idx = 0;
  for (let i = 0; i < 8; i++) {
    let smaller = 0;
    for (let j = i + 1; j < 8; j++) if (cp[j] < cp[i]) smaller++;
    idx += smaller * FACT[7 - i];
  }
  return idx;
}

function cpCube(idx: number): Cube {
  const c = solvedCube();
  const avail = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = 0; i < 8; i++) {
    const f = FACT[7 - i];
    const q = (idx / f) | 0;
    idx -= q * f;
    c.cp[i] = avail.splice(q, 1)[0];
  }
  return c;
}

// ---- ep8: permutation of the 8 non-slice edges (values 0..7 in slots 0..7) ----
export function ep8Index(ep: number[]): number {
  let idx = 0;
  for (let i = 0; i < 8; i++) {
    let smaller = 0;
    for (let j = i + 1; j < 8; j++) if (ep[j] < ep[i]) smaller++;
    idx += smaller * FACT[7 - i];
  }
  return idx;
}

function ep8Cube(idx: number): Cube {
  const c = solvedCube();
  const avail = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = 0; i < 8; i++) {
    const f = FACT[7 - i];
    const q = (idx / f) | 0;
    idx -= q * f;
    c.ep[i] = avail.splice(q, 1)[0];
  }
  return c;
}

// ---- slice permutation: permutation of the 4 slice edges in slots 8..11 ----
export function spermsIndex(ep: number[]): number {
  let idx = 0;
  for (let i = 0; i < 4; i++) {
    let smaller = 0;
    for (let j = i + 1; j < 4; j++) if (ep[8 + j] < ep[8 + i]) smaller++;
    idx += smaller * FACT[3 - i];
  }
  return idx;
}

function spermsCube(idx: number): Cube {
  const c = solvedCube();
  const avail = [8, 9, 10, 11];
  for (let i = 0; i < 4; i++) {
    const f = FACT[3 - i];
    const q = (idx / f) | 0;
    idx -= q * f;
    c.ep[8 + i] = avail.splice(q, 1)[0];
  }
  return c;
}

// ---- move tables: table[coord * nMoves + move] = resulting coordinate ----
function buildTable(
  size: number,
  moves: number[],
  representative: (idx: number) => Cube,
  encode: (c: Cube) => number,
): Int32Array {
  const table = new Int32Array(size * moves.length);
  for (let idx = 0; idx < size; idx++) {
    for (let mi = 0; mi < moves.length; mi++) {
      const c = cloneCube(representative(idx));
      const mv = MOVES[moves[mi]];
      // apply the move: c = c * mv
      const cp = new Array(8);
      const co = new Array(8);
      const ep = new Array(12);
      const eo = new Array(12);
      for (let i = 0; i < 8; i++) {
        cp[i] = c.cp[mv.cp[i]];
        co[i] = (c.co[mv.cp[i]] + mv.co[i]) % 3;
      }
      for (let i = 0; i < 12; i++) {
        ep[i] = c.ep[mv.ep[i]];
        eo[i] = (c.eo[mv.ep[i]] + mv.eo[i]) % 2;
      }
      c.cp = cp;
      c.co = co;
      c.ep = ep;
      c.eo = eo;
      table[idx * moves.length + mi] = encode(c);
    }
  }
  return table;
}

const ALL18: number[] = Array.from({ length: 18 }, (_, i) => i);

/** All coordinate move tables, built once at startup. */
export interface CoordTables {
  twistMove: Int32Array;
  flipMove: Int32Array;
  sliceMove: Int32Array;
  cpMove: Int32Array;
  ep8Move: Int32Array;
  spermsMove: Int32Array;
}

export function buildCoordTables(): CoordTables {
  return {
    twistMove: buildTable(2187, ALL18, twistCube, (c) => twistIndex(c.co)),
    flipMove: buildTable(2048, ALL18, flipCube, (c) => flipIndex(c.eo)),
    sliceMove: buildTable(495, ALL18, sliceCube, (c) => sliceIndex(c.ep)),
    cpMove: buildTable(40320, P2_MOVES, cpCube, (c) => cpIndex(c.cp)),
    ep8Move: buildTable(40320, P2_MOVES, ep8Cube, (c) => ep8Index(c.ep)),
    spermsMove: buildTable(24, P2_MOVES, spermsCube, (c) => spermsIndex(c.ep)),
  };
}
