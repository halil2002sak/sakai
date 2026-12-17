// geometri4/Editor.tsx - coklu belge (sekmeler) + SVG-Edit cekirdegi (tek canvas, belge load/unload)
import { useEffect, useRef, useState } from "react";
import SvgCanvas from "@svgedit/svgcanvas";
import {
  MousePointer2, PenLine, Square, Circle, Minus, Type, Eraser,
  Undo2, Redo2, ZoomIn, ZoomOut, Download, Trash2, FolderOpen, Magnet,
  Plus, X, FilePlus2, Image as ImageIcon, PanelLeft, PanelRight, Maximize2,
} from "lucide-react";
import { useBelgeler } from "./state/useBelgeler";

const BOYUT = 1024;

type Cv = {
  setMode: (m: string) => void;
  getSvgString: () => string;
  setSvgString: (s: string, preventUndo?: boolean) => boolean;
  bind: (ev: string, cb: () => void) => void;
  unbind: (ev: string, cb: () => void) => void;
  setZoom: (z: number) => void;
  getZoom: () => number;
  undo: () => void;
  redo: () => void;
  getSelectedElements: () => Element[];
  deleteSelectedElements: () => void;
  setFillColor?: (c: string) => void;
  setStrokeColor?: (c: string) => void;
  setStrokeWidth?: (w: number) => void;
  alignSelectedElements?: (t: string) => void;
  setConfig?: (c: Record<string, unknown>) => void;
  destroy?: () => void;
};

const PALETTE = ["#4a7fc0", "#e05a5a", "#4caf50", "#f0a030", "#9b59b6", "#22b8cf", "#1b1b19", "#ffffff"];

const GRUPLAR: { ad: string; araclar: { id: string; mod: string; ad: string; tus: string; ikon: React.ReactNode }[] }[] = [
  {
    ad: "Seçim",
    araclar: [{ id: "select", mod: "select", ad: "Seç", tus: "V", ikon: <MousePointer2 size={16} /> }],
  },
  {
    ad: "Çizim",
    araclar: [
      { id: "path", mod: "path", ad: "Kalem (bezier)", tus: "B", ikon: <PenLine size={16} /> },
      { id: "line", mod: "line", ad: "Çizgi", tus: "L", ikon: <Minus size={16} /> },
      { id: "text", mod: "text", ad: "Metin", tus: "T", ikon: <Type size={16} /> },
    ],
  },
  {
    ad: "Şekiller",
    araclar: [
      { id: "rect", mod: "rect", ad: "Dikdörtgen", tus: "R", ikon: <Square size={16} /> },
      { id: "ellipse", mod: "ellipse", ad: "Elips", tus: "E", ikon: <Circle size={16} /> },
    ],
  },
  {
    ad: "Sil",
    araclar: [{ id: "eraser", mod: "eraser", ad: "Silgi", tus: "X", ikon: <Eraser size={16} /> }],
  },
];

function secimOzeti(cv: Cv | null) {
  if (!cv) return null;
  try {
    const els = cv.getSelectedElements();
    if (!els.length) return null;
    const e = els[0]!;
    return {
      adet: els.length,
      fill: e.getAttribute("fill") ?? "",
      stroke: e.getAttribute("stroke") ?? "",
      sw: Number(e.getAttribute("stroke-width") ?? 0) || 0,
    };
  } catch { return null; }
}

