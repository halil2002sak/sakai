// geometri4/export.ts - SVG / PNG dışa aktarma
import type { Page, Pt } from "./core/model";
import { wallEnds } from "./core/model";
import { findLoops } from "./core/loops";

function download(b: Blob, name: string) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Dolgulu kapalı döngüler: [renk, SVG path]. */
function filledPaths(page: Page) {
  const out: { color: string; d: string }[] = [];
  for (const lp of findLoops(page)) {
    let col: string | null = null, ok = true; const d: string[] = [];
    for (let i = 0; i < lp.length; i++) {
      const a = lp[i]!, b = lp[(i + 1) % lp.length]!;
      const w = page.walls.find((q) => (q.a === a && q.b === b) || (q.a === b && q.b === a));
      if (!w || !w.fill) { ok = false; break; }
      col = w.fill; const pp = wallEnds(page, w); if (!pp) { ok = false; break; }
      if (i === 0) d.push(`M${r2(pp.a.x)} ${r2(pp.a.y)}`);
      d.push(w.ctrl ? `Q${r2(w.ctrl[0])} ${r2(w.ctrl[1])} ${r2(pp.b.x)} ${r2(pp.b.y)}` : `L${r2(pp.b.x)} ${r2(pp.b.y)}`);
    }
    if (ok && col) out.push({ color: col, d: d.join(" ") + " Z" });
  }
  return out;
}

export function exportSVG(page: Page, sw: number) {
  const W = Math.round(page.w), H = Math.round(page.h);
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
  out.push(`  <rect width="${W}" height="${H}" fill="${page.bg === "white" ? "#f4f2ec" : "#111216"}"/>`);
  for (const f of filledPaths(page)) out.push(`  <path d="${f.d}" fill="${f.color}" fill-rule="evenodd"/>`);
  for (const w of page.walls) {
    if (w.fill) continue;
    const pp = wallEnds(page, w); if (!pp) continue;
    const d = `M${r2(pp.a.x)} ${r2(pp.a.y)} ` + (w.ctrl ? `Q${r2(w.ctrl[0])} ${r2(w.ctrl[1])} ${r2(pp.b.x)} ${r2(pp.b.y)}` : `L${r2(pp.b.x)} ${r2(pp.b.y)}`);
    out.push(`  <path d="${d}" fill="none" stroke="#e6e8ec" stroke-width="${w.sw ?? sw}" stroke-linecap="round"/>`);
  }
  out.push("</svg>");
  download(new Blob([out.join("\n")], { type: "image/svg+xml" }), `${page.name}.svg`);
}

export function exportPNG(page: Page, sw: number) {
  const W = Math.round(page.w), H = Math.round(page.h);
  const off = document.createElement("canvas"); off.width = W; off.height = H;
  const c = off.getContext("2d")!;
  c.fillStyle = page.bg === "white" ? "#f4f2ec" : "#111216"; c.fillRect(0, 0, W, H);
  for (const f of filledPaths(page)) { c.fillStyle = f.color; c.fill(new Path2D(f.d), "evenodd"); }
  c.strokeStyle = "#e6e8ec"; c.lineCap = "round";
  for (const w of page.walls) {
    if (w.fill) continue;
    const pp = wallEnds(page, w); if (!pp) continue;
    c.lineWidth = w.sw ?? sw; c.beginPath(); c.moveTo(pp.a.x, pp.a.y);
    if (w.ctrl) c.quadraticCurveTo(w.ctrl[0], w.ctrl[1], pp.b.x, pp.b.y); else c.lineTo(pp.b.x, pp.b.y);
    c.stroke();
  }
  off.toBlob((b) => { if (b) download(b, `${page.name}.png`); }, "image/png");
}
void (null as unknown as Pt);
