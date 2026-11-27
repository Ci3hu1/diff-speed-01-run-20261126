// Fast exact drop-in for makefun-diff 1.0.0.
//
// The same answer as makefun-diff's diffPatch on every input, computed by the
// same rule the reference states in its header: lines cut after every '\n'
// only, common prefix then common suffix trimmed, then Myers's greedy search
// that keeps on each diagonal the path furthest into the old text, takes the
// deletion when deletion and insertion reach the same point, never moves past
// either text's end, prunes no edge diagonal, and snakes every run of equal
// lines as far as it goes; the first path to reach both ends is the script.
//
// What is faster here is the machinery, not the rule:
//  - lines are interned to small integer ids once per case (one Map for both
//    texts), so the search compares integers instead of strings;
//  - the search keeps the furthest x per diagonal in Int32Arrays, one array
//    per edit distance d, and backtracks from the stored history instead of
//    carrying a linked list of path objects through every diagonal step;
//  - no object is allocated inside the search loop at all.
// The search itself follows the reference step for step, including its
// edge guards, so the script it finds is the reference's script exactly.

/** The patch's first word. */
export const FORMAT = 'makefun-diff/1';

/** The kept lines a hunk shows before and after each change run. */
export const CONTEXT = 3;

const KEEP = 0;
const DELETE = 1;
const INSERT = 2;

/** A text's lines, each with its '\n' (the last one without, when the text does not end in one). */
function tokenize(text) {
  const lines = [];
  let start = 0;
  for (;;) {
    const at = text.indexOf('\n', start);
    if (at === -1) {
      if (start < text.length) lines.push(text.slice(start));
      return lines;
    }
    lines.push(text.slice(start, at + 1));
    start = at + 1;
  }
}

/**
 * The runs of the edit script of A into B: [{ kind, count }], in order.
 * A and B are Int32Array line ids; kind 0 = keep, 1 = delete, 2 = insert.
 * The runs are the reference's runs exactly: same prefix/suffix trim, same
 * greedy search with the deletion tie-break, same first path to both ends.
 */
