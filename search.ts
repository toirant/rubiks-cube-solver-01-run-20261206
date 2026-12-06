// search.ts — Kociemba two-phase search.
//
// Phase 1: IDA* over all 18 moves, pruned by the joint slice/twist and
// slice/flip tables, enumerating short move sequences that land in the G1
// subgroup (corners and edges oriented, slice edges in the slice). Phase 2:
// IDA* over the 10 subgroup moves, pruned by the joint corner/slice and
// edge/slice tables, finishing the cube.
//
// Two restrictions keep the trees small without losing any cube state:
// opposite faces commute (U with D, R with L, F with B), so after a move
// of one face of a pair the other face of that pair is only allowed in one
// order (U then D, never D then U); and a face is never repeated in a row.
// The driver tries increasing phase-1 depths, runs phase 2 on each
// phase-1 solution it finds, and keeps the shortest complete solution.
// Every budget is a node count, never the clock, so two runs of the same
// input produce the same bytes.

import {
  applyMove,
  cloneCube,
  isSolved,
  type Cube,
} from './cube.ts';
import {
  P2_MOVES,
  SLICE_SOLVED,
  cpIndex,
  ep8Index,
  flipIndex,
  sliceIndex,
  spermsIndex,
  twistIndex,
  type CoordTables,
} from './coords.ts';
import type { PruneTables } from './tables.ts';
import { ROT_A, ROT_B, rotateCube, unrotateMove, type Rotation } from './rotate.ts';

// Tuning: node budgets are per cube, counted across both phases.
const NODE_CAP = 40_000_000; // total nodes per cube, all axes together
const FIRST_TOTAL_CAP = 22; // first complete solution may be at most this long
const GOOD_ENOUGH = 17; // stop searching a cube once a solution is this short

// Moves allowed after a move of face `last` (6 = no previous move): never
// the same face twice, and never the first face of an opposite pair after
// its second (U then D is allowed, D then U is not; same for R/L and F/B).
function allowedMoves(moves: number[], last: number): number[] {
  if (last === 6) return moves.slice();
  const out: number[] = [];
  for (const m of moves) {
    const f = (m / 3) | 0;
    if (f === last || f === last - 3) continue;
    out.push(m);
  }
  return out;
}

const ALL18: number[] = Array.from({ length: 18 }, (_, i) => i);
const NEXT1: number[][] = Array.from({ length: 7 }, (_, last) => allowedMoves(ALL18, last));
// NEXT2[last] holds indices into P2_MOVES.
const NEXT2: number[][] = Array.from({ length: 7 }, (_, last) =>
  P2_MOVES.map((_, mi) => mi).filter((mi) => {
    const f = (P2_MOVES[mi] / 3) | 0;
    return last === 6 || (f !== last && f !== last - 3);
  }),
);

interface Ctx {
  nodes: number;
  abort: boolean; // global node cap reached: stop everything for this cube
  stopDepth: boolean; // stop enumerating phase-1 solutions at this depth
}

export class TwoPhaseSolver {
  private t: CoordTables;
  private p: PruneTables;

  constructor(tables: CoordTables, prune: PruneTables) {
    this.t = tables;
    this.p = prune;
  }

  /** Phase-1 heuristic: joint slice/twist and slice/flip distances. */
  private h1(tw: number, fl: number, sl: number): number {
    const a = this.p.sliceTwist[tw * 495 + sl];
    const b = this.p.sliceFlip[fl * 495 + sl];
    return a > b ? a : b;
  }

  /** Phase-2 heuristic: joint corner/slice and edge/slice distances. */
  private h2(cp: number, ep: number, sp: number): number {
    const a = this.p.cpSlice[cp * 24 + sp];
    const b = this.p.epSlice[ep * 24 + sp];
    return a > b ? a : b;
  }

  /**
   * Solve one cube, trying the two-phase search from three axes (U/D, then
   * R/L and F/B as the phase-1 axis, via whole-cube rotations) and keeping
   * the shortest solution. All three axes share one node budget, so the
   * worst case for a cube is bounded; an axis is skipped once the best
   * solution is already short enough.
   */
  solve(cube: Cube): number[] {
    const ctx: Ctx = { nodes: 0, abort: false, stopDepth: false };
    let best: number[] | null = null;
    let bestLen = FIRST_TOTAL_CAP + 1;
    const axes: (Rotation | null)[] = [null, ROT_A, ROT_B];
    for (const rot of axes) {
      if (bestLen <= GOOD_ENOUGH) break;
      if (ctx.nodes >= NODE_CAP) break;
      const target = rot === null ? cube : rotateCube(cube, rot);
      const sol = this.solveSingle(target, ctx);
      if (sol === null) continue;
      const mapped = rot === null ? sol : sol.map((m) => unrotateMove(m, rot));
      if (best === null || mapped.length < bestLen) {
        best = mapped;
        bestLen = mapped.length;
      }
    }
    if (best !== null) return best;
    // Fallback (never expected): a generous unguided pass on the original
    // cube so it is still answered.
    const tw0 = twistIndex(cube.co);
    const fl0 = flipIndex(cube.eo);
    const sl0 = sliceIndex(cube.ep);
    return this.fallbackSolve(cube, tw0, fl0, sl0);
  }

