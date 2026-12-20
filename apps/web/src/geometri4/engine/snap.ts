// geometri4/engine/snap.ts — yapıştırma (snap) motoru: aday toplama, eksen/nokta snap, taşıma snap
// Paper.js öğelerine dokunmaz; yalnız hesaplar. Kılavuz/etiket/iz durumu çağıranın ref'lerine yazılır.
import paper from "paper";
import type { Kagit } from "../state/useDefterler";

export type SnapAday = { deger: number; guclu: boolean };

/** sayfa ölçüsü + kağıt bilgisini sağlayan bağlam */
export type SnapBaglam = {
  getBoyut: () => { w: number; h: number };
  getKagit: () => Kagit;
  getAdim: () => number;
  snapAcik: () => boolean;
  altBasili: () => boolean;
  snapIz: { current: paper.Point | null };
  snapKilavuz: { current: { x: number[]; y: number[] } };
  snapEtiket: { current: { x: number; y: number; ust: number; alt: number }[] };
};

/** desenli kağıt mı (ızgara snap öncelikli)? */
export function desenliKagit(kg: Kagit): boolean {
  return kg === "noktali" || kg === "kareli" || kg === "axonometrik";
}

export function snapTopla(
  bag: SnapBaglam,
  haric: paper.Item[],
): { xs: SnapAday[]; ys: SnapAday[]; noktalar: paper.Point[]; daireMerkez: paper.Point[]; nesneler: paper.Item[] } {
  const { w: W, h: H } = bag.getBoyut();
  const xs: SnapAday[] = [];
  const ys: SnapAday[] = [];
  const noktalar: paper.Point[] = [];
  const daireMerkez: paper.Point[] = [];
  const nesneler: paper.Item[] = [];
  // sayfa kenarları + merkez (kuvvetli)
  xs.push({ deger: 0, guclu: true }, { deger: W, guclu: true }, { deger: W / 2, guclu: true });
  ys.push({ deger: 0, guclu: true }, { deger: H, guclu: true }, { deger: H / 2, guclu: true });
  for (const it of paper.project.activeLayer.children) {
    if (it.data?.gecici || haric.includes(it)) continue;
    nesneler.push(it);
    const b = it.bounds;
    // güçlü: kutu köşeleri/kenarları/merkezi; zayıf: orta noktalar
    xs.push({ deger: b.left, guclu: true }, { deger: b.right, guclu: true }, { deger: b.center.x, guclu: true }, { deger: (b.left + b.center.x) / 2, guclu: false }, { deger: (b.right + b.center.x) / 2, guclu: false });
    ys.push({ deger: b.top, guclu: true }, { deger: b.bottom, guclu: true }, { deger: b.center.y, guclu: true }, { deger: (b.top + b.center.y) / 2, guclu: false }, { deger: (b.bottom + b.center.y) / 2, guclu: false });
    noktalar.push(b.topLeft, b.topCenter, b.topRight, b.leftCenter, b.center, b.rightCenter, b.bottomLeft, b.bottomCenter, b.bottomRight);
    const yol = (p: paper.Item | paper.Path) => {
      if (p instanceof paper.Path) {
        for (const s of p.segments) { noktalar.push(s.point); xs.push({ deger: s.point.x, guclu: false }); ys.push({ deger: s.point.y, guclu: false }); }
        // daire/elips kontrolü: tek seg veya 4 seg elips -> merkez kuvvetli
        if (p.segments.length === 4 && p.closed) daireMerkez.push(p.bounds.center);
      }
    };
    yol(it as paper.Path);
    if (it instanceof paper.Group) for (const c of it.children) yol(c as paper.Path);
  }
  for (const m of daireMerkez) { xs.push({ deger: m.x, guclu: true }); ys.push({ deger: m.y, guclu: true }); noktalar.push(m); }
  return { xs, ys, noktalar, daireMerkez, nesneler };
}

/** bir eksen değeri için en yakın adayı bul: kuvvetli aday 2px içindeyse o kazanır */
export function snapEksen(xv: number, adaylar: SnapAday[], tol: number): { deger: number; fark: number } | null {
  let enZ: { deger: number; fark: number } | null = null, enG: { deger: number; fark: number } | null = null;
  for (const a of adaylar) {
    const fark = a.deger - xv, d = Math.abs(fark);
    if (d > tol) continue;
    if (a.guclu) { if (!enG || d < Math.abs(enG.fark)) enG = { deger: a.deger, fark }; }
    else if (!enZ || d < Math.abs(enZ.fark)) enZ = { deger: a.deger, fark };
  }
  if (enG && enZ) return Math.abs(enG.fark) <= Math.abs(enZ.fark) + 2 ? enG : enZ;
  return enG ?? enZ;
}