export function Editor(_props: { t?: (k: string) => string }) {
  const B = useBelgeler();
  const kapRef = useRef<HTMLDivElement | null>(null);
  const tuvalRef = useRef<HTMLDivElement | null>(null);
  const cvRef = useRef<Cv | null>(null);
  const [arac, setArac] = useState("select");
  const [zoom, setZoom] = useState(100);
  const [snap, setSnap] = useState(true);
  const [secim, setSecim] = useState<ReturnType<typeof secimOzeti>>(null);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [solAcik, setSolAcik] = useState(true);
  const [sagAcik, setSagAcik] = useState(true);
  const [acikGruplar, setAcikGruplar] = useState<Record<string, boolean>>({ Seçim: true, Çizim: true, Şekiller: true, Düzenleme: true });
  const aktifIdRef = useRef("");
  const cvHazirRef = useRef(false);

  // --- SvgCanvas örneği (tek): belge yokken oluşturmayız
  useEffect(() => {
    if (!B.aktif || cvRef.current) return;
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
    cvRef.current = cv;
    cvHazirRef.current = true;
    aktifIdRef.current = B.aktif.id;

    let zaman: number | null = null;
    const degisti = () => {
      if (zaman != null) return;
      zaman = window.setTimeout(() => {
        zaman = null;
        try {
          const s = cv.getSvgString();
          if (s && aktifIdRef.current) B.belgeYaz(aktifIdRef.current, s);
        } catch { /* */ }
      }, 400);
    };
    const secimGuncelle = () => setSecim(secimOzeti(cv));
    try {
      cv.bind("changed", degisti);
      cv.bind("selected", degisti);
      cv.bind("selected", secimGuncelle);
      cv.bind("zoom", () => { try { setZoom(Math.round((cv.getZoom() ?? 1) * 100)); } catch { /* */ } });
    } catch { /* */ }

    return () => {
      try { cv.unbind("changed", degisti); cv.unbind("selected", degisti); cv.unbind("selected", secimGuncelle); } catch { /* */ }
      try { cv.destroy?.(); } catch { /* */ }
      cvRef.current = null;
      cvHazirRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [B.aktif?.id]);

  // --- aktif belge değişince icerigi yukle (kucuk "yukleniyor" gecisi ile)
  useEffect(() => {
    const cv = cvRef.current;
    if (!cv || !B.aktif) return;
    if (aktifIdRef.current === B.aktif.id) return;
    aktifIdRef.current = B.aktif.id;
    setYukleniyor(true);
    const t = window.setTimeout(() => {
      try {
        const xml = B.aktif!.svg && B.aktif!.svg.includes("<svg") ? B.aktif!.svg : '<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg"></svg>';
        cv.setSvgString(xml, true);
      } catch { /* */ }
      setSecim(null);
      setYukleniyor(false);
    }, 160);
    return () => window.clearTimeout(t);
  }, [B.aktif, B.aktifId]);

  // --- belge yuklenince / pencere degisince kagidi ekrana kapla (cover zoom)
  useEffect(() => {
    if (!B.aktif) return;
    const id = window.setTimeout(() => { try { sigdir(); } catch { /* */ } }, 250);
    const t = tuvalRef.current;
    const ro = t ? new ResizeObserver(() => { try { sigdir(); } catch { /* */ } }) : null;
    if (t) ro?.observe(t);
    return () => { window.clearTimeout(id); ro?.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [B.aktif?.id]);

  // --- klavye kisayollari
  useEffect(() => {
    const tus = (e: KeyboardEvent) => {
      const t = (e.target as HTMLElement | null)?.tagName ?? "";
      if (t === "INPUT" || t === "TEXTAREA" || t === "SELECT") return;
      const cv = cvRef.current; if (!cv) return;
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && k === "z") { e.preventDefault(); if (e.shiftKey) cv.redo(); else cv.undo(); return; }
      if (mod && k === "y") { e.preventDefault(); cv.redo(); return; }
      if (k === "delete" || k === "backspace") { e.preventDefault(); cv.deleteSelectedElements(); return; }
      for (const g of GRUPLAR) for (const a of g.araclar) if (a.tus.toLowerCase() === k && !mod) { setArac(a.id); cv.setMode(a.mod); return; }
    };
    window.addEventListener("keydown", tus);
    return () => window.removeEventListener("keydown", tus);
  }, []);

  function aracSec(a: { id: string; mod: string }) {
    if (!cvRef.current) return;
    setArac(a.id);
    cvRef.current.setMode(a.mod);
  }
  function sigdir() {
    // kagit (1024) ekrani KAPLASIN diye zoom cover: max(W,H)/1024
    const cv = cvRef.current; const t = tuvalRef.current; if (!cv || !t) return;
    const r = t.getBoundingClientRect(); if (!r.width || !r.height) return;
    const z = Math.max(0.1, Math.min(8, Math.max(r.width / BOYUT, r.height / BOYUT)));
    try { cv.setZoom(z); } catch { /* */ }
    setZoom(Math.round(z * 100));
  }
  function yakinlastir(d: number) {
    const cv = cvRef.current; if (!cv) return;
    const z = Math.max(0.1, Math.min(8, cv.getZoom() * Math.pow(1.06, d)));
    cv.setZoom(z);
    setZoom(Math.round(z * 100));
  }
  function pngIndir() {
    const cv = cvRef.current; if (!cv) return;
    const s = cv.getSvgString(); if (!s) return;
    const img = new Image();
    const url = URL.createObjectURL(new Blob([s], { type: "image/svg+xml" }));
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = BOYUT; c.height = BOYUT;
      const g = c.getContext("2d"); if (!g) return;
      g.drawImage(img, 0, 0, BOYUT, BOYUT);
      URL.revokeObjectURL(url);
      c.toBlob((b) => { if (!b) return; const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "sakai.png"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }, "image/png");
    };
    img.src = url;
  }
  function svgIndir() {
    const cv = cvRef.current; if (!cv) return;
    const s = cv.getSvgString(); if (!s) return;
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([s], { type: "image/svg+xml" })); a.download = "sakai.svg"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function svgAc() {
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = ".svg,image/svg+xml";
    inp.onchange = () => {
      const f = inp.files?.[0]; if (!f) return;
      void f.text().then((xml) => { if (xml.includes("<svg")) B.belgeEkle(xml, f.name.replace(/\.svg$/i, "")); });
    };
    inp.click();
  }

  const { aktif, belgeler } = B;

  return (
    <div className="geo-edit geo-svgedit">
      {/* SEKME SERIDI (belgeler) */}
      <div className="geo-sekmeler">
        {belgeler.map((b) => (
          <div key={b.id} className={`geo-sekme ${b.id === aktif?.id ? "aktif" : ""}`} onClick={() => B.belgeSec(b.id)} title={b.ad}>
            <span className="geo-sekme-ad"
              onDoubleClick={() => { const y = prompt("Belge adı", b.ad); if (y != null && y.trim()) B.belgeAd(b.id, y.trim()); }}>{b.ad}</span>
            <button type="button" className="geo-sekme-x" title="Kapat" aria-label="Kapat"
              onClick={(e) => { e.stopPropagation(); B.belgeKapat(b.id); }}><X size={10} /></button>
          </div>
        ))}
        <button type="button" className="geo-sekme-ekle" title="Yeni belge" aria-label="Yeni belge" onClick={() => B.belgeEkle()}>
          <Plus size={13} />
        </button>
        <button type="button" className="geo-sekme-ekle" title="SVG dosyası aç" aria-label="SVG aç" onClick={svgAc}>
          <FolderOpen size={13} />
        </button>
        <span style={{ flex: 1 }} />
        {aktif && (<>
          <button type="button" className="geo-sekme-ekle" title="SVG indir" aria-label="SVG indir" onClick={svgIndir}><Download size={13} /></button>
          <button type="button" className="geo-sekme-ekle" title="PNG indir" aria-label="PNG indir" onClick={pngIndir}><ImageIcon size={13} /></button>
        </>)}
        <button type="button" className="geo-sekme-ekle" data-on={solAcik ? 1 : 0} title="Araç paneli" aria-label="Araç paneli" onClick={() => setSolAcik((v) => !v)}>
          <PanelLeft size={13} />
        </button>
        <button type="button" className="geo-sekme-ekle" data-on={sagAcik ? 1 : 0} title="Özellikler paneli" aria-label="Özellikler paneli" onClick={() => setSagAcik((v) => !v)}>
          <PanelRight size={13} />
        </button>
      </div>

      {!aktif ? (
        /* BOS DURUM: belge yok -> canvas yok */
        <div className="geo-svg-bos">
          <div className="geo-svg-bos-kutu">
            <ImageIcon size={30} />
            <div className="geo-svg-bos-ad">Boş</div>
            <p>Açık bir belge yok. Yeni bir belge oluştur ya da bir SVG dosyası aç.</p>
            <div className="geo-svg-bos-btn">
              <button type="button" className="geo-btn-prim" onClick={() => B.belgeEkle()}>
                <FilePlus2 size={14} /> Yeni belge
              </button>
              <button type="button" className="geo-btn-prim" onClick={svgAc}>
                <FolderOpen size={14} /> SVG aç
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="geo-svgedit-govde">
          {/* SOL ARAÇ PANELİ (gruplu) */}
          {solAcik && <aside className="geo-svg-tools">
            {GRUPLAR.map((g) => (
              <div key={g.ad} className="geo-svg-grup">
                <button type="button" className="geo-svg-grup-ad" title={g.ad + " (katla/ac)"} onClick={() => setAcikGruplar((s) => ({ ...s, [g.ad]: !s[g.ad] }))}>
                  {g.ad}
                </button>
                {acikGruplar[g.ad] !== false && (
                  <div className="geo-svg-izgara">
                    {g.araclar.map((a) => (
                      <button key={a.id} type="button" className="geo-tool" data-on={arac === a.id ? 1 : 0}
                        title={`${a.ad} (${a.tus})`} aria-label={a.ad} onClick={() => aracSec(a)}>
                        {a.ikon}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div className="geo-svg-izgara geo-svg-alt">
              <button type="button" className="geo-tool" title="Geri al (Ctrl+Z)" aria-label="Geri al" onClick={() => cvRef.current?.undo()}><Undo2 size={16} /></button>
              <button type="button" className="geo-tool" title="Yinele (Ctrl+Y)" aria-label="Yinele" onClick={() => cvRef.current?.redo()}><Redo2 size={16} /></button>
              <button type="button" className="geo-tool" title="Izgara yapıştırma (10px)" aria-label="Yapıştır" data-on={snap ? 1 : 0}
                onClick={() => { const y = !snap; setSnap(y); cvRef.current?.setConfig?.({ gridSnapping: y }); }}>
                <Magnet size={16} />
              </button>
            </div>
          </aside>}

          {/* TUVAL: beyaz alan tam ekran */}
          <div className="geo-svgtuval" ref={tuvalRef}>
            <div ref={kapRef} className="geo-svgtuval-iç" style={{ opacity: yukleniyor ? 0 : 1 }} />
            {yukleniyor && <div className="geo-svg-yukleniyor">Yükleniyor…</div>}
          </div>

          {/* SAĞ ÖZELLİK PANELİ */}
          {sagAcik && <aside className="geo-svgpanel">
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
            <div className="geo-svgpanel-indir">
              <button type="button" className="geo-btn-prim" onClick={svgIndir}><Download size={14} /> SVG</button>
              <button type="button" className="geo-btn-prim" onClick={pngIndir}><Download size={14} /> PNG</button>
            </div>
          </aside>}

          {/* ZOOM kapsülü (sağ alt yüzer) */}
          <div className="geo-zoom-float">
            <button type="button" className="geo-tool" title="Uzaklaş" aria-label="Uzaklaş" onClick={() => yakinlastir(-1)}><ZoomOut size={15} /></button>
            <span className="geo-zoom-yazi">{zoom}%</span>
            <button type="button" className="geo-tool" title="Yakınlaş" aria-label="Yakınlaş" onClick={() => yakinlastir(1)}><ZoomIn size={15} /></button>
            <button type="button" className="geo-tool" title="Ekrana sığdır" aria-label="Sığdır" onClick={sigdir}><Maximize2 size={15} /></button>
          </div>
        </div>
      )}
    </div>
  );
}

export default Editor;
