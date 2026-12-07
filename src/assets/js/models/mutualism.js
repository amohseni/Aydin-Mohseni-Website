// Mutualism: does bargaining with a more capable AI leave humans as well off as before AI?
//
// After Mohseni, "Human-AI Mutualism Is Unstable under Capability Asymmetry" (arXiv:2611.23322).
// Humans and an AI split one unit of resources; x is the human share.
//   Human payoff        u_H(x) = 1 - exp(-s x); before AI, humans have b_H = 1 - 1/e, reached at x_h = 1/s.
//   AI goal output      G(x) = kappa (1 - x) [theta + (1 - theta) 1{x >= xbar}]: below xbar human labor
//                       drops out, and theta is how much the AI can produce without it.
//   AI payoff           u_A = (1 - alpha) G + alpha u_H, where alpha is alignment (care for human payoff).
//   Disagreement        d_H = (1 - delta) b_H (the AI can impose a cost delta), d_A = u_A(0).
//   Agreement           the asymmetric Nash bargaining solution with AI bargaining power p; ties go
//                       to the larger human share.
// Mutualism holds when both sides do better at the agreement than without each other.
//
// One slider moves along an illustrative capability path (as t runs 0 to 1: kappa 1 to 10, theta 0
// to 1, delta 0 to 0.5, p 0.2 to 0.9; s = 2.5, xbar = 0.25). The paper's own parameter values are in
// its Appendix C; these are chosen to show the same qualitative results. Checks (tools/test-models-mutualism.mjs):
// alpha* matches Proposition 3(ii)'s closed form kappa / (kappa + s/e) at theta = 1 with p near 1,
// alpha* is non-decreasing along the path, and exchange mutualism ends near t = 0.44.
//
// mount(container, options) builds the SVG panels, the controls and the "How it works" disclosure.
// Until the reader touches a slider, capability sweeps slowly from low to high with alpha = 0.

import { smootherstep, clamp, prefersReducedMotion, onReducedMotionChange, Loop, ensureModelStyles } from "./common.js";

// ---------- Model ----------

export const B_H = 1 - Math.exp(-1);
export const path = (t) => ({ s: 2.5, kappa: 1 + 9 * t, theta: t, xbar: 0.25, delta: 0.5 * t, p: 0.2 + 0.7 * t });
const GRID = 600;

export function agree(P, alpha) {
  const { s, kappa, theta, xbar, delta, p } = P;
  const uH = (x) => 1 - Math.exp(-s * x);
  const G = (x) => kappa * (1 - x) * (theta + (1 - theta) * (x >= xbar ? 1 : 0));
  const uA = (x) => (1 - alpha) * G(x) + alpha * uH(x);
  const dH = (1 - delta) * B_H, dA = uA(0);
  let best = -Infinity, bx = null;
  const test = (x) => {
    const gh = uH(x) - dH, ga = uA(x) - dA;
    if (gh < 0 || ga < 0) return;
    const v = (1 - p) * Math.log(gh + 1e-15) + p * Math.log(ga + 1e-15);
    if (v >= best - 1e-12) { best = v; bx = x; }
  };
  for (let i = 0; i <= GRID; i++) { const x = i / GRID; if (x > xbar && (i - 1) / GRID < xbar) test(xbar); test(x); }
  const xh = 1 / s;
  if (bx === null) return { x: null, hH: dH, dH, xh, xbar, mutual: false };
  return { x: bx, hH: uH(bx), dH, xh, xbar, mutual: uH(bx) > B_H + 1e-9 && uA(bx) > dA + 1e-9 };
}

// The least alignment (on a grid of 1/200) at which mutualism holds at capability t.
export function alphaStar(t) {
  for (let i = 0; i <= 200; i++) if (agree(path(t), i / 200).mutual) return i / 200;
  return 1;
}

// ---------- Text ----------