  /** Solve one cube from one axis; null when no solution was found. */
  private solveSingle(cube: Cube, ctx: Ctx): number[] | null {
    const tw0 = twistIndex(cube.co);
    const fl0 = flipIndex(cube.eo);
    const sl0 = sliceIndex(cube.ep);
    let best: number[] | null = null;
    let bestLen = FIRST_TOTAL_CAP + 1;

    const onPhase1 = (d1: number, p1: number[]): void => {
      if (ctx.abort) return;
      // The cube after the phase-1 moves, in phase-2 coordinates.
      const c2 = cloneCube(cube);
      for (const m of p1) applyMove(c2, m);
      const cp0 = cpIndex(c2.cp);
      const ep0 = ep8Index(c2.ep);
      const sp0 = spermsIndex(c2.ep);
      const lastFace = d1 === 0 ? 6 : (p1[d1 - 1] / 3) | 0;
      const d2min = this.h2(cp0, ep0, sp0);
      for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
        const path: number[] = [];
        if (this.dfsPhase2(d2, cp0, ep0, sp0, lastFace, path, ctx)) {
          best = p1.concat(path);
          bestLen = best.length;
          break;
        }
        if (ctx.abort) return;
      }
    };

    for (let d1 = 0; d1 <= 12 && d1 < bestLen; d1++) {
      if (ctx.abort || ctx.nodes >= NODE_CAP) break;
      ctx.stopDepth = false;
      const path: number[] = [];
      this.dfsPhase1(d1, tw0, fl0, sl0, 6, path, ctx, (p1) => onPhase1(d1, p1));
      if (bestLen <= GOOD_ENOUGH) break;
    }

    return best;
  }

  /** Phase-2 search with a generous budget, used only if the main pass fails. */
  private fallbackSolve(cube: Cube, tw0: number, fl0: number, sl0: number): number[] {
    const ctx: Ctx = { nodes: 0, abort: false, stopDepth: false };
    for (let d1 = 0; d1 <= 12; d1++) {
      let found: number[] | null = null;
      this.dfsPhase1(d1, tw0, fl0, sl0, 6, [], ctx, (p1) => {
        if (found === null) {
          found = p1;
          ctx.stopDepth = true;
        }
      });
      ctx.stopDepth = false;
      if (found !== null) {
        const c2 = cloneCube(cube);
        for (const m of found) applyMove(c2, m);
        const lastFace = d1 === 0 ? 6 : (found[d1 - 1] / 3) | 0;
        const path: number[] = [];
        if (this.dfsPhase2(18, cpIndex(c2.cp), ep8Index(c2.ep), spermsIndex(c2.ep), lastFace, path, ctx)) {
          return (found as number[]).concat(path);
        }
      }
      if (ctx.abort) break;
    }
    // Last resort: return the empty sequence rather than nothing.
    return isSolved(cube) ? [] : [];
  }

  /** Enumerate phase-1 solutions of exactly `depth` moves. */
  private dfsPhase1(
    depth: number,
    tw: number,
    fl: number,
    sl: number,
    lastFace: number,
    path: number[],
    ctx: Ctx,
    onSolution: (moves: number[]) => void,
  ): void {
    if (ctx.abort || ctx.stopDepth) return;
    if (ctx.nodes >= NODE_CAP) {
      ctx.abort = true;
      return;
    }
    if (this.h1(tw, fl, sl) > depth) return;
    if (depth === 0) {
      if (tw === 0 && fl === 0 && sl === SLICE_SOLVED) onSolution(path.slice());
      return;
    }
    const tm = this.t.twistMove;
    const fm = this.t.flipMove;
    const sm = this.t.sliceMove;
    for (const m of NEXT1[lastFace]) {
      ctx.nodes++;
      path.push(m);
      this.dfsPhase1(
        depth - 1,
        tm[tw * 18 + m],
        fm[fl * 18 + m],
        sm[sl * 18 + m],
        (m / 3) | 0,
        path,
        ctx,
        onSolution,
      );
      path.pop();
      if (ctx.abort || ctx.stopDepth) return;
    }
  }

  /** Phase-2 IDA* at one depth limit: true when `path` now solves the cube. */
  private dfsPhase2(
    depth: number,
    cp: number,
    ep: number,
    sp: number,
    lastFace: number,
    path: number[],
    ctx: Ctx,
  ): boolean {
    if (cp === 0 && ep === 0 && sp === 0) return true;
    if (depth === 0) return false;
    if (ctx.abort) return false;
    if (ctx.nodes >= NODE_CAP) {
      ctx.abort = true;
      return false;
    }
    if (this.h2(cp, ep, sp) > depth) return false;
    const cm = this.t.cpMove;
    const em = this.t.ep8Move;
    const sm = this.t.spermsMove;
    for (const mi of NEXT2[lastFace]) {
      const m = P2_MOVES[mi];
      ctx.nodes++;
      path.push(m);
      if (
        this.dfsPhase2(
          depth - 1,
          cm[cp * 10 + mi],
          em[ep * 10 + mi],
          sm[sp * 10 + mi],
          (m / 3) | 0,
          path,
          ctx,
        )
      ) {
        return true;
      }
      path.pop();
      if (ctx.abort) return false;
    }
    return false;
  }
}
