// Writes a redirect page for every page of A Primer on AI, which moved to the ∃xProof AI site.
//
//   node tools/primer-redirects.mjs <primer docs dir> <output dir> <target base URL>
//   e.g. node tools/primer-redirects.mjs /tmp/primer/docs _site/teaching/primer-on-ai https://exproof.ai/primer/
//
// For each .html file under the primer's docs/ (index.html, pages/2-5.html, ...), writes a page at
// the same path under <output dir> that sends the reader to the same page under <target base URL>,
// keeping the query and the #anchor. Like the stubs in src/redirects/redirects.njk: an immediate
// refresh, location.replace as a backup, a plain link for readers with neither, noindex, and the
// target named as canonical. PATH_PREFIX (set by the deploy workflow) locates the font.
import fs from "node:fs";
import path from "node:path";

const [src, out, base] = process.argv.slice(2);
if (!src || !out || !/^https:\/\/.+\/$/.test(base || "")) {
  console.error("usage: node tools/primer-redirects.mjs <primer docs dir> <output dir> <https://.../>");
  process.exit(2);
}
const prefix = (process.env.PATH_PREFIX || "/").replace(/\/?$/, "/");
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : e.name.endsWith(".html") ? [p] : [];
  });
}

let n = 0;
for (const file of walk(src)) {
  const rel = path.relative(src, file).split(path.sep).join("/");
  const target = base + (rel === "index.html" ? "" : rel);
  const title = (fs.readFileSync(file, "utf8").match(/<title>([^<]*)<\/title>/) || [, "A Primer on AI"])[1].trim();
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Redirecting to ${title}</title>
<meta name="description" content="A Primer on AI has moved to the ∃xProof AI site. Redirecting to ${title}.">
<meta name="robots" content="noindex">
<link rel="canonical" href="${esc(target)}">
<meta http-equiv="refresh" content="0; url=${esc(target)}">
<script>location.replace(${JSON.stringify(target)} + location.search + location.hash);</script>
<style>
  @font-face { font-family: "CMU Serif"; src: url("${prefix}assets/fonts/cmu-serif-500-roman.woff2") format("woff2"); font-weight: 400; font-style: normal; font-display: swap; }
  :root { color-scheme: light dark; }
  body { margin: 0; padding: 4rem 1rem; background: #fcfcfa; color: #141413; font: 1.1rem/1.5 "CMU Serif", "Latin Modern Roman", "Computer Modern", Georgia, serif; }
  a { color: inherit; }
  a:hover, a:focus-visible { color: #b0122b; }
  main { max-width: 34rem; margin: 0 auto; }
  @media (prefers-color-scheme: dark) {
    body { background: #050505; color: #f5f5f2; }
    a:hover, a:focus-visible { color: #d11c3d; }
  }
</style>
</head>
<body>
<main>
<p>A Primer on AI has moved to the <span style="color:#b0122b">∃</span>xProof AI site. This page is now at <a href="${esc(target)}">${title}</a>.</p>
</main>
</body>
</html>
`;
  const dest = path.join(out, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, html);
  n++;
}
if (!n) { console.error("No primer pages found in " + src); process.exit(1); }
console.log(`Wrote ${n} redirects from ${out} to ${base}.`);
