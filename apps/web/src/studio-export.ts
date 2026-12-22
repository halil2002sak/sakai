// studio-export.ts - Studio belgesini SVG'ye cevirme ve disa aktarma yardimcilari.
import type { StudioDoc, StudioFont, StudioOge } from "./studio-state";

const FONT_EXPORT: Record<StudioFont, string> = {
  sans: "Inter, Segoe UI, sans-serif",
  serif: "Source Serif 4, Georgia, serif",
  mono: "JetBrains Mono, Consolas, monospace",
};

function cozRenk(deger: string | undefined): string {
  if (!deger || deger === "transparent") return "transparent";
  const m = /^var\((--[\w-]+)\)$/.exec(deger.trim());
  if (!m) return deger;
  const v = getComputedStyle(document.documentElement).getPropertyValue(m[1]!).trim();
  return v || "#000000";
}

export function studioOgeKutu(e: StudioOge): { x: number; y: number; w: number; h: number } | null {
  if (e.type === "rect" || e.type === "ellipse") {
    return { x: e.x ?? 0, y: e.y ?? 0, w: e.w ?? 0, h: e.h ?? 0 };
  }
  if (e.type === "text") {
    const size = e.size ?? 32;
    const satirlar = (e.text ?? "").split("\n");
    const en = Math.max(size * 0.5, ...satirlar.map((s) => s.length * size * 0.56));
    return { x: e.x ?? 0, y: e.y ?? 0, w: en, h: size * 1.16 * satirlar.length };
  }
  if (e.type === "line") {
    const x1 = e.x1 ?? 0;
    const y1 = e.y1 ?? 0;
    const x2 = e.x2 ?? 0;
    const y2 = e.y2 ?? 0;
    return { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
  }
  if (e.type === "path" && e.x !== undefined && e.y !== undefined && e.w !== undefined && e.h !== undefined) {
    return { x: e.x, y: e.y, w: e.w, h: e.h };
  }
  return null;
}

/** Belgeyi seffaf arka planli SVG metnine cevirir. */
export function studioSvgMetni(d: StudioDoc): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const sar = (e: StudioOge, cx: number, cy: number, ic: string) =>
    e.rotation ? `<g transform="rotate(${e.rotation} ${cx} ${cy})">${ic}</g>` : ic;
  const govde = d.elements
    .filter((e) => !e.hidden)
    .map((e) => {
      const op = e.opacity ?? 1;
      const sw = e.strokeWidth ?? 0;
      const dolgu = cozRenk(e.fill);
      const cizgi = cozRenk(e.stroke);
      if (e.type === "rect") {
        const cx = (e.x ?? 0) + (e.w ?? 0) / 2;
        const cy = (e.y ?? 0) + (e.h ?? 0) / 2;
        return sar(
          e,
          cx,
          cy,
          `<rect x="${e.x ?? 0}" y="${e.y ?? 0}" width="${Math.max(0, e.w ?? 0)}" height="${Math.max(0, e.h ?? 0)}" rx="${e.radius ?? 0}" fill="${dolgu}" stroke="${sw > 0 ? cizgi : "none"}" stroke-width="${sw}" opacity="${op}"/>`,
        );
      }
      if (e.type === "ellipse") {
        const cx = (e.x ?? 0) + (e.w ?? 0) / 2;
        const cy = (e.y ?? 0) + (e.h ?? 0) / 2;
        return sar(
          e,
          cx,
          cy,
          `<ellipse cx="${cx}" cy="${cy}" rx="${Math.max(0, (e.w ?? 0) / 2)}" ry="${Math.max(0, (e.h ?? 0) / 2)}" fill="${dolgu}" stroke="${sw > 0 ? cizgi : "none"}" stroke-width="${sw}" opacity="${op}"/>`,
        );
      }
      if (e.type === "line") {
        const cx = ((e.x1 ?? 0) + (e.x2 ?? 0)) / 2;
        const cy = ((e.y1 ?? 0) + (e.y2 ?? 0)) / 2;
        return sar(
          e,
          cx,
          cy,
          `<line x1="${e.x1 ?? 0}" y1="${e.y1 ?? 0}" x2="${e.x2 ?? 0}" y2="${e.y2 ?? 0}" stroke="${cozRenk(e.stroke) === "transparent" ? "#000" : cizgi}" stroke-width="${sw || 3}" stroke-linecap="round" opacity="${op}"/>`,
        );
      }
      if (e.type === "text") {
        const k = studioOgeKutu(e);
        const cx = k ? k.x + k.w / 2 : 0;
        const cy = k ? k.y + k.h / 2 : 0;
        return sar(
          e,
          cx,
          cy,
          `<text x="${e.x ?? 0}" y="${e.y ?? 0}" fill="${dolgu}" opacity="${op}" dominant-baseline="hanging" style="font-family:${FONT_EXPORT[e.font ?? "sans"]};font-size:${e.size ?? 32}px;font-weight:${e.weight ?? 500};white-space:pre">${esc(e.text ?? "")}</text>`,
        );
      }
      const bw = e.bw ?? e.w ?? 1;
      const bh = e.bh ?? e.h ?? 1;
      const sx = (e.w ?? bw) / Math.max(0.0001, bw);
      const sy = (e.h ?? bh) / Math.max(0.0001, bh);
      const cx = (e.x ?? 0) + (e.w ?? 0) / 2;
      const cy = (e.y ?? 0) + (e.h ?? 0) / 2;
      return sar(
        e,
        cx,
        cy,
        `<path transform="translate(${e.x ?? 0} ${e.y ?? 0}) scale(${sx} ${sy})" d="${esc(e.d ?? "")}" fill="${dolgu}" stroke="${cizgi}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}"/>`,
      );
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${d.width}" height="${d.height}" viewBox="0 0 ${d.width} ${d.height}">${govde}</svg>`;
}

export function studioDosyaAdi(d: StudioDoc, uzanti: string): string {
  return `${(d.name || "studio").trim().replace(/[^\w.-]+/g, "-")}.${uzanti}`;
}

export function studioIndir(veri: Blob, ad: string): void {
  const url = URL.createObjectURL(veri);
  const a = document.createElement("a");
  a.href = url;
  a.download = ad;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function studioPngBlob(d: StudioDoc): Promise<Blob | null> {
  const svg = studioSvgMetni(d);
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("image"));
      img.src = url;
    });
    const c = document.createElement("canvas");
    c.width = d.width;
    c.height = d.height;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise<Blob | null>((resolve) => c.toBlob((b) => resolve(b), "image/png"));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
