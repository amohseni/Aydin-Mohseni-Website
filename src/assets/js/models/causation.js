// Causation: a causal model as a fragment of one probability distribution.
//
// After the "Fragments" animation in "A Bayesian Reduction of Causation" (Herrmann, Levinstein,
// Mohseni and Rushing; PSA 2026 slides). The steps:
//   1. An agent's credences range over a rich algebra of named variables, drawn alike, with no arrows.
//   2. She attends to a fragment: Gene, Smoking, Cancer. A dashed box closes around them and the view zooms in.
//   3. Variables she set aside can act as interventions on the fragment (red): a tobacco ban, gene editing, a cure.
//   4. The fragment then reads as a causal model: Gene -> Smoking, Gene -> Cancer.
//   5. A causal question is a conditional probability. In her distribution smoking has no effect on
//      cancer; the gene causes both. Conditioning on not smoking lowers cancer; conditioning on the
//      ban (an intervention variable, outside the fragment) does not.
//
// The numbers in step 5 come from the small joint distribution below (exported, with exact values,
// for tools/test-models-causation.mjs).
//
// mount(container, options) builds the canvas, the controls and the "How it works" disclosure.

import {
  smootherstep, clamp, mulberry32, prefersReducedMotion, onReducedMotionChange,
  TokenWatcher, rgba, CanvasSizer, Loop, ensureModelStyles
} from "./common.js";

// ---------- The distribution behind step 5 ----------

// Gene carriers: 30 percent. Smoking depends only on the gene (unless the ban is on, which sets
// it to no). Cancer depends only on the gene.
export const P_GENE = 0.3;
export const P_SMOKE = { gene: 0.8, none: 0.2 };
export const P_CANCER = { gene: 0.6, none: 0.1 };

// P(Cancer | Smoking = s), with no ban.
export function cancerGivenSmoking(s) {
  const pg = P_GENE * (s ? P_SMOKE.gene : 1 - P_SMOKE.gene);
  const pn = (1 - P_GENE) * (s ? P_SMOKE.none : 1 - P_SMOKE.none);
  return (pg * P_CANCER.gene + pn * P_CANCER.none) / (pg + pn);
}
// P(Cancer | Ban): the ban sets Smoking to no and leaves the gene alone, so cancer keeps its base rate.
export function cancerGivenBan() { return P_GENE * P_CANCER.gene + (1 - P_GENE) * P_CANCER.none; }

// ---------- Scene ----------

const FRAG = { Gene: [0, -0.55], Smoking: [-0.8, 0.55], Cancer: [0.8, 0.55] };
const ARROWS = [["Gene", "Smoking"], ["Gene", "Cancer"]];
const INTERVENTIONS = [
  { label: "S", name: "Tobacco ban", at: [-1.0, 2.15], to: "Smoking" },
  { label: "G", name: "Gene editing", at: [-2.5, -0.55], to: "Gene" },
  { label: "C", name: "Cure", at: [1.0, 2.15], to: "Cancer" }
];
const OTHER_NAMES = ["Age", "Diet", "Exercise", "Income", "Stress", "Alcohol", "Pollution", "Asbestos", "Radon", "Coffee", "Sleep", "Weight"];
const BOX = [-1.5, -1.25, 1.5, 1.47];
const RF = 0.44, RI = 0.36;

// The rest of the algebra: named variables scattered around, clear of the fragment, placed once.
function placeOthers(names, seed, wide) {
  const r = mulberry32(seed), out = [];
  const xr = wide ? 6.2 : 3.6, yr = wide ? 3.25 : 4.2;
  let tries = 0;
  while (out.length < names.length && tries++ < 8000) {
    const x = (r() * 2 - 1) * xr, y = (r() * 2 - 1) * yr + 0.1;
    let ok = !(x > -3.4 && x < 2.0 && y > -1.6 && y < 2.9);
    for (let k = 0; ok && k < out.length; k++) if (Math.abs(out[k][0] - x) < 2.3 && Math.abs(out[k][1] - y) < 1.35) ok = false;
    if (ok) out.push([x, y, names[out.length]]);
  }
  return out;
}

