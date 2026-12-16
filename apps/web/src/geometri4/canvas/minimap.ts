// geometri4/canvas/minimap.ts - minimap: tüm dünyanın (sayfalar + içerik) küçük ölçeği + görünüm çerçevesi
import type { Doc } from "../core/model";
import { activePage, wallEnds } from "../core/model";
import type { Camera } from "../core/view";

/** Tüm dünya kutusu: sayfalar + içerikleri. Dönüş: [x0,y0,x1,y1]. */
export function worldBBox(doc: Doc) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of doc.pages) {
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + p.w); y1 = Math.max(y1, p.y + p.h);
    for (const pt of p.points) { x0 = Math.min(x0, p.x + pt.x); y0 = Math.min(y0, p.y + pt.y); x1 = Math.max(x1, p.x + pt.x); y1 = Math.max(y1, p.y + pt.y); }
  }
  if (!isFinite(x0)) return [0, 0, 1920, 1080] as const;
  return [x0, y0, x1, y1] as const;
}

/** Minimap'in ekran→dünya dönüşümü (tıklama için). */
export function miniTransform(doc: Doc, mw: number, mh: number) {
  const [x0, y0, x1, y1] = worldBBox(doc);
  const bw = Math.max(1, x1 - x0), bh = Math.max(1, y1 - y0);
  const sc = Math.min(mw / bw, mh / bh);
  const ox = (mw - bw * sc) / 2 - x0 * sc, oy = (mh - bh * sc) / 2 - y0 * sc;
  return { sc, ox, oy };
}

export function renderMini(cv: HTMLCanvasElement, doc: Doc, cam: Camera, W: number, H: number) {
  const mw = cv.width, mh = cv.height;
  const c = cv.getContext("2d")!;
  c.clearRect(0, 0, mw, mh);
  c.fillStyle = "#0a0b0d"; c.fillRect(0, 0, mw, mh);
  const { sc, ox, oy } = miniTransform(doc, mw, mh);
  const page = activePage(doc);

  for (const pg of doc.pages) {
    const act = pg.id === page.id;
    c.fillStyle = pg.bg === "white" ? "#c9c6bd" : "#1a1c22";
    c.fillRect(ox + pg.x * sc, oy + pg.y * sc, pg.w * sc, pg.h * sc);
    c.strokeStyle = act ? "#7fb4ff" : "#3a3f4b"; c.lineWidth = act ? 1.2 : 0.8;
    c.strokeRect(ox + pg.x * sc + 0.5, oy + pg.y * sc + 0.5, pg.w * sc - 1, pg.h * sc - 1);
    // içerik
    c.strokeStyle = pg.bg === "white" ? "#333" : "#9aa0aa"; c.lineWidth = 0.8;
    for (const w of pg.walls) {
      const pp = wallEnds(pg, w); if (!pp) continue;
      c.beginPath(); c.moveTo(ox + (pg.x + pp.a.x) * sc, oy + (pg.y + pp.a.y) * sc);
      if (w.ctrl) c.quadraticCurveTo(ox + (pg.x + w.ctrl[0]) * sc, oy + (pg.y + w.ctrl[1]) * sc, ox + (pg.x + pp.b.x) * sc, oy + (pg.y + pp.b.y) * sc);
      else c.lineTo(ox + (pg.x + pp.b.x) * sc, oy + (pg.y + pp.b.y) * sc);
      c.stroke();
    }
  }
  // görünüm çerçevesi (ekranın dünyadaki karşılığı)
  const vx = (-cam.ox / cam.zoom) * sc + ox, vy = (-cam.oy / cam.zoom) * sc + oy;
  const vw = (W / cam.zoom) * sc, vh = (H / cam.zoom) * sc;
  c.strokeStyle = "#ff5da2"; c.lineWidth = 1;
  c.strokeRect(vx + 0.5, vy + 0.5, vw, vh);
}
