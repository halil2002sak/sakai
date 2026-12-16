// geometri3/export.ts - SVG / PNG disa aktarma (nokta + duvar)
import type { Page, Wall, Point } from "./model";
import { r2, wallCtrl, wallMid, wallPts } from "./model";
import { findLoops } from "./boolean";

function download(b: Blob, name: string) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

function wallD(page: Page, w: Wall): string | null {
  const pp = wallPts(page, w); if (!pp) return null;
  const cp = wallCtrl(page, w);
  if (!cp) return `M${r2(pp.a.x)} ${r2(pp.a.y)} L${r2(pp.b.x)} ${r2(pp.b.y)}`;
  return `M${r2(pp.a.x)} ${r2(pp.a.y)} Q${r2(cp[0])} ${r2(cp[1])} ${r2(pp.b.x)} ${r2(pp.b.y)}`;
}

// dolgulu kapalı döngüler: duvarları fill'li olan loop'lar → [rengi, döngü nokta zinciri]
export function filledLoops(page: Page): { color: string; path: string }[] {
  const out: { color: string; path: string }[] = [];
  for (const lp of findLoops(page)) {
    let col: string | null = null, ok = true; const d: string[] = [];
    for (let i = 0; i < lp.length; i++) {
      const a = lp[i]!, b2 = lp[(i + 1) % lp.length]!;
      const w = page.walls.find((q) => (q.a === a && q.b === b2) || (q.a === b2 && q.b === a)); if (!w || !w.fill) { ok = false; break; }
      col = w.fill; const pp = wallPts(page, w); if (!pp) { ok = false; break; }
      const cp = wallCtrl(page, w);
      if (i === 0) d.push(`M${r2(pp.a.x)} ${r2(pp.a.y)}`);
      d.push(cp ? `Q${r2(cp[0])} ${r2(cp[1])} ${r2(pp.b.x)} ${r2(pp.b.y)}` : `L${r2(pp.b.x)} ${r2(pp.b.y)}`);
    }
    if (ok && col) out.push({ color: col, path: d.join(" ") + " Z" });
  }
  return out;
}
// nihai çıktı: sadece içi dolu şekiller (dolgulu alanlar)
export function exportSVG(page: Page, _sw: number, _color: string) {
  const W = Math.round(page.w), H = Math.round(page.h);
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
  out.push(`  <rect width="${W}" height="${H}" fill="${page.bg === "white" ? "#f4f2ec" : "#0d0e11"}"/>`);
  for (const f of filledLoops(page)) out.push(`  <path d="${f.path}" fill="${f.color}" fill-rule="evenodd"/>`);
  out.push("</svg>");
  download(new Blob([out.join("\n")], { type: "image/svg+xml" }), `${page.name}.svg`);
}

export function exportPNG(page: Page, sw: number, color: string) {
  // nihai çıktı: sadece dolu alanlar
  const W = Math.round(page.w), H = Math.round(page.h);
  const off = document.createElement("canvas"); off.width = W; off.height = H;
  const c = off.getContext("2d")!;
  c.fillStyle = page.bg === "white" ? "#f4f2ec" : "#0d0e11"; c.fillRect(0, 0, W, H);
  for (const f of filledLoops(page)) {
    const p2 = new Path2D(f.path); c.fillStyle = f.color; c.fill(p2, "evenodd");
  }
  void sw; void color;
  off.toBlob((b) => { if (b) download(b, `${page.name}.png`); }, "image/png");
}
void 0 as unknown as Point;
