// geometri2/draw.ts - tek tuval: sayfalar + aktif sayfa + grid + sekiller + secim + snap + minimap
import type { Doc, Grid, Page, Pt, Shape } from "./model";
import { boxHandles, edgeMids, groupBBox, handlesFor, sBBox, tracePath, vertexHandles } from "./model";
import { evenColumns, gridStep } from "./view";
import type { SnapLine } from "./snap";

export const C = {
  canvas: "#0a0b0d", panel: "#0c0c0e", panel2: "#111114", panel3: "#17171b", line: "#1e1e22", line2: "#2a2a30",
  text: "#ececef", muted: "#8b8b93", faint: "#5f5f68", sel: "#7fb4ff", snap: "#ff5da2", pageDark: "#0d0e11", pageLight: "#f4f2ec",
};

export type View = { ox: number; oy: number; zoom: number };

export type Paint = {
  cv: HTMLCanvasElement;
  W: number; H: number;
  doc: Doc;
  page: Page;
  view: View;
  selection: Set<string>;
  draft: Shape | null;
  freePts: [number, number][] | null;
  preview: boolean;            // onizleme: grid yok, gercek renk
  showGrid: boolean;
  snapLines: SnapLine[];
  drag: { kind?: string; sx?: number; sy?: number; cx?: number; cy?: number } | null;
  tool?: string;
  vertSel?: Record<string, Set<number>>;
  hover?: { kind: string; id: string; idx?: number; h?: string } | null;
  stageHover?: string | null;
};

const dpr = () => (typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);

// ekranda sabit 1-2 px kalinlik
function lineW(scale: number, px: number) { return px / scale; }

