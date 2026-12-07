// Checks for the mutualism model (mutualism.js).
//   node tools/test-models-mutualism.mjs
import { agree, alphaStar, path, B_H } from "../src/assets/js/models/mutualism.js";
let failures = 0;
const check = (c, m) => { console.log((c ? "  ok   " : "  FAIL ") + m); if (!c) failures++; };
// Proposition 3(ii): theta = 1, p -> 1: alpha* = kappa / (kappa + s/e).
for (const kappa of [2, 5, 10]) {
  const P = { s: 2.5, kappa, theta: 1, xbar: 0.25, delta: 0.5, p: 0.999 };
  let a = 1; for (let i = 0; i <= 1000; i++) if (agree(P, i / 1000).mutual) { a = i / 1000; break; }
  const closed = kappa / (kappa + 2.5 / Math.E);
  check(Math.abs(a - closed) < 0.006, `kappa ${kappa}: alpha* ${a.toFixed(3)} vs closed form ${closed.toFixed(3)}`);
}
const ts = Array.from({ length: 121 }, (_, i) => i / 120), as = ts.map(alphaStar);
check(as.every((v, i) => i === 0 || v >= as[i - 1] - 1e-9), "alpha* is non-decreasing along the path");
const end = ts.find((t, i) => as[i] > 0);
check(end > 0.4 && end < 0.5, `exchange mutualism ends near t = 0.44 (first t with alpha* > 0: ${end.toFixed(3)})`);
check(agree(path(1), 0).hH < B_H, "at the end of the path, an unaligned AI leaves humans below b_H");
check(as[120] > 0.75, `alignment required at the end of the path is high (${as[120]})`);
if (failures) process.exit(1);
console.log("All checks passed");
