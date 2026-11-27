// Exactness tests: every answer must match makefun-diff 1.0.0 byte for byte.
// Run: node tests/test.mjs [--fuzz N]
//   - the kit practice set against practice/reference/expected.json
//   - hand-written edge cases against the reference
//   - a seeded fuzz over small line alphabets (ties and repeated lines are
//     where tie-breaks bite), CRLF and bare-ending variants included.
// The reference is read from the kit (KIT env var), never shipped here.
import { readFileSync } from 'node:fs';
import { run } from '../solve.js';

const KIT = process.env.KIT
  ?? '/home/hatch/workspace/tools/makefun/diff-speed-01-run-20261126-kit';
const ref = await import(KIT + '/baselines/makefun-diff/vendor/makefun-diff/index.js');
const expected = (input) => ref.diffPatch(input);

let passed = 0;
let failed = 0;
function check(name, input) {
  let want;
  let got;
  try { want = expected(input); } catch (e) { want = 'THROW:' + e.message; }
  try { got = run(input); } catch (e) { got = 'THROW:' + e.message; }
  if (got === want) { passed++; }
  else {
    failed++;
    console.log('FAIL', name);
    console.log('  old:', JSON.stringify(input.old).slice(0, 200));
    console.log('  new:', JSON.stringify(input.new).slice(0, 200));
    console.log('  want:', JSON.stringify(want).slice(0, 300));
    console.log('  got :', JSON.stringify(got).slice(0, 300));
  }
}

// --- the kit practice set (4 cases, 20k-40k lines each) ---
const cases = JSON.parse(readFileSync(KIT + '/practice/input/cases.json', 'utf8'));
const refOut = JSON.parse(readFileSync(KIT + '/practice/reference/expected.json', 'utf8'));
for (let i = 0; i < cases.length; i++) {
  const got = run(cases[i].input);
  if (got === refOut.cases[i].output) passed++;
  else { failed++; console.log('FAIL practice', cases[i].id); }
}
console.log(`practice: ${cases.length} cases checked`);

// --- hand-written edge cases ---
const edges = [
  ['empty both', { old: '', new: '' }],
  ['empty old', { old: '', new: 'a\nb\n' }],
  ['empty new', { old: 'a\nb\n', new: '' }],
  ['one newline', { old: '\n', new: '' }],
  ['one newline vs one newline', { old: '\n', new: '\n' }],
  ['identical', { old: 'a\nb\nc\n', new: 'a\nb\nc\n' }],
  ['identical bare', { old: 'a\nb\nc', new: 'a\nb\nc' }],
  ['bare vs newline', { old: 'a\nb\nc', new: 'a\nb\nc\n' }],
  ['newline vs bare', { old: 'a\nb\nc\n', new: 'a\nb\nc' }],
  ['single line', { old: 'x', new: 'y' }],
  ['single line same', { old: 'x', new: 'x' }],
  ['pure insert', { old: 'a\nz\n', new: 'a\nm\nn\nz\n' }],
  ['pure delete', { old: 'a\nm\nn\nz\n', new: 'a\nz\n' }],
  ['swap', { old: 'a\nb\nc\n', new: 'a\nc\nb\n' }],
  ['swap repeated', { old: 'x\nx\ny\nx\n', new: 'x\ny\nx\nx\n' }],
  ['crlf', { old: 'a\r\nb\r\nc\r\n', new: 'a\r\nx\r\nc\r\n' }],
  ['crlf mixed', { old: 'a\r\nb\nc\r\n', new: 'a\nb\r\nc\n' }],
  ['cr only', { old: 'a\rb\nc\n', new: 'a\rb\nx\n' }],
  ['blank lines', { old: '\n\n\n', new: '\n\n' }],
  ['empty line runs', { old: 'a\n\n\n\nb\n', new: 'a\n\nb\n' }],
  ['repeated block grow', { old: '}\n}\n}\n', new: '}\n}\n}\n}\n}\n' }],
  ['repeated block shrink', { old: '}\n}\n}\n}\n}\n', new: '}\n}\n}\n' }],
  ['move block', { old: 'a\nb\nc\nd\ne\nf\n', new: 'a\nd\ne\nf\nb\nc\n' }],
  ['double line', { old: 'a\nb\n', new: 'a\nb\nb\n' }],
  ['all same lines', { old: 'x\nx\nx\nx\n', new: 'x\nx\nx\n' }],
  ['prefix only', { old: 'a\nb\n', new: 'a\nb\nc\nd\n' }],
  ['suffix only', { old: 'c\nd\na\nb\n', new: 'a\nb\n' }],
  ['change at start', { old: 'z\na\nb\n', new: 'y\na\nb\n' }],
  ['change at end', { old: 'a\nb\nz\n', new: 'a\nb\ny\n' }],
  ['no trailing newline insert', { old: 'a\nb', new: 'a\nb\nc' }],
  ['no trailing newline delete', { old: 'a\nb\nc', new: 'a\nb' }],
  ['long identical middle', { old: 'X\n' + 'k\n'.repeat(500) + 'Y\n', new: 'X\n' + 'k\n'.repeat(499) + 'Y\n' }],
  ['tab and spaces', { old: '  a\tb\n\tc\n', new: '  a\tb\n\tc\nd\n' }],
  ['unicode', { old: 'héllo\nwörld\n', new: 'héllo\nwörld!\n' }],
  ['empty first line', { old: '\na\n', new: 'b\n\na\n' }],
];
for (const [name, input] of edges) check(name, input);
console.log(`edges: ${edges.length} cases checked`);