/** tek nokta snap'i (çizim başlangıç/bitiş, metin): X/Y bağımsız — hem nokta hem eksen */
export function snapNokta(bag: SnapBaglam, p: paper.Point, haric: paper.Item[] = []): paper.Point {
  if (!bag.snapAcik() || bag.altBasili()) {
    bag.snapIz.current = null; bag.snapKilavuz.current = { x: [], y: [] }; bag.snapEtiket.current = [];
    return p;
  }
  const tol = 12 / paper.view.zoom;
  const { xs, ys, noktalar } = snapTopla(bag, haric);
  let x = p.x, y = p.y;
  const kilX: number[] = [], kilY: number[] = [];
  // ⚠️ desenli kağıtta desene yapışmak ÖNCELİKLİ (sayfa merkezi/kenarı gibi kuvvetli adaylar
  // grid'i ezmesin — merkez 561.5 gibi kesirli değerler "kayma" gibi görünüyordu)
  const kg = bag.getKagit();
  const desenli = desenliKagit(kg);
  const st = bag.getAdim(), sty = kg === "axonometrik" ? st * 0.8660254 : st;
  if (desenli) {
    const ty0 = Math.round(p.y / sty) * sty;
    const satir = Math.round(p.y / sty);
    const kaydir = kg === "axonometrik" && ((satir % 2) + 2) % 2 === 1 ? st / 2 : 0;
    const tx = Math.round((p.x - kaydir) / st) * st + kaydir;
    if (Math.abs(tx - p.x) < tol) { x = tx; kilX.push(tx); }
    if (Math.abs(ty0 - p.y) < tol) { y = ty0; kilY.push(ty0); }
  }
  // nesne adayları: desenli kağıtta yalnızca ızgaradan belirgin yakınsa (4px) kazanır
  const objTol = desenli ? 4 / paper.view.zoom : tol;
  const kx = snapEksen(p.x, xs, objTol), ky = snapEksen(p.y, ys, objTol);
  if (kx) { if (Math.abs(kx.deger - x) > 0.01) { x = kx.deger; kilX.length = 0; kilX.push(kx.deger); } }
  if (ky) { if (Math.abs(ky.deger - y) > 0.01) { y = ky.deger; kilY.length = 0; kilY.push(ky.deger); } }
  // yakın düğüm/köşe noktası: tamamen yapış (daha güçlü)
  let hedef: paper.Point | null = null;
  let enD = desenli ? 5 / paper.view.zoom : tol * 0.9;
  for (const a of noktalar) { const d = a.getDistance(new paper.Point(x, y)); if (d < enD) { enD = d; hedef = a; } }
  if (hedef) { x = hedef.x; y = hedef.y; kilX.length = 0; kilY.length = 0; kilX.push(x); kilY.push(y); }
  bag.snapIz.current = (kilX.length || kilY.length) ? new paper.Point(x, y) : null;
  bag.snapKilavuz.current = { x: kilX, y: kilY };
  bag.snapEtiket.current = [];
  return new paper.Point(x, y);
}

/**
 * Taşıma snap'i: seçili sınırın X/Y adayları diğer nesnelerin/daire merkezlerinin/sayfanın
 * adaylarına yapışır. Kılavuz çizgilerini döndürür; isimli aksiyon: delta kaydırma.
 */
