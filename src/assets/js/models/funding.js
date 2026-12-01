// Funding: where three ways of spending one grant budget move researchers in capability-resource space.
//
// After Mohseni, DeDeo and Zollman, "A model of optimal science funding: targeting the
// capability-resource gap". Researcher i has capability K_i and resources R_i. Research output
// needs both: phi(K, R) = K R / (K + R), which is near the smaller of the two. A funder with
// budget B gives grant g_i, so resources become R_i + g_i.
//
// The output-maximizing allocation equalizes the marginal return dphi/dR = K^2 / (K + R)^2 across
// funded researchers, which holds when R / K is the same for all of them. So the optimum funds the
// capability-resource gap: g_i = max(c K_i - R_i, 0), with c set so the grants sum to B. In the
// plot (resources across, capability up, both on log scales) the line R = c K is the funding
// frontier: the gap rule moves every researcher left of it onto it.
//
// Two heuristics from the paper's Fig. S1 spend the same budget in equal grants on FUNDED
// researchers: the track record funds the highest present output, the underfunded funds the fewest
// resources. The readout is research output added, as a percentage of output with no funding.
//
// The numerical part (no DOM) is exported for tools/test-models-funding.mjs.
//
// mount(container, options) builds the canvas, the controls and the "How it works" disclosure.

import {
  smootherstep, clamp, mulberry32, prefersReducedMotion, onReducedMotionChange,
  TokenWatcher, rgba, CanvasSizer, Loop, chalkStroke, ensureModelStyles
} from "./common.js";

// ---------- Model ----------

export const N = 50;            // researchers (the paper's default)
export const ALPHA = 2;         // Pareto shape for capability and for resources (the paper's default)
export const FUNDED = 8;        // researchers each heuristic funds, in equal grants
export const SEED = 56;         // the population shown (see "How it works": typical, and legible)
export const STRATEGIES = ["track", "under", "gap"];
export const LABELS = { track: "Track record", under: "Underfunded", gap: "Gap" };

export const output = (K, R) => K * R / (K + R);

// Capability and resources drawn independently from Pareto(ALPHA) with scale 1.
export function population(seed = SEED, n = N, alpha = ALPHA) {
  const r = mulberry32(seed >>> 0), P = [];
  for (let i = 0; i < n; i++) P.push({ K: Math.pow(1 - r(), -1 / alpha), R: Math.pow(1 - r(), -1 / alpha) });
  return P;
}

export const totalResources = (P) => P.reduce((s, p) => s + p.R, 0);
export const baseOutput = (P) => P.reduce((s, p) => s + output(p.K, p.R), 0);
export const outputAdded = (P, g) => P.reduce((s, p, i) => s + output(p.K, p.R + g[i]) - output(p.K, p.R), 0);

// The gap rule. Returns { c, g }: the frontier slope and the grants.
export function fundGap(P, B) {
  const spend = (c) => P.reduce((s, p) => s + Math.max(c * p.K - p.R, 0), 0);
  let lo = 0, hi = 1;
  while (spend(hi) < B) hi *= 2;
  for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (spend(m) < B) lo = m; else hi = m; }
  const c = (lo + hi) / 2;
  return { c, g: P.map((p) => Math.max(c * p.K - p.R, 0)) };
}

function equalGrants(P, B, k, score) {
  const idx = P.map((_, i) => i).sort((a, b) => score(P[b]) - score(P[a])).slice(0, k);
  const g = P.map(() => 0);
  idx.forEach((i) => { g[i] = B / k; });
  return { g };
}
export const fundTrack = (P, B, k = FUNDED) => equalGrants(P, B, k, (p) => output(p.K, p.R));
export const fundUnder = (P, B, k = FUNDED) => equalGrants(P, B, k, (p) => -p.R);

// All three allocations at budget share b (budget = b times the researchers' present resources),
// with output added as a percentage of output with no funding.
export function allocate(P, b, k = FUNDED) {
  const B = b * totalResources(P), base = baseOutput(P);
  const gap = fundGap(P, B);
  const res = { B, c: gap.c, g: { gap: gap.g, track: fundTrack(P, B, k).g, under: fundUnder(P, B, k).g }, pct: {} };
  for (const s of STRATEGIES) res.pct[s] = 100 * outputAdded(P, res.g[s]) / base;
  return res;
}