export function drawCanvas(p: Paint) {
  const c = p.cv.getContext("2d")!;
  const d = dpr();
  c.setTransform(d, 0, 0, d, 0, 0);
  c.fillStyle = C.canvas;
  c.fillRect(0, 0, p.W, p.H);

  const { view, page } = p;
  c.save();
  c.translate(view.ox, view.oy);
  c.scale(view.zoom, view.zoom);

  // 1) tum sayfa kartlari: digerleri soluk, aktif normal
  for (const pg of p.doc.pages) {
    const isActive = pg.id === page.id;
    if (!isActive) {
      c.fillStyle = pg.bg === "white" ? C.pageLight : C.panel3;
      c.globalAlpha = 0.55;
      c.fillRect(pg.x, pg.y, pg.w, pg.h);
      c.globalAlpha = 1;
      c.strokeStyle = "#2a2e37";
      c.lineWidth = lineW(view.zoom, 1.2);
      c.strokeRect(pg.x, pg.y, pg.w, pg.h);
      c.fillStyle = C.faint;
      c.font = `${Math.max(12, 22 / view.zoom * 12)}px Segoe UI, sans-serif`;
      // icerik kucuk onizleme
      c.save();
      c.beginPath(); c.rect(pg.x, pg.y, pg.w, pg.h); c.clip();
      c.translate(pg.x, pg.y);
      for (const s of pg.shapes) paintShape(c, s, false, 1);
      c.restore();
      c.fillStyle = C.muted;
      c.font = `${Math.max(10, 20)}px Segoe UI, sans-serif`;
      c.fillText(pg.name, pg.x + 8, pg.y + 22);
      c.strokeRect(pg.x, pg.y, pg.w, pg.h);
    }
  }

  // 2) aktif sayfa
  c.fillStyle = page.bg === "white" ? C.pageLight : C.pageDark;
  c.fillRect(page.x, page.y, page.w, page.h);

  c.save();
  c.beginPath(); c.rect(page.x, page.y, page.w, page.h); c.clip();
  c.translate(page.x, page.y);

  // grid: sadece edit modunda; yari seffaf, ekran px sabit 1-2, kenara tam bolunur
  if (!p.preview && p.showGrid && p.doc.grid.on) {
    paintGrid(c, page, p.doc.grid, view.zoom);
  }
  // sekiller: katman sirasina gore (katman listesi: alttan uste)
  const ordered = orderByLayers(page);
  for (const s of ordered) {
    if (s.hidden) continue;
    const layer = page.layers.find((l) => l.id === s.layer);
    if (layer?.hidden) continue;
    paintShape(c, s, !p.preview, 1);
  }
  if (p.draft) {
    // canli taslak onizleme: mavi kesikli + hafif dolu (onaylanmadi)
    c.save();
    c.setLineDash([6 / view.zoom, 4 / view.zoom]);
    tracePath(c, p.draft);
    c.fillStyle = "rgba(127,180,255,.16)"; c.fill();
    c.strokeStyle = C.sel; c.lineWidth = 2 / view.zoom; c.stroke();
    c.setLineDash([]);
    c.restore();
  }
  if (p.freePts?.length) {
    c.save();
    c.strokeStyle = C.text; c.lineWidth = lineW(view.zoom, 1.4); c.setLineDash([4 / view.zoom, 3 / view.zoom]);
    c.beginPath(); p.freePts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.stroke();
    c.setLineDash([]);
    for (const q of p.freePts) { c.fillStyle = C.sel; c.fillRect(q[0] - 3 / view.zoom, q[1] - 3 / view.zoom, 6 / view.zoom, 6 / view.zoom); }
    c.restore();
  }
  // secim cercevesi + tutamaclar
  const sel = page.shapes.filter((s) => p.selection.has(s.id));
  if (sel.length && !p.preview && p.tool === "node" && sel.length === 1 && (sel[0]!.kind === "poly" || sel[0]!.kind === "line")) {
    const s = sel[0]!;
    c.save();
    c.strokeStyle = C.sel; c.lineWidth = lineW(view.zoom, 1.2); c.setLineDash([]);
    tracePath(c, s); c.stroke();
    c.setLineDash([3 / view.zoom, 3 / view.zoom]); c.globalAlpha = 0.5; // kenar kadraj cizgisi
    c.restore();
    c.save();
    const vs = p.vertSel?.[s.id] ?? new Set<number>();
    const kk = s.kinks ?? [];
    for (const h of edgeMids(s)) { const r = 4 / view.zoom; c.fillStyle = C.panel2; c.strokeStyle = C.sel; c.lineWidth = lineW(view.zoom, 1.2); c.beginPath(); c.arc(h.x, h.y, r, 0, 6.283); c.fill(); c.stroke(); }
    for (const h of vertexHandles(s)) {
      const i = Number(h.h.slice(1)); const on = vs.has(i);
      const r = (on ? 5.5 : 4.8) / view.zoom;
      c.fillStyle = on ? "#ffd166" : C.sel;
      c.fillRect(h.x - r, h.y - r, r * 2, r * 2);
      c.strokeStyle = C.panel2; c.lineWidth = lineW(view.zoom, 1); c.strokeRect(h.x - r, h.y - r, r * 2, r * 2);
      // kulp: secili noktalar icin out kulpu (daire) — kose noktasindan 1/3 kenar boyunda
      if (on) {
        const outP = kk[i]?.out ?? [(h.x + 40 / view.zoom), h.y] as Pt;
        c.strokeStyle = "#ffd166"; c.lineWidth = lineW(view.zoom, 1); c.beginPath(); c.moveTo(h.x, h.y); c.lineTo(outP[0], outP[1]); c.stroke();
        c.fillStyle = "#ffd166"; c.beginPath(); c.arc(outP[0], outP[1], 4.5 / view.zoom, 0, 6.283); c.fill();
      }
    }
    c.restore();
  } else if (sel.length && !p.preview) {
    const b = sel.length === 1 ? sBBox(sel[0]!) : groupBBox(sel);
    c.save();
    c.strokeStyle = C.sel; c.lineWidth = lineW(view.zoom, 1.4); c.setLineDash([5 / view.zoom, 4 / view.zoom]);
    c.strokeRect(b.x, b.y, b.w, b.h); c.setLineDash([]);
    const hs = handlesFor(sel, b);
    const r = 5 / view.zoom;
    for (const h of hs) {
      c.fillStyle = sel.length === 1 && sel[0]!.kind === "poly" && (sel[0]!.pts?.length ?? 0) <= 12 ? C.sel : "#1b1f27";
      c.strokeStyle = C.sel; c.lineWidth = lineW(view.zoom, 1.4);
      c.fillRect(h.x - r, h.y - r, r * 2, r * 2);
      c.strokeRect(h.x - r, h.y - r, r * 2, r * 2);
    }
    c.restore();
  }
  // hover vurgusu: imlecin uzerindeki oge
  if (p.hover) {
    const hs = p.page.shapes.find((x) => x.id === p.hover!.id);
    if (hs) {
      c.save();
      if (p.hover.kind === "vertex" && hs.pts && p.hover.idx !== undefined) {
        const q = hs.pts[p.hover.idx]!; const r = 7.5 / view.zoom;
        c.strokeStyle = "#ffd166"; c.lineWidth = lineW(view.zoom, 2); c.beginPath(); c.arc(q[0], q[1], r, 0, 6.283); c.stroke();
      } else if (p.hover.kind === "edge" && hs.pts && p.hover.idx !== undefined) {
        const A = hs.pts[p.hover.idx]!, B = hs.pts[(p.hover.idx + 1) % hs.pts.length]!;
        c.strokeStyle = "#ffd166"; c.lineWidth = lineW(view.zoom, 3); c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke();
      } else if (p.hover.kind === "body") {
        c.strokeStyle = "#ffd166"; c.lineWidth = lineW(view.zoom, 1.5); c.setLineDash([4 / view.zoom, 3 / view.zoom]); tracePath(c, hs); c.stroke(); c.setLineDash([]);
      }
      c.restore();
    }
  }
  // marquee
  const mq = p.drag?.kind === "marquee" ? p.drag : null;
  if (mq && mq.sx !== undefined) {
    const x = Math.min(mq.sx!, mq.cx!), y = Math.min(mq.sy!, mq.cy!), w = Math.abs(mq.cx! - mq.sx!), h = Math.abs(mq.cy! - mq.sy!);
    c.fillStyle = "rgba(127,180,255,.12)"; c.strokeStyle = C.sel; c.lineWidth = lineW(view.zoom, 1.4);
    c.fillRect(x, y, w, h); c.strokeRect(x, y, w, h);
  }
  // snap kilavuzlari
  if (p.snapLines.length) {
    c.save();
    c.strokeStyle = C.snap; c.lineWidth = lineW(view.zoom, 1.4); c.setLineDash([6 / view.zoom, 4 / view.zoom]);
    for (const l of p.snapLines) {
      c.beginPath();
      if (l.axis === "x") { c.moveTo(l.at, page.y - 1000); c.lineTo(l.at, page.y + page.h + 1000); }
      else { c.moveTo(page.x - 1000, l.at); c.lineTo(page.x + page.w + 1000, l.at); }
      c.stroke();
    }
    c.restore();
  }
  c.restore(); // clip

  // sayfa kenarligi
  c.strokeStyle = page.bg === "white" ? "#c9c6bd" : "#3a3f4b";
  c.lineWidth = lineW(view.zoom, 1.2);
  c.strokeRect(page.x, page.y, page.w, page.h);
  // köşe etiketi
  c.fillStyle = page.bg === "white" ? "#555" : C.faint;
  c.font = `${lineW(view.zoom, 12)}px Segoe UI, sans-serif`;
  c.fillText(`${page.name} · ${page.w}×${page.h}`, page.x + lineW(view.zoom, 6), page.y - lineW(view.zoom, 8));
  c.restore();
}

