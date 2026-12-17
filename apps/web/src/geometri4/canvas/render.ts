// geometri4/canvas/render.ts - TUVAL ÇİZİMİ (saf görsel; durum yönetmez)
import type { Doc, Page, Pt, Wall } from "../core/model";
import { activePage, wallEnds } from "../core/model";
import type { Camera } from "../core/view";
import { toScreen } from "../core/view";
import { gridStep } from "../core/grid";
import { findLoops, loopPoints } from "../core/loops";
import { curveAt } from "../core/model";

/** Canvas renkleri TEMA değişkenlerinden okunur (açık/koyu tema otomatik uyar). */
const css = (name: string, fallback: string) => {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  } catch { return fallback; }
};
/** Tema anlık görünümü (her render'da okunur). */
export const temaRenk = () => ({
  bg: css("--bg", "#0a0b0d"),
  pageDark: css("--panel-2", "#111216"),
  pageLight: css("--panel-3", "#f4f2ec"),
  line: css("--line", "#1e1e22"),
  text: css("--text", "#ececef"),
  muted: css("--muted", "#8b8b93"),
  faint: css("--faint", "#5f5f68"),
  accent: css("--accent", "#7fb4ff"),
  ok: css("--ok", "#6fd08c"),
  bad: css("--bad", "#ff7b72"),
  warn: css("--warn", "#ffb86b"),
});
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
  /** Sayfa araci: baslik tab'i canvas'ta cizilir (metin keskin, konum/zoom canvas ile ayni) */
  pageTool?: boolean;
  cursor?: { x: number; y: number } | null; // sayfa-yerel imleç (tık-tık önizlemesi için)
};

/** Sayfa basligi tab'i: yazi olcusu/olcegi (ekran px) */
const pheadFont = (s: number) => `600 ${(12 * s).toFixed(1)}px ui-sans-serif, system-ui, "Segoe UI", sans-serif`;
const pheadMetin = (pg: Page) => `${pg.name} ${pg.w}×${pg.h}`;
const pheadPad = (s: number) => 12 * s;

/** Tab genisligi (ekran px) — canvas ust kenari bu aralikta kesilir */
function baslikTabW(c: CanvasRenderingContext2D, pg: Page, s: number): number {
  c.save(); c.font = pheadFont(s); const w = c.measureText(pheadMetin(pg)).width; c.restore();
  return Math.min(w + pheadPad(s) * 2, 420 * s);
}

/** Tab cizimi: sayfanin sol ustunde, sayfa ust kenarine yapisik (konum/zoom canvas ile ayni, metin keskin) */
function baslikTabCiz(c: CanvasRenderingContext2D, pg: Page, s: number, x: number, y: number) {
  const w = baslikTabW(c, pg, s), h = 30 * s;
  const r = 8 * s;
  c.save();
  // zemin
  c.beginPath();
  c.moveTo(x, y); c.lineTo(x, y - h + r); c.arcTo(x, y - h, x + r, y - h, r); c.lineTo(x + w - r, y - h);
  c.arcTo(x + w, y - h, x + w, y - h + r, r); c.lineTo(x + w, y); c.closePath();
  c.fillStyle = temaRenk().pageDark; c.globalAlpha = 1; c.fill();
  // cerceve: sayfa cizgisiyle ayni tarz (1.5px #5b6a86), alt kenar yok (sayfa kenarina yapisik)
  c.strokeStyle = "#5b6a86"; c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(x, y); c.lineTo(x, y - h + r); c.arcTo(x, y - h, x + r, y - h, r); c.lineTo(x + w - r, y - h);
  c.arcTo(x + w, y - h, x + w, y - h + r, r); c.lineTo(x + w, y);
  c.stroke();
  // yazi
  c.font = pheadFont(s); c.fillStyle = temaRenk().text; c.textBaseline = "middle"; c.textAlign = "left";
  c.fillText(pheadMetin(pg), x + pheadPad(s), y - h / 2 + 0.5 * s);
  c.restore();
}

export function render(cv: HTMLCanvasElement, W: number, H: number, doc: Doc, cam: Camera, ov: Overlay) {
  const dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext("2d")!;
  const T = temaRenk();
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = T.bg; c.fillRect(0, 0, W, H);
  const page = activePage(doc);
  const z = cam.zoom;

  // ---- 1) SONSUZ NOKTALI KAĞIT (nokta nokta; grid çizgisi yok) ----
  if (doc.grid.on) {
    const step = gridStep(doc.grid.cell, z, 18) * z;
    c.save(); c.fillStyle = T.text; c.globalAlpha = 0.20;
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
    c.fillStyle = pg.bg === "white" ? T.pageLight : T.pageDark;
    c.globalAlpha = act ? 1 : 0.55;
    c.fillRect(s.x, s.y, e.x - s.x, e.y - s.y);
    c.strokeStyle = act ? "#5b6a86" : "#2a2e37"; c.lineWidth = act ? 1.5 : 1;
    // sayfa araci: baslik tab'i sayfa ust kenarina oturur → ust kenar tab araliginda kesilir (tab'dan sonra devam)
    const sTab = Math.max(0.65, Math.min(2.5, cam.zoom));
    const tabW = act && ov.pageTool ? baslikTabW(c, pg, sTab) : 0;
    if (tabW > 0) {
      const x0 = s.x + 0.5, y0 = s.y + 0.5, x1 = e.x - 0.5, y1 = e.y - 0.5;
      c.beginPath();
      c.moveTo(x0, y0); c.lineTo(x0, y1); c.lineTo(x1, y1); c.lineTo(x1, y0); c.lineTo(x0 + tabW, y0);
      c.stroke();
    } else {
      c.strokeRect(s.x + 0.5, s.y + 0.5, e.x - s.x - 1, e.y - s.y - 1);
    }
    if (tabW > 0) baslikTabCiz(c, pg, sTab, s.x, s.y + 0.5);
    // etiket artık HTML başlıkta (.geo-phead) — canvas yazısı yok
  }

  // ---- 3) AKTİF SAYFANIN İÇERİĞİ (sayfa-yerel → ekran) ----
  c.save();
  const ps = toScreen(cam, page.x, page.y);
  c.translate(ps.x, ps.y); c.scale(z, z);
  // sayfa içi NOKTALI kağıt (sayfa-yerel; sayfa dışına taşan çizim de görünür — tuval serbest)
  if (doc.grid.on) {
    const step = gridStep(doc.grid.cell, z, 18);
    const dark = page.bg === "white";
    c.save(); c.fillStyle = dark ? "#000" : T.text; c.globalAlpha = dark ? 0.28 : 0.22;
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
    c.strokeStyle = sel ? T.accent : hov ? T.warn : T.text;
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