// ---------- Text ----------

const HOW_HTML = `
<p>Each dot is a researcher, placed by resources (across) and capability (up), both on log scales. Research output needs both: \\(\\varphi(K, R) = KR/(K+R)\\), close to whichever is smaller. A funder spends a budget, set by the slider as a share of the resources the researchers already hold. Each strategy spends all of it. Hollow circles mark where researchers started; arrows show how far their grants moved them.</p>
<p><b>The gap.</b> Output is maximized when the marginal return to a grant, \\(\\partial\\varphi/\\partial R = K^2/(K+R)^2\\), is equal across funded researchers. That holds when every funded researcher has the same ratio of resources to capability. So the optimal grant fills the gap up to a line: \\(g_i = \\max(cK_i - R_i,\\,0)\\), with \\(c\\) set so the grants use the whole budget. The line \\(R = cK\\) is the funding frontier. Researchers to its left are short of resources for their capability, and the gap rule moves each of them onto it. A larger budget moves the frontier right.</p>
<p><b>Track record</b> funding gives equal grants to the ${FUNDED} researchers with the highest present output. Funding the <b>underfunded</b> gives equal grants to the ${FUNDED} with the fewest resources. Both rules come from the paper's comparison of heuristics. The first funds researchers who are already well resourced; the second funds many who lack the capability to use the money.</p>
<p>The number is research output added, as a percentage of total output with no funding. The ${N} researchers are one draw of capability and resources, each from an independent Pareto distribution with shape ${ALPHA}, the paper's defaults. Across 300 random draws the gap rule adds about twice what either heuristic adds, at every budget on the slider; this draw is typical and easy to read.</p>
<p>The gap rule assumes the funder can see capability. Real funders cannot, and track records confound capability with resources. The paper's main question is what signal of capability a funder needs, and how much peer review and lotteries gain or lose.</p>
<p>Source: A. Mohseni, S. DeDeo and K. J. S. Zollman, &ldquo;A model of optimal science funding: targeting the capability-resource gap,&rdquo; work in progress.</p>
`;

const ARIA_BASE = "Scatter plot of fifty researchers by resources (horizontal) and capability (vertical), with arrows showing how a grant strategy moves funded researchers toward more resources.";

const STYLE = `
:where(.fund-readout) { max-width: 34rem; margin: 0.8rem 0 0; font-family: var(--sans, sans-serif); font-size: 0.72rem; letter-spacing: 0.03em; color: var(--fg-2); }
:where(.fund-head) { margin: 0 0 0.35rem; }
:where(.fund-row) { display: grid; grid-template-columns: 9.5rem 1fr 3.2rem; align-items: center; gap: 0.6rem; margin: 0.18rem 0; }
:where(.fund-bar) { position: relative; height: 0.5rem; }
:where(.fund-bar i) { position: absolute; left: 0; top: 0; bottom: 0; background: var(--rule-strong); transition: width 300ms ease; }
:where(.fund-row[data-s="gap"] .fund-bar i) { background: var(--red); }
:where(.fund-val) { text-align: right; font-variant-numeric: tabular-nums; }
:where(.fund-row[data-current="true"]) { color: var(--fg); }
:where(.fund-ratio) { margin: 0.5rem 0 0; color: var(--fg); }
@media (max-width: 30rem) { :where(.fund-row) { grid-template-columns: 6.4rem 1fr 3.2rem; } }
@media (max-width: 35rem) { .model-body--funding canvas, .model--funding canvas { aspect-ratio: 1 / 1 !important; } }
`;

function ensureStyle() {
  if (typeof document === "undefined" || document.getElementById("model-funding-styles")) return;
  const st = document.createElement("style");
  st.id = "model-funding-styles";
  st.textContent = STYLE;
  document.head.appendChild(st);
}

const pctText = (v) => "+" + v.toFixed(1) + "%";
const timesText = (v) => v.toFixed(1) + "×";