// katman sirasi: layers[0] en ust, layers[son] en alt. shapes katman sirasi + kendi sirasi
export function orderByLayers(page: Page): Shape[] {
  // layers[0] = en ust katman -> en son cizilir. shapes dizisi de kendi icinde alttan uste.
  const idx = new Map(page.layers.map((l, i) => [l.id, i]));
  return [...page.shapes].sort((a, b) => (idx.get(b.layer) ?? 0) - (idx.get(a.layer) ?? 0));
}

// ---- sekil cizimi ----
export function paintShape(c: CanvasRenderingContext2D, s: Shape, editWireframe: boolean, alphaMul: number) {
  // edit modu = gercek gorunumun saydam hali (wireframe ile ayni gorsel, fazla kalin cizgi yok).
  // Dis cizgi kalinligi 0 ise HIC cizgi cizilmez; dolgu yoksa sadece cizgi.
  const op = clamp01(s.opacity) * alphaMul * (editWireframe ? 0.6 : 1);
  c.save();
  c.globalAlpha = op;
  c.lineJoin = "round"; c.lineCap = "round";
  tracePath(c, s);
  const hasFill = s.fill !== null && s.fill !== undefined;
  if (hasFill) { c.fillStyle = s.fill!; c.fill(); }
  if (s.stroke && s.sw > 0) { c.strokeStyle = s.stroke; c.lineWidth = s.sw; c.stroke(); }
  if (!hasFill && (!s.stroke || !(s.sw > 0))) { c.strokeStyle = editWireframe ? "#d7dbe3" : C.text; c.lineWidth = Math.max(0.5, s.sw || 1); c.stroke(); }
  c.restore();
}
function clamp01(v: number) { return Math.max(0.05, Math.min(1, typeof v === "number" ? v : 1)); }

