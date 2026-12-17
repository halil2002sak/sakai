// geometri4/core/view.ts - KAMERA (saf): dünya↔ekran, zoom adımları, tam sayfa
import type { Page } from "./model";

/** Kamera: ox,oy = ekranda dünya (0,0) noktasının yeri; zoom = ekran px / dünya px. */
export type Camera = { ox: number; oy: number; zoom: number };

export const scaleFor = (zoomPct: number) => Math.max(1, zoomPct) / 100;

/** Sayfayı ekrana sığdıran zoom yüzdesi. */
export function fitZoom(W: number, H: number, page: Page) {
  const pad = 60;
  return Math.floor(Math.min((W - pad * 40) / page.w, (H - pad * 40) / page.h) * 100) || 10;
}

/** Sayfayı ekrana ortala (kamera). */
export function cameraFor(W: number, H: number, page: Page, zoomPct: number): Camera {
  const z = scaleFor(zoomPct);
  return { ox: (W - page.w * z) / 2 - page.x * z, oy: (H - page.h * z) / 2 - page.y * z, zoom: z };
}

export const toWorld = (c: Camera, sx: number, sy: number) => ({ x: (sx - c.ox) / c.zoom, y: (sy - c.oy) / c.zoom });
export const toScreen = (c: Camera, wx: number, wy: number) => ({ x: wx * c.zoom + c.ox, y: wy * c.zoom + c.oy });

/** Ekran merkezindeki dünya noktasını sabit tutarak zoom değiştir. */
export function zoomAroundCenter(W: number, H: number, c: Camera, zoomPct: number): Camera {
  const z = scaleFor(zoomPct);
  const cx = (W / 2 - c.ox) / c.zoom, cy = (H / 2 - c.oy) / c.zoom;
  return { ox: W / 2 - cx * z, oy: H / 2 - cy * z, zoom: z };
}


/** Bir adım zoom: yumuşak oransal (×1.12). dir=+1 yakınlaş, −1 uzaklaş. */
export function stepZoomPct(cur: number, dir: number, min = 5, max = 4000) {
  const nz = dir > 0 ? cur * 1.06 : cur / 1.06; // yumuşak/yavaş zoom adımı (önce 1.12)
  return Math.max(min, Math.min(max, Math.round(nz)));
}

/** Sayfa (dünya kutusu) ekranda görünüyor mu? */
export function pageVisible(W: number, H: number, c: Camera, p: Page) {
  const s = toScreen(c, p.x, p.y), e = toScreen(c, p.x + p.w, p.y + p.h);
  return e.x > 0 && e.y > 0 && s.x < W && s.y < H;
}
