// geometri4/engine/secim.ts — seçim/tutamaç katmanı
// 🔑 TASARIM: tutamaçlar belge içine kaydedilmez. `TutamKatmani` sabit 7 Paper nesnesi
// (4 köşe karesi + bağlantı çizgisi + döndürme dairesi) tutar; her seferinde yeniden yaratılmaz,
// yalnız `bounds` ile konumlanır. Kaydetmede katman projeden çekilip yeniden eklenir (jsonAl).
import paper from "paper";

export type TutamAd = "tl" | "tr" | "bl" | "br" | "rot";
const KOSE_ADLAR: TutamAd[] = ["tl", "tr", "bl", "br"];

/** seçili öğelerin birleşik sınırı */
export function topBounds(secili: paper.Item[]): paper.Rectangle | null {
  const sel = secili.filter((x) => Boolean((x as { parent?: unknown }).parent)) as paper.Item[];
  if (!sel.length) return null;
  let b = sel[0]!.bounds.clone();
  for (const it of sel.slice(1)) b = b.unite(it.bounds);
  return b;
}

export type TutamKatmani = {
  /** tutamaç grubu (projede bir katman çocuğu; kaydedilmez) */
  grup: paper.Group;
  /** 7 sabit nesne */
  sekil: paper.Path[];
  /** seçim sınırına göre tutamaçları yerleştir; b null ise gizle */
  ciz: (b: paper.Rectangle | null) => void;
  /** hover/tıklama için tutamaç hit-test'i */
  hit: (p: paper.Point, zoom: number) => { ad: TutamAd; item: paper.Item } | null;
  /** kaydetmeden önce gruptan çıkar */
  ayir: () => boolean;
  /** kaydetmeden sonra geri tak */
  tak: (eklendi: boolean) => void;
};

export function tutamKatmaniOlustur(): TutamKatmani {
  const grup = new paper.Group();
  grup.data = { gecici: true };
  try { paper.project.activeLayer.addChild(grup); } catch { /* */ }

  const sekil: paper.Path[] = [];
  for (let i = 0; i < 4; i++) {
    const k = new paper.Path.Rectangle({ rectangle: new paper.Rectangle(0, 0, 10, 10), fillColor: "#ffffff", strokeColor: "#4a7fc0", strokeWidth: 2 });
    k.data = { tutam: KOSE_ADLAR[i] };
    grup.addChild(k); sekil.push(k);
  }
  const cizgi = new paper.Path.Line(new paper.Point(0, 0), new paper.Point(0, 0));
  cizgi.strokeColor = new paper.Color("#4a7fc0"); cizgi.strokeWidth = 1; cizgi.opacity = 0.5; cizgi.data = { tutam: "rot" as TutamAd };
  grup.addChild(cizgi); sekil.push(cizgi);
  const daire = new paper.Path.Circle({ center: new paper.Point(0, 0), radius: 6, fillColor: "#ffffff", strokeColor: "#4a7fc0", strokeWidth: 2 });
  daire.data = { tutam: "rot" as TutamAd };
  grup.addChild(daire); sekil.push(daire);

  let gorunur = true;
  const goster = (g: boolean) => {
    if (gorunur === g) return;
    gorunur = g;
    grup.visible = g;
  };

  return {
    grup,
    sekil,
    ciz: (b) => {
      if (!b) { goster(false); return; }
      goster(true);
      const z = paper.view.zoom || 1;
      const kose: [number, number][] = [[b.left, b.top], [b.right, b.top], [b.left, b.bottom], [b.right, b.bottom]];
      for (let i = 0; i < 4; i++) {
        const [x, y] = kose[i]!;
        const k = sekil[i]!;
        k.bounds = new paper.Rectangle(x - 5 / z, y - 5 / z, 10 / z, 10 / z);
        k.strokeWidth = 2 / z;
      }
      const rx = b.center.x, ry = b.top - 26 / z;
      const cizgi = sekil[4]!;
      cizgi.removeSegments();
      cizgi.add(new paper.Point(b.center.x, b.top), new paper.Point(rx, ry));
      cizgi.strokeWidth = 1 / z;
      const daire = sekil[5]!;
      daire.position = new paper.Point(rx, ry);
      const mevcutR = daire.bounds.width / 2 || 1;
      const istenenR = 6 / z;
      if (Math.abs(mevcutR - istenenR) > 0.001) daire.scale(istenenR / mevcutR, new paper.Point(rx, ry));
      daire.strokeWidth = 2 / z;
    },
    hit: (p, zoom) => {
      if (!gorunur) return null;
      try {
        const ht = grup.hitTest(p, { fill: true, stroke: true, tolerance: 8 / zoom });
        const ad = ht?.item?.data?.tutam as TutamAd | undefined;
        if (ht?.item && ad) return { ad, item: ht.item };
      } catch { /* */ }
      return null;
    },
    ayir: () => {
      try { if (grup.parent) { grup.remove(); return true; } } catch { /* */ }
      return false;
    },
    tak: (eklendi) => { if (eklendi) { try { paper.project.activeLayer.addChild(grup); } catch { /* */ } } },
  };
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

/** tutamak adından imleç şekli */
export function tutamImleci(ad: TutamAd): string {
  return ad === "rot" ? "grab" : (ad === "tl" || ad === "br") ? "nwse-resize" : "nesw-resize";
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
