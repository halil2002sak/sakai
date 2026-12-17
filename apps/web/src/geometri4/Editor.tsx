// geometri4/Editor.tsx - vektor editor: SVG-Edit cekirdegi (@svgedit/svgcanvas, MIT) + bizim tasarim
import { useEffect, useRef, useState } from "react";
import SvgCanvas from "@svgedit/svgcanvas";
import {
  MousePointer2,
  PenLine,
  Square,
  Circle,
  Minus,
  Type,
  Eraser,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Download,
} from "lucide-react";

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
  destroy?: () => void;
};

const ARACLAR: { id: string; mod: string; ad: string; tus: string; ikon: React.ReactNode }[] = [
  { id: "select", mod: "select", ad: "Seç", tus: "V", ikon: <MousePointer2 size={15} /> },
  { id: "path", mod: "path", ad: "Kalem (bezier)", tus: "B", ikon: <PenLine size={15} /> },
  { id: "rect", mod: "rect", ad: "Dikdörtgen", tus: "R", ikon: <Square size={15} /> },
  { id: "ellipse", mod: "ellipse", ad: "Elips", tus: "E", ikon: <Circle size={15} /> },
  { id: "line", mod: "line", ad: "Çizgi", tus: "L", ikon: <Minus size={15} /> },
  { id: "text", mod: "text", ad: "Metin", tus: "T", ikon: <Type size={15} /> },
  { id: "eraser", mod: "eraser", ad: "Silgi", tus: "X", ikon: <Eraser size={15} /> },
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

    try {
      const kayit = localStorage.getItem(LS_SVG);
      if (kayit && kayit.includes("<svg")) cv.setSvgString(kayit, true);
    } catch { /* yok */ }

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
    <div className="geo-edit geo-svgedit">
      {/* araç çubuğu: kapsüllü ikon grubu */}
      <div className="geo-bar2">
        <div className="geo-bar2-r">
          <div className="geo-pill">
            {ARACLAR.map((a) => (
              <button key={a.id} type="button" className="geo-tool" data-on={arac === a.id ? 1 : 0}
                title={`${a.ad} (${a.tus})`} aria-label={a.ad} onClick={() => aracSec(a)}>
                {a.ikon}
              </button>
            ))}
          </div>
          <div className="geo-pill">
            <button type="button" className="geo-tool" title="Geri al (Ctrl+Z)" aria-label="Geri al" onClick={() => cvRef.current?.undo()}><Undo2 size={15} /></button>
            <button type="button" className="geo-tool" title="Yinele (Ctrl+Y)" aria-label="Yinele" onClick={() => cvRef.current?.redo()}><Redo2 size={15} /></button>
          </div>
          <span className="flex-1" />
          <div className="geo-pill geo-pill-pad">
            <button type="button" className="geo-tool" title="Uzaklaş" aria-label="Uzaklaş" onClick={() => yakinlastir(-1)}><ZoomOut size={15} /></button>
            <span className="geo-zoom-yazi">{zoom}%</span>
            <button type="button" className="geo-tool" title="Yakınlaş" aria-label="Yakınlaş" onClick={() => yakinlastir(1)}><ZoomIn size={15} /></button>
          </div>
          <button type="button" className="geo-btn-prim" title="SVG indir" aria-label="SVG indir" onClick={svgIndir}>
            <Download size={14} /> SVG
          </button>
        </div>
      </div>
      <div className="geo-svgtuval">
        <div ref={kapRef} className="geo-svgtuval-iç" />
      </div>
    </div>
  );
}

export default Editor;
