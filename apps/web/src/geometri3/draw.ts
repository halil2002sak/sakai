// geometri3/draw.ts - CAD tuvali: sayfalar, nokta/duvar cizimi, isaretli secim, onizleme
import type { Doc, Page, Pt, Point, Wall } from "./model";
import { isLocked, isVisible, layerOf, wallCtrl, wallMid, wallPath, wallPts } from "./model";
import { groupMP, findLoops } from "./boolean";

export const COL = {
  bg: "#0a0b0d", panel: "#0c0c0e", panel2: "#111114", panel3: "#17171b", line: "#1e1e22", line2: "#2a2a30",
  text: "#ececef", muted: "#8b8b93", faint: "#5f5f68", sel: "#7fb4ff", snap: "#ff5da2", warn: "#ffb86b", pageDark: "#0d0e11", pageLight: "#f4f2ec",
};

export type View = { ox: number; oy: number; zoom: number };

export type Paint = {
  cv: HTMLCanvasElement; W: number; H: number;
  doc: Doc; page: Page; view: View;
  preview: boolean;
  wire?: boolean;
  showGrid: boolean;
  color: string; sw: number;
  // kalem durumu
  hoverPoint?: string | null; hoverWall?: string | null; hoverMid?: string | null;
  chainFrom?: string | null;       // duvar cekme: baslangic noktasi id
  chainDraft?: Pt | null;           // duvar onizleme ucu (dunya)
  // isaretli (secili) nesneler
  selPoints: Set<string>; selWalls: Set<string>;
  tool?: string;
  autoFix?: boolean;
  pending?: { kind: string; id?: string; x?: number; y?: number; a?: string; b?: string; pts?: { id: string; x: number; y: number }[] }[];
  guidesOn?: boolean;
  filletRadius?: number;
  cursorWorld?: [number, number] | null;
  drag?: { kind?: string; sx?: number; sy?: number } | null;
  // onizleme (onaylanmamis islem) icin ozel: cizim modlari yok
};

