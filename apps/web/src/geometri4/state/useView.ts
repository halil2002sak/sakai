// geometri4/state/useView.ts - KAMERA durumu (React): pan, zoom, sayfaya sığdır
import { useCallback, useRef, useState } from "react";
import type { Doc } from "../core/model";
import { activePage } from "../core/model";
import { type Camera, cameraFor, scaleFor, stepZoomPct, zoomAroundCenter } from "../core/view";

export function useView(doc: Doc, W: number, H: number) {
  const camRef = useRef<Camera>({ ox: 0, oy: 0, zoom: 0.4 });
  const keyRef = useRef("");
  const [, force] = useState(0);
  const redraw = useCallback(() => force((n) => n + 1), []);

  const animRaf = useRef<number | null>(null);
  /** Zoom yüzdesi/boyut değişince kamerayı güncelle. Zoom değişimi YUMUŞAK: hedefe doğru animasyonla yaklaşır. */
  const sync = useCallback((d: Doc) => {
    const zoomPct = d.zoom, z = scaleFor(zoomPct);
    const k = `${W}x${H}:${zoomPct}`;
    if (keyRef.current === k) return;
    const page = activePage(d);
    const prev = camRef.current;
    const first = !keyRef.current || prev.zoom <= 0;
    keyRef.current = k;
    if (first) { camRef.current = cameraFor(W, H, page, zoomPct); return; }

    // hedef kamera: ekran merkezindeki dünya noktası sabit (mevcut camRef'e göre), zoom hedefe gider
    const start = { ...prev };
    const t0 = performance.now(), DUR = 130; // ms
    if (animRaf.current != null) cancelAnimationFrame(animRaf.current);
    const step = () => {
      const p = Math.min(1, (performance.now() - t0) / DUR);
      const e = 1 - Math.pow(1 - p, 3); // easeOutCubic
      // merkez sabit: başlangıçtaki ekran merkezinin dünya noktası
      const cx = (W / 2 - start.ox) / start.zoom, cy = (H / 2 - start.oy) / start.zoom;
      const zz = start.zoom * Math.pow(z / start.zoom, e); // log-uzayda interpolasyon (zoom hissi doğrusal)
      camRef.current = { ox: W / 2 - cx * zz, oy: H / 2 - cy * zz, zoom: zz };
      redraw();
      if (p < 1) animRaf.current = requestAnimationFrame(step); else animRaf.current = null;
    };
    animRaf.current = requestAnimationFrame(step);
  }, [W, H, redraw]);

  const setZoom = useCallback((d: Doc, setDoc: (f: (d: Doc) => Doc) => void, zoomPct: number) => {
    setDoc((dd) => ({ ...dd, zoom: Math.max(5, Math.min(4000, Math.round(zoomPct))) }));
  }, []);
  const stepZoom = useCallback((d: Doc, setDoc: (f: (d: Doc) => Doc) => void, dir: number) => {
    setDoc((dd) => ({ ...dd, zoom: stepZoomPct(dd.zoom, dir) }));
  }, []);
  /** Sayfayı ekrana sığdır (yumuşak animasyonla: hedef zoom + sayfa merkezine kay). */
  const fit = useCallback((d: Doc, setDoc: (f: (d: Doc) => Doc) => void) => {
    const page = activePage(d);
    const z = Math.min(4000, Math.max(5, Math.floor(Math.min((W - 80) / page.w, (H - 80) / page.h) * 100))) || 10;
    setDoc((dd) => ({ ...dd, zoom: z }));
    keyRef.current = `${W}x${H}:${z}`;
    const start = { ...camRef.current };
    const tgt = cameraFor(W, H, page, z);
    const t0 = performance.now(), DUR = 180;
    if (animRaf.current != null) cancelAnimationFrame(animRaf.current);
    const step = () => {
      const p = Math.min(1, (performance.now() - t0) / DUR);
      const e = 1 - Math.pow(1 - p, 3);
      const zz = start.zoom * Math.pow(tgt.zoom / start.zoom, e);
      camRef.current = { ox: start.ox + (tgt.ox - start.ox) * e, oy: start.oy + (tgt.oy - start.oy) * e, zoom: zz };
      redraw();
      if (p < 1) animRaf.current = requestAnimationFrame(step); else { animRaf.current = null; camRef.current = tgt; }
    };
    animRaf.current = requestAnimationFrame(step);
  }, [W, H, redraw]);

  const pan = useCallback((sx: number, sy: number, ox0: number, oy0: number, startX: number, startY: number) => {
    camRef.current = { ...camRef.current, ox: ox0 + (sx - startX), oy: oy0 + (sy - startY) };
    redraw();
  }, [redraw]);

  void zoomAroundCenter;
  return { camRef, sync, setZoom, stepZoom, fit, pan, redraw };
}