const HOW_HTML = `
<p>Humans and an AI split one unit of resources by bargaining; \\(x\\) is the human share. Humans value their share with diminishing returns, \\(u_H(x) = 1 - e^{-sx}\\). Before AI they had \\(b_H = 1 - 1/e\\), which share \\(x_h = 1/s\\) matches. The AI turns its share into progress on its goal, \\(G(x) = \\kappa(1-x)[\\theta + (1-\\theta)\\mathbf{1}\\{x \\ge \\bar{x}\\}]\\): while \\(\\theta < 1\\) it needs human labor, which stays in use only if humans keep at least \\(\\bar{x}\\). An AI aligned to degree \\(\\alpha\\) values \\(u_A = (1-\\alpha)G + \\alpha u_H\\).</p>
<p>If bargaining fails, humans get \\(d_H = (1-\\delta)b_H\\), since the AI can impose a cost \\(\\delta\\), and the AI gets \\(u_A(0)\\). The agreement is the asymmetric Nash bargaining solution, with AI bargaining power \\(p\\). Mutualism holds when both sides end up better off than they would be without each other.</p>
<p>The capability slider moves along one path: the AI produces more (\\(\\kappa\\) from 1 to 10), needs human labor less (\\(\\theta\\) from 0 to 1), can impose more cost (\\(\\delta\\) from 0 to 0.5) and bargains harder (\\(p\\) from 0.2 to 0.9). While the AI needs what humans supply, it pays them more than they had before AI: mutualism through exchange. Once it does not, bargaining guarantees humans only \\(d_H\\), which lies below \\(b_H\\), and only alignment keeps humans whole. The alignment required rises with capability; with \\(\\theta = 1\\) and full AI bargaining power it is \\(\\alpha^* = \\kappa/(\\kappa + s/e)\\), which approaches 1 as \\(\\kappa\\) grows.</p>
<p>The parameter values on the path are illustrative, chosen to show the paper's results; the paper's own values are in its Appendix C.</p>
<p>Source: A. Mohseni, &ldquo;Human&ndash;AI Mutualism Is Unstable under Capability Asymmetry,&rdquo; <a href="https://arxiv.org/abs/2611.23322">arXiv:2611.23322</a>.</p>
`;

const STYLE = `
:where(.mutual-svg) { display: block; width: 100%; height: auto; overflow: visible; font-family: var(--sans, sans-serif); }
:where(.mutual-svg text) { fill: var(--fg-2); font-size: 12px; }
:where(.mutual-svg .lab-red) { fill: var(--red); }
:where(.mutual-svg .lab-blue) { fill: var(--blue); }
:where(.mutual-verdict) { font-family: var(--sans, sans-serif); font-size: 0.8rem; color: var(--fg); margin: 0.6rem 0 0.4rem; min-height: 2.6em; }
:where(.mutual-verdict b.ok) { color: var(--blue); font-weight: 600; }
:where(.mutual-verdict b.bad) { color: var(--red); font-weight: 600; }
`;

// ---------- Mount ----------

