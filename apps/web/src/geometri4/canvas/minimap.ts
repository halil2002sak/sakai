// geometri4/canvas/minimap.ts - minimap: tüm dünyanın (sayfalar + içerik) küçük ölçeği + görünüm çerçevesi
import type { Doc } from "../core/model";
import type { Camera } from "../core/view";

/** Tüm dünya kutusu: sayfalar + içerik (sayfa dışına taşanlar dahil) + GÖRÜNÜM alanı. Dönüş: [x0,y0,x1,y1]. */
export function worldBBox(doc: Doc, cam?: Camera, W = 0, H = 0) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (a: number, b: number, c: number, d: number) => { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d); };
  for (const p of doc.pages) {
    add(p.x, p.y, p.x + p.w, p.y + p.h);
    for (const pt of p.points) add(p.x + pt.x, p.y + pt.y, p.x + pt.x, p.y + pt.y);
    for (const w of p.walls) if (w.ctrl) { add(p.x + w.ctrl[0], p.y + w.ctrl[1], p.x + w.ctrl[0], p.y + w.ctrl[1]); }
  }
  // NOT: kameranın gördüğü alan bbox'ı BÜYÜTMEZ (mapler tüm haritayı gösterir);
  // görünüm çerçevesi bbox dışına taşarsa çizimde kırpılır.
  if (!isFinite(x0)) return [0, 0, 1920, 1080] as const;
  return [x0, y0, x1, y1] as const;
}

/** Minimap'in ekran→dünya dönüşümü (tıklama için). */
export function miniTransform(doc: Doc, mw: number, mh: number, cam?: Camera, W = 0, H = 0) {
  const [x0, y0, x1, y1] = worldBBox(doc, cam, W, H);
  const bw = Math.max(1, x1 - x0), bh = Math.max(1, y1 - y0);
  const sc = Math.min(mw / bw, mh / bh);
  const ox = (mw - bw * sc) / 2 - x0 * sc, oy = (mh - bh * sc) / 2 - y0 * sc;
  return { sc, ox, oy };
}