// Timeline, in seconds.
const T_BOX = 3.6, T_ZOOM = 5.6, T_INT = 8.6, T_ARROWS = 12.2, T_READ = 15.8, T_END = 27, T_FADE = 1.2;
export const STEPS = [
  { at: 0, text: "Her credences range over a rich algebra of variables. There are no arrows, only probabilities." },
  { at: T_BOX, text: "She attends to a fragment: Gene, Smoking and Cancer." },
  { at: T_INT, text: "Variables she set aside can act as interventions on it." },
  { at: T_ARROWS, text: "The fragment then reads as a causal model: the gene causes both smoking and cancer." },
  { at: T_READ, text: "A causal question is still a question of probability." }
];

// ---------- Text ----------

const pc = (v) => Math.round(100 * v) + "%";

const HOW_HTML = `
<p>A Bayesian agent has credences over a rich algebra: every variable she can name, and every combination of their values. Nothing in it is an arrow. To reason about a few variables she attends to a fragment of the algebra, here Gene, Smoking and Cancer. Some variables she set aside, such as a tobacco ban, gene editing or a cure, bear on the fragment from outside, and act as interventions on it. Relative to those variables, the fragment reads as a causal model.</p>
<p>The last step asks a causal question with her probabilities alone. In her distribution ${Math.round(P_GENE * 100)} percent carry the gene; carriers smoke with probability ${P_SMOKE.gene} and get cancer with probability ${P_CANCER.gene}; non-carriers ${P_SMOKE.none} and ${P_CANCER.none}. Smoking does nothing to cancer. Among non-smokers, cancer is \\(P(\\mathit{Cancer} \\mid \\neg\\mathit{Smoking}) \\approx ${cancerGivenSmoking(false).toFixed(2)}\\), because fewer of them carry the gene. Under a ban, \\(P(\\mathit{Cancer} \\mid \\mathit{Ban}) = ${cancerGivenBan().toFixed(2)}\\), the base rate: the ban stops smoking but leaves the gene alone. The second number is what a structural causal model writes \\(P(\\mathit{Cancer} \\mid do(\\neg\\mathit{Smoking}))\\). Here it is an ordinary conditional probability, given a variable outside the fragment.</p>
<p>On this view causal reasoning is probabilistic reasoning about a well-chosen fragment. The fragment is also much smaller: a joint distribution over three yes-or-no variables, each with a three-valued intervention variable, needs 215 numbers, and the whole algebra vastly more.</p>
<p>Source: D. A. Herrmann, B. A. Levinstein, A. Mohseni and B. Rushing, &ldquo;A Bayesian Reduction of Causation,&rdquo; presented at PSA 2026; the animation follows the talk's slides.</p>
`;

// ---------- Mount ----------