export function mount(container, options = {}) {
  ensureModelStyles();
  if (!document.getElementById("model-mutualism-styles")) {
    const st = document.createElement("style"); st.id = "model-mutualism-styles"; st.textContent = STYLE; document.head.appendChild(st);
  }
  const inFigure = !!(container.closest && container.closest("figure.model"));
  const root = document.createElement(inFigure ? "div" : "figure");
  root.className = inFigure ? "model-body model-body--mutualism" : "model model--mutualism";
  const id = "mutualism-" + Math.random().toString(36).slice(2, 8);
  root.innerHTML = `
<svg class="mutual-svg" data-act="bar" viewBox="0 0 640 78" role="img" aria-label="Division of resources at the agreement"></svg>
<p class="mutual-verdict" aria-live="polite" data-act="verdict"></p>
<svg class="mutual-svg" data-act="chart" viewBox="0 0 640 384" role="img" aria-describedby="${id}-desc"></svg>
<p id="${id}-desc" class="model-desc${options.visibleDescription ? "" : " visually-hidden"}">${options.description || "As AI capability grows along the path, the human payoff at the bargain falls below what humans had before AI once the AI no longer needs human labor. The alignment required to keep humans whole rises with capability toward 1."}</p>
<div class="model-controls">
  <span class="model-actions"><button type="button" data-act="pause">Pause</button></span>
  <label>AI capability <input type="range" data-act="t" min="0" max="1" step="0.005" value="0"></label>
  <label>Alignment \u03b1 <input type="range" data-act="a" min="0" max="1" step="0.01" value="0"> <output data-act="aOut">0.00</output></label>
</div>
<details class="model-how how"><summary>How it works</summary><div class="model-how-body">${HOW_HTML}</div></details>`;
  container.appendChild(root);
  const c = {};
  root.querySelectorAll("[data-act]").forEach((el) => { c[el.dataset.act] = el; });

  const T = 120, ts = Array.from({ length: T + 1 }, (_, i) => i / T);
  const aStar = ts.map(alphaStar);
  let reduced = prefersReducedMotion() || options.reducedMotion === true;
  let auto = options.sweep !== false, sweepT = 0;
  let t = reduced ? 0.7 : 0, a = 0, curveFor = null, hp = null;
  const SWEEP = 11000, HOLD = 2600;

  // Narrow screens get a narrower viewBox, so the 12px labels stay legible.
  let VW = 640, L = 46, R = 630;
  const X = (v) => L + v * (R - L);
  const yT = (u) => 172 - u * 150, yB = (v) => 352 - v * 130;
  const line = (pts) => pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  const sub = (s) => `<tspan baseline-shift="sub" font-size="9">${s}</tspan>`;

  function draw() {
    c.t.value = String(t); c.a.value = String(a); c.aOut.textContent = a.toFixed(2);
    c.t.setAttribute("aria-valuetext", t < 0.34 ? "low: the AI depends on human labor" : t < 0.67 ? "middle" : "high: the AI no longer needs human labor");
    const r = agree(path(t), a), need = aStar[Math.round(t * T)];
    // Bar: the division at the agreement.
    const narrow = VW < 640, bx0 = 10, bw = VW - 20, hx = r.x === null ? 0 : r.x;
    let s = `<rect x="${bx0}" y="18" width="${bw}" height="26" style="fill:none;stroke:var(--rule-strong)"/>`;
    if (r.x !== null) {
      s += `<rect x="${bx0}" y="18" width="${(bw * hx).toFixed(1)}" height="26" style="fill:var(${r.mutual ? "--blue" : "--red"});opacity:0.85"/>`;
      s += `<text x="${bx0 + 2}" y="12">Human share ${(hx * 100).toFixed(0)}%</text>`;
    } else s += `<text x="${bx0 + 2}" y="12">No agreement: humans get their fallback</text>`;
    s += `<text x="${bx0 + bw - 2}" y="12" text-anchor="end">AI share</text>`;
    const tick = (v, lab, dy, anc) => { const px = bx0 + bw * v; return `<line x1="${px}" x2="${px}" y1="14" y2="${dy - 10}" style="stroke:var(--fg);stroke-dasharray:3 2"/><text x="${px + (anc === "start" ? 3 : -3)}" y="${dy}" text-anchor="${anc}">${lab}</text>`; };
    s += tick(r.xh, `x${sub("h")}: ${narrow ? "before-AI level" : "as well off as before AI"}`, 62, "start");
    s += tick(r.xbar, `x\u0304: ${narrow ? "labor in use" : "keeps human labor in use"}`, 76, "end");
    c.bar.innerHTML = s;
    // Verdict.
    c.verdict.innerHTML = r.mutual
      ? (need === 0 ? `<b class="ok">Mutualism through exchange.</b> The AI still needs what humans supply, so it pays them more than they had before AI.`
        : `<b class="ok">Mutualism through care.</b> The AI no longer needs human labor, but its alignment, ${a.toFixed(2)}, is above the ${need.toFixed(2)} required here.`)
      : `<b class="bad">Humans are worse off than before AI.</b> Payoff ${r.hH.toFixed(2)}, against ${B_H.toFixed(2)} before AI. Mutualism here needs alignment of at least ${need.toFixed(2)}.`;
    // Chart: human payoff (top), alignment required (bottom).
    if (curveFor !== a) { curveFor = a; hp = ts.map((tt) => [X(tt), yT(agree(path(tt), a).hH)]); }
    let g = `<text x="${L}" y="12" style="fill:var(--fg)">Human payoff at the bargain</text>`;
    [0, 0.5, 1].forEach((u) => { g += `<line x1="${L}" x2="${R}" y1="${yT(u)}" y2="${yT(u)}" style="stroke:var(--rule)"/><text x="${L - 6}" y="${yT(u) + 4}" text-anchor="end">${u}</text>`; });
    g += `<line x1="${L}" x2="${R}" y1="${yT(B_H)}" y2="${yT(B_H)}" style="stroke:var(--red);stroke-dasharray:5 3"/><text class="lab-red" x="${R}" y="${yT(B_H) - 5}" text-anchor="end">before AI</text>`;
    const dp = ts.map((tt) => [X(tt), yT((1 - path(tt).delta) * B_H)]);
    g += `<path d="${line(dp)}" style="fill:none;stroke:var(--rule-strong);stroke-dasharray:2 3"/><text x="${R}" y="${yT(0.5 * B_H) + 15}" text-anchor="end">if bargaining fails</text>`;
    g += `<path d="${line(hp)}" style="fill:none;stroke:var(--chalk);stroke-width:2"/>`;
    g += `<text x="${L}" y="206" style="fill:var(--fg)">Alignment required for mutualism, \u03b1*</text>`;
    [0, 0.5, 1].forEach((u) => { g += `<line x1="${L}" x2="${R}" y1="${yB(u)}" y2="${yB(u)}" style="stroke:var(--rule)"/><text x="${L - 6}" y="${yB(u) + 4}" text-anchor="end">${u}</text>`; });
    const ap = ts.map((tt, i) => [X(tt), yB(aStar[i])]);
    g += `<path d="${line(ap)} L${X(1)} ${yB(1)} L${X(0)} ${yB(1)} Z" style="fill:var(--blue);opacity:0.08"/>`;
    g += `<path d="${line(ap)}" style="fill:none;stroke:var(--blue);stroke-width:2"/>`;
    g += `<text class="lab-blue" x="${X(0.06)}" y="${yB(0.8)}">mutualism holds</text>`;
    g += `<line x1="${L}" x2="${R}" y1="${yB(a)}" y2="${yB(a)}" style="stroke:var(--fg);stroke-dasharray:4 3;opacity:0.6"/>`;
    g += `<line x1="${X(t)}" x2="${X(t)}" y1="20" y2="354" style="stroke:var(--fg);stroke-width:0.8;opacity:0.7"/>`;
    const col = r.mutual ? "--blue" : "--red";
    g += `<circle cx="${X(t)}" cy="${yT(r.hH)}" r="5" style="fill:var(${col})"/><circle cx="${X(t)}" cy="${yB(a)}" r="5" style="fill:var(${col})"/>`;
    g += narrow ? `<text x="${L}" y="376">AI needs labor</text><text x="${R}" y="376" text-anchor="end">AI needs none</text>`
      : `<text x="${L}" y="376">AI needs human labor</text><text x="${R}" y="376" text-anchor="end">AI more capable, needs no labor, bargains harder</text>`;
    c.chart.innerHTML = g;
    c.chart.setAttribute("aria-label", `Two panels along AI capability. Top: the human payoff at the bargain against the level before AI. Bottom: the alignment required for mutualism, rising toward 1. Current capability ${t.toFixed(2)}, alignment ${a.toFixed(2)}: ${r.mutual ? "mutualism holds" : "humans are worse off than before AI"}.`);
  }

  function frame(now, dt) {
    if (!auto) return;
    sweepT += dt;
    const cyc = SWEEP + HOLD;
    const ph = sweepT % cyc;
    t = ph < SWEEP ? smootherstep(ph / SWEEP) : 1;
    draw();
  }

  const ro = new ResizeObserver(() => {
    const w = root.getBoundingClientRect().width, nv = w < 520 ? 400 : 640;
    if (nv === VW) return;
    VW = nv; R = VW - 10; L = 40;
    c.bar.setAttribute("viewBox", `0 0 ${VW} 78`); c.chart.setAttribute("viewBox", `0 0 ${VW} 384`);
    curveFor = null; draw();
  });
  ro.observe(root);
  const loop = new Loop(root, frame);
  const stopAuto = () => { auto = false; loop.stop(); c.pause.style.display = "none"; };
  c.t.addEventListener("input", () => { stopAuto(); t = clamp(+c.t.value, 0, 1); draw(); });
  c.a.addEventListener("input", () => { stopAuto(); a = clamp(+c.a.value, 0, 1); draw(); });
  c.pause.addEventListener("click", () => {
    const p = c.pause.dataset.paused !== "true";
    c.pause.dataset.paused = String(p);
    c.pause.textContent = p ? "Play" : "Pause";
    if (p) loop.pause(); else loop.resume();
  });
  function applyMotionPref() {
    if (reduced || !auto) { loop.stop(); c.pause.style.display = "none"; if (reduced && auto) { t = 0.7; auto = false; } }
    else { loop.start(); c.pause.style.display = ""; }
    draw();
  }
  const unReduce = onReducedMotionChange((rm) => { reduced = rm || options.reducedMotion === true; applyMotionPref(); });
  applyMotionPref();

  return {
    element: root,
    state() { return { t, a, auto, ...agree(path(t), a) }; },
    set(tv, av) { stopAuto(); t = tv; if (av != null) a = av; draw(); },
    redraw() { draw(); },
    destroy() { loop.destroy(); ro.disconnect(); unReduce(); root.remove(); }
  };
}