// ---- grid ----
function paintGrid(c: CanvasRenderingContext2D, page: Page, g: Grid, scale: number) {
  const minPx = 12;
  const cx = evenColumns(page.w, g.cellW, scale, minPx);
  const cy = evenColumns(page.h, g.cellH, scale, minPx);
  c.save();
  c.globalAlpha = g.alpha;
  c.strokeStyle = page.bg === "white" ? "#000" : g.color;
  c.lineWidth = lineW(scale, 1.2);
  c.beginPath();
  // kenarlara tam oturan esit parcalar: n = floor(w/step) -> step'ler (0..n*step) cizilir, w'de kapanis ayrica
  for (let i = 1; i <= cx.n; i++) { const x = i * cx.step; if (x < page.w) { c.moveTo(x, 0); c.lineTo(x, page.h); } }
  for (let j = 1; j <= cy.n; j++) { const y = j * cy.step; if (y < page.h) { c.moveTo(0, y); c.lineTo(page.w, y); } }
  c.stroke();
  c.restore();
  // grid icerisine "1 px" vurgu: kucuk zoom'da hucre 1px ise ekranda min step gosterilir; ustte ek bilgi yok.
}

// ---- LibreCAD tarzi onizleme penceresi: sayfanin temiz (gridsiz, wireframe'siz) hali, sigdirilmis ----
export function drawPreviewPen(pc: HTMLCanvasElement, p: Paint) {
  const c = pc.getContext("2d")!;
  const w = pc.width, h = pc.height;
  c.clearRect(0, 0, w, h);
  c.fillStyle = p.page.bg === "white" ? C.pageLight : C.pageDark;
  c.fillRect(0, 0, w, h);
  const pad = 6;
  const sc = Math.min((w - pad * 2) / p.page.w, (h - pad * 2) / p.page.h);
  const ox = (w - p.page.w * sc) / 2, oy = (h - p.page.h * sc) / 2;
  c.save();
  c.beginPath(); c.rect(ox, oy, p.page.w * sc, p.page.h * sc); c.clip();
  c.translate(ox, oy); c.scale(sc, sc);
  c.translate(-p.page.x, -p.page.y);
  // temiz: sadece sekiller (wireframe yok, grid yok), katman sirasiyla
  for (const s of orderByLayers(p.page)) {
    if (s.hidden) continue;
    if (p.page.layers.find((l) => l.id === s.layer)?.hidden) continue;
    paintShape(c, s, false, 1);
  }
  c.restore();
}

// ---- minimap ----
export function drawMini(mc: HTMLCanvasElement, p: Paint) {
  const c = mc.getContext("2d")!;
  const mw = mc.width, mh = mc.height;
  c.clearRect(0, 0, mw, mh);
  c.fillStyle = C.panel; c.fillRect(0, 0, mw, mh);
  // tum sayfalarin otursugu alan
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const pg of p.doc.pages) { x0 = Math.min(x0, pg.x); y0 = Math.min(y0, pg.y); x1 = Math.max(x1, pg.x + pg.w); y1 = Math.max(y1, pg.y + pg.h); }
  if (!isFinite(x0)) return;
  const pad = 6;
  const sc = Math.min((mw - pad * 2) / Math.max(1, x1 - x0), (mh - pad * 2) / Math.max(1, y1 - y0));
  const ox = pad + ((mw - pad * 2) - (x1 - x0) * sc) / 2 - x0 * sc;
  const oy = pad + ((mh - pad * 2) - (y1 - y0) * sc) / 2 - y0 * sc;
  for (const pg of p.doc.pages) {
    c.fillStyle = pg.bg === "white" ? C.pageLight : C.panel3;
    c.fillRect(ox + pg.x * sc, oy + pg.y * sc, pg.w * sc, pg.h * sc);
    c.strokeStyle = pg.id === p.page.id ? C.sel : "#3a3f4b"; c.lineWidth = pg.id === p.page.id ? 1.5 : 1;
    c.strokeRect(ox + pg.x * sc, oy + pg.y * sc, pg.w * sc, pg.h * sc);
  }
  // gorunur alan
  const v = p.view;
  const sx = (0 - v.ox) / v.zoom, sy = (0 - v.oy) / v.zoom;
  c.strokeStyle = C.snap; c.lineWidth = 1;
  c.strokeRect(ox + sx * sc, oy + sy * sc, (p.W / v.zoom) * sc, (p.H / v.zoom) * sc);
}
