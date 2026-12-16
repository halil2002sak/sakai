// geometri2/export.ts - SVG / PNG disa aktarma (sayfa boyutunda, grid ve wireframe yok)
import type { Page } from "./model";
import { r2, sBBox } from "./model";
import { paintShape } from "./draw";

function download(b: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

export function exportPNG(page: Page) {
  const W = Math.round(page.w), H = Math.round(page.h);
  const off = document.createElement("canvas");
  off.width = W; off.height = H;
  const c = off.getContext("2d")!;
  c.fillStyle = page.bg === "white" ? "#f4f2ec" : "#0d0e11";
  c.fillRect(0, 0, W, H);
  c.translate(-page.x, -page.y);
  for (const s of orderPreview(page)) paintShape(c, s, false, 1);
  off.toBlob((b) => { if (b) download(b, `${page.name}.png`); }, "image/png");
}

export function orderPreview(page: Page): import("./model").Shape[] {
  const idx = new Map(page.layers.map((l, i) => [l.id, i]));
  return [...page.shapes].filter((s) => !s.hidden && !page.layers.find((l) => l.id === s.layer)?.hidden)
    .sort((a, b) => (idx.get(b.layer) ?? 0) - (idx.get(a.layer) ?? 0));
}

export function exportSVG(page: Page) {
  const W = Math.round(page.w), H = Math.round(page.h);
  const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]!));
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${r2(page.x)} ${r2(page.y)} ${W} ${H}" fill="none">`);
  out.push(`  <rect x="${r2(page.x)}" y="${r2(page.y)}" width="${W}" height="${H}" fill="${page.bg === "white" ? "#f4f2ec" : "#0d0e11"}"/>`);
  for (const s of orderPreview(page)) out.push(svgShape(s, esc));
  out.push("</svg>");
  download(new Blob([out.join("\n")], { type: "image/svg+xml" }), `${page.name}.svg`);
}

function svgShape(s: import("./model").Shape, esc: (v: string) => string) {
  const op = Math.max(0.05, Math.min(1, s.opacity ?? 1));
  const fill = s.fill ? esc(s.fill) : "none";
  const stroke = s.stroke && s.sw > 0 ? esc(s.stroke) : "none";
  const common = `fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="${s.sw || 1}" stroke-opacity="${op}" stroke-linecap="round" stroke-linejoin="round"`;
  if (s.kind === "circle") return `  <circle cx="${r2(s.cx ?? 0)}" cy="${r2(s.cy ?? 0)}" r="${r2(s.r ?? 0)}" ${common}/>`;
  if (s.kind === "rect") { const b = sBBox(s); return `  <rect x="${r2(b.x)}" y="${r2(b.y)}" width="${r2(b.w)}" height="${r2(b.h)}" ${common}/>`; }
  const pts = (s.pts ?? []).map((p) => `${r2(p[0])},${r2(p[1])}`).join(" ");
  return s.kind === "poly" && s.closed ? `  <polygon points="${pts}" ${common}/>` : `  <polyline points="${pts}" ${common}/>`;
}
