// Benchmark: this entry vs the house baseline (makefun-diff 1.0.0) on the
// kit practice set, same machine, same process shape. Run:
//   node tests/bench.mjs [reps]
// Prints per-case and per-set CPU milliseconds (process.cpuUsage) for both.
import { readFileSync } from 'node:fs';
import { run } from '../solve.js';

const KIT = process.env.KIT
  ?? '/home/hatch/workspace/tools/makefun/diff-speed-01-run-20261126-kit';
const ref = await import(KIT + '/baselines/makefun-diff/vendor/makefun-diff/index.js');
const refRun = (input) => ref.diffPatch(input);

const cases = JSON.parse(readFileSync(KIT + '/practice/input/cases.json', 'utf8'));
const reps = Number(process.argv[2]) || 5;

function cpuMs(fn) {
  const before = process.cpuUsage();
  fn();
  const d = process.cpuUsage(before);
  return (d.user + d.system) / 1000;
}

// Warm-up (JIT) once, then time each rep over the whole set.
run(cases[0].input);
refRun(cases[0].input);

const mine = [];
const base = [];
for (let r = 0; r < reps; r++) {
  mine.push(cpuMs(() => { for (const c of cases) run(c.input); }));
  base.push(cpuMs(() => { for (const c of cases) refRun(c.input); }));
}
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
console.log('cases:', cases.map((c) => c.id).join(', '));
console.log('mine per-set CPU ms:', mine.map((v) => v.toFixed(1)).join(', '), 'median', med(mine).toFixed(1));
console.log('baseline per-set CPU ms:', base.map((v) => v.toFixed(1)).join(', '), 'median', med(base).toFixed(1));
console.log('speedup: ' + (med(base) / med(mine)).toFixed(2) + 'x');
// Per-case split for this entry (median of 3 runs each).
for (const c of cases) {
  const ts = [];
  for (let r = 0; r < 3; r++) ts.push(cpuMs(() => run(c.input)));
  const tb = [];
  for (let r = 0; r < 3; r++) tb.push(cpuMs(() => refRun(c.input)));
  console.log(`${c.id}: mine ${med(ts).toFixed(1)} ms, baseline ${med(tb).toFixed(1)} ms`);
}