export function mount(container, options = {}) {
  ensureModelStyles();
  const inFigure = !!(container.closest && container.closest("figure.model"));
  const root = document.createElement(inFigure ? "div" : "figure");
  root.className = inFigure ? "model-body model-body--causation" : "model model--causation";
  const id = "causation-" + Math.random().toString(36).slice(2, 8);
  root.innerHTML = `
<canvas class="model-canvas" role="img" aria-describedby="${id}-desc"></canvas>
<p id="${id}-desc" class="model-desc${options.visibleDescription ? "" : " visually-hidden"}">${options.description || "An agent's credences range over many named variables, with no arrows. She attends to three of them, Gene, Smoking and Cancer. Variables left outside, a tobacco ban, gene editing and a cure, act as interventions, and the three then read as a causal model in which the gene causes both smoking and cancer."}</p>
<div class="model-controls">
  <span class="model-actions"><button type="button" data-act="pause">Pause</button><button type="button" data-act="restart">Restart</button></span>
  <span class="segmented" role="group" aria-label="Step">${STEPS.map((_, i) => `<button type="button" data-act="step${i}" aria-pressed="false" aria-label="Step ${i + 1}">${i + 1}</button>`).join("")}</span>
</div>
<p class="model-desc cause-step" aria-live="polite" data-act="caption"></p>
<details class="model-how how"><summary>How it works</summary><div class="model-how-body">${HOW_HTML}</div></details>`;
  container.appendChild(root);
  const canvas = root.querySelector("canvas");
  canvas.style.aspectRatio = options.aspect || "16 / 10";
  canvas.style.maxHeight = "30rem";
  if (!document.getElementById("model-causation-styles")) {
    const st = document.createElement("style"); st.id = "model-causation-styles";
    st.textContent = "@media (max-width: 35rem) { .model-body--causation canvas, .model--causation canvas { aspect-ratio: 1 / 1 !important; } }";
    document.head.appendChild(st);
  }
  const controls = {};
  root.querySelectorAll("[data-act]").forEach((el) => { controls[el.dataset.act] = el; });

  let reduced = prefersReducedMotion() || options.reducedMotion === true;
  let loop = null, sizer = null, ready = false;
  const tokens = new TokenWatcher(() => { if (ready && (!loop || !loop.running)) draw(); });
  let t = reduced ? T_END - 1 : 0, W = 1, Hh = 1, others = [], wideLayout = null;
  let stepShown = -1;

  function stepAt(time) { let k = 0; STEPS.forEach((s, i) => { if (time >= s.at) k = i; }); return k; }
  function updateText() {
    const k = stepAt(t);
    if (k === stepShown) return;
    stepShown = k;
    controls.caption.textContent = STEPS[k].text + (k === 4
      ? ` Among non-smokers, ${pc(cancerGivenSmoking(false))} get cancer. Under a tobacco ban, ${pc(cancerGivenBan())} do: the ban stops smoking but not the gene.`
      : "");
    STEPS.forEach((_, i) => controls["step" + i].setAttribute("aria-pressed", String(i === k)));
    canvas.setAttribute("aria-label", "Animated diagram, step " + (k + 1) + " of 5. " + STEPS[k].text);
  }

  // ---------- Drawing ----------

  function draw() {
    if (!sizer) return;
    const ctx = sizer.ctx, tk = tokens.get();
    sizer.clear();
    const wide = W >= 560;
    if (wide !== wideLayout) { wideLayout = wide; others = placeOthers(OTHER_NAMES.slice(0, wide ? 12 : 8), 7, wide); }
    const ss = (a, b) => smootherstep(clamp((t - a) / b, 0, 1));
    const fadeIn = ss(0, 1.2), fadeOut = 1 - ss(T_END - T_FADE, T_FADE), fade = fadeIn * fadeOut;
    const box = ss(T_BOX, 1.2), zoom = ss(T_ZOOM, 2.4), intv = ss(T_INT, 1.2), arr = ss(T_ARROWS, 1.2), read = ss(T_READ, 1.0);
    // Scale: the full algebra fits at zoom 0; the fragment and its interventions fill the view at zoom 1.
    const s0 = wide ? Math.min(W / 14, Hh / 7.6) : Math.min(W / 8.6, Hh / 9.6);
    const s1 = Math.min(W / (wide ? 9.5 : 6.4), Hh / 4.6);
    const s = s0 + (s1 - s0) * zoom;
    // At step 5 the fragment slides left to make room for the two bars.
    const shift = wide ? -0.16 * W * read : 0;
    const cx = 0.5 * W + (wide ? 0.04 * W * zoom : 0.05 * W * zoom) + shift, cy = 0.5 * Hh - (0.8 * s) * zoom;
    const X = (p) => cx + p[0] * s, Y = (p) => cy + p[1] * s;
    const ink = (a) => rgba(tk["--fg"], clamp(a * fade, 0, 1));
    const red = (a) => rgba(tk["--red"], clamp(a * fade, 0, 1));
    const lw = Math.max(1.1, 0.024 * s);
    const nameFont = (px) => `italic ${px}px "CMU Serif", "Latin Modern Roman", Georgia, serif`;
    const small = W < 560 ? 12 : 13;

    function circle(p, r, stroke, w) {
      ctx.beginPath(); ctx.arc(X(p), Y(p), r * s, 0, Math.PI * 2);
      ctx.fillStyle = tk["--bg"]; ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.stroke();
    }
    function nameBelow(p, r, nm, col) {
      ctx.font = nameFont(small); ctx.fillStyle = col; ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.fillText(nm, X(p), Y(p) + r * s + 3);
    }
    // I with a subscript, centered at p.
    function interventionGlyph(p, sub, col, px) {
      ctx.fillStyle = col; ctx.textBaseline = "middle";
      ctx.font = nameFont(px); const wI = ctx.measureText("I").width;
      ctx.font = nameFont(px * 0.62); const wS = ctx.measureText(sub).width;
      const x0 = X(p) - (wI + wS) / 2;
      ctx.textAlign = "left"; ctx.font = nameFont(px); ctx.fillText("I", x0, Y(p));
      ctx.font = nameFont(px * 0.62); ctx.fillText(sub, x0 + wI + 0.5, Y(p) + px * 0.28);
    }
    function arrow(p, q, rp, rq, col, prog) {
      const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
      const x0 = X(p) + ux * rp * s, y0 = Y(p) + uy * rp * s, x1 = X(q) - ux * (rq * s + 2), y1 = Y(q) - uy * (rq * s + 2);
      const hd = Math.max(6, 0.16 * s), xe = x0 + (x1 - x0) * prog, ye = y0 + (y1 - y0) * prog;
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = Math.max(1.4, 0.028 * s);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(xe - ux * hd * 0.6, ye - uy * hd * 0.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(xe, ye);
      ctx.lineTo(xe - ux * hd - uy * hd * 0.5, ye - uy * hd + ux * hd * 0.5);
      ctx.lineTo(xe - ux * hd + uy * hd * 0.5, ye - uy * hd - ux * hd * 0.5); ctx.closePath(); ctx.fill();
    }

    // The rest of the algebra leaves the picture as she zooms in.
    if (zoom < 0.999) for (const o of others) {
      circle(o, RI, ink(0.5 * (1 - zoom)), lw);
      nameBelow(o, RI, o[2], ink(0.65 * (1 - zoom)));
    }
    // The fragment's box, drawn as a dashed line that closes.
    if (box > 0.001) {
      const bw = (BOX[2] - BOX[0]) * s, bh = (BOX[3] - BOX[1]) * s, per = 2 * (bw + bh);
      ctx.save(); ctx.strokeStyle = ink(0.7); ctx.lineWidth = lw;
      ctx.setLineDash(box < 1 ? [per * box, per] : [Math.max(4, 0.1 * s), Math.max(3, 0.08 * s)]);
      ctx.strokeRect(X([BOX[0], 0]), Y([0, BOX[1]]), bw, bh); ctx.restore();
    }
    // Arrows: interventions into the fragment (red), then the fragment's own.
    if (intv > 0.001) INTERVENTIONS.forEach((v) => arrow(v.at, FRAG[v.to], RI, RF, red(0.9), intv));
    if (arr > 0.001) ARROWS.forEach((e) => arrow(FRAG[e[0]], FRAG[e[1]], RF, RF, ink(0.85), arr));
    // Intervention variables: before the zoom they look like every other variable.
    INTERVENTIONS.forEach((v) => {
      const hot = intv > 0.5;
      circle(v.at, RI, hot ? red(0.9) : ink(0.5 + 0.3 * zoom), lw * (1 + 0.2 * intv));
      nameBelow(v.at, RI, v.name, hot ? red(0.9) : ink(0.65 + 0.25 * zoom));
      if (zoom > 0.01) interventionGlyph(v.at, v.label, hot ? red(0.95 * zoom) : ink(0.8 * zoom), Math.max(11, 0.3 * s));
    });
    // The fragment's variables: names below at first, inside the circle once zoomed.
    Object.keys(FRAG).forEach((nm) => {
      const p = FRAG[nm];
      circle(p, RI + (RF - RI) * zoom, ink(0.5 + 0.35 * zoom), lw * (1 + 0.3 * zoom));
      if (zoom < 0.99) nameBelow(p, RI, nm, ink((0.65 + 0.25 * box) * (1 - zoom)));
      if (zoom > 0.01) {
        ctx.font = nameFont(Math.max(10, 0.17 * s)); ctx.fillStyle = ink(0.9 * zoom);
        ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(nm, X(p), Y(p));
      }
    });
    // Step 5: two conditional probabilities from her one distribution.
    if (read > 0.001 && wide) {
      const a = cancerGivenSmoking(false), b = cancerGivenBan();
      const rows = [["P(Cancer | not Smoking)", a, ink(0.85)], ["P(Cancer | Ban)", b, red(0.9)]];
      const bx = X([BOX[2], 0]) + 1.0 * s, by = Y([0, -0.2]);
      const bwMax = Math.min(0.3 * W, W - bx - 56), rh = 7, full = 0.3;
      ctx.save(); ctx.globalAlpha = read;
      rows.forEach(([label, v, col], i) => {
        const y = by + i * (small * 4.2);
        ctx.font = nameFont(small + 1); ctx.fillStyle = col; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
        ctx.fillText(label, bx, y);
        ctx.fillStyle = ink(0.1); ctx.fillRect(bx, y + 8, bwMax, rh);
        ctx.fillStyle = col; ctx.fillRect(bx, y + 8, bwMax * v / full, rh);
        ctx.font = `${small}px "CMU Sans Serif", system-ui, sans-serif`; ctx.fillStyle = ink(0.85); ctx.textBaseline = "middle";
        ctx.fillText(pc(v), bx + bwMax + 8, y + 8 + rh / 2);
      });
      ctx.restore();
    }
    updateText();
  }

  function frame(now, dt) {
    t += dt / 1000;
    if (t >= T_END) t = 0;
    draw();
  }

  sizer = new CanvasSizer(canvas, (w, h) => { W = w; Hh = h; if (ready && (!loop || !loop.running)) draw(); }, { maxDpr: options.maxDpr || 2 });
  W = sizer.w; Hh = sizer.h;
  loop = new Loop(root, frame);

  // A still frame for step k: the end of that step's build, before the next begins.
  function holdAt(k) { t = k < 4 ? STEPS[k + 1].at - 0.4 : T_END - T_FADE - 0.5; }
  function applyMotionPref() {
    if (reduced) { loop.stop(); if (t < T_READ) holdAt(4); }
    else loop.start();
    controls.pause.style.display = reduced ? "none" : "";
    controls.restart.style.display = reduced ? "none" : "";
    draw();
  }
  const unReduce = onReducedMotionChange((r) => { reduced = r || options.reducedMotion === true; applyMotionPref(); });
  ready = true;
  applyMotionPref();
  if (!reduced && !loop.running) { holdAt(4); draw(); }

  // ---------- Controls ----------

  STEPS.forEach((_, i) => controls["step" + i].addEventListener("click", () => {
    if (reduced || !loop.running) holdAt(i); else t = Math.max(0, i === 0 ? 0 : STEPS[i].at - 0.2);
    draw();
  }));
  controls.restart.addEventListener("click", () => { t = 0; draw(); });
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
    state() { return { t, step: stepAt(t), reduced }; },
    seek(time) { t = time; draw(); },
    redraw() { draw(); },
    destroy() { loop.destroy(); sizer.destroy(); tokens.destroy(); unReduce(); root.remove(); }
  };
}