const dpr = () => (typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
const lw = (scale: number, px: number) => px / scale;

export function drawCanvas(p: Paint) {
  const c = p.cv.getContext("2d")!;
  const d = dpr();
  c.setTransform(d, 0, 0, d, 0, 0);
  c.fillStyle = COL.bg; c.fillRect(0, 0, p.W, p.H);
  const { view, page, doc } = p;

  c.save();
  c.translate(view.ox, view.oy); c.scale(view.zoom, view.zoom);

  // TEK SONSUZ GRID (tüm tuval, EN ALTTAN): sayfaların içi temiz çıktı alanı → grid sayfa içinde GÖRÜNMEZ
  if (p.showGrid && doc.grid.on) {
    c.save();
    c.setTransform(d, 0, 0, d, 0, 0);
    paintGrid(c, doc.grid, view, p.W, p.H, page.bg === "white");
    c.restore();
  }

  // sayfa kartlari (digerleri soluk)
  for (const pg of doc.pages) {
    const act = pg.id === page.id;
    c.globalAlpha = act ? 1 : 0.45;
    if (!act) {
      c.fillStyle = pg.bg === "white" ? COL.pageLight : COL.panel3;
      c.fillRect(pg.x, pg.y, pg.w, pg.h);
      c.strokeStyle = "#2a2e37"; c.lineWidth = lw(view.zoom, 1.2); c.strokeRect(pg.x, pg.y, pg.w, pg.h);
      c.save(); c.beginPath(); c.rect(pg.x, pg.y, pg.w, pg.h); c.clip(); c.translate(pg.x, pg.y);
      paintPage(c, pg, p, true);
      c.restore();
    }
  }
  // aktif sayfa (temiz zemin — grid sayfanın altında kaldı)
  c.globalAlpha = 1;
  c.fillStyle = page.bg === "white" ? COL.pageLight : COL.pageDark;
  c.fillRect(page.x, page.y, page.w, page.h);

  c.save(); c.beginPath(); c.rect(page.x, page.y, page.w, page.h); c.clip();
  c.translate(page.x, page.y);
  paintPage(c, page, p, false);
  c.restore();
  // sayfa sinir (aktif sayfa vurgulu)
  c.strokeStyle = page.bg === "white" ? "#8a8a8a" : "#5b6a86"; c.lineWidth = lw(view.zoom, 1.5);
  c.strokeRect(page.x, page.y, page.w, page.h);
  // sayfa etiketi
  c.fillStyle = page.bg === "white" ? "#666" : COL.faint;
  c.font = `${lw(view.zoom, 12)}px Segoe UI, sans-serif`;
  c.fillText(`${page.name} · ${page.w}×${page.h}`, page.x + lw(view.zoom, 6), page.y - lw(view.zoom, 8));
  c.restore();
}

// sayfa icerigi: noktalar + duvarlar (isaretli/provizyon vurgusu ile)
function paintPage(c: CanvasRenderingContext2D, pg: Page, p: Paint, ghost: boolean) {
  const z = p.view.zoom;
  const col = p.preview ? "#f1efe8" : p.color;
  // grup dolgulari (kapali grup donguleri) - duvar altinda
  if (!p.preview && pg.groupStyles) {
    for (const gid of Object.keys(pg.groupStyles)) {
      const st = pg.groupStyles[gid]; if (!st?.fill || st.hidden) continue;
      const mp = groupMP(pg, gid); if (!mp) continue;
      const polys = mp as unknown as Pt[][][];
      c.save(); c.globalAlpha = st.fillAlpha ?? 0.35;
      c.fillStyle = st.fill;
      for (const poly of polys) for (const ring of poly) {
        if (!ring?.length) continue;
        c.beginPath(); c.moveTo(ring[0]![0], ring[0]![1]);
        for (let i = 1; i < ring.length; i++) c.lineTo(ring[i]![0], ring[i]![1]);
        c.closePath(); c.fill("evenodd");
      }
      c.restore();
    }
  }
  // dolgulu kapali donguler (duvarlarda fill): wireframe'de tarama (hatch), dolu modda renkli dolgu
  if (pg.walls.some((w) => w.fill) || pg.groupStyles) {
    const filled = new Map<string, string>();
    for (const w of pg.walls) if (w.fill) filled.set(w.id, w.fill);
    if (filled.size) {
      const loops = findLoops(pg);
      c.save();
      for (const lp of loops) {
        let col: string | null = null, ok = true;
        for (let i = 0; i < lp.length; i++) {
          const a = lp[i]!, b2 = lp[(i + 1) % lp.length]!;
          const w = pg.walls.find((q) => (q.a === a && q.b === b2) || (q.a === b2 && q.b === a));
          if (!w || !w.fill) { ok = false; break; } col = w.fill;
        }
        if (!ok || !col) continue;
        c.beginPath();
        for (let i = 0; i < lp.length; i++) {
          const a = lp[i]!, b2 = lp[(i + 1) % lp.length]!;
          const w = pg.walls.find((q) => (q.a === a && q.b === b2) || (q.a === b2 && q.b === a)); if (!w) continue;
          const pp = wallPts(pg, w); if (!pp) continue;
          if (i === 0) c.moveTo(pp.a.x, pp.a.y);
          const cp = wallCtrl(pg, w);
          if (cp) c.quadraticCurveTo(cp[0], cp[1], pp.b.x, pp.b.y); else c.lineTo(pp.b.x, pp.b.y);
        }
        c.closePath();
        if (p.preview) {
          // dolu görünüm: renkli dolgu
          c.globalAlpha = 0.45; c.fillStyle = col; c.fill("evenodd");
        } else {
          // wireframe: tarama (hatch) deseni
          const pat = (() => { const pc = document.createElement("canvas"); pc.width = 8; pc.height = 8; const px = pc.getContext("2d")!; px.strokeStyle = col; px.globalAlpha = 0.8; px.lineWidth = 1; px.beginPath(); px.moveTo(0, 8); px.lineTo(8, 0); px.stroke(); return c.createPattern(pc, "repeat")!; })();
          c.globalAlpha = 0.9; c.fillStyle = pat; c.fill("evenodd");
        }
      }
      c.restore();
    }
  }
  // duvarlar (gizli katman atlanir; kilitli katman soluk)
  for (const w of pg.walls) {
    if (!isVisible(pg, w.layer)) continue;
    if (w.groupId && pg.groupStyles?.[w.groupId]?.hidden) continue;
    if (w.fill) continue; // doldurulmuş bölgenin kalıbı (çizgisi) gösterilmez — sadece dolu alan
    const pp = wallPts(pg, w); if (!pp) continue;
    c.beginPath();
    c.moveTo(pp.a.x, pp.a.y);
    { const cp = wallCtrl(pg, w); if (!cp) c.lineTo(pp.b.x, pp.b.y); else c.quadraticCurveTo(cp[0], cp[1], pp.b.x, pp.b.y); }
    const selW = p.selWalls.has(w.id), hov = p.hoverWall === w.id;
    const locked = isLocked(pg, w.layer);
    c.globalAlpha = locked ? 0.35 : 1;
    c.strokeStyle = selW ? COL.snap : hov ? COL.warn : p.preview ? col : locked ? "#7f8794" : "#d7dbe3";
    c.lineWidth = lw(z, w.sw && w.sw > 0 ? w.sw : p.sw);
    c.lineCap = "round";
    c.stroke();
    c.globalAlpha = 1;
  }
  // duvar orta tutamaclari (egim noktalari) — sadece duvar aracinda, ufak ve sari hover
  if (!ghost && !p.preview && p.tool === "draw") {
    for (const w of pg.walls) {
      if (!isVisible(pg, w.layer) || isLocked(pg, w.layer)) continue;
      const pp = wallPts(pg, w); if (!pp) continue;
      const mid = wallMid(pg, w)!;
      const active = p.hoverMid === w.id || p.hoverWall === w.id || p.selWalls.has(w.id);
      if (!active && !p.preview) { // hep hafif goster
      }
      c.beginPath(); c.arc(mid[0], mid[1], lw(z, active ? 4.5 : 3), 0, 6.283);
      c.fillStyle = active ? COL.snap : "rgba(215,219,227,0.35)";
      c.fill();
      if (active) { c.strokeStyle = COL.snap; c.lineWidth = lw(z, 1.5); c.stroke(); }
    }
  }
  // noktalar
  for (const pt of pg.points) {
    if (!isVisible(pg, pt.layer)) continue;
    if (pt.groupId && pg.groupStyles?.[pt.groupId]?.hidden) continue;
    const locked = isLocked(pg, pt.layer);
    c.globalAlpha = locked ? 0.35 : 1;
    const selP = p.selPoints.has(pt.id), hov = p.hoverPoint === pt.id;
    const vis = hov || selP || p.hoverPoint === pt.id;
    if (!vis) continue; // nokta görünmez — sadece fare üstünde veya seçiliyken tutamak olur
    const r = lw(z, hov ? 4 : 3);
    c.beginPath(); c.arc(pt.x, pt.y, r, 0, 6.283);
    c.fillStyle = hov ? COL.warn : COL.sel;
    c.fill();
    if (selP) { c.strokeStyle = "#fff"; c.lineWidth = lw(z, 1.5); c.stroke(); }
    c.globalAlpha = 1;
  }
  // bekleyen (Onayla/Iptal) taslak: duvar veya tasinan nokta
  if (!ghost && p.pending?.length) {
    c.save();
    for (const pd of p.pending) {
      if (pd.kind === "wall") {
        const a = pg.points.find((q) => q.id === pd.a), b = pg.points.find((q) => q.id === pd.b);
        if (a && b) { c.setLineDash([6 / z, 4 / z]); c.strokeStyle = COL.snap; c.lineWidth = lw(z, p.sw); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.setLineDash([]); }
      } else if (pd.kind === "movemany" && pd.pts) {
        for (const m of pd.pts) { const q0 = pg.points.find((q) => q.id === m.id); if (!q0) continue; c.setLineDash([4 / z, 3 / z]); c.strokeStyle = COL.snap; c.lineWidth = lw(z, 1.2); c.beginPath(); c.moveTo(q0.x, q0.y); c.lineTo(m.x, m.y); c.stroke(); c.setLineDash([]); c.fillStyle = COL.snap; c.beginPath(); c.arc(m.x, m.y, lw(z, p.sw / 2), 0, 6.283); c.fill(); }
      } else if (pd.kind === "move" && pd.id) {
        const q0 = pg.points.find((q) => q.id === pd.id);
        if (q0 && pd.x !== undefined) {
          c.setLineDash([4 / z, 3 / z]); c.strokeStyle = COL.snap; c.lineWidth = lw(z, 1.2);
          c.beginPath(); c.moveTo(q0.x, q0.y); c.lineTo(pd.x, pd.y!); c.stroke(); c.setLineDash([]);
          c.fillStyle = COL.snap; c.beginPath(); c.arc(pd.x, pd.y!, lw(z, p.sw / 2), 0, 6.283); c.fill();
        }
      }
    }
    c.restore();
  }
  // pergel / cetvel surukleme onizlemesi
  if (!ghost && !p.preview) {
    if (p.drag?.kind === "compass") {
      const cd = p.drag as unknown as { cx: number; cy: number; r: number };
      if (cd.r > 0) {
        c.save(); c.setLineDash([6 / z, 4 / z]); c.strokeStyle = COL.snap; c.lineWidth = lw(z, p.sw);
        c.beginPath(); c.arc(cd.cx, cd.cy, cd.r, 0, 6.283); c.stroke();
        c.setLineDash([]); c.fillStyle = COL.snap; c.beginPath(); c.arc(cd.cx, cd.cy, lw(z, 3), 0, 6.283); c.fill();
        // yaricap cizgisi
        c.strokeStyle = "rgba(255,93,162,0.5)"; c.beginPath(); c.moveTo(cd.cx, cd.cy); c.lineTo(cd.cx + cd.r, cd.cy); c.stroke();
        c.restore();
      }
    }
    if (p.drag?.kind === "ruler") {
      const rd = p.drag as unknown as { sx: number; sy: number; ox: number; oy: number };
      c.save(); c.setLineDash([6 / z, 4 / z]); c.strokeStyle = COL.snap; c.lineWidth = lw(z, p.sw);
      c.beginPath(); c.moveTo(rd.sx, rd.sy); c.lineTo(rd.ox, rd.oy); c.stroke(); c.setLineDash([]);
      c.fillStyle = COL.snap;
      for (const [x, y] of [[rd.sx, rd.sy], [rd.ox, rd.oy]] as [number, number][]) { c.beginPath(); c.arc(x, y, lw(z, 3), 0, 6.283); c.fill(); }
      c.restore();
    }
  }
  // sayfa sürükleme onizlemesi
  if (!ghost && p.drag?.kind === "newpage") {
    const nd = p.drag as unknown as { sx: number; sy: number; ox?: number; oy?: number };
    const x = Math.min(nd.sx, nd.ox ?? nd.sx), yy = Math.min(nd.sy, nd.oy ?? nd.sy), w = Math.abs((nd.ox ?? nd.sx) - nd.sx), h = Math.abs((nd.oy ?? nd.sy) - nd.sy);
    c.save(); c.setLineDash([8 / z, 5 / z]); c.strokeStyle = COL.sel; c.lineWidth = lw(z, 1.4); c.strokeRect(x, yy, w, h);
    c.setLineDash([]); c.fillStyle = COL.sel; c.font = `${lw(z, 11)}px Segoe UI, sans-serif`; c.fillText(`${Math.round(w)}×${Math.round(h)}`, x + lw(z, 4), yy - lw(z, 6));
    c.restore();
  }
  // dikdörtgen sürükleme onizlemesi
  if (!ghost && !p.preview && p.drag?.kind === "rect") {
    const rd = p.drag as unknown as { sx: number; sy: number; ox?: number; oy?: number };
    const x = Math.min(rd.sx, rd.ox ?? rd.sx), yy = Math.min(rd.sy, rd.oy ?? rd.sy), w = Math.abs((rd.ox ?? rd.sx) - rd.sx), h = Math.abs((rd.oy ?? rd.sy) - rd.sy);
    c.save(); c.setLineDash([6 / z, 4 / z]); c.strokeStyle = COL.snap; c.lineWidth = lw(z, p.sw); c.strokeRect(x, yy, w, h);
    c.setLineDash([]); c.fillStyle = COL.snap;
    for (const [px, py] of [[x, yy], [x + w, yy], [x + w, yy + h], [x, yy + h]] as [number, number][]) { c.beginPath(); c.arc(px, py, lw(z, 3), 0, 6.283); c.fill(); }
    c.restore();
  }
  // kutu secim cercevesi
  if (!ghost && !p.preview && p.drag?.kind === "box") {
    const dr = p.drag as unknown as { sx: number; sy: number; ox?: number; oy?: number };
    const x = Math.min(dr.sx, dr.ox ?? dr.sx), y = Math.min(dr.sy, dr.oy ?? dr.sy), w = Math.abs((dr.ox ?? dr.sx) - dr.sx), h = Math.abs((dr.oy ?? dr.sy) - dr.sy);
    c.save(); c.setLineDash([5 / z, 4 / z]); c.strokeStyle = COL.sel; c.fillStyle = "rgba(127,180,255,0.08)"; c.lineWidth = lw(z, 1.2);
    c.fillRect(x, y, w, h); c.strokeRect(x, y, w, h); c.restore();
  }
  // hizalama kilavuzlari (pembe): imlecin x/y'si bir nokta/kenar/merkez ile hizaliysa cizgi
  if (!ghost && !p.preview && p.guidesOn && p.cursorWorld) {
    const zz = p.view.zoom, tol = 7 / zz;
    const cx = p.cursorWorld[0], cy = p.cursorWorld[1];
    const xs: { v: number; w: number }[] = [{ v: p.page.x, w: 0 }, { v: p.page.x + p.page.w / 2, w: 0 }, { v: p.page.x + p.page.w, w: 0 }, { v: cx, w: 2 }];
    const ys: { v: number; w: number }[] = [{ v: p.page.y, w: 0 }, { v: p.page.y + p.page.h / 2, w: 0 }, { v: p.page.y + p.page.h, w: 0 }, { v: cy, w: 2 }];
    for (const pt of pg.points) { xs.push({ v: p.page.x + pt.x, w: 0 }); ys.push({ v: p.page.y + pt.y, w: 0 }); }
    c.save(); c.setLineDash([5 / zz, 4 / zz]); c.strokeStyle = COL.snap; c.lineWidth = lw(zz, 1.2);
    let gx: number | null = null, gy: number | null = null;
    for (const x of xs) if (x.w === 0 && Math.abs(x.v - cx) <= tol) { gx = x.v; break; }
    for (const y of ys) if (y.w === 0 && Math.abs(y.v - cy) <= tol) { gy = y.v; break; }
    if (gx !== null) { c.beginPath(); c.moveTo(gx, p.page.y); c.lineTo(gx, p.page.y + p.page.h); c.stroke(); }
    if (gy !== null) { c.beginPath(); c.moveTo(p.page.x, gy); c.lineTo(p.page.x + p.page.w, gy); c.stroke(); }
    c.restore();
  }
  // duvar cekme/surukleme onizleme
  if (!ghost && p.chainDraft && p.drag?.kind === "draw") {
    const dr = p.drag as unknown as { sx?: number; sy?: number; fromId?: string | null };
    const a0 = dr.fromId ? pg.points.find((q) => q.id === dr.fromId) : null;
    const ax = a0 ? a0.x : (dr.sx ?? 0), ay = a0 ? a0.y : (dr.sy ?? 0);
    c.save(); c.setLineDash([6 / z, 4 / z]); c.strokeStyle = COL.snap; c.lineWidth = lw(z, 1.5);
    c.beginPath(); c.moveTo(ax, ay); c.lineTo(p.chainDraft[0], p.chainDraft[1]); c.stroke();
    c.setLineDash([]);
    // uc noktalari
    c.fillStyle = COL.snap; c.beginPath(); c.arc(ax, ay, lw(z, 3.5), 0, 6.283); c.fill(); c.beginPath(); c.arc(p.chainDraft[0], p.chainDraft[1], lw(z, 3.5), 0, 6.283); c.fill();
    c.restore();
  }
  if (!ghost && p.chainFrom && p.chainDraft) {
    const a = pg.points.find((q) => q.id === p.chainFrom);
    if (a) {
      c.save(); c.setLineDash([6 / z, 4 / z]); c.strokeStyle = COL.snap; c.lineWidth = lw(z, 1.5);
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(p.chainDraft[0], p.chainDraft[1]); c.stroke();
      c.setLineDash([]); c.restore();
    }
  }
}

function paintGrid(c: CanvasRenderingContext2D, g: { cellW: number; cellH: number; color: string }, view: View, W: number, H: number, lightPage: boolean) {
  const scale = view.zoom;
  // ekranda en az 12 px kutu: dünya adımını 2'nin katlarıyla büyüt
  const stepX = gridStepScreen(g.cellW, scale, 12);
  const stepY = gridStepScreen(g.cellH, scale, 12);
  // ekranda görünen dünya aralığı
  const wx0 = -view.ox / scale, wx1 = (W - view.ox) / scale;
  const wy0 = -view.oy / scale, wy1 = (H - view.oy) / scale;
  c.save();
  c.globalAlpha = lightPage ? 0.12 : 0.16;
  c.strokeStyle = lightPage ? "#000" : g.color;
  c.lineWidth = 1;
  c.beginPath();
  const i0 = Math.floor(wx0 / stepX), i1 = Math.ceil(wx1 / stepX);
  for (let i = i0; i <= i1; i++) { const x = view.ox + i * stepX * scale; c.moveTo(Math.round(x) + 0.5, 0); c.lineTo(Math.round(x) + 0.5, H); }
  const k0 = Math.floor(wy0 / stepY), k1 = Math.ceil(wy1 / stepY);
  for (let k = k0; k <= k1; k++) { const y = view.oy + k * stepY * scale; c.moveTo(0, Math.round(y) + 0.5); c.lineTo(W, Math.round(y) + 0.5); }
  c.stroke();
  c.restore();
}
function gridStepScreen(cell: number, scale: number, minPx: number) {
  let s = Math.max(1, Math.floor(cell));
  let guard = 0;
  while (s * scale < minPx && guard++ < 40) s *= 2;
  return s;
}

// ---- onizleme penceresi (temiz) ----
export function drawPreviewPen(pc: HTMLCanvasElement, p: Paint) {
  const c = pc.getContext("2d")!;
  const w = pc.width, h = pc.height;
  c.clearRect(0, 0, w, h);
  c.fillStyle = p.page.bg === "white" ? COL.pageLight : COL.pageDark;
  c.fillRect(0, 0, w, h);
  const pad = 8;
  const sc = Math.min((w - pad * 2) / p.page.w, (h - pad * 2) / p.page.h);
  const ox = (w - p.page.w * sc) / 2, oy = (h - p.page.h * sc) / 2;
  c.save(); c.translate(ox - p.page.x * sc, oy - p.page.y * sc); c.scale(sc, sc);
  // sadece nokta/duvar
  for (const wl of p.page.walls) {
    const pp = wallPts(p.page, wl); if (!pp) continue;
    c.beginPath(); c.moveTo(pp.a.x, pp.a.y);
    { const cp = wallCtrl(p.page, wl); if (!cp) c.lineTo(pp.b.x, pp.b.y); else c.quadraticCurveTo(cp[0], cp[1], pp.b.x, pp.b.y); }
    c.strokeStyle = "#f1efe8"; c.lineWidth = Math.max(1, p.sw * sc); c.lineCap = "round"; c.stroke();
  }
  for (const pt of p.page.points) { c.beginPath(); c.arc(pt.x, pt.y, Math.max(1.5, 3 * sc), 0, 6.283); c.fillStyle = "#f1efe8"; c.fill(); }
  c.restore();
}
// ---- minimap ----
export function drawMini(mc: HTMLCanvasElement, p: Paint) {
  const c = mc.getContext("2d")!;
  const mw = mc.width, mh = mc.height;
  c.clearRect(0, 0, mw, mh); c.fillStyle = COL.panel; c.fillRect(0, 0, mw, mh);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const pg of p.doc.pages) { x0 = Math.min(x0, pg.x); y0 = Math.min(y0, pg.y); x1 = Math.max(x1, pg.x + pg.w); y1 = Math.max(y1, pg.y + pg.h); }
  if (!isFinite(x0)) return;
  const pad = 5;
  const sc = Math.min((mw - pad * 2) / Math.max(1, x1 - x0), (mh - pad * 2) / Math.max(1, y1 - y0));
  const ox = pad + ((mw - pad * 2) - (x1 - x0) * sc) / 2 - x0 * sc, oy = pad + ((mh - pad * 2) - (y1 - y0) * sc) / 2 - y0 * sc;
  for (const pg of p.doc.pages) {
    c.fillStyle = pg.bg === "white" ? COL.pageLight : COL.panel3;
    c.fillRect(ox + pg.x * sc, oy + pg.y * sc, pg.w * sc, pg.h * sc);
    c.strokeStyle = pg.id === p.page.id ? COL.sel : "#3a3f4b"; c.lineWidth = pg.id === p.page.id ? 1.5 : 1;
    c.strokeRect(ox + pg.x * sc, oy + pg.y * sc, pg.w * sc, pg.h * sc);
    // icerik nokta/duvar
    c.save(); c.beginPath(); c.rect(ox + pg.x * sc, oy + pg.y * sc, pg.w * sc, pg.h * sc); c.clip();
    c.strokeStyle = "#9aa0aa"; c.lineWidth = 0.8;
    for (const w of pg.walls) {
      const pp = wallPts(pg, w); if (!pp) continue;
      const cp = wallCtrl(pg, w);
      c.beginPath(); c.moveTo(ox + (pg.x + pp.a.x) * sc, oy + (pg.y + pp.a.y) * sc);
      if (cp) {
        const N = 8; for (let k = 1; k <= N; k++) { const t = k / N, u = 1 - t; const x = u * u * pp.a.x + 2 * u * t * cp[0] + t * t * pp.b.x, y = u * u * pp.a.y + 2 * u * t * cp[1] + t * t * pp.b.y; c.lineTo(ox + (pg.x + x) * sc, oy + (pg.y + y) * sc); }
      } else c.lineTo(ox + (pg.x + pp.b.x) * sc, oy + (pg.y + pp.b.y) * sc);
      c.stroke();
    }
    c.restore();
  }
  const v = p.view;
  const visX = (-p.view.ox) / v.zoom, visY = (-p.view.oy) / v.zoom;
  c.strokeStyle = COL.snap; c.lineWidth = 1;
  c.strokeRect(ox + visX * sc, oy + visY * sc, (p.W / v.zoom) * sc, (p.H / v.zoom) * sc);
}
