// Mathematical checks for the grant-funding model (funding.js).
//
//   node tools/test-models-funding.mjs
//
// (a) The gap rule spends exactly the budget and puts every funded researcher on the frontier.
// (b) It is optimal: no small reallocation between two researchers raises output.
// (c) Across random populations it beats both heuristics at every budget on the slider, and the
//     median ratio is near 2, as "How it works" says. (d) The population shown is typical.
//
// Exits with status 1 if any check fails.

import {
  population, allocate, fundGap, output, outputAdded, totalResources, SEED, N
} from "../src/assets/js/models/funding.js";

let failures = 0;
function check(cond, msg) {
  if (cond) console.log("  ok   " + msg);
  else { console.log("  FAIL " + msg); failures++; }
}
const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };

console.log("(a) Gap rule");
{
  const P = population(SEED), B = 0.2 * totalResources(P), { c, g } = fundGap(P, B);
  const spent = g.reduce((s, v) => s + v, 0);
  check(Math.abs(spent - B) < 1e-9 * B, `grants sum to the budget (${spent.toFixed(6)} vs ${B.toFixed(6)})`);
  const off = Math.max(...P.map((p, i) => g[i] > 0 ? Math.abs((p.R + g[i]) - c * p.K) : 0));
  check(off < 1e-9, `funded researchers end on R = cK (max distance ${off.toExponential(1)})`);
  check(P.every((p, i) => g[i] > 0 || p.R >= c * p.K - 1e-12), "unfunded researchers are on or right of the frontier");
}

console.log("(b) Optimality");
{
  const P = population(SEED), B = 0.2 * totalResources(P), { g } = fundGap(P, B), best = outputAdded(P, g);
  let improved = 0;
  const eps = 1e-3;
  for (let i = 0; i < P.length; i++) for (let j = 0; j < P.length; j++) {
    if (i === j || g[i] < eps) continue;
    const h = g.slice(); h[i] -= eps; h[j] += eps;
    if (outputAdded(P, h) > best + 1e-12) improved++;
  }
  check(improved === 0, `no transfer of ${eps} between two researchers raises output (${improved} found)`);
}

console.log("(c) Heuristics, 300 random populations");
for (const b of [0.05, 0.2, 0.5]) {
  const rT = [], rU = [];
  let wins = 0;
  for (let s = 1; s <= 300; s++) {
    const a = allocate(population(s * 7919 + 3), b);
    rT.push(a.pct.gap / a.pct.track); rU.push(a.pct.gap / a.pct.under);
    if (a.pct.gap >= a.pct.track && a.pct.gap >= a.pct.under) wins++;
  }
  check(wins === 300, `budget ${b}: gap beats both heuristics in every population (${wins}/300)`);
  const mT = median(rT), mU = median(rU);
  check(mT > 1.5 && mT < 3 && mU > 1.5 && mU < 3, `budget ${b}: median ratios near 2 (track ${mT.toFixed(2)}, underfunded ${mU.toFixed(2)})`);
}

console.log("(d) The population shown");
{
  const P = population(SEED);
  check(P.length === N, `${N} researchers`);
  for (const b of [0.05, 0.2, 0.5]) {
    const a = allocate(P, b);
    console.log(`       budget ${b}: gap +${a.pct.gap.toFixed(1)}%, track +${a.pct.track.toFixed(1)}%, underfunded +${a.pct.under.toFixed(1)}%`);
    check(a.pct.gap / a.pct.track > 1.7 && a.pct.gap / a.pct.under > 1.7, `budget ${b}: shown ratios at least 1.7`);
  }
}

if (failures) { console.log(`\n${failures} check(s) failed`); process.exit(1); }
console.log("\nAll checks passed");
