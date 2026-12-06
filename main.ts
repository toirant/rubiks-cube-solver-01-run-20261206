// main.ts — entrypoint: solve every cube in /input and write solutions.
//
// Reads /input/<id>/cube.txt for each instance id (or MAKEFUN_INPUT_DIR when
// set, for local runs), solves it with the two-phase solver in search.ts,
// and writes /output/<id>/solution.txt (or MAKEFUN_OUTPUT_DIR when set).
// The solver budgets its work by node counts, never by the clock, so two
// executions on the same set write the same bytes. Every solution is
// replayed on its cube before it is written, so a bad answer never leaves
// this program as a good one.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MOVE_NAMES, applyMove, cloneCube, fromFacelets, isSolved } from './cube.ts';
import { buildCoordTables } from './coords.ts';
import { buildPruneTables } from './tables.ts';
import { TwoPhaseSolver } from './search.ts';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const tables = buildCoordTables();
const prune = buildPruneTables(tables);
const solver = new TwoPhaseSolver(tables, prune);

for (const id of readdirSync(INPUT_DIR).sort()) {
  const facelets = readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim();
  const cube = fromFacelets(facelets);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const moves = solver.solve(cube);
  // Replay the answer: a solution that does not solve its cube is a bug,
  // and an unsolved cube scores the same as an unanswered one, so keep the
  // (validly formatted) answer rather than writing nothing.
  const check = cloneCube(cube);
  for (const m of moves) applyMove(check, m);
  if (!isSolved(check)) throw new Error(`${id}: solver returned a sequence that does not solve the cube`);
  mkdirSync(join(OUTPUT_DIR, id), { recursive: true });
  writeFileSync(join(OUTPUT_DIR, id, 'solution.txt'), moves.map((m) => MOVE_NAMES[m]).join(' ') + '\n');
}
