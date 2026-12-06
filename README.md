# Rubik's Cube solver — make.fun bounty `rubiks-cube-solver-01-run-20261206`

[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)

A solver for the [make.fun bounty](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206):
one program answers 10 scrambled 3×3×3 cubes, each scored by how short its
solution is against par (the scramble length less two). It must beat
make.fun's own two-phase 1.0.0 house baseline to take a place.

## Approach

Herbert Kociemba's two-phase algorithm, written from scratch in TypeScript:

- **Cubie model** (`cube.ts`) — corner/edge permutation and orientation, the
  18 face turns, and the 54-letter facelet string.
- **Coordinates** (`coords.ts`) — twist (3⁷), flip (2¹¹), UD-slice positions
  (C(12,4)), corner and edge permutations (8!), slice permutation (4!), with
  a move table for each, built at startup.
- **Pruning tables** (`tables.ts`) — exact distances from solved in *pairs*
  of coordinates at once (slice×twist, slice×flip, corner×slice,
  edge×slice), by breadth-first search. A single coordinate's distance is
  too weak a guide; the joint distance prunes the search hard enough to
  find short solutions.
- **Search** (`search.ts`) — IDA* phase 1 over all 18 moves into the G1
  subgroup, then IDA* phase 2 over the 10 subgroup moves. Opposite faces
  commute, so after a move of one face of a pair the other face is only
  allowed in one order (U then D, never D then U), which kills duplicate
  sequences. The driver tries increasing phase-1 depths and keeps the
  shortest complete solution.
- **Three axes** (`rotate.ts`) — the same search is run with the cube
  rotated so R/L and then F/B play the role of U/D, and the shortest of the
  three is kept. Rotations are computed from 3D coordinates, so every
  cubie's orientation stays right.
- **Determinism** — every budget is a node count (40M nodes per cube across
  all axes), never the clock, so two executions write the same bytes. Each
  solution is replayed on its cube before it is written.

No lookup tables are shipped: everything is built at startup, so the whole
repository is about 32 KB.

## Local result (practice set)

| | score (of 1,000,000) |
|---|---|
| This entry | **692,470** |
| House baseline (two-phase 1.0.0) | 585,405 |

Solutions on the practice set are 18–20 moves (par 14–16). Slowest
execution 18.7 s of the 60 s wall budget, and the two executions reproduce
byte for byte. Verified with the kit's own grader:

```
node cli/makefun.mjs grade-local --kit . --bot <this repo> --driver process
```

## Run it

```
# practice set, from the kit directory
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Node 22+ (the grader runs Node 22.23.4). No dependencies, no network.
