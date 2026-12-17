// geometri4/canvas/render.ts - TUVAL ÇİZİMİ (saf görsel; durum yönetmez)
import type { Doc, Page, Pt, Wall } from "../core/model";
import { activePage, wallEnds } from "../core/model";
import type { Camera } from "../core/view";
import { toScreen } from "../core/view";
import { gridStep } from "../core/grid";
import { findLoops, loopPoints } from "../core/loops";
import { curveAt } from "../core/model";

export const COL = {
  bg: "#0a0b0d", pageDark: "#111216", pageLight: "#f4f2ec", line: "#1e1e22",
  text: "#ececef", muted: "#8b8b93", faint: "#5f5f68", sel: "#7fb4ff", warn: "#ffb86b", snap: "#ff5da2",
};

export type Overlay = {
  hoverWall?: string | null;
  selected?: Set<string>;
  snapPoint?: { x: number; y: number } | null; // yapıştığı hedef (sayfa-yerel)
  draftLine?: { x0: number; y0: number; x1: number; y1: number } | null; // sayfa-yerel (çizgi)
  draftShape?: { kind: "rect" | "circle"; x0: number; y0: number; x1: number; y1: number } | null; // sayfa-yerel (şekil)
  rubber?: { x0: number; y0: number; x1: number; y1: number } | null;   // kutu seçimi (sayfa-yerel)
  pageDraft?: { x0: number; y0: number; x1: number; y1: number } | null; // dünya — yeni sayfa
  /** seçili bölgeleri (kapalı döngüleri) vurgula — Shape Builder/seçimde net görünsün */
  selectedLoops?: string[][]; // duvar id'leri halkası
  /** duvar aracı tık-tık: ilk tık başlangıcı (sayfa-yerel) — imlece kesikli önizleme */
  wallStart?: { x: number; y: number } | null;
  cursor?: { x: number; y: number } | null; // sayfa-yerel imleç
  cursorMode?: "draw" | "select" | "erase" | "pan" | "shape"; // özel imleç türü
  cursorPx?: { x: number; y: number } | null; // ekran px imleç (özel imleç çizimi için)
};