export function snapTasima(
  bag: SnapBaglam,
  sel: paper.Item[],
  b: paper.Rectangle,
): { kayX: number; kayY: number; kilX: number[]; kilY: number[]; iz: paper.Point | null } {
  if (!bag.snapAcik() || bag.altBasili()) {
    bag.snapEtiket.current = [];
    return { kayX: 0, kayY: 0, kilX: [], kilY: [], iz: null };
  }
  const { w: W, h: H } = bag.getBoyut();
  const tol = 12 / paper.view.zoom;
  const { xs, ys } = snapTopla(bag, sel);
  // seçili sınırın adayları (sol/orta/sağ; üst/orta/alt) — her biri kendi değeri
  const kendX = [b.left, b.center.x, b.right, (b.left + b.center.x) / 2, (b.right + b.center.x) / 2];
  const kendY = [b.top, b.center.y, b.bottom, (b.top + b.center.y) / 2, (b.bottom + b.center.y) / 2];
  let kayX = 0, kayY = 0;
  const kilX: number[] = [], kilY: number[] = [];
  // ⚠️ desenli kağıtta ızgara (32px) ÖNCELİKLİ: seçili sınırın sol/üst kenarı ızgaraya yapışır
  const kg = bag.getKagit();
  const desenli = desenliKagit(kg);
  const st = bag.getAdim(), sty = kg === "axonometrik" ? st * 0.8660254 : st;
  if (desenli) {
    const satir = Math.round(b.top / sty);
    const kaydir = kg === "axonometrik" && ((satir % 2) + 2) % 2 === 1 ? st / 2 : 0;
    const tx = Math.round((b.left - kaydir) / st) * st + kaydir, dX = tx - b.left;
    if (Math.abs(dX) > 0.01 && Math.abs(dX) < tol) { kayX = dX; kilX.push(tx); }
    const ty = Math.round(b.top / sty) * sty, dY = ty - b.top;
    if (Math.abs(dY) > 0.01 && Math.abs(dY) < tol) { kayY = dY; kilY.push(ty); }
  }
  // nesne adayları: desenli kağıtta yalnızca ızgaradan belirgin yakınsa (4px) ezer
  const objTol = desenli ? 4 / paper.view.zoom : tol;
  let enDX = objTol, enDY = objTol;
  for (const k of kendX) { const s = snapEksen(k, xs, objTol); if (s && Math.abs(s.fark) < enDX) { enDX = Math.abs(s.fark); if (!desenli || kayX === 0 || Math.abs(s.fark) < Math.abs(kayX)) { kayX = s.fark; } } }
  for (const k of kendY) { const s = snapEksen(k, ys, objTol); if (s && Math.abs(s.fark) < enDY) { enDY = Math.abs(s.fark); if (!desenli || kayY === 0 || Math.abs(s.fark) < Math.abs(kayY)) { kayY = s.fark; } } }
  if (kayX !== 0) { kilX.length = 0; for (const k of kendX) { const v = k + kayX; if (xs.some((a) => Math.abs(a.deger - v) < 0.01)) kilX.push(v); } }
  if (kayY !== 0) { kilY.length = 0; for (const k of kendY) { const v = k + kayY; if (ys.some((a) => Math.abs(a.deger - v) < 0.01)) kilY.push(v); } }
  // eşit aralık: seçili sınırın dışında, aynı sırada duran diğer nesnelerle boşluk eşit mi?
  const etiketler: { x: number; y: number; ust: number; alt: number }[] = [];
  {
    const diger = paper.project.activeLayer.children.filter((it) => !it.data?.gecici && it !== sel[0] && !sel.includes(it) && it.bounds.intersects(new paper.Rectangle(0, 0, W, H)));
    // yatay komşuluk: b'nin sağında / solunda kutu var mı?
    const sag = diger.filter((it) => { const o = it.bounds; return o.left >= b.right - 1 && o.top < b.bottom && o.bottom > b.top; }).sort((a, c) => a.bounds.left - c.bounds.left);
    const sol = diger.filter((it) => { const o = it.bounds; return o.right <= b.left + 1 && o.top < b.bottom && o.bottom > b.top; }).sort((a, c) => c.bounds.right - a.bounds.right);
    if (sag.length && sol.length) {
      const aK = sol[0]!.bounds.right, bK = b.left, cK = sag[0]!.bounds.left;
      const bosluk1 = bK - aK, bosluk2 = cK - b.right;
      // sol boşluk "yakın" değilse yalnız sağ boşluğu kullan: eşit ise etiket
      if (bosluk1 > 4 && bosluk2 > 4 && Math.abs(bosluk1 - bosluk2) < 10) {
        etiketler.push({ x: (aK + bK) / 2, y: b.center.y, ust: aK, alt: bK });
      }
    }
    // dikey komşuluk
    const alt = diger.filter((it) => { const o = it.bounds; return o.top >= b.bottom - 1 && o.left < b.right && o.right > b.left; }).sort((a, c) => a.bounds.top - c.bounds.top);
    const ust = diger.filter((it) => { const o = it.bounds; return o.bottom <= b.top + 1 && o.left < b.right && o.right > b.left; }).sort((a, c) => c.bounds.bottom - a.bounds.bottom);
    if (alt.length && ust.length) {
      const bK = b.top, cK = alt[0]!.bounds.top, aK = ust[0]!.bounds.bottom;
      if (bK - aK > 4 && cK - b.bottom > 4 && Math.abs((bK - aK) - (cK - b.bottom)) < 10) {
        etiketler.push({ x: b.center.x, y: (bK + cK) / 2, ust: bK, alt: cK });
      }
    }
  }
  bag.snapEtiket.current = etiketler;
  // iz: çizgi kesişiminde hedef halkası (sadece snapped eksen varsa)
  let iz: paper.Point | null = null;
  if (kilX.length && kilY.length) iz = new paper.Point(kilX[0]!, kilY[0]!);
  else if (kilX.length) iz = new paper.Point(kilX[0]!, b.center.y);
  else if (kilY.length) iz = new paper.Point(b.center.x, kilY[0]!);
  return { kayX, kayY, kilX, kilY, iz };
}
