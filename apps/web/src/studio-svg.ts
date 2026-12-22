// studio-svg.ts - SVG dosyasini Studio belgesine cevirir (Paper.js ile sekil/transform, DOM ile metin).
import type { StudioDoc, StudioFont, StudioOge } from "./studio-state";
import { studioYeniId } from "./studio-state";

type PaperMod = typeof import("paper");
let paperRef: PaperMod | null = null;

async function paperAl(): Promise<PaperMod> {
  if (paperRef) return paperRef;
  const mod = await import("paper");
  const paper = ((mod as unknown as { default?: PaperMod }).default ?? (mod as unknown as PaperMod)) as PaperMod;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  paper.setup(canvas);
  paperRef = paper;
  return paper;
}

type Mat = [number, number, number, number, number, number];

function matMul(m: Mat, n: Mat): Mat {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

function matNokta(m: Mat, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function transformMat(metin: string | null): Mat {
  let m: Mat = [1, 0, 0, 1, 0, 0];
  if (!metin) return m;
  const re = /(translate|scale|rotate|matrix)\s*\(([^)]*)\)/g;
  let eslesme: RegExpExecArray | null;
  while ((eslesme = re.exec(metin))) {
    const tip = eslesme[1]!;
    const sayilar = eslesme[2]!.split(/[\s,]+/).filter(Boolean).map(Number);
    if (tip === "translate") {
      m = matMul(m, [1, 0, 0, 1, sayilar[0] ?? 0, sayilar[1] ?? 0]);
    } else if (tip === "scale") {
      const sx = sayilar[0] ?? 1;
      const sy = sayilar[1] ?? sx;
      m = matMul(m, [sx, 0, 0, sy, 0, 0]);
    } else if (tip === "rotate") {
      const a = ((sayilar[0] ?? 0) * Math.PI) / 180;
      const cx = sayilar[1] ?? 0;
      const cy = sayilar[2] ?? 0;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      m = matMul(m, [1, 0, 0, 1, cx, cy]);
      m = matMul(m, [cos, sin, -sin, cos, 0, 0]);
      m = matMul(m, [1, 0, 0, 1, -cx, -cy]);
    } else if (tip === "matrix") {
      m = matMul(m, [
        sayilar[0] ?? 1,
        sayilar[1] ?? 0,
        sayilar[2] ?? 0,
        sayilar[3] ?? 1,
        sayilar[4] ?? 0,
        sayilar[5] ?? 0,
      ]);
    }
  }
  return m;
}

function stilAttr(el: Element, ad: string): string | null {
  const direkt = el.getAttribute(ad);
  if (direkt) return direkt.trim();
  const stil = el.getAttribute("style");
  if (!stil) return null;
  const m = new RegExp(`(?:^|;)\\s*${ad}\\s*:\\s*([^;]+)`, "i").exec(stil);
  return m?.[1]?.trim() ?? null;
}

function metinOgeleri(svgMetin: string, viewBox: { x: number; y: number }): StudioOge[] {
  let dom: Document;
  try {
    dom = new DOMParser().parseFromString(svgMetin, "image/svg+xml");
  } catch {
    return [];
  }
  const kok = dom.documentElement;
  if (!kok || kok.nodeName.toLowerCase() !== "svg") return [];
  const out: StudioOge[] = [];

  function gez(el: Element, mat: Mat) {
    const etiket = el.nodeName.toLowerCase();
    const yerel = matMul(mat, transformMat(el.getAttribute("transform")));
    if (etiket === "defs" || etiket === "clippath" || etiket === "mask" || etiket === "style" || etiket === "lineargradient") {
      return;
    }
    if (etiket === "text") {
      const metin = (el.textContent ?? "").trim();
      if (!metin) return;
      const x = (Number(el.getAttribute("x")) || 0) - viewBox.x;
      const y = (Number(el.getAttribute("y")) || 0) - viewBox.y;
      const boyut = Number(stilAttr(el, "font-size")) || 16;
      const kalinlik = Number(stilAttr(el, "font-weight")) || 500;
      const aile = (stilAttr(el, "font-family") ?? "").toLowerCase();
      const font: StudioFont = /serif|georgia|times|garamond/.test(aile)
        ? "serif"
        : /mono|consolas|courier/.test(aile)
          ? "mono"
          : "sans";
      const olcek = Math.max(0.05, Math.hypot(yerel[0], yerel[1]));
      const aci = (Math.atan2(yerel[1], yerel[0]) * 180) / Math.PI;
      const [px, py] = matNokta(yerel, x, y);
      const dolgu = stilAttr(el, "fill");
      out.push({
        id: studioYeniId("txt"),
        type: "text",
        x: px,
        y: py - boyut * olcek * 0.82,
        text: metin,
        size: Math.max(4, Math.round(boyut * olcek * 10) / 10),
        font,
        weight: Math.min(900, Math.max(100, kalinlik)),
        fill: dolgu && dolgu !== "none" ? dolgu : "var(--color-black-2)",
        opacity: Number(stilAttr(el, "opacity") ?? "1") || 1,
        ...(Math.abs(aci) > 0.5 ? { rotation: Math.round(aci) } : {}),
      });
      return;
    }
    if (el.children.length) {
      for (const c of [...el.children]) gez(c, yerel);
    }
  }

  const ilkMat = matMul([1, 0, 0, 1, -viewBox.x, -viewBox.y], [1, 0, 0, 1, 0, 0]);
  for (const c of [...kok.children]) gez(c, ilkMat);
  return out;
}

function renkCss(paper: PaperMod, c: unknown): string | undefined {
  if (!c || typeof c !== "object") return undefined;
  const color = c as InstanceType<PaperMod["Color"]>;
  try {
    return color.toCSS(true);
  } catch {
    return undefined;
  }
}

/** SVG metnini Studio belgesine cevirir; basarisizsa null. */
export async function svgDenDoc(svgMetin: string, ad: string): Promise<StudioDoc | null> {
  let paper: PaperMod;
  try {
    paper = await paperAl();
  } catch {
    return null;
  }

  let dom: Document;
  try {
    dom = new DOMParser().parseFromString(svgMetin, "image/svg+xml");
  } catch {
    return null;
  }
  const svgEl = dom.documentElement;
  if (!svgEl || svgEl.nodeName.toLowerCase() !== "svg") return null;

  const vb = (svgEl.getAttribute("viewBox") ?? "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  const vbGecerli = vb.length === 4 && vb.every((n) => Number.isFinite(n)) && vb[2]! > 0 && vb[3]! > 0;
  const genAttr = parseFloat(svgEl.getAttribute("width") ?? "");
  const yukAttr = parseFloat(svgEl.getAttribute("height") ?? "");
  const vbX = vbGecerli ? vb[0]! : 0;
  const vbY = vbGecerli ? vb[1]! : 0;
  const hamW = vbGecerli ? vb[2]! : Number.isFinite(genAttr) ? genAttr : 800;
  const hamH = vbGecerli ? vb[3]! : Number.isFinite(yukAttr) ? yukAttr : 600;
  const width = Math.max(100, Math.min(4000, Math.round(hamW)));
  const height = Math.max(100, Math.min(4000, Math.round(hamH)));

  const ogeler: StudioOge[] = [];

  try {
    paper.project.clear();
    const kok = paper.project.importSVG(svgMetin) as unknown;
    const kokler: unknown[] = Array.isArray(kok) ? kok : [kok];

    type Miras = { fill?: unknown; stroke?: unknown; strokeWidth?: number; opacity?: number };
    const gez = (item: unknown, miras: Miras) => {
      if (!item || typeof item !== "object") return;
      const it = item as {
        className?: string;
        children?: unknown[];
        pathData?: string;
        bounds?: { x: number; y: number; width: number; height: number };
        fillColor?: unknown;
        strokeColor?: unknown;
        strokeWidth?: number;
        opacity?: number;
        clone: (options?: { insert?: boolean }) => unknown;
        translate?: (p: unknown) => void;
        closed?: boolean;
        toPath?: (insert?: boolean) => unknown;
      };
      const fill = it.fillColor ?? miras.fill;
      const stroke = it.strokeColor ?? miras.stroke;
      const strokeWidth = typeof it.strokeWidth === "number" ? it.strokeWidth : miras.strokeWidth;
      const opacity = typeof it.opacity === "number" ? it.opacity : miras.opacity;
      if (Array.isArray(it.children) && it.children.length) {
        for (const c of [...it.children]) gez(c, { fill, stroke, strokeWidth, opacity });
        return;
      }
      let yol = it;
      if (typeof it.pathData !== "string" && typeof it.toPath === "function") {
        const donusen = it.toPath(false) as typeof it | null;
        if (donusen) yol = donusen;
      }
      if (typeof yol.pathData !== "string" || !yol.bounds) return;
      const b = yol.bounds;
      if (!Number.isFinite(b.width) || !Number.isFinite(b.height)) return;
      if (b.width < 0.01 && b.height < 0.01) return;
      let d = yol.pathData;
      try {
        const kopya = yol.clone({ insert: false }) as typeof it;
        if (kopya.translate) kopya.translate(new paper.Point(-b.x, -b.y));
        if (typeof kopya.pathData === "string" && kopya.pathData) d = kopya.pathData;
      } catch {
        /* */
      }
      const dolgu = renkCss(paper, fill) ?? "transparent";
      const cizgi = renkCss(paper, stroke) ?? "transparent";
      const sw = typeof strokeWidth === "number" ? strokeWidth : 0;
      if (dolgu === "transparent" && (cizgi === "transparent" || sw <= 0)) return;
      const w = Math.max(0.01, b.width);
      const h = Math.max(0.01, b.height);
      ogeler.push({
        id: studioYeniId("p"),
        type: "path",
        x: Math.round(b.x * 100) / 100,
        y: Math.round(b.y * 100) / 100,
        w: Math.round(w * 100) / 100,
        h: Math.round(h * 100) / 100,
        bw: Math.round(w * 100) / 100,
        bh: Math.round(h * 100) / 100,
        d,
        fill: dolgu,
        stroke: cizgi,
        strokeWidth: Math.round(sw * 100) / 100,
        opacity: typeof opacity === "number" ? Math.max(0, Math.min(1, opacity)) : 1,
      });
    };
    for (const k of kokler) gez(k, {});
  } catch {
    /* Paper parse edemedi; yine de metinleri al */
  }

  ogeler.push(...metinOgeleri(svgMetin, { x: vbX, y: vbY }));

  return {
    name: ad,
    width,
    height,
    background: "var(--color-white-2)",
    elements: ogeler,
  };
}
