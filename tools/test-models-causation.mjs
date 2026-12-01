// Checks the two numbers in the causation figure (causation.js) by enumerating the joint
// distribution over Ban, Gene, Smoking and Cancer, with the ban on half the time.
//
//   node tools/test-models-causation.mjs
import { cancerGivenSmoking, cancerGivenBan, P_GENE, P_SMOKE, P_CANCER } from "../src/assets/js/models/causation.js";
let failures = 0;
const check = (c, m) => { console.log((c ? "  ok   " : "  FAIL ") + m); if (!c) failures++; };
const worlds = [];
for (const ban of [0, 1]) for (const g of [0, 1]) for (const sm of [0, 1]) for (const c of [0, 1]) {
  const ps = ban ? (sm ? 0 : 1) : (g ? (sm ? P_SMOKE.gene : 1 - P_SMOKE.gene) : (sm ? P_SMOKE.none : 1 - P_SMOKE.none));
  const pc = g ? P_CANCER.gene : P_CANCER.none;
  worlds.push({ ban, g, sm, c, p: 0.5 * (g ? P_GENE : 1 - P_GENE) * ps * (c ? pc : 1 - pc) });
}
const P = (f) => worlds.filter(f).reduce((s, w) => s + w.p, 0);
const cond = (a, b) => P((w) => a(w) && b(w)) / P(b);
const noSmokeNoBan = cond((w) => w.c, (w) => !w.sm && !w.ban), banned = cond((w) => w.c, (w) => w.ban);
check(Math.abs(P(() => true) - 1) < 1e-12, "the joint sums to 1");
check(Math.abs(noSmokeNoBan - cancerGivenSmoking(false)) < 1e-12, `P(Cancer | not Smoking, no ban) = ${noSmokeNoBan.toFixed(4)}`);
check(Math.abs(banned - cancerGivenBan()) < 1e-12, `P(Cancer | Ban) = ${banned.toFixed(4)}`);
check(Math.abs(cond((w) => w.c, (w) => w.sm && !w.ban) - cond((w) => w.c, (w) => w.sm && !w.ban && w.g) * cond((w) => w.g, (w) => w.sm && !w.ban) - cond((w) => w.c, (w) => w.sm && !w.ban && !w.g) * cond((w) => !w.g, (w) => w.sm && !w.ban)) < 1e-12, "cancer depends on smoking only through the gene");
check(Math.abs(cond((w) => w.c, (w) => w.g && w.sm && !w.ban) - cond((w) => w.c, (w) => w.g && !w.sm && !w.ban)) < 1e-12, "given the gene, smoking makes no difference to cancer");
if (failures) process.exit(1);
console.log("All checks passed");
