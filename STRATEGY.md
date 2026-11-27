# Strategy — diff-speed-01-run-20261126

## The bounty

Write a faster drop-in for make.fun's own makefun-diff 1.0.0. Every answer
must be byte-identical to the reference on every case; only then does CPU
time count. $100 total, 10 paid places at $10 each. 4 cases per set,
20,000–40,000 lines per text, 1,200–2,000 changed lines, so the edit
distance D is ~3,500–4,000 and the Myers search visits ~D² ≈ 14M
diagonals per case. The final set is drawn from drand round 34376552.

## The measured edge

The reference spends its time allocating one path object per diagonal per
edit distance (jsdiff's linked-list `bestPath`), plus a fresh object per
snake step. On this machine the house baseline takes ~1,440 ms per
practice set; this entry takes ~470 ms — **~3.1× faster** — measured
side by side with `node tests/bench.mjs` (process CPU time, median of 7
reps). Per case: ~110–130 ms vs the baseline's ~335–390 ms.

## The approach (own recipe)

Same rule, faster machinery — the search is the reference's search step
for step, including its edge guards and its deletion-wins-ties tie-break,
so the script found is the reference's script exactly:

- **Intern lines to integer ids** once per case (one Map for both texts),
  so the search compares integers instead of strings.
- **Typed-array Myers**: the furthest x per diagonal lives in
  `Int32Array`s, one per edit distance d, stored as x + 2 (a fresh array
  is all zeros, and 0 means "no path"). No object is allocated inside the
  search loop.
- **Backtrack from the stored V history** instead of carrying path objects.
- **Edge diagonals hoisted** out of the inner loop (k = −d has only an
  insertion candidate, k = d only a deletion), so the interior loop needs
  no bounds checks.
- Prefix/suffix trim on id arrays before the search, as the reference does.

## Tried and dropped

- **One flat Int32Array for the whole V trace** (level d at [d², (d+1)²)):
  measured 2.2–2.4× instead of 3.1× — the single 67 MB array was slower
  than per-level arrays, with or without a local alias. Reverted.
- **Public drop-ins as the entry** (@libs-jd/diff-fast, imara-diff,
  fast-myers-diff): the house already ran jsdiff-patch and diff-fast and
  each misses the gate — jsdiff takes the insertion on a tie and prunes
  edge diagonals, imara-diff's heuristics change the script. This entry
  implements makefun-diff's own rule from the kit header instead.
- **Bidirectional / divide-and-conquer Myers**: halves the diagonal visits
  in theory, but it resolves ties between equally short scripts
  differently from the reference's forward greedy search, and this
  generator deliberately makes many scripts equally short. Rejected as
  incorrect, not attempted.
- **Rust/WASM**: no Rust toolchain on this machine, and the JS entry
  already beats the baseline 3.1×. A WASM build is the obvious v2 lever
  if the live score shows the JS table is faster than this.

## What could still be wrong

- The final set is a fresh draw: same generator, same scale, but a
  different seed. Nothing in the entry depends on the practice seed.
- A case with a much larger D (e.g. heavily rewritten texts) costs O(D²)
  time and memory; the trace alone is ~D² Int32 entries (~58 MB at
  D ≈ 3,800). The 10 s wall budget and 1,024 MB cap leave ample room at
  this scale, but a pathological case would still pass — just slower.
- The entry is exact by construction (same algorithm, same tie-breaks)
  and verified: 4/4 practice cases byte-identical to
  `practice/reference/expected.json`, 35 hand-written edge cases, and
  1,500 seeded fuzz cases over small alphabets (ties, repeats, CRLF,
  bare endings) — all byte-identical to the reference. See `tests/`.

## Expected outcomes

- Dev (practice) score: passes 4/4; CPU ~0.47 s per set locally vs the
  baseline's ~1.44 s. Live board times are measured on another machine
  and are not comparable to local numbers — only the ratio to the
  baseline measured beside it matters.
- The live board's best entry at build time was 1,000,000 µs per set
  (cyber6058, "Certified Anchor Diff"); 17 entries had passed. This
  entry's local ratio suggests a competitive, likely top-10, time — the
  live score after submit is the real test.
- If the live score lands behind the leaders, the next version should try
  a Rust/WASM build (needs the toolchain installed and audited first) or
  further micro-optimisation of the diagonal loop; the exactness harness
  in `tests/` stays the same either way.
