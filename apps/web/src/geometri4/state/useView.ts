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

  /** Zoom yüzdesi/boyut değişince kamerayı güncelle (ekran merkezi sabit; sayfa görünmüyorsa ortala). */
  const sync = useCallback((d: Doc) => {
    const zoomPct = d.zoom, z = scaleFor(zoomPct);
    const k = `${W}x${H}:${zoomPct}`;
    if (keyRef.current === k) return;
    const page = activePage(d);
    const prev = camRef.current;
    let next: Camera;
    if (!keyRef.current || prev.zoom <= 0) next = cameraFor(W, H, page, zoomPct);
    else {
      // ekran merkezindeki dünya noktası sabit kalır — sayfa görünmese bile kullanıcı neredeyse orada kalır (odak zorlaması yok)
      next = { ox: W / 2 - ((W / 2 - prev.ox) / prev.zoom) * z, oy: H / 2 - ((H / 2 - prev.oy) / prev.zoom) * z, zoom: z };
    }
    camRef.current = next;
    keyRef.current = k;
  }, [W, H]);

  const setZoom = useCallback((d: Doc, setDoc: (f: (d: Doc) => Doc) => void, zoomPct: number) => {
    setDoc((dd) => ({ ...dd, zoom: Math.max(5, Math.min(4000, Math.round(zoomPct))) }));
  }, []);
  const stepZoom = useCallback((d: Doc, setDoc: (f: (d: Doc) => Doc) => void, dir: number) => {
    setDoc((dd) => ({ ...dd, zoom: stepZoomPct(dd.zoom, dir) }));
  }, []);
  /** Sayfayı ekrana sığdır. */
  const fit = useCallback((d: Doc, setDoc: (f: (d: Doc) => Doc) => void) => {
    const page = activePage(d);
    const z = Math.min(4000, Math.max(5, Math.floor(Math.min((W - 80) / page.w, (H - 80) / page.h) * 100)));
    setDoc((dd) => ({ ...dd, zoom: z || 10 }));
    // fit sonrası ortala
    camRef.current = cameraFor(W, H, page, z || 10);
    keyRef.current = `${W}x${H}:${z || 10}`;
    redraw();
  }, [W, H, redraw]);

  const pan = useCallback((sx: number, sy: number, ox0: number, oy0: number, startX: number, startY: number) => {
    camRef.current = { ...camRef.current, ox: ox0 + (sx - startX), oy: oy0 + (sy - startY) };
    redraw();
  }, [redraw]);

  void zoomAroundCenter;
  return { camRef, sync, setZoom, stepZoom, fit, pan, redraw };
}
