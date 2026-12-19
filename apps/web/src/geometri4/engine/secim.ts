// geometri4/engine/secim.ts — seçim/tutamaç yardımcıları (saf hesap; tutamaç DOM'da: ui/Tutamlar.tsx)
import paper from "paper";

export type TutamAd = "tl" | "tr" | "bl" | "br" | "rot";

/** seçili öğelerin birleşik sınırı */
export function topBounds(secili: paper.Item[]): paper.Rectangle | null {
  const sel = secili.filter((x) => Boolean((x as { parent?: unknown }).parent)) as paper.Item[];
  if (!sel.length) return null;
  let b = sel[0]!.bounds.clone();
  for (const it of sel.slice(1)) b = b.unite(it.bounds);
  return b;
}

/** seçim/hit için nokta-bulucu: dolgusuz şekillerin içine tıklamayı da yakalar */
export function objeBul(p: paper.Point): paper.Item | null {
  const tol = 6 / paper.view.zoom;
  const hit = paper.project.hitTest(p, { fill: true, stroke: true, tolerance: tol });
  let hedef: paper.Item | null = hit?.item ?? null;
  if (hedef?.data?.gecici) hedef = null;
  // dolgusuz kapalı şekillerde hitTest dönmeyebilir → contains / kenara yakınlık
  const layer = paper.project.activeLayer;
  if (!hedef) {
    for (let i = layer.children.length - 1; i >= 0; i--) {
      const it = layer.children[i]!;
      if (it.data?.gecici) continue;
      if (!(it instanceof paper.Path || it instanceof paper.CompoundPath)) continue;
      try {
        const c = it as unknown as { contains?: (pt: paper.Point) => boolean };
        if (c.contains?.(p)) { hedef = it; break; }
        const loc = (it as unknown as { getNearestLocation?: (pt: paper.Point) => { point: paper.Point } | null }).getNearestLocation?.(p);
        if (loc && loc.point.getDistance(p) <= tol * 2.2) { hedef = it; break; }
      } catch { /* */ }
    }
  }
  if (hedef && hedef.parent instanceof paper.Group && !(hedef.parent instanceof paper.Layer)) hedef = hedef.parent;
  return hedef;
}

/** seçili öğelerden stil özeti (renk/kalınlık çubuğu için) */
export function stilOzeti(sel: paper.Item[]): { adet: number; fill: string; stroke: string; sw: number } | null {
  if (!sel.length) return null;
  const it = sel[0] as unknown as { fillColor?: paper.Color | null; strokeColor?: paper.Color | null; strokeWidth?: number };
  return {
    adet: sel.length,
    fill: it?.fillColor ? String(it.fillColor.toCSS(true)) : "",
    stroke: it?.strokeColor ? String(it.strokeColor.toCSS(true)) : "",
    sw: Number(it?.strokeWidth ?? 0) || 0,
  };
}

/** döndürme açısı: sınır merkezine göre imlecin açısı (derece), yuvarlanmış */
export function rotAci(p: paper.Point, merkez: paper.Point, adim: number): number {
  const aci = Math.atan2(p.y - merkez.y, p.x - merkez.x);
  const derece = ((aci * 180) / Math.PI) + 90; // tutamak üstte başlar
  return Math.round(derece / adim) * adim;
}

/** karşı köşe: tutamak sürüklenirken sabit kalan nokta */
export function karsiKose(ad: TutamAd, b: paper.Rectangle): paper.Point {
  return new paper.Point((ad === "tl" || ad === "bl") ? b.right : b.left, (ad === "tl" || ad === "tr") ? b.bottom : b.top);
}

/** tutamak sürükleme: hedef dikdörtgen oranı → ölçek katsayıları */
export function boyutlandir(
  ad: TutamAd,
  o: { b: paper.Rectangle; kx: number; ky: number },
  px: number,
  py: number,
  shift: boolean,
): { kx: number; ky: number; yeniX: number; yeniY: number } {
  const fw = Math.max(0.05, (ad === "tl" || ad === "bl" ? (o.b.right - px) : (px - o.b.left)) / Math.max(1, o.b.width));
  const fh = Math.max(0.05, (ad === "tl" || ad === "tr" ? (o.b.bottom - py) : (py - o.b.top)) / Math.max(1, o.b.height));
  let fwS = fw, fhS = fh;
  if (shift) { const k = Math.max(fw, fh); fwS = k; fhS = k; }
  return { kx: fwS / o.kx, ky: fhS / o.ky, yeniX: fwS, yeniY: fhS };
}
