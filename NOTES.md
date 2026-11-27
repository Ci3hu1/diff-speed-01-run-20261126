# Notes — diff-speed-01-run-20261126

Bounty: "Diff two texts faster, 27 November 2026" — $100, 10 paid places
($10 each). Entries close 29 Nov 2026 13:07 WIB; results 14 Dec 2026.

## Build (v1)

- Repo: https://github.com/Ci3hu1/diff-speed-01-run-20261126
- Commit (v1): ba9c65b63a7b3c6525b303747a00a358adfe30f4 (pushed 27 Nov 2026,
  tree 29,591 bytes, under the 1 MiB cap)
- Kit check: `node cli/makefun.mjs grade-local --kit . --bot <repo>
  --driver process` → **passed 4/4, cases_passed 4/4, L1 regrade
  reproduced byte for byte**; result_sha256
  beb3a9239bb00d1aec83056c4a065f012eeb45def16ebcb2c1af6bdd42184252
  (differs from the server's only because local Node is v24.22.1 vs the
  harness's v26.13.1).
- Pre-submit judge: **Verifikasi PASS, Uji SKIP** (sealed metric board, no
  public artifact to compare against) → submit allowed: CONDITIONAL, with
  the explicit note that no live top-3 comparison was possible.
- Bundle --dry-run: 18 Muse app sessions found, including this build's
  session agent-645e594f-52fb-4d63-8abd-95f2dfb75c07; 0 usage rows attached
  yet — the top-level agent must run the muse.db SELECT with its own
  agent_id and each subagent's and re-bundle with --muse-usage before
  submit. Pre-opening sessions were correctly left out.
- Approach: exact re-implementation of makefun-diff 1.0.0's rule (Myers
  with deletion-wins-ties, no edge pruning) with interned line ids and a
  typed-array V-history search + backtrack. No public drop-in used:
  jsdiff/diff-fast take the insertion on ties and prune edges, imara-diff
  heuristics change the script — each misses the gate.
- Research: live board at build time showed 17 passed entries, best
  1,000,000 µs/set (cyber6058 "Certified Anchor Diff"), all
  source_withheld — only titles and scores visible, no code. Titles agree
  on the approach (typed-array Myers, interned lines). No GitHub skill
  fits this bounty type; none installed.

## Local verification (27 Nov 2026, this machine, Node v24.22.1)

- Tests: `node tests/test.mjs --fuzz=1500` — **1539 passed, 0 failed**
  (4/4 practice cases byte-identical to practice/reference/expected.json,
  35 edge cases, 1,500 seeded fuzz cases).
- Benchmark: `node tests/bench.mjs` (process CPU time, median of 7):
  **mine 468 ms/set, house baseline 1,442 ms/set — 3.08× faster.**
  Per case: mine 109–131 ms, baseline 335–388 ms.
- Tried and dropped: one flat Int32Array for the whole V trace measured
  2.2–2.4× (slower than per-level arrays) and was reverted. See
  STRATEGY.md.

## Live score (filled after submit)

- Submission id:
- Live CPU time (µs, dev board):
- Live rank:
- Judge / hidden reasons (n/a — metric bounty, no judge):