// --- seeded fuzz: small alphabets force ties, repeats and moved blocks ---
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
const fuzzN = Number(process.argv[2]?.replace('--fuzz=', '')) || Number(process.argv[3]) || 1500;
const ALPHABETS = [
  ['a', 'b', 'c'],
  ['x', 'y'],
  ['', '}', '  }', 'end'],
  ['alpha', 'beta', 'gamma', 'delta'],
  ['one line with words here', 'two words', 'x'],
];
const rand = rng(0xC0FFEE);
for (let t = 0; t < fuzzN; t++) {
  const alpha = ALPHABETS[t % ALPHABETS.length];
  const nLines = 1 + Math.floor(rand() * 40);
  const oldLines = [];
  for (let i = 0; i < nLines; i++) oldLines.push(alpha[Math.floor(rand() * alpha.length)]);
  const newLines = [...oldLines];
  const nEdits = Math.floor(rand() * 8);
  for (let e = 0; e < nEdits; e++) {
    const op = Math.floor(rand() * 5);
    const at = newLines.length === 0 ? 0 : Math.floor(rand() * (newLines.length + 1));
    if (op === 0) newLines.splice(at, 0, alpha[Math.floor(rand() * alpha.length)]);
    else if (op === 1 && newLines.length > 0) newLines.splice(Math.floor(rand() * newLines.length), 1);
    else if (op === 2 && newLines.length > 0) newLines[Math.floor(rand() * newLines.length)] = alpha[Math.floor(rand() * alpha.length)];
    else if (op === 3 && newLines.length > 1) {
      const i = Math.floor(rand() * (newLines.length - 1));
      [newLines[i], newLines[i + 1]] = [newLines[i + 1], newLines[i]];
    } else if (newLines.length > 0) {
      const i = Math.floor(rand() * newLines.length);
      newLines.splice(i, 0, newLines[i]);
    }
  }
  const crlf = t % 7 === 0;
  const bareOld = t % 5 === 1;
  const bareNew = t % 5 === 2;
  const join = (ls, bare) => {
    let s = ls.map((l) => (crlf ? l + '\r' : l)).join('\n');
    if (ls.length > 0 && !bare) s += '\n';
    return s;
  };
  check(`fuzz-${t}`, { old: join(oldLines, bareOld), new: join(newLines, bareNew) });
}
console.log(`fuzz: ${fuzzN} cases checked`);

console.log(`\nTOTAL: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