function editRuns(aIds, bIds) {
  const n = aIds.length;
  const m = bIds.length;

  // Common prefix, then common suffix of what is left.
  let prefix = 0;
  while (prefix < n && prefix < m && aIds[prefix] === bIds[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && aIds[n - 1 - suffix] === bIds[m - 1 - suffix]) suffix++;

  const mid = diffMiddle(
    aIds.subarray(prefix, n - suffix),
    bIds.subarray(prefix, m - suffix),
  );

  const runs = [];
  if (prefix > 0) runs.push({ kind: KEEP, count: prefix });
  for (const r of mid) runs.push(r);
  if (suffix > 0) runs.push({ kind: KEEP, count: suffix });
  return runs;
}

/**
 * The edit script of the trimmed middles A (length N) and B (length M).
 * Myers's greedy search with V-history backtracking.
 *
 * The trace stores, per edit distance d, the furthest x per diagonal k in
 * [-d, d] at index k + d, as x + 2: a fresh Int32Array is all zeros, and 0
 * means "no path reaches this diagonal" (a real x is >= -1, so x + 2 >= 1).
 * That saves a fill pass over every level, and the edge diagonals k = -d and
 * k = d, which have only one candidate each, are handled outside the inner
 * loop so its interior needs no bounds checks at all.
 */
function diffMiddle(A, B) {
  const N = A.length;
  const M = B.length;
  if (N === 0) return M > 0 ? [{ kind: INSERT, count: M }] : [];
  if (M === 0) return [{ kind: DELETE, count: N }];

  // trace[d] is the furthest x + 2 per diagonal k in [-d, d] after d edits,
  // at index k + d; 0 where no path reaches that diagonal.
  const trace = [];

  // d = 0: the initial snake from (-1, -1) along diagonal 0.
  let x = -1;
  let y = -1;
  while (x + 1 < N && y + 1 < M && A[x + 1] === B[y + 1]) { x++; y++; }
  const v0 = new Int32Array(1);
  v0[0] = x + 2;
  trace.push(v0);

  let foundD = -1;
  let foundK = 0;
  if (x + 1 >= N && y + 1 >= M) {
    foundD = 0;
  }

  for (let d = 1; foundD < 0 && d <= N + M; d++) {
    const cur = new Int32Array(2 * d + 1);
    const prev = trace[d - 1];
    // Edge k = -d: only an insertion from k + 1, whose stored value sits at
    // prev[0]. It is a candidate while the step stays inside the new text.
    let s = prev[0];
    if (s !== 0 && s + d < M + 2) {
      let xx = s - 2;
      let yy = xx + d;
      while (xx + 1 < N && yy + 1 < M && A[xx + 1] === B[yy + 1]) { xx++; yy++; }
      cur[0] = xx + 2;
      if (xx + 1 >= N && yy + 1 >= M) {
        foundD = d;
        foundK = -d;
        trace.push(cur);
        break;
      }
    }
    // Interior diagonals: both predecessors are in range, so the only
    // checks are whether a path exists and whether its step stays in bounds.
    for (let k = -d + 2; k <= d - 2; k += 2) {
      const s1 = prev[k + d - 2];
      const s2 = prev[k + d];
      // The reference's guards: a move past either text's end is no
      // candidate, and jsdiff's edge pruning is not done.
      const canRemove = s1 !== 0 && s1 - 1 < N;
      const canAdd = s2 !== 0 && s2 - k < M + 2;
      if (!canRemove && !canAdd) continue;
      // Furthest into the old text wins; the deletion wins a tie:
      // deletion lands at stored s1 + 1, insertion keeps s2.
      const sx = canRemove && (!canAdd || s1 + 1 >= s2) ? s1 + 1 : s2;
      let xx = sx - 2;
      let yy = xx - k;
      while (xx + 1 < N && yy + 1 < M && A[xx + 1] === B[yy + 1]) { xx++; yy++; }
      cur[k + d] = xx + 2;
      if (xx + 1 >= N && yy + 1 >= M) {
        foundD = d;
        foundK = k;
        break;
      }
    }
    if (foundD >= 0) {
      trace.push(cur);
      break;
    }
    // Edge k = d: only a deletion from k - 1, whose stored value sits at
    // prev[2d - 2]. It is a candidate while the step stays inside the old text.
    s = prev[2 * d - 2];
    if (s !== 0 && s - 1 < N) {
      let xx = s - 1;
      let yy = xx - d;
      while (xx + 1 < N && yy + 1 < M && A[xx + 1] === B[yy + 1]) { xx++; yy++; }
      cur[2 * d] = xx + 2;
      if (xx + 1 >= N && yy + 1 >= M) {
        foundD = d;
        foundK = d;
      }
    }
    trace.push(cur);
  }
  if (foundD < 0) throw new Error('makefun-diff: the search ended without reaching both ends');

  // Backtrack from (foundD, foundK): recompute each step's choice from the
  // stored V arrays with the same guards and tie-break, so the path walked
  // back is the path the forward search took. All values here are stored
  // (x + 2); sx is the stored x of the step's landing point.
  const rev = [];
  let k = foundK;
  let sx = trace[foundD][foundK + foundD];
  for (let d = foundD; d >= 1; d--) {
    const prev = trace[d - 1];
    const i1 = k + d - 2;
    const i2 = k + d;
    const s1 = i1 >= 0 ? prev[i1] : 0;
    const s2 = i2 < prev.length ? prev[i2] : 0;
    const canRemove = s1 !== 0 && s1 - 1 < N;
    const canAdd = s2 !== 0 && s2 - k < M + 2;
    let isDel;
    let sxStep;
    let kPrev;
    if (!canRemove) {
      isDel = false;
      sxStep = s2;
      kPrev = k + 1;
    } else if (!canAdd || s1 + 1 >= s2) {
      isDel = true;
      sxStep = s1 + 1;
      kPrev = k - 1;
    } else {
      isDel = false;
      sxStep = s2;
      kPrev = k + 1;
    }
    const snake = sx - sxStep;
    if (snake > 0) rev.push({ kind: KEEP, count: snake });
    rev.push({ kind: isDel ? DELETE : INSERT, count: 1 });
    sx = prev[kPrev + d - 1];
    k = kPrev;
  }
  // The initial snake's keeps: its stored x is sx, so it kept sx - 1 lines.
  if (sx > 1) rev.push({ kind: KEEP, count: sx - 1 });

  // Reverse into forward order, merging runs of one kind that the
  // one-edit-per-step backtrack split apart.
  const runs = [];
  for (let i = rev.length - 1; i >= 0; i--) {
    const r = rev[i];
    const last = runs.length > 0 ? runs[runs.length - 1] : undefined;
    if (last !== undefined && last.kind === r.kind) last.count += r.count;
    else runs.push({ kind: r.kind, count: r.count });
  }
  return runs;
}

/** A line as the patch writes it: its op, the line, a newline, and '%' on a line of its own when it had none. */
function written(op, line) {
  return line.endsWith('\n') ? op + line : op + line + '\n%\n';
}

/** make.fun's own patch of input.old into input.new, as one string. */
export function diffPatch(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }

  const a = tokenize(input.old);
  const b = tokenize(input.new);
  const n = a.length;
  const m = b.length;

  // Intern both texts' lines to ids with one map, so equal lines share an id.
  const ids = new Map();
  const aIds = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const s = a[i];
    let id = ids.get(s);
    if (id === undefined) {
      id = ids.size;
      ids.set(s, id);
    }
    aIds[i] = id;
  }
  const bIds = new Int32Array(m);
  for (let i = 0; i < m; i++) {
    const s = b[i];
    let id = ids.get(s);
    if (id === undefined) {
      id = ids.size;
      ids.set(s, id);
    }
    bIds[i] = id;
  }

  const runs = editRuns(aIds, bIds);

  // The change runs: each a stretch of deletions and insertions between two
  // kept lines, at old line o and new line p.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) {
      o += r.count;
      p += r.count;
      continue;
    }
    let c = changes.length > 0 ? changes[changes.length - 1] : undefined;
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DELETE) {
      c.dels += r.count;
      o += r.count;
      deleted += r.count;
    } else {
      c.ins += r.count;
      p += r.count;
      inserted += r.count;
    }
  }

  // The hunks: change runs at most 2 * CONTEXT kept lines apart share one.
  const hunks = [];
  for (const c of changes) {
    const h = hunks.length > 0 ? hunks[hunks.length - 1] : undefined;
    const prev = h !== undefined ? h[h.length - 1] : undefined;
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }

  const out = [`${FORMAT} old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) out.push(written('=', a[at]));
      for (let i = 0; i < c.dels; i++) out.push(written('-', a[c.o + i]));
      for (let i = 0; i < c.ins; i++) out.push(written('+', b[c.p + i]));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(written('=', a[at]));
  }
  return out.join('');
}

/** makefun-diff 1.0.0's answer for one case's input. */
export function run(input) {
  return diffPatch(input);
}