// ---------- Mount ----------

export function mount(container, options = {}) {
  ensureModelStyles();
  ensureStyle();
  const inFigure = !!(container.closest && container.closest("figure.model"));
  const root = document.createElement(inFigure ? "div" : "figure");
  root.className = inFigure ? "model-body model-body--funding" : "model model--funding";
  const id = "funding-" + Math.random().toString(36).slice(2, 8);
  const rows = STRATEGIES.map((s) => `<div class="fund-row" data-s="${s}"><span class="fund-label">${LABELS[s]}</span><span class="fund-bar"><i></i></span><span class="fund-val"></span></div>`).join("");
  root.innerHTML = `
<canvas class="model-canvas" role="img" aria-describedby="${id}-desc"></canvas>
<p id="${id}-desc" class="model-desc${options.visibleDescription ? "" : " visually-hidden"}">${options.description || "Fifty researchers placed by resources and capability. Three strategies spend the same grant budget. Funding the capability-resource gap moves every researcher left of the funding frontier onto it, and adds about twice the research output of funding the best track records or the underfunded."}</p>
<div class="model-controls">
  <span class="model-actions"><button type="button" data-act="pause">Pause</button></span>
  <span>Fund</span>
  <span class="segmented" role="group" aria-label="Funding strategy">${STRATEGIES.map((s) => `<button type="button" data-act="s-${s}" aria-pressed="false">${LABELS[s]}</button>`).join("")}</span>
  <label>Budget <input type="range" data-act="budget" min="0.05" max="0.5" step="0.05" value="0.2"> <output data-act="budgetText"></output></label>
</div>
<div class="fund-readout">
  <p class="fund-head">Research output added, over no funding</p>
  ${rows}
  <p class="fund-ratio" aria-live="polite" data-act="ratio"></p>
</div>
<details class="model-how how"><summary>How it works</summary><div class="model-how-body">${HOW_HTML}</div></details>`;
  container.appendChild(root);
  const canvas = root.querySelector("canvas");
  canvas.style.aspectRatio = options.aspect || "16 / 10";
  canvas.style.maxHeight = "30rem";
  const controls = {};
  root.querySelectorAll("[data-act]").forEach((el) => { controls[el.dataset.act] = el; });
  const rowEls = {};
  root.querySelectorAll(".fund-row").forEach((el) => { rowEls[el.dataset.s] = el; });

  // ---------- State ----------

  const P = population(options.seed != null ? options.seed : SEED);
  const n = P.length;
  let reduced = prefersReducedMotion() || options.reducedMotion === true;
  let loop = null, sizer = null, ready = false;
  const tokens = new TokenWatcher(() => { if (ready && (!loop || !loop.running)) draw(); });
  let b = clamp(+options.budget || 0.2, 0.05, 0.5);
  controls.budget.value = String(b);
  let strategy = STRATEGIES.includes(options.strategy) ? options.strategy : "track";
  let auto = options.cycle !== false;      // cycles the strategies until the reader picks one
  let alloc = allocate(P, b);

  // Axis ranges are fixed over every budget and strategy, so nothing rescales while moving.
  const hi = allocate(P, 0.5);
  let Rmax = 0, Kmax = 0;
  P.forEach((p, i) => { Kmax = Math.max(Kmax, p.K); for (const s of STRATEGIES) Rmax = Math.max(Rmax, p.R + hi.g[s][i]); });
  const LR0 = Math.log(0.9), LR1 = Math.log(Rmax * 1.12), LK0 = Math.log(0.9), LK1 = Math.log(Kmax * 1.12);

  // Each dot's resources (log) as it moves: from fromX to toX, with a per-dot delay.
  const x0 = P.map((p) => Math.log(p.R));
  let cur = x0.slice(), fromX = x0.slice(), toX = x0.slice(), delay = P.map(() => 0);
  let tw = 1, twDur = 1, arrows = 0, arrowsFrom = 0, arrowsTo = 0;
  // Phases: "back" (dots return to where they started), "move" (grants move them), "hold".
  let phase = "hold", phaseT = 0;
  const BACK = 650, MOVE = 1500, STAGGER = 420, HOLD = 4200, ADJUST = 380;

  const targets = () => P.map((p, i) => Math.log(p.R + alloc.g[strategy][i]));

  function startTween(to, dur, stagger, arrowTarget) {
    fromX = cur.slice(); toX = to; tw = 0; twDur = dur;
    // Stagger by capability, highest first, so the motion reads as a sweep down the plot.
    const order = P.map((_, i) => i).sort((a, c) => P[c].K - P[a].K);
    delay = P.map(() => 0);
    if (stagger) order.forEach((i, r) => { delay[i] = (r / (n - 1)) * stagger; });
    arrowsFrom = arrows; arrowsTo = arrowTarget;
  }
  function finishTween() { cur = toX.slice(); tw = 1; arrows = arrowsTo; }

  function choose(s, animate) {
    strategy = s;
    updateText();
    if (!animate || reduced || !loop || !loop.running) {
      toX = targets(); arrowsTo = 1; finishTween(); phase = "hold"; phaseT = 0; draw(); return;
    }
    const moved = cur.some((v, i) => Math.abs(v - x0[i]) > 1e-9);
    if (moved) { phase = "back"; startTween(x0.slice(), BACK, 0, 0); }
    else { phase = "move"; startTween(targets(), MOVE, STAGGER, 1); }
    phaseT = 0;
  }

  function setBudget(v) {
    b = clamp(v, 0.05, 0.5);
    alloc = allocate(P, b);
    updateText();
    if (reduced || !loop || !loop.running || phase === "back") {
      if (phase !== "back") { toX = targets(); arrowsTo = 1; finishTween(); }
      draw(); return;
    }
    phase = "hold"; phaseT = 0;
    startTween(targets(), ADJUST, 0, 1);
  }

  function updateText() {
    const pct = alloc.pct;
    const top = Math.max(pct.gap, pct.track, pct.under);
    for (const s of STRATEGIES) {
      rowEls[s].querySelector("i").style.width = (100 * pct[s] / top).toFixed(1) + "%";
      rowEls[s].querySelector(".fund-val").textContent = pctText(pct[s]);
      rowEls[s].dataset.current = String(s === strategy);
      controls["s-" + s].setAttribute("aria-pressed", String(s === strategy));
    }
    controls.ratio.textContent = `Funding the gap adds ${timesText(pct.gap / pct.track)} the output of funding track records, and ${timesText(pct.gap / pct.under)} that of funding the underfunded.`;
    const share = Math.round(b * 100);
    controls.budgetText.textContent = `${share}% of present resources`;
    controls.budget.setAttribute("aria-valuetext", `${share} percent of present resources`);
    const funded = alloc.g[strategy].filter((g) => g > 0).length;
    canvas.setAttribute("aria-label", ARIA_BASE + ` Strategy: fund ${{ track: "track records", under: "the underfunded", gap: "the gap" }[strategy]}. ${funded} researchers funded; research output rises ${pct[strategy].toFixed(1)} percent.`);
  }

  // ---------- Drawing ----------

  let W = 1, Hh = 1;
  function layout() {
    const sans = W < 560 ? 12 : 13;
    const L = sans * 3.2, R = 16, Tp = 14, B = sans * 3.1;
    return { x0: L, x1: W - R, y0: Tp, y1: Hh - B, sans };
  }

  function draw() {
    if (!sizer) return;
    const ctx = sizer.ctx, tk = tokens.get(), g = layout();
    sizer.clear();
    const X = (lr) => g.x0 + (lr - LR0) / (LR1 - LR0) * (g.x1 - g.x0);
    const Y = (lk) => g.y1 - (lk - LK0) / (LK1 - LK0) * (g.y1 - g.y0);
    const font = `${g.sans}px "CMU Sans Serif", "Latin Modern Sans", system-ui, sans-serif`;
    const rDot = W < 560 ? 3.2 : 3.8;

    // Frontier R = cK: in log coordinates, x = ln c + y. The region to its left is shaded.
    const lc = Math.log(alloc.c);
    const fx = (lk) => X(lc + lk);
    ctx.save();
    ctx.beginPath(); ctx.rect(g.x0, g.y0, g.x1 - g.x0, g.y1 - g.y0); ctx.clip();
    const dark = tk["--bg"].replace("#", "").slice(0, 2) < "40";
    ctx.fillStyle = rgba(tk["--blue"], (strategy === "gap" ? 0.07 : 0.04) * (dark ? 1.8 : 1));
    ctx.beginPath();
    ctx.moveTo(g.x0, Y(LK0)); ctx.lineTo(fx(LK0), Y(LK0)); ctx.lineTo(fx(LK1), Y(LK1)); ctx.lineTo(g.x0, Y(LK1)); ctx.closePath(); ctx.fill();
    chalkStroke(ctx, [fx(LK0), Y(LK0), fx(LK1), Y(LK1)], { color: tk["--blue"], width: 1.4, jitter: 0, chunk: 2, dpr: sizer.dpr, alpha: strategy === "gap" ? 0.9 : 0.5 });
    ctx.restore();

    // Axes and ticks.
    ctx.save();
    ctx.strokeStyle = tk["--rule-strong"]; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(g.x0, g.y0); ctx.lineTo(g.x0, g.y1); ctx.lineTo(g.x1, g.y1); ctx.stroke();
    ctx.fillStyle = tk["--fg-2"]; ctx.font = font;
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    for (const v of [1, 2, 5, 10, 20, 50]) {
      const lv = Math.log(v); if (lv < LR0 || lv > LR1) continue;
      ctx.beginPath(); ctx.moveTo(X(lv), g.y1); ctx.lineTo(X(lv), g.y1 + 4); ctx.stroke();
      ctx.fillText(String(v), X(lv), g.y1 + 6);
    }
    ctx.fillText("resources", (g.x0 + g.x1) / 2, g.y1 + 6 + g.sans * 1.35);
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    for (const v of [1, 2, 5, 10, 20]) {
      const lv = Math.log(v); if (lv < LK0 || lv > LK1) continue;
      ctx.beginPath(); ctx.moveTo(g.x0 - 4, Y(lv)); ctx.lineTo(g.x0, Y(lv)); ctx.stroke();
      ctx.fillText(String(v), g.x0 - 6, Y(lv));
    }
    ctx.save();
    ctx.translate(g.x0 - g.sans * 2.3, (g.y0 + g.y1) / 2); ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center"; ctx.fillText("capability", 0, 0);
    ctx.restore();
    // Frontier label, placed along the line where it leaves the top or right edge.
    // Frontier label: just right of the line, 60 percent of the way up the visible part.
    const lkTop = Math.min(LK1, LR1 - lc), lkBot = Math.max(LK0, LR0 - lc);
    const lkLab = lkBot + 0.6 * (lkTop - lkBot);
    ctx.fillStyle = tk["--blue"]; ctx.globalAlpha = strategy === "gap" ? 1 : 0.7;
    ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText("funding frontier", fx(lkLab) + 6, Y(lkLab) + 2);
    ctx.restore();

    // Start markers and arrows, behind the dots.
    const g0 = alloc.g[strategy];
    ctx.save();
    for (let i = 0; i < n; i++) {
      const moved = cur[i] - x0[i];
      const y = Y(Math.log(P[i].K));
      if (moved * (X(1) - X(0)) < 0.5) continue;
      const xs = X(x0[i]), xe = X(cur[i]);
      ctx.globalAlpha = 0.55 * arrows + 0.15;
      ctx.strokeStyle = tk["--fg-2"]; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.arc(xs, y, rDot - 0.6, 0, Math.PI * 2); ctx.stroke();
      if (arrows > 0.01 && xe - xs > rDot * 2 + 3) {
        ctx.globalAlpha = 0.7 * arrows;
        const tip = xe - rDot - 1.5, base = xs + rDot;
        ctx.beginPath(); ctx.moveTo(base, y); ctx.lineTo(tip, y); ctx.stroke();
        if (tip - base > 6) {
          ctx.fillStyle = tk["--fg-2"];
          ctx.beginPath(); ctx.moveTo(tip, y); ctx.lineTo(tip - 5, y - 2.6); ctx.lineTo(tip - 5, y + 2.6); ctx.closePath(); ctx.fill();
        }
      }
    }
    ctx.restore();

    // Researchers. Funded ones are red; the rest chalk.
    ctx.save();
    for (let i = 0; i < n; i++) {
      const x = X(cur[i]), y = Y(Math.log(P[i].K));
      const funded = g0[i] > 0 && phase !== "back";
      ctx.globalAlpha = funded ? 0.95 : 0.72;
      ctx.fillStyle = funded ? tk["--red"] : tk["--chalk"];
      ctx.beginPath(); ctx.arc(x, y, rDot, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function frame(now, dt) {
    phaseT += dt;
    if (tw < 1) {
      tw = Math.min(1, tw + dt / (twDur + (phase === "move" ? STAGGER : 0)));
      const t = tw * (twDur + (phase === "move" ? STAGGER : 0));
      let done = true;
      for (let i = 0; i < n; i++) {
        const p = clamp((t - (phase === "move" ? delay[i] : 0)) / twDur, 0, 1);
        if (p < 1) done = false;
        cur[i] = fromX[i] + (toX[i] - fromX[i]) * smootherstep(p);
      }
      arrows = arrowsFrom + (arrowsTo - arrowsFrom) * smootherstep(Math.min(1, t / twDur));
      if (done) finishTween();
    }
    if (phase === "back" && tw >= 1) { phase = "move"; phaseT = 0; startTween(targets(), MOVE, STAGGER, 1); }
    else if (phase === "move" && tw >= 1) { phase = "hold"; phaseT = 0; }
    else if (phase === "hold" && auto && tw >= 1 && phaseT > HOLD) {
      choose(STRATEGIES[(STRATEGIES.indexOf(strategy) + 1) % STRATEGIES.length], true);
    }
    draw();
  }

  sizer = new CanvasSizer(canvas, (w, h) => {
    W = w; Hh = h;
    if (ready && (!loop || !loop.running)) draw();
  }, { maxDpr: options.maxDpr || 2 });
  W = sizer.w; Hh = sizer.h;

  updateText();
  loop = new Loop(root, frame);
  // First frame: the strategy's grants already applied, so a still page shows a meaningful picture.
  toX = targets(); arrowsTo = 1; finishTween();
  function applyMotionPref() {
    if (reduced) { loop.stop(); toX = targets(); arrowsTo = 1; finishTween(); phase = "hold"; }
    else loop.start();
    controls.pause.style.display = reduced ? "none" : "";
    draw();
  }
  const unReduce = onReducedMotionChange((r) => { reduced = r || options.reducedMotion === true; applyMotionPref(); });
  ready = true;
  applyMotionPref();
  // Animate in the first strategy once on screen, from the start positions.
  if (!reduced) { cur = x0.slice(); arrows = 0; phase = "move"; startTween(targets(), MOVE, STAGGER, 1); if (!loop.running) { finishTween(); phase = "hold"; draw(); } }

  // ---------- Controls ----------

  for (const s of STRATEGIES) controls["s-" + s].addEventListener("click", () => { auto = false; choose(s, true); });
  controls.budget.addEventListener("input", () => { auto = false; setBudget(+controls.budget.value); });
  controls.pause.addEventListener("click", () => {
    const p = controls.pause.dataset.paused !== "true";
    controls.pause.dataset.paused = String(p);
    controls.pause.textContent = p ? "Play" : "Pause";
    if (p) loop.pause(); else loop.resume();
  });

  return {
    element: root,
    canvas,
    pause() { loop.pause(); },
    resume() { loop.resume(); },
    get running() { return loop.running; },
    state() { return { strategy, b, phase, auto, pct: { ...alloc.pct }, c: alloc.c, funded: alloc.g[strategy].filter((g) => g > 0).length, reduced }; },
    choose(s) { auto = false; choose(s, true); },
    setBudget(v) { auto = false; controls.budget.value = String(v); setBudget(v); },
    redraw() { draw(); },
    destroy() { loop.destroy(); sizer.destroy(); tokens.destroy(); unReduce(); root.remove(); }
  };
}
