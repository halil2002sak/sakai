// geometri4/Editor.tsx - vektor editor: SVG-Edit cekirdegi (@svgedit/svgcanvas, MIT) + bizim arac seridi
import { useEffect, useRef, useState } from "react";
import SvgCanvas from "@svgedit/svgcanvas";

const LS_SVG = "sakai_svg";
const BOYUT = 1024;

type Cv = {
  setMode: (m: string) => void;
  getSvgString: () => string;
  setSvgString: (s: string, preventUndo?: boolean) => boolean;
  bind: (ev: string, cb: () => void) => void;
  unbind: (ev: string, cb: () => void) => void;
  setZoom: (z: number) => void;
  undo: () => void;
  redo: () => void;
  getSelectedElements: () => Element[];
  deleteSelectedElements: () => void;
  setCurrentLayerName?: (n: string) => void;
  destroy?: () => void;
};

const ARACLAR: { id: string; mod: string; ad: string; tus: string }[] = [
  { id: "select", mod: "select", ad: "Seç", tus: "V" },
  { id: "path", mod: "path", ad: "Kalem (bezier)", tus: "B" },
  { id: "rect", mod: "rect", ad: "Dikdörtgen", tus: "R" },
  { id: "ellipse", mod: "ellipse", ad: "Elips", tus: "E" },
  { id: "line", mod: "line", ad: "Çizgi", tus: "L" },
  { id: "text", mod: "text", ad: "Metin", tus: "T" },
  { id: "eraser", mod: "eraser", ad: "Silgi", tus: "X" },
];

export function Editor(_props: { t?: (k: string) => string }) {
  const kapRef = useRef<HTMLDivElement | null>(null);
  const cvRef = useRef<Cv | null>(null);
  const [arac, setArac] = useState("select");
  const [zoom, setZoom] = useState(100);

  useEffect(() => {
    const kap = kapRef.current;
    if (!kap) return;
    kap.innerHTML = "";
    const cv = new SvgCanvas(kap, {
      initFill: { color: "4a7fc0", opacity: 1 },
      initStroke: { color: "1b1b19", opacity: 1, width: 2 },
      text: { stroke_width: 0, font_size: 24, font_family: "sans-serif" },
      initOpacity: 1,
      dimensions: [BOYUT, BOYUT],
      baseUnit: "px",
      initTool: "select",
      selectNew: true,
    } as never) as unknown as Cv;
    cvRef.current = cv;

    // kayitli belgeyi yukle
    try {
      const kayit = localStorage.getItem(LS_SVG);
      if (kayit && kayit.includes("<svg")) cv.setSvgString(kayit, true);
    } catch { /* yok */ }

    // otomatik kaydet (debounce'lu)
    let zaman: number | null = null;
    let son = "";
    const degisti = () => {
      if (zaman != null) return;
      zaman = window.setTimeout(() => {
        zaman = null;
        try {
          const s = cv.getSvgString();
          if (s && s !== son) { son = s; localStorage.setItem(LS_SVG, s); }
        } catch { /* */ }
      }, 500);
    };
    try { cv.bind("changed", degisti); cv.bind("selected", degisti); } catch { /* */ }

    // kisayollar (input/textarea haric)
    const tus = (e: KeyboardEvent) => {
      const t = (e.target as HTMLElement | null)?.tagName ?? "";
      if (t === "INPUT" || t === "TEXTAREA" || t === "SELECT") return;
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && k === "z") { e.preventDefault(); if (e.shiftKey) cv.redo(); else cv.undo(); return; }
      if (mod && k === "y") { e.preventDefault(); cv.redo(); return; }
      if (k === "delete" || k === "backspace") { e.preventDefault(); cv.deleteSelectedElements(); return; }
      const a = ARACLAR.find((x) => x.tus.toLowerCase() === k);
      if (a && !mod) { setArac(a.id); cv.setMode(a.mod); }
    };
    window.addEventListener("keydown", tus);

    return () => {
      window.removeEventListener("keydown", tus);
      try { cv.unbind("changed", degisti); cv.unbind("selected", degisti); } catch { /* */ }
      try { cv.destroy?.(); } catch { /* */ }
      cvRef.current = null;
    };
  }, []);

  function aracSec(a: { id: string; mod: string }) {
    setArac(a.id);
    cvRef.current?.setMode(a.mod);
  }
  function yakinlastir(d: number) {
    const z = Math.max(0.1, Math.min(8, (zoom / 100) * Math.pow(1.06, d)));
    setZoom(Math.round(z * 100));
    cvRef.current?.setZoom(z);
  }
  function svgIndir() {
    const s = cvRef.current?.getSvgString();
    if (!s) return;
    const b = new Blob([s], { type: "image/svg+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = "sakai.svg";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  return (
    <div className="geo-edit" style={{ position: "relative", flex: 1, minHeight: 0, display: "flex", flexDirection: "column", background: "var(--bg)" }}>
      {/* arac seridi */}
      <div className="geo-svgtoolbar" style={{ display: "flex", alignItems: "center", gap: 4, padding: "4px 8px", borderBottom: "1px solid var(--line)" }}>
        {ARACLAR.map((a) => (
          <button key={a.id} type="button" className="geo-tool" data-on={arac === a.id ? 1 : 0}
            title={`${a.ad} (${a.tus})`} aria-label={a.ad} onClick={() => aracSec(a)}>
            <span style={{ fontSize: 11 }}>{a.ad.split(" ")[0]}</span>
          </button>
        ))}
        <span style={{ flex: 1 }} />
        <button type="button" className="geo-tool" title="Geri al (Ctrl+Z)" onClick={() => cvRef.current?.undo()}>↶</button>
        <button type="button" className="geo-tool" title="Yinele (Ctrl+Y)" onClick={() => cvRef.current?.redo()}>↷</button>
        <button type="button" className="geo-tool" title="Uzaklaş" onClick={() => yakinlastir(-1)}>−</button>
        <span style={{ fontSize: 12, minWidth: 44, textAlign: "center" }}>{zoom}%</span>
        <button type="button" className="geo-tool" title="Yakınlaş" onClick={() => yakinlastir(1)}>+</button>
        <button type="button" className="geo-tool" title="SVG indir" onClick={svgIndir}>SVG</button>
      </div>
      <div style={{ position: "relative", flex: 1, minHeight: 0, overflow: "auto", background: "var(--bg-2)" }}>
        <div ref={kapRef} style={{ position: "absolute", inset: 0 }} />
      </div>
    </div>
  );
}

export default Editor;
