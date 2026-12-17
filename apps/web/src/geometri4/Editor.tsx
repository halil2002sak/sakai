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
  Magnet,
  Trash2,
  FolderOpen,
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
  getZoom: () => number;
  setConfig?: (c: Record<string, unknown>) => void;
  undo: () => void;
  redo: () => void;
  getSelectedElements: () => Element[];
  deleteSelectedElements: () => void;
  setFillColor?: (c: string) => void;
  setStrokeColor?: (c: string) => void;
  setStrokeWidth?: (w: number) => void;
  alignSelectedElements?: (t: string) => void;
  destroy?: () => void;
};

const PALETTE = ["#4a7fc0", "#e05a5a", "#4caf50", "#f0a030", "#9b59b6", "#22b8cf", "#1b1b19", "#ffffff"];

/** Secili oge ozeti: fill / stroke / stroke-width */
function secimOzeti(cv: Cv | null) {
  if (!cv) return null;
  try {
    const els = cv.getSelectedElements();
    if (!els.length) return null;
    const e = els[0]!;
    const fill = e.getAttribute("fill") ?? "";
    const stroke = e.getAttribute("stroke") ?? "";
    const sw = Number(e.getAttribute("stroke-width") ?? 0) || 0;
    return { adet: els.length, fill, stroke, sw };
  } catch { return null; }
}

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
  const [snap, setSnap] = useState(true);
  const [secim, setSecim] = useState<ReturnType<typeof secimOzeti>>(null);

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
      show_outside_canvas: false,
      gridSnapping: true,
      snappingStep: 10,
    } as never) as unknown as Cv;
    try { const t = kap.closest(".geo-svgtuval") as HTMLElement | null; if (t) { t.scrollLeft = 0; t.scrollTop = 0; } } catch { /* */ }
    cvRef.current = cv;

    try {
      const kayit = localStorage.getItem(LS_SVG);
      if (kayit && kayit.includes("<svg")) {
        // belge her zaman 1024x1024 viewBox (eski kayitlarda zoom'lu boyut olabilir)
        const norm = kayit.replace(/<svg\b[^>]*>/, (m) => m
          .replace(/\swidth="[^"]*"/, ' width="1024"')
          .replace(/\sheight="[^"]*"/, ' height="1024"')
          .replace(/\sviewBox="[^"]*"/, ' viewBox="0 0 1024 1024"'));
        // icerigi 1024x1024 yeni belgeye ithal et (belge boyutu zoom'dan bagimsiz kalsin)
        const imp = (cv as unknown as { importSvgString?: (xml: string, t?: boolean) => void }).importSvgString;
        cv.setSvgString(norm, true);
        setTimeout(() => { try { cv.setZoom(1); setZoom(Math.round((cv.getZoom() || 1) * 100)); } catch { /* */ } }, 30);
      }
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
    const secimGuncelle = () => setSecim(secimOzeti(cv));
    try { cv.bind("changed", degisti); cv.bind("selected", degisti); cv.bind("selected", secimGuncelle); cv.bind("zoom", () => zoomTazele()); } catch { /* */ }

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
  function zoomTazele() {
    try { setZoom(Math.round((cvRef.current?.getZoom() ?? 1) * 100)); } catch { /* */ }
  }
  function yakinlastir(d: number) {
    const cv = cvRef.current; if (!cv) return;
    const z = Math.max(0.1, Math.min(8, cv.getZoom() * Math.pow(1.06, d)));
    cv.setZoom(z);
    setZoom(Math.round(z * 100));
  }
  function yeni() {
    const cv = cvRef.current; if (!cv) return;
    cv.setSvgString('<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg"></svg>', true);
    try { localStorage.removeItem(LS_SVG); } catch { /* */ }
    setSecim(null);
  }
  function svgAc() {
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = ".svg,image/svg+xml";
    inp.onchange = () => {
      const f = inp.files?.[0]; if (!f) return;
      void f.text().then((xml) => {
        try { cvRef.current?.setSvgString(xml); setSecim(null); } catch { /* */ }
      });
    };
    inp.click();
  }
  function pngIndir() {
    const cv = cvRef.current; if (!cv) return;
    const s = cv.getSvgString(); if (!s) return;
    const img = new Image();
    const url = URL.createObjectURL(new Blob([s], { type: "image/svg+xml" }));
    img.onload = () => {
      const k = 1024;
      const c = document.createElement("canvas");
      c.width = k; c.height = k;
      const g = c.getContext("2d"); if (!g) return;
      g.drawImage(img, 0, 0, k, k);
      URL.revokeObjectURL(url);
      c.toBlob((b) => {
        if (!b) return;
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b); a.download = "sakai.png"; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }, "image/png");
    };
    img.src = url;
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
          <button type="button" className="geo-tool" title="Izgara yapıştırma (10px)" aria-label="Yapıştır" data-on={snap ? 1 : 0}
            onClick={() => { const y = !snap; setSnap(y); cvRef.current?.setConfig?.({ gridSnapping: y }); }}>
            <Magnet size={15} />
          </button>
          <div className="geo-pill geo-pill-pad">
            <button type="button" className="geo-tool" title="Uzaklaş" aria-label="Uzaklaş" onClick={() => yakinlastir(-1)}><ZoomOut size={15} /></button>
            <span className="geo-zoom-yazi">{zoom}%</span>
            <button type="button" className="geo-tool" title="Yakınlaş" aria-label="Yakınlaş" onClick={() => yakinlastir(1)}><ZoomIn size={15} /></button>
          </div>
          <button type="button" className="geo-tool" title="Yeni (temizle)" aria-label="Temizle" onClick={yeni}>
            <Trash2 size={15} />
          </button>
          <button type="button" className="geo-tool" title="SVG dosyası aç" aria-label="SVG aç" onClick={svgAc}>
            <FolderOpen size={15} />
          </button>
          <button type="button" className="geo-btn-prim" title="SVG indir" aria-label="SVG indir" onClick={svgIndir}>
            <Download size={14} /> SVG
          </button>
          <button type="button" className="geo-btn-prim" title="PNG indir" aria-label="PNG indir" onClick={pngIndir}>
            <Download size={14} /> PNG
          </button>
        </div>
      </div>
      <div className="geo-svgedit-govde">
        <div className="geo-svgtuval">
          <div ref={kapRef} className="geo-svgtuval-iç" />
        </div>
        <aside className="geo-svgpanel">
          <div className="geo-svgpanel-bas">{secim ? `Seçili: ${secim.adet}` : "Özellikler"}</div>
          {secim ? (
            <>
              <div className="geo-h">Dolgu</div>
              <div className="geo-swlari">
                {PALETTE.map((c) => (
                  <button key={c} type="button" className="geo-sw" title={c} style={{ background: c }}
                    onClick={() => { cvRef.current?.setFillColor?.(c); setSecim(secimOzeti(cvRef.current)); }} />
                ))}
                <button type="button" className="geo-sw geo-sw-yok" title="Dolgu yok" onClick={() => { cvRef.current?.setFillColor?.("none"); setSecim(secimOzeti(cvRef.current)); }}>∅</button>
              </div>
              <div className="geo-h">Çizgi</div>
              <div className="geo-swlari">
                {PALETTE.map((c) => (
                  <button key={c} type="button" className="geo-sw" title={c} style={{ background: c }}
                    onClick={() => { cvRef.current?.setStrokeColor?.(c); setSecim(secimOzeti(cvRef.current)); }} />
                ))}
                <button type="button" className="geo-sw geo-sw-yok" title="Çizgi yok" onClick={() => { cvRef.current?.setStrokeColor?.("none"); setSecim(secimOzeti(cvRef.current)); }}>∅</button>
              </div>
              <div className="geo-row">
                <span className="geo-lbl">Kalınlık</span>
                <input className="geo-input" style={{ width: 56 }} type="number" min={0} max={64} step={0.5} value={secim.sw}
                  onChange={(e) => { const w = Math.max(0, Number(e.target.value) || 0); cvRef.current?.setStrokeWidth?.(w); }} />
              </div>
              <div className="geo-h">Hizala</div>
              <div className="geo-swlari">
                {([["sol", "Sol"], ["orta", "Orta"], ["sağ", "Sağ"], ["üst", "Üst"], ["dikey", "Dikey"], ["alt", "Alt"]] as const).map(([k, ad]) => (
                  <button key={k} type="button" className="geo-btn" onClick={() => cvRef.current?.alignSelectedElements?.(k)}>{ad}</button>
                ))}
              </div>
            </>
          ) : (
            <p className="geo-note">Bir öğe seçince dolgu, çizgi, kalınlık ve hizalama burada görünür.</p>
          )}
        </aside>
      </div>
    </div>
  );
}

export default Editor;
