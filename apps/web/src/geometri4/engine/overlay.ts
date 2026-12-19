// geometri4/engine/overlay.ts — kağıt deseni + snap göstergeleri + seçim/tutamaç overlay çizimi (2D canvas)
// Paper.js tuvalinin ÜSTÜNDE ayrı bir <canvas> üzerine çizer; her karede çağrılır (rAF).
import paper from "paper";
import type { Kagit } from "../state/useDefterler";

export type OverlayDurum = {
  kagit: Kagit;
  adim: number;
  boyut: { w: number; h: number };
  backYuz: boolean; // arka yüz ise kırmızı marj çizgisi sağda
  snapIz: paper.Point | null;
  snapKilavuz: { x: number[]; y: number[] };
  snapEtiket: { x: number; y: number; ust: number; alt: number }[];
  kutu: { x0: number; y0: number; x1: number; y1: number } | null;
  secili: paper.Item[];
  hover: paper.Item | null;
};

/** overlay canvas'ını bir kareye yeniden çizer */
export function overlayCiz(k: HTMLCanvasElement, d: OverlayDurum): void {
  const host = k.parentElement;
  if (host && (k.width !== host.clientWidth || k.height !== host.clientHeight)) { k.width = host.clientWidth; k.height = host.clientHeight; }
  const g = k.getContext("2d");
  if (!g) return;
  g.clearRect(0, 0, k.width, k.height);
  try {
    const v = paper.view;
    const kg = d.kagit;
    const step = d.adim * v.zoom;
    const o = v.projectToView(new paper.Point(0, 0));
    const BOYUT = d.boyut.w, BOYUT_H = d.boyut.h;
      if (kg === "noktali") {
        if (step >= 8) {
          const x0 = ((o.x % step) + step) % step, y0 = ((o.y % step) + step) % step;
          g.fillStyle = "rgba(0,0,0,0.18)";
          for (let x = x0; x < k.width; x += step) for (let y = y0; y < k.height; y += step) g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
        }
      } else if (kg === "kareli") {
        if (step >= 6) {
          const x0 = ((o.x % step) + step) % step, y0 = ((o.y % step) + step) % step;
          g.strokeStyle = "rgba(0,0,0,0.07)"; g.lineWidth = 1;
          g.beginPath();
          for (let x = x0; x < k.width; x += step) { g.moveTo(Math.round(x) + 0.5, 0); g.lineTo(Math.round(x) + 0.5, k.height); }
          for (let y = y0; y < k.height; y += step) { g.moveTo(0, Math.round(y) + 0.5); g.lineTo(k.width, Math.round(y) + 0.5); }
          g.stroke();
        }
      } else if (kg === "cizgili") {
        if (step >= 6) {
          const y0 = ((o.y % step) + step) % step;
          g.strokeStyle = "rgba(0,0,0,0.10)"; g.lineWidth = 1;
          g.beginPath();
          for (let y = y0; y < k.height; y += step) { g.moveTo(0, Math.round(y) + 0.5); g.lineTo(k.width, Math.round(y) + 0.5); }
          g.stroke();
        }
      } else if (kg === "axonometrik") {
        // izometrik noktalı kağıt: satır aralığı step*√3/2, satırlar kaydırmalı (step/2)
        if (step >= 10) {
          const dy = step * 0.8660254;
          const x0 = ((o.x % step) + step) % step;
          const y0 = ((o.y % dy) + dy) % dy;
          g.fillStyle = "rgba(0,0,0,0.22)";
          for (let y = y0 - dy; y < k.height + dy; y += dy) {
            const satir = Math.round((y + o.y) / dy);
            const kaydir = ((satir % 2) + 2) % 2 === 0 ? 0 : step / 2;
            for (let x = x0 - step + kaydir; x < k.width + step; x += step) {
              if (x >= -1 && y >= -1) g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
            }
          }
        }
      }
      // okul defteri kenar çizgisi: zımba/cilt tarafında dikey kırmızı marj çizgisi
      // (ön yüz → sol kenar, arka yüz → sağ kenar — kitap çevrildiğinde cilt hep aynı yerde kalır)
      {
        const kenar = 26 * v.zoom;
        if (kenar > 4) {
          const p0 = v.projectToView(new paper.Point(0, 0));
          const p1 = v.projectToView(new paper.Point(BOYUT, BOYUT_H));
          const sol = !d.backYuz;
          const xCizgi = sol ? p0.x + kenar : p1.x - kenar;
          g.save(); g.strokeStyle = "rgba(224,90,90,0.75)"; g.lineWidth = 1;
          g.beginPath(); g.moveTo(Math.round(xCizgi) + 0.5, p0.y); g.lineTo(Math.round(xCizgi) + 0.5, p1.y); g.stroke(); g.restore();
        }
      }
      // snap göstergesi: hedef nokta çarpı + halka
      if (d.snapIz) {
        const sp = v.projectToView(d.snapIz);
        g.save();
        g.strokeStyle = "#ff2d78"; g.lineWidth = 1.6;
        g.beginPath(); g.arc(sp.x, sp.y, 7, 0, Math.PI * 2); g.stroke();
        g.beginPath(); g.moveTo(sp.x - 9, sp.y); g.lineTo(sp.x + 9, sp.y); g.moveTo(sp.x, sp.y - 9); g.lineTo(sp.x, sp.y + 9); g.stroke();
        g.restore();
      }
      // snap kılavuz çizgileri: birden fazla eksen olabilir (dikey x'ler, yatay y'ler)
      {
        const kl = d.snapKilavuz;
        g.save(); g.strokeStyle = "#ff2d78"; g.lineWidth = 1; g.setLineDash([4, 4]);
        for (const xv of kl.x) {
          const vx = v.projectToView(new paper.Point(xv, 0)).x;
          g.beginPath(); g.moveTo(Math.round(vx) + 0.5, 0); g.lineTo(Math.round(vx) + 0.5, k.height); g.stroke();
        }
        for (const yv of kl.y) {
          const vy = v.projectToView(new paper.Point(0, yv)).y;
          g.beginPath(); g.moveTo(0, Math.round(vy) + 0.5); g.lineTo(k.width, Math.round(vy) + 0.5); g.stroke();
        }
        g.restore();
      }
      // eşit aralık etiketleri (boşluk ölçüsü)
      for (const et of d.snapEtiket) {
        const a = v.projectToView(new paper.Point(et.x, et.y));
        g.save();
        g.fillStyle = "#ff2d78";
        g.beginPath(); g.arc(a.x, a.y, 2.5, 0, Math.PI * 2); g.fill();
        g.restore();
      }
      if (d.kutu) {
        const kk = d.kutu;
        const a = v.projectToView(new paper.Point(kk.x0, kk.y0)), b = v.projectToView(new paper.Point(kk.x1, kk.y1));
        g.save();
        g.setLineDash([5, 4]);
        g.strokeStyle = "#4a7fc0"; g.lineWidth = 1.2;
        g.fillStyle = "rgba(74,127,192,0.08)";
        g.beginPath(); g.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
        g.fill(); g.stroke(); g.restore();
      }
      // seçili öğelerin çerçevesi (mavi kesikli) — dolgusuz şekilde nerede olduğu görünsün
      {
        const sel = d.secili.filter((x) => Boolean((x as { parent?: unknown }).parent));
        if (sel.length) {
          let bb: paper.Rectangle | null = null;
          for (const it of sel) { try { bb = bb ? bb.unite(it.bounds) : it.bounds.clone(); } catch { /* */ } }
          if (bb) {
            const a = v.projectToView(bb.topLeft), b = v.projectToView(bb.bottomRight);
            g.save(); g.strokeStyle = "#4a7fc0"; g.lineWidth = 1.2; g.setLineDash([6, 4]);
            g.strokeRect(Math.round(a.x) + 0.5, Math.round(a.y) + 0.5, Math.round(b.x - a.x), Math.round(b.y - a.y));
            g.restore();
          }
        }
      }
      // hover önizleme: imlecin altındaki şekil (seçili değilse) açık mavi kesikli kutu
      {
        const hv = d.hover;
        const sel = d.secili;
        let hedef: paper.Item | null = hv;
        if (hedef && (sel.includes(hedef) || (hedef.parent && sel.includes(hedef.parent)))) hedef = null;
        if (hedef && !hedef.data?.gecici && !(hedef instanceof paper.Group)) {
          try {
            const b = hedef.bounds;
            const a = v.projectToView(b.topLeft), bb = v.projectToView(b.bottomRight);
            g.save(); g.strokeStyle = "rgba(74,127,192,0.55)"; g.lineWidth = 1; g.setLineDash([4, 3]);
            g.strokeRect(Math.round(a.x) + 0.5, Math.round(a.y) + 0.5, Math.round(bb.x - a.x), Math.round(bb.y - a.y));
            g.restore();
          } catch { /* */ }
        }
      }

  } catch { /* */ }
}

/** overlay rAF döngüsü — durum her karede çağrıdan okunur */
export function overlayDongu(k: HTMLCanvasElement, durum: () => OverlayDurum): () => void {
  let raf = 0; let iptal = false;
  const kare = () => {
    if (iptal) return;
    overlayCiz(k, durum());
    raf = requestAnimationFrame(kare);
  };
  raf = requestAnimationFrame(kare);
  return () => { iptal = true; cancelAnimationFrame(raf); };
}