export function render(cv: HTMLCanvasElement, W: number, H: number, doc: Doc, cam: Camera, ov: Overlay) {
  const dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext("2d")!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = COL.bg; c.fillRect(0, 0, W, H);
  const page = activePage(doc);
  const z = cam.zoom;

  // ---- 1) SONSUZ NOKTALI KAĞIT (nokta nokta; grid çizgisi yok) ----
  if (doc.grid.on) {
    const step = gridStep(doc.grid.cell, z, 18) * z;
    c.save(); c.fillStyle = "#ffffff"; c.globalAlpha = 0.20;
    const r0 = 1.1; // nokta yarıçapı (ekran px)
    const x0 = ((cam.ox % step) + step) % step, y0 = ((cam.oy % step) + step) % step;
    for (let x = x0; x < W; x += step) for (let y = y0; y < H; y += step) {
      // ekran üzerinde yuvarlanmış nokta (net görünüm)
      c.fillRect(Math.round(x) - r0, Math.round(y) - r0, r0 * 2, r0 * 2);
    }
    c.restore();
  }

  // ---- 2) SAYFALAR (temiz zemin; grid içinde görünmez) ----
  for (const pg of doc.pages) {
    const s = toScreen(cam, pg.x, pg.y), e = toScreen(cam, pg.x + pg.w, pg.y + pg.h);
    const act = pg.id === page.id;
    c.fillStyle = pg.bg === "white" ? COL.pageLight : COL.pageDark;
    c.globalAlpha = act ? 1 : 0.55;
    c.fillRect(s.x, s.y, e.x - s.x, e.y - s.y);
    c.strokeStyle = act ? "#5b6a86" : "#2a2e37"; c.lineWidth = act ? 1.5 : 1;
    c.strokeRect(s.x + 0.5, s.y + 0.5, e.x - s.x - 1, e.y - s.y - 1);
    // etiket (dünyada sayfa.x, sayfa.y - 22/zoom)
    c.fillStyle = act ? COL.text : COL.faint; c.globalAlpha = 1;
    c.font = "11px 'Segoe UI', system-ui, sans-serif";
    c.fillText(`${pg.name} · ${pg.w}×${pg.h}`, s.x + 4, s.y - 7);
  }

  // ---- 3) AKTİF SAYFANIN İÇERİĞİ (sayfa-yerel → ekran) ----
  c.save();
  const ps = toScreen(cam, page.x, page.y);
  c.translate(ps.x, ps.y); c.scale(z, z);
  // sayfa içi NOKTALI kağıt (sayfa-yerel; sayfa dışına taşan çizim de görünür — tuval serbest)
  if (doc.grid.on) {
    const step = gridStep(doc.grid.cell, z, 18);
    const dark = page.bg === "white";
    c.save(); c.fillStyle = dark ? "#000" : "#ffffff"; c.globalAlpha = dark ? 0.28 : 0.22;
    const rd = 1.4; // dünya birimi nokta yarıçapı
    for (let x = 0; x <= page.w; x += step) for (let y = 0; y <= page.h; y += step) c.fillRect(x - rd, y - rd, rd * 2, rd * 2);
    c.restore();
  }

  // dolgulu (fill'li) kapalı döngüler → renkli alan
  for (const lp of findLoops(page)) {
    let col: string | null = null, ok = true;
    for (let i = 0; i < lp.length && ok; i++) {
      const a = lp[i]!, b = lp[(i + 1) % lp.length]!;
      const w = page.walls.find((q) => (q.a === a && q.b === b) || (q.a === b && q.b === a));
      if (!w || !w.fill) ok = false; else col = w.fill;
    }
    if (!ok || !col) continue;
    c.beginPath();
    for (let i = 0; i < lp.length; i++) {
      const a = lp[i]!, b = lp[(i + 1) % lp.length]!;
      const w = page.walls.find((q) => (q.a === a && q.b === b) || (q.a === b && q.b === a)); if (!w) continue;
      const pp = wallEnds(page, w); if (!pp) continue;
      if (i === 0) c.moveTo(pp.a.x, pp.a.y);
      if (w.ctrl) c.quadraticCurveTo(w.ctrl[0], w.ctrl[1], pp.b.x, pp.b.y); else c.lineTo(pp.b.x, pp.b.y);
    }
    c.closePath(); c.globalAlpha = 0.5; c.fillStyle = col; c.fill("evenodd");
  }
  c.globalAlpha = 1;

  // seçili bölge vurgusu (dolgulu olmayan döngülerde seçimin nerede olduğu belli olsun)
  if (ov.selectedLoops?.length) {
    for (const lp of ov.selectedLoops) {
      if (lp.length < 3) continue;
      c.beginPath();
      let started = false;
      for (const wid of lp) {
        const w = page.walls.find((q) => q.id === wid); if (!w) continue;
        const pp = wallEnds(page, w); if (!pp) continue;
        if (!started) { c.moveTo(pp.a.x, pp.a.y); started = true; }
        if (w.ctrl) c.quadraticCurveTo(w.ctrl[0], w.ctrl[1], pp.b.x, pp.b.y); else c.lineTo(pp.b.x, pp.b.y);
      }
      c.closePath();
      c.globalAlpha = 0.16; c.fillStyle = COL.sel; c.fill("evenodd");
      c.globalAlpha = 0.9; c.lineWidth = 1.6 / z; c.strokeStyle = COL.sel; c.stroke();
    }
    c.globalAlpha = 1;
  }

  // çizgiler
  const lw = (px: number) => px / z;
  for (const w of page.walls) {
    const pp = wallEnds(page, w); if (!pp) continue;
    if (w.fill) continue; // dolgulu şeklin sınırı gösterilmez
    const sel = ov.selected?.has(w.id), hov = ov.hoverWall === w.id;
    c.beginPath(); c.moveTo(pp.a.x, pp.a.y);
    if (w.ctrl) c.quadraticCurveTo(w.ctrl[0], w.ctrl[1], pp.b.x, pp.b.y); else c.lineTo(pp.b.x, pp.b.y);
    c.strokeStyle = sel ? COL.sel : hov ? COL.warn : "#e6e8ec";
    c.lineWidth = lw(w.sw && w.sw > 0 ? w.sw : doc.sw);
    c.lineCap = "round"; c.stroke();
  }

  // KOLONLAR: normalde görünmez — sadece SEÇİLİ duvarın uçlarında tutamaç olarak (aşağıda)

  // SEÇİLİ DUVARIN TUTMA ÇİZGİSİ (ince, duvarın üstünde sağa-sola paralel — "malzeme aşağıda, tutaç yukarıda")
  if (ov.selected?.size) {
    for (const w of page.walls) {
      if (!ov.selected.has(w.id)) continue;
      const pp = wallEnds(page, w); if (!pp) continue;
      const off = 4.5 / z; // ekran ~4.5px yukarı (dünyada)
      const yOff = (x: number) => x; // yatay tutma çizgisi: duvarın 1-2px üstünde (ekran ölçeğinde)
      void yOff;
      c.save(); c.strokeStyle = COL.sel; c.globalAlpha = 0.55; c.lineWidth = 1.2 / z; c.lineCap = "round";
      c.beginPath();
      // paralel offset eğri (basit: noktaları dikey yukarı kaydır)
      const a = { x: pp.a.x, y: pp.a.y - off }, b = { x: pp.b.x, y: pp.b.y - off };
      c.moveTo(a.x, a.y);
      if (w.ctrl) c.quadraticCurveTo(w.ctrl[0], w.ctrl[1] - off, b.x, b.y); else c.lineTo(b.x, b.y);
      c.stroke();
      // uçlarındaki küçük çentikler (tutamaç uçları)
      c.globalAlpha = 0.9; c.fillStyle = COL.sel;
      for (const q of [a, b]) { c.beginPath(); c.arc(q.x, q.y, 2.2 / z, 0, 6.2832); c.fill(); }
      c.restore();
    }
  }

  // seçili şeklin tutamakları (uç noktalar) — beyaz halka, sürüklenebilir
  if (ov.selected?.size) {
    const seen = new Set<string>();
    for (const w of page.walls) {
      if (!ov.selected.has(w.id)) continue;
      const pp = wallEnds(page, w); if (!pp) continue;
      for (const p of [pp.a, pp.b]) {
        if (seen.has(p.id)) continue; seen.add(p.id);
        c.beginPath(); c.arc(p.x, p.y, lw(5.5), 0, 6.2832); c.fillStyle = "#0e1116"; c.fill();
        c.lineWidth = lw(1.8); c.strokeStyle = COL.sel; c.stroke();
        c.beginPath(); c.arc(p.x, p.y, lw(2.2), 0, 6.2832); c.fillStyle = "#ffffff"; c.fill();
      }
    }
  }
  // duvar ORTA TUTAMAĞI: seçili her duvarın ortasında küçük kare — tutup sürükleyince duvar yay olur (hamur)
  if (ov.selected?.size) {
    for (const w of page.walls) {
      if (!ov.selected.has(w.id)) continue;
      const pp = wallEnds(page, w); if (!pp) continue;
      if (w.fill) {
        // dolgulu şekil: sadece ctrl varsa (yay) tutamağı göster
      }
      const m: [number, number] = w.ctrl ? [w.ctrl[0], w.ctrl[1]] : [ (pp.a.x + pp.b.x) / 2, (pp.a.y + pp.b.y) / 2 ];
      if (w.ctrl) {
        // kontrol çizgisi (noktalardan ctrl'e ince çizgi) + noktalar
        c.save(); c.strokeStyle = COL.sel; c.globalAlpha = 0.45; c.lineWidth = lw(1);
        c.beginPath(); c.moveTo(pp.a.x, pp.a.y); c.lineTo(w.ctrl[0], w.ctrl[1]); c.lineTo(pp.b.x, pp.b.y); c.stroke(); c.restore();
      }
      c.save();
      c.fillStyle = w.ctrl ? COL.sel : "#0e1116";
      c.strokeStyle = "#ffffff"; c.lineWidth = lw(1.4);
      c.beginPath(); c.rect(m[0] - lw(4), m[1] - lw(4), lw(8), lw(8)); c.fill(); c.stroke();
      c.restore();
    }
  }
  // snap vurgusu (yapıştığı hedef)
  if (ov.snapPoint) {
    c.beginPath(); c.arc(ov.snapPoint.x, ov.snapPoint.y, lw(9), 0, 6.2832); c.lineWidth = lw(1.6); c.strokeStyle = COL.snap; c.stroke();
  }

  // ---- 4) ÖZEL İMLEÇ (ekran px; CSS cursor: none) ----
  if (ov.cursorPx && ov.cursorMode && ov.cursorMode !== "pan") {
    const { x, y } = ov.cursorPx;
    c.save();
    if (ov.cursorMode === "select") {
      // ok imleci (beyaz, siyah kenar)
      c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 14); c.lineTo(x + 4.2, y + 10.6); c.lineTo(x + 7, y + 15.6); c.lineTo(x + 9.2, y + 14.4); c.lineTo(x + 6.4, y + 9.6); c.lineTo(x + 11, y + 9.2); c.closePath();
      c.fillStyle = "#ffffff"; c.strokeStyle = "#0a0b0d"; c.lineWidth = 1.4; c.fill(); c.stroke();
    } else if (ov.cursorMode === "erase") {
      // silgi: ince çapraz çizgi (cımbız gibi)
      c.strokeStyle = "#ffd9d9"; c.lineWidth = 2; c.lineCap = "round";
      c.beginPath(); c.moveTo(x - 9, y + 9); c.lineTo(x + 9, y - 9); c.stroke();
      c.strokeStyle = "#0a0b0d"; c.lineWidth = 1; c.beginPath(); c.moveTo(x - 9, y + 9); c.lineTo(x + 9, y - 9); c.stroke();
    } else if (ov.cursorMode === "shape") {
      // shape builder: küçük kare
      c.fillStyle = "rgba(127,180,255,0.35)"; c.strokeStyle = "#7fb4ff"; c.lineWidth = 1.4;
      c.fillRect(x - 6, y - 6, 12, 12); c.strokeRect(x - 6, y - 6, 12, 12);
    } else {
      // ÇİZİM İMLECİ: ince uzun silindir — ucu tam imleç noktasında, gövde yukarı uzanır
      c.save();
      c.lineCap = "round";
      // gövde: açık renk + koyu kenar (her arkaplanda net)
      c.strokeStyle = "rgba(10,11,13,0.85)"; c.lineWidth = 5.0;
      c.beginPath(); c.moveTo(x + 6, y - 30); c.lineTo(x, y); c.stroke();
      c.strokeStyle = "#f2f3f5"; c.lineWidth = 2.8;
      c.beginPath(); c.moveTo(x + 6, y - 30); c.lineTo(x, y); c.stroke();
      // ucunda hedef noktası
      c.beginPath(); c.arc(x, y, 2.6, 0, 6.2832); c.fillStyle = "#ff5da2"; c.fill();
      c.restore();
    }
    c.restore();
  }

  // ---- 5) ÖNİZLEMELER ----
  if (ov.draftShape) {
    const d = ov.draftShape;
    const x = Math.min(d.x0, d.x1), y = Math.min(d.y0, d.y1), w = Math.abs(d.x1 - d.x0), h = Math.abs(d.y1 - d.y0);
    c.save(); c.setLineDash([6 / z, 4 / z]); c.strokeStyle = COL.snap; c.lineWidth = lw(1.5); c.fillStyle = "rgba(255,93,162,0.07)";
    c.beginPath();
    if (d.kind === "circle") {
      const rx = w / 2, ry = h / 2, rr = Math.min(rx, ry), cx = x + rx, cy = y + ry;
      c.arc(cx, cy, rr, 0, 6.2832);
      c.fill(); c.stroke();
      // sınır kutusu (daire nereye sığacak belli olsun)
      c.setLineDash([3 / z, 3 / z]); c.globalAlpha = 0.5; c.strokeRect(x, y, w, h);
    } else {
      c.rect(x, y, w, h); c.fill(); c.stroke();
    }
    c.restore();
  }
  if (ov.wallStart) {
    // tık-tık duvar: başlangıçtan imlece kesikli önizleme
    c.save(); c.setLineDash([5 / z, 4 / z]); c.strokeStyle = COL.snap; c.lineWidth = lw(1.2); c.globalAlpha = 0.7;
    c.beginPath(); c.moveTo(ov.wallStart.x, ov.wallStart.y); c.lineTo(ov.cursor?.x ?? ov.wallStart.x, ov.cursor?.y ?? ov.wallStart.y); c.stroke();
    c.setLineDash([]); c.globalAlpha = 1; c.fillStyle = COL.snap;
    c.beginPath(); c.arc(ov.wallStart.x, ov.wallStart.y, lw(4), 0, 6.2832); c.fill();
    c.restore();
  }
  if (ov.draftLine) {
    c.save(); c.setLineDash([6 / z, 4 / z]); c.strokeStyle = COL.snap; c.lineWidth = lw(1.5);
    c.beginPath(); c.moveTo(ov.draftLine.x0, ov.draftLine.y0); c.lineTo(ov.draftLine.x1, ov.draftLine.y1); c.stroke(); c.restore();
  }
  if (ov.rubber) {
    const r = ov.rubber;
    c.save(); c.setLineDash([5 / z, 4 / z]); c.strokeStyle = COL.sel; c.fillStyle = "rgba(127,180,255,0.08)"; c.lineWidth = lw(1.2);
    const x = Math.min(r.x0, r.x1), y = Math.min(r.y0, r.y1), ww = Math.abs(r.x1 - r.x0), hh = Math.abs(r.y1 - r.y0);
    c.fillRect(x, y, ww, hh); c.strokeRect(x, y, ww, hh); c.restore();
  }
  c.restore();

  // yeni sayfa sürükleme (dünya)
  if (ov.pageDraft) {
    const { x0, y0, x1, y1 } = ov.pageDraft;
    const a = toScreen(cam, Math.min(x0, x1), Math.min(y0, y1)), b = toScreen(cam, Math.max(x0, x1), Math.max(y0, y1));
    c.save(); c.setLineDash([8, 5]); c.strokeStyle = COL.sel; c.lineWidth = 1.6; c.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    c.setLineDash([]); c.fillStyle = COL.sel; c.font = "11px 'Segoe UI', system-ui, sans-serif";
    c.fillText(`${Math.round(Math.abs(x1 - x0))}×${Math.round(Math.abs(y1 - y0))}`, a.x + 4, a.y - 6);
    c.restore();
  }
}

void (null as unknown as Pt); void (null as unknown as Wall); void (null as unknown as Page); void loopPoints; void curveAt;
