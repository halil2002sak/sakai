// geometri4/Editor.tsx - vektor editor: Paper.js (MIT) — JSON native belge, SVG/PNG disa
import { useEffect, useRef, useState } from "react";
import paper from "paper";
import {
  MousePointer2, PenLine, Square, Circle, Type, Eraser,
  Undo2, Redo2, ZoomIn, ZoomOut, Download, PanelLeft, PanelRight, Maximize2, Magnet,
  Plus, X, FilePlus2, Image as ImageIcon, FolderOpen, ArrowLeft, ChevronLeft, ChevronRight, Trash2, BookOpen,
} from "lucide-react";
import { useDefterler, SAYFA_W, SAYFA_H } from "./state/useDefterler";

type Arac = "select" | "süpermateryal" | "rect" | "ellipse" | "text" | "eraser";

const GRUPLAR: { ad: string; araclar: { id: Arac; ad: string; tus: string; ikon: React.ReactNode }[] }[] = [
  { ad: "Seçim", araclar: [{ id: "select", ad: "Seç", tus: "V", ikon: <MousePointer2 size={16} /> }] },
  {
    ad: "Süper Materyal",
    araclar: [
      { id: "süpermateryal", ad: "Süper Materyal", tus: "S", ikon: <PenLine size={16} /> },
    ],
  },
  {
    ad: "Çizim",
    araclar: [
      { id: "text", ad: "Metin", tus: "T", ikon: <Type size={16} /> },
    ],
  },
  {
    ad: "Şekiller",
    araclar: [
      { id: "rect", ad: "Dikdörtgen", tus: "R", ikon: <Square size={16} /> },
      { id: "ellipse", ad: "Elips", tus: "E", ikon: <Circle size={16} /> },
    ],
  },
  { ad: "Sil", araclar: [{ id: "eraser", ad: "Silgi", tus: "X", ikon: <Eraser size={16} /> }] },
];

const BOYUT = SAYFA_W;
const BOYUT_H = SAYFA_H;
const PALETTE = ["#4a7fc0", "#e05a5a", "#4caf50", "#f0a030", "#9b59b6", "#22b8cf", "#1b1b19", "#ffffff"];

export function Editor(_props: { t?: (k: string) => string }) {
  const D = useDefterler();
  // --- görünüm durumu: kitaplik -> masa (defter acik) -> sayfa (tam ekran Paper.js)
  const [acikDefterId, setAcikDefterId] = useState<string | null>(null);
  const [acikSayfaId, setAcikSayfaId] = useState<string | null>(null);
  // masada secili sayfa (tam ekrani acmaz; yalnizca tiklanan kartin vurgusu + 2. tik icin hedef)
  const [masaSecili, setMasaSecili] = useState<string | null>(null);
  // masa yay konumu (0,1,2...; oklarla degisir; secim degil)
  const [yayKonum, setYayKonum] = useState(0);
  // defter kapagi acik mi (masaya ilk giriste kapak kapali gelir)
  const [kapakAcik, setKapakAcik] = useState(false);
  // kapak kapaliyken hangi dis yuz gorunur: on kapak | arka kapak
  const [kapakYuz, setKapakYuz] = useState<"on" | "arka">("on");
  // kaydetten donerken masa gorunumu hic kapanmasin diye: sayfa tam ekran üstte acilir
  const acikDefter = D.defterler.find((d) => d.id === acikDefterId) ?? null;
  const acikSayfa = acikDefter?.yapraklar.flatMap((y) => [{ yid: y.id, yuz: "on" as const, s: y.on }, { yid: y.id, yuz: "arka" as const, s: y.arka }]).find((x) => x.s.id === acikSayfaId) ?? null;
  // defa sahibi yaprak id'si (aktif yuz icin)
  const acikYaprakId = acikSayfa?.yid ?? null;
  const acikYuz = acikSayfa?.yuz ?? null;
  const kapRef = useRef<HTMLDivElement | null>(null);
  const cvRef = useRef<HTMLCanvasElement | null>(null);
  const aracRef = useRef<Arac>("select");
  const [arac, setArac] = useState<Arac>("select");
  const [zoom, setZoom] = useState(100);
  const [zoomListe, setZoomListe] = useState(false);
  const zoomListeRef = useRef<HTMLDivElement | null>(null);
  const [secim, setSecim] = useState<{ adet: number; fill: string; stroke: string; sw: number } | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [solAcik, setSolAcik] = useState(true);
  const [sagAcik, setSagAcik] = useState(true);
  const aktifIdRef = useRef("");
  const hazirRef = useRef(false);
  // defter/sayfa veri yazicilari ref'ten (Paper efekti kapanis taze kalsin)
  const Dref = useRef(D);
  Dref.current = D;
  const seciliRef = useRef<paper.Item[]>([]);
  const cizenRef = useRef<paper.Path | null>(null);
  const basRef = useRef<paper.Point | null>(null);
  const boslukRef = useRef(false);
  const sonRef = useRef<paper.Point | null>(null);
  const gecmisRef = useRef<string[]>([]);
  const gecmisIdx = useRef(-1);
  const yeniRef = useRef<() => void>(() => {});
  const izgaraRef = useRef<HTMLCanvasElement | null>(null);
  const snapRef = useRef(true);
  const [snapAcik, setSnapAcik] = useState(true);
  const [zincirVar, setZincirVar] = useState(false);
  const tutamDrag = useRef<string | null>(null);
  const duvarBas = useRef<paper.Point | null>(null);
  const snapSonRef = useRef<paper.Point | null>(null);
  const kutuRef = useRef<{ x0: number; y0: number; x1: number; y1: number; shift: boolean } | null>(null);
  const imlecRef = useRef<paper.Point | null>(null);
  const cimbiz = useRef<{ item: paper.Path; a: paper.CurveLocation; b: paper.CurveLocation; surukle: boolean } | null>(null);
  const duvarPath = useRef<paper.Path | null>(null);
  const tutamBas = useRef<{ p: paper.Point; b: paper.Rectangle } | null>(null);

  // --- Paper.js kurulumu (tek sefer)
  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    paper.setup(cv);
    hazirRef.current = true;
    const view = paper.view;

    const kaydetGecmis = () => {
      try {
        const s = (view as unknown as { __temizJson?: () => string }).__temizJson?.() ?? JSON.stringify(paper.project.exportJSON());
        const g = gecmisRef.current.slice(0, gecmisIdx.current + 1);
        g.push(s); if (g.length > 60) g.shift();
        gecmisRef.current = g; gecmisIdx.current = g.length - 1;
      } catch { /* */ }
    };
    kaydetGecmis();
    let cerceve: paper.Path.Rectangle | null = null;
    const tutam = new Map<string, paper.Path.Rectangle>();
    const topluBounds = (sel: paper.Item[]): paper.Rectangle => {
      let b = sel[0]!.bounds.clone();
      for (const it of sel.slice(1)) b = b.unite(it.bounds);
      return b;
    };
    const cerceveCiz = () => {
      cerceve?.remove(); cerceve = null;
      tutam.forEach((t) => t.remove()); tutam.clear();
      const sel = seciliRef.current.filter((x) => Boolean((x as { parent?: unknown }).parent));
      if (!sel.length) return;
      // secili duvarlarin kolonlari (segment noktalari) — halka; surukle = kolon tasima
      // (seçim çerçevesi/köşe tutamaclari YOK — materyal mantigi: sadece kolonlar + duvar rengi)
      for (const it of sel) {
        if (!(it instanceof paper.Path)) continue;
        it.segments.forEach((seg, si) => {
          const h = new paper.Path.Circle({ center: seg.point, radius: 5 / paper.view.zoom, fillColor: "#ffffff", strokeColor: "#4a7fc0", strokeWidth: 1.5 / paper.view.zoom });
          (h as unknown as { data: { tutam: string; gecici: boolean; segId: number; itemIdx: number } }).data = { tutam: "kolon", gecici: true, segId: si, itemIdx: sel.indexOf(it) };
          tutam.set(`k${sel.indexOf(it)}_${si}`, h as unknown as paper.Path.Rectangle);
        });
        // esnetme: her segment arasinda orta kare (sürükle = kavis)
        for (let si = 0; si < it.segments.length - 1; si++) {
          const s0 = it.segments[si]!, s1 = it.segments[si + 1]!;
          const hasHandle = s0.handleOut.length > 0 || s1.handleIn.length > 0;
          // kavis varsa tutamac kontrol noktasinda: ctrl = p0 + 1.5*handleOut (handleOut = 2/3 (ctrl-p0))
          const mid = hasHandle ? s0.point.add(s0.handleOut.multiply(1.5)) : s0.point.add(s1.point).divide(2);
          const kare = new paper.Path.Rectangle({ rectangle: new paper.Rectangle(mid.x - 4 / paper.view.zoom, mid.y - 4 / paper.view.zoom, 8 / paper.view.zoom, 8 / paper.view.zoom), fillColor: hasHandle ? "#4a7fc0" : "#0e1116", strokeColor: "#ffffff", strokeWidth: 1.4 / paper.view.zoom });
          (kare as unknown as { data: { tutam: string; gecici: boolean; segId: number; itemIdx: number } }).data = { tutam: "esnet", gecici: true, segId: si, itemIdx: sel.indexOf(it) };
          tutam.set(`e${sel.indexOf(it)}_${si}`, kare as unknown as paper.Path.Rectangle);
        }
      }
    };
    const secimYenile = () => {
      cerceveCiz();
      const sel = seciliRef.current.filter((x) => Boolean((x as { parent?: unknown }).parent));
      const it = sel[0] as unknown as { fillColor?: paper.Color | null; strokeColor?: paper.Color | null; strokeWidth?: number } | undefined;
      setSecim(sel.length ? {
        adet: sel.length,
        fill: it?.fillColor ? String((it.fillColor as paper.Color).toCSS(true)) : "",
        stroke: it?.strokeColor ? String((it.strokeColor as paper.Color).toCSS(true)) : "",
        sw: Number(it?.strokeWidth ?? 0) || 0,
      } : null);
    };
    (view as unknown as { __secimYenile: () => void }).__secimYenile = secimYenile;
    yeniRef.current = secimYenile;
    (view as unknown as { __kaydet: () => void }).__kaydet = kaydetGecmis;

    const temizJson = () => paper.project.exportJSON();
    (view as unknown as { __temizJson: () => string }).__temizJson = temizJson;
    const kaydetBelge = () => {
      try { if (aktifIdRef.current) { const [did, sid] = aktifIdRef.current.split("|"); if (did && sid && acikYaprakId) Dref.current.yuzYaz(did, acikYaprakId, acikYuz ?? "on", temizJson()); } } catch { /* */ }
    };
    (view as unknown as { __kaydetBelge: () => void }).__kaydetBelge = kaydetBelge;

    const ta = new paper.Tool();
    ta.onMouseMove = (e: paper.ToolEvent) => { imlecRef.current = e.point; };
    ta.onMouseDown = (e: paper.ToolEvent) => {
      const a = aracRef.current;
      let p = e.point;
      let snapli = false;
      snapSonRef.current = null;
      if (a === "süpermateryal") {
        if (snapRef.current) {
          const tolP = 12 / Math.max(0.01, view.zoom);
          // once: var olan materyal dugumlerine (kolonlara) yapis
          let yakin: paper.Point | null = null; let yakinD = tolP;
          for (const it of paper.project.activeLayer.children) {
            if (!(it instanceof paper.Path)) continue;
            if (!(it as unknown as { data?: { duvar?: boolean } }).data?.duvar) continue;
            for (const seg of it.segments) {
              const d0 = seg.point.getDistance(p);
              if (d0 < yakinD) { yakinD = d0; yakin = seg.point; }
            }
          }
          if (yakin) { p = yakin.clone(); snapli = true; snapSonRef.current = p; }
          else {
            const st = 32, R = 10 / Math.max(0.01, view.zoom);
            const yapis = (v: number) => { const t = Math.round(v / st) * st; const d = Math.abs(t - v); return d < R ? (snapli = true, t) : v; };
            p = new paper.Point(yapis(p.x), yapis(p.y));
            if (snapli) snapSonRef.current = p;
          }
        }
      }
      if (boslukRef.current) { sonRef.current = p; return; }
      if (a === "select") {
        // once: materyal dugumu (segment noktasi) yakininda mi? -> dügüm sürükle (seçim gerekmez)
        const tol = 8 / view.zoom;
        let dugum: { item: paper.Path; si: number } | null = null;
        for (const it of paper.project.activeLayer.children) {
          if (!(it instanceof paper.Path)) continue;
          if (!(it as unknown as { data?: { duvar?: boolean } }).data?.duvar) continue;
          it.segments.forEach((seg, si) => { if (seg.point.getDistance(p) <= tol && !dugum) dugum = { item: it, si }; });
        }
        if (dugum) {
          (tutamDrag as { current: unknown }).current = { tutam: "kolon", itemIdx: -1, segId: (dugum as { si: number }).si, item: (dugum as { item: paper.Path }).item };
          return;
        }
        const hit = paper.project.hitTest(p, { fill: true, stroke: true, tolerance: 6 / view.zoom });
        const tat = hit?.item && (hit.item as unknown as { data?: { tutam?: string; gecici?: boolean } }).data;
        if (tat?.tutam === "kolon" || tat?.tutam === "esnet") {
          (tutamDrag as { current: unknown }).current = { tutam: tat.tutam, itemIdx: (tat as { itemIdx: number }).itemIdx, segId: (tat as { segId: number }).segId };
          return;
        }
        if (tat?.tutam && tat.tutam !== "kolon") return;
        if (tat?.gecici) return;
        if (!hit?.item) {
          kutuRef.current = { x0: e.point.x, y0: e.point.y, x1: e.point.x, y1: e.point.y, shift: e.modifiers.shift };
          return;
        }
        if (hit?.item) {
          if (e.modifiers.shift) {
            // Ctrl/Shift tik: secime ekle/cikar
            const var_ = seciliRef.current.includes(hit.item);
            seciliRef.current = var_ ? seciliRef.current.filter((x) => x !== hit.item) : [...seciliRef.current, hit.item];
          } else {
            seciliRef.current = [hit.item];
          }
        } else if (!e.modifiers.shift) seciliRef.current = [];
        secimYenile();
      } else if (a === "süpermateryal") {
        // Süper Materyal: tek araç, tık-tık zincir. Kolonlar otomatik (segment noktaları = duvar uçları),
        // ilk kolona tık = döngüyü kapat, Esc = bitir.
        const path = duvarPath.current;
        if (path && path.segments.length >= 2) {
          const ilk = path.firstSegment!.point;
          if (ilk.getDistance(p) <= 12 / view.zoom) { path.closed = true; duvarBas.current = null; duvarPath.current = null; setZincirVar(false); kaydetGecmis(); kaydetBelge(); return; }
        }
        const bas = duvarBas.current;
        if (!bas) {
          // T-baglanti: var olan bir materyalin govdesine tikla -> o duvari bol (dugum), zinciri oradan baslat
          const hb = paper.project.hitTest(p, { stroke: true, tolerance: 10 / view.zoom });
          let basN = p;
          if (hb && hb.item instanceof paper.Path && (hb.item as unknown as { data?: { duvar?: boolean } }).data?.duvar && hb.location) {
            try {
              const loc = hb.location;
              const ice = loc.path; const off = loc.offset;
              if (ice) {
                const parca = ice.splitAt(off);
                if (parca) { basN = parca.firstSegment ? parca.firstSegment.point.clone() : p; }
              }
            } catch { /* */ }
          }
          duvarBas.current = basN;
          duvarPath.current = new paper.Path({ segments: [basN], strokeColor: "#1b1b19", strokeWidth: 10, strokeScaling: false, strokeCap: "round", strokeJoin: "round", data: { duvar: true } });
          setZincirVar(true);
          kaydetGecmis(); kaydetBelge();
          return;
        }
        if (path) { path.add(p); }
        else {
          duvarPath.current = new paper.Path({ segments: [bas, p], strokeColor: "#1b1b19", strokeWidth: 10, strokeScaling: false, strokeCap: "round", strokeJoin: "round", data: { duvar: true } });
        }
        duvarBas.current = p;
        kaydetGecmis(); kaydetBelge();
      } else if (a === "eraser") {
        const hit = paper.project.hitTest(p, { fill: true, stroke: true, tolerance: 8 / view.zoom });
        if (hit && hit.item instanceof paper.Path && hit.location) {
          // cimbiz: duvar uzerinde surukle -> iki kesim arasi parca sil (tiklama = tum duvar)
          cimbiz.current = { item: hit.item, a: hit.location, b: hit.location, surukle: false };
        } else if (hit) { hit.item.remove(); seciliRef.current = []; secimYenile(); kaydetGecmis(); kaydetBelge(); }
      } else if (a === "text") {
        const y = window.prompt("Metin");
        if (y) {
          new paper.PointText({ point: p, content: y, fillColor: "#1b1b19", fontSize: 28 / view.zoom, fontFamily: "sans-serif" });
          kaydetGecmis(); kaydetBelge();
        }
      } else {
        // cizim araclari
        let it: paper.Path;
        if (a === "rect") {
          it = new paper.Path.Rectangle({ rectangle: new paper.Rectangle(p.x, p.y, 0, 0), strokeColor: "#1b1b19", strokeWidth: 2 / view.zoom, fillColor: "#4a7fc0", data: { duvar: true } });
        } else if (a === "ellipse") {
          it = new paper.Path.Ellipse({ rectangle: new paper.Rectangle(p.x, p.y, 0, 0), strokeColor: "#1b1b19", strokeWidth: 2 / view.zoom, fillColor: "#4a7fc0", data: { duvar: true } });
        } else {
          return;
        }
        cizenRef.current = it;
        basRef.current = p;
      }
    };
    ta.onMouseDrag = (e: paper.ToolEvent) => {
      const a = aracRef.current;
      if (boslukRef.current) {
        const v = paper.view; v.center = v.center.subtract(e.delta.divide(v.zoom));
        return;
      }
      const cz = cimbiz.current;
      if (a === "eraser" && cz) {
        const loc = cz.item.getNearestLocation(e.point);
        if (loc) { cz.b = loc; cz.surukle = true; }
        return;
      }
      if (a === "select") {
        if (kutuRef.current) {
          kutuRef.current.x1 = e.point.x; kutuRef.current.y1 = e.point.y;
          return;
        }
        const td = tutamDrag.current as unknown;
        if (td && typeof td === "object" && (td as { tutam?: string }).tutam === "kolon") {
          const tdx = td as { itemIdx: number; segId: number; item?: paper.Path };
          const it = tdx.item ?? seciliRef.current[tdx.itemIdx];
          if (it instanceof paper.Path) {
            const seg = it.segments[tdx.segId!];
            if (seg) { seg.point = e.point; cerceveCiz(); kaydetBelge(); }
          }
          return;
        }
        if (td && typeof td === "object" && (td as { tutam?: string }).tutam === "esnet") {
          const { itemIdx, segId } = td as { itemIdx: number; segId: number };
          const it = seciliRef.current[itemIdx];
          if (it instanceof paper.Path) {
            const s0 = it.segments[segId], s1 = it.segments[segId! + 1];
            if (s0 && s1) {
              // quadratic ctrl = e.point -> cubic handles: h = p + 2/3 (ctrl - p)
              const c = e.point;
              const h1 = s0.point.add(c.subtract(s0.point).multiply(2 / 3));
              const h2 = s1.point.add(c.subtract(s1.point).multiply(2 / 3));
              s0.handleOut = h1.subtract(s0.point);
              s1.handleIn = h2.subtract(s1.point);
              cerceveCiz(); kaydetBelge();
            }
          }
          return;
        }
        if (tutamDrag.current && tutamBas.current) {
          const { p: p0, b } = tutamBas.current;
          const dx = e.point.x - p0.x, dy = e.point.y - p0.y;
          const t = tutamDrag.current;
          const sx = Math.max(0.05, (b.width + ((t === "tr" || t === "br") ? dx : -dx)) / Math.max(1, b.width));
          const sy = Math.max(0.05, (b.height + ((t === "bl" || t === "br") ? dy : -dy)) / Math.max(1, b.height));
          void sy;
          seciliRef.current.forEach((it) => { try { it.scale(sx, (t === "tl" || t === "tr") ? sy : sy, it.bounds.center); } catch { /* */ } });
          secimYenile();
          return;
        }
        if (seciliRef.current.length) {
          seciliRef.current.forEach((it) => it.translate(e.delta));
          cerceveCiz();
          kaydetBelge();
        }
        return;
      }
      const it = cizenRef.current; const b = basRef.current;
      if (!it || !b) return;
      const x = Math.min(b.x, e.point.x), y = Math.min(b.y, e.point.y);
      const w = Math.abs(e.point.x - b.x), h = Math.abs(e.point.y - b.y);
      if (a === "rect" || a === "ellipse") {
        // yeni geometri: eski item'i yeniden olustur (paper'da resize yok)
        const oz = { strokeColor: it.strokeColor, strokeWidth: it.strokeWidth, fillColor: it.fillColor };
        it.remove();
        const yeni = a === "rect"
          ? new paper.Path.Rectangle({ rectangle: new paper.Rectangle(x, y, w, h), ...oz })
          : new paper.Path.Ellipse({ rectangle: new paper.Rectangle(x, y, w, h), ...oz });
        cizenRef.current = yeni;
      }
    };
    ta.onMouseUp = () => {
      if (kutuRef.current && aracRef.current === "select") {
        const k = kutuRef.current; kutuRef.current = null;
        const x0 = Math.min(k.x0, k.x1), x1 = Math.max(k.x0, k.x1), y0 = Math.min(k.y0, k.y1), y1 = Math.max(k.y0, k.y1);
        if (x1 - x0 > 4 / view.zoom && y1 - y0 > 4 / view.zoom) {
          const b = new paper.Rectangle(x0, y0, x1 - x0, y1 - y0);
          const bulunan = paper.project.activeLayer.children.filter((it) => it instanceof paper.Path && it.bounds.intersects(b)) as paper.Item[];
          if (k.shift) {
            for (const it of bulunan) if (!seciliRef.current.includes(it)) seciliRef.current.push(it);
          } else seciliRef.current = bulunan;
          secimYenile();
          return;
        }
      }
      const cz = cimbiz.current;
      if (aracRef.current === "eraser" && cz) {
        cimbiz.current = null;
        try {
          if (cz.surukle) {
            const [t1, t2] = cz.a.offset < cz.b.offset ? [cz.a, cz.b] : [cz.b, cz.a];
            // splitAt: orijinal bir parca kalir, donen deger diger parca
            const p1 = cz.item.splitAt(t1.offset);            // cz.item = once, p1 = kalan
            if (p1) {
              const loc2 = p1.getNearestLocation(t2.point);
              const p2 = loc2 ? p1.splitAt(loc2.offset) : null; // p1 = orta, p2 = son
              if (p2 && p1.segments.length) p1.remove();        // ortadaki parcayi sil (cimbiz)
            }
            kaydetGecmis(); kaydetBelge();
          }
        } catch { /* */ }
        return;
      }
      if (tutamDrag.current) {
        const td = tutamDrag.current as unknown as { tutam?: string } | string | null;
        void td;
        (tutamDrag as { current: unknown }).current = null; tutamBas.current = null;
        if (td === "kolon" || (td && typeof td === "object" && td.tutam === "kolon")) { kaydetGecmis(); kaydetBelge(); return; }
        kaydetGecmis(); kaydetBelge(); return;
      }
      if (aracRef.current === "select") { kaydetGecmis(); return; }
      if (!cizenRef.current) return;
      cizenRef.current = null; basRef.current = null;
      kaydetGecmis(); kaydetBelge();
    };

    const kd = (e: KeyboardEvent) => {
      const tg = (e.target as HTMLElement | null)?.tagName ?? "";
      if (tg === "INPUT" || tg === "TEXTAREA" || tg === "SELECT") return;
      if (e.key === " ") { boslukRef.current = true; return; }
      if (e.key === "Escape") { duvarBas.current = null; duvarPath.current = null; setZincirVar(false); return; }
      const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
      if (mod && k === "z") {
        e.preventDefault();
        const idx = mod && e.shiftKey ? gecmisIdx.current + 1 : gecmisIdx.current - 1;
        if (idx >= 0 && idx < gecmisRef.current.length) {
          gecmisIdx.current = idx;
          try { paper.project.clear(); paper.project.importJSON(gecmisRef.current[idx]!); } catch { /* */ }
        }
        return;
      }
      if (k === "delete" || k === "backspace") {
        seciliRef.current.forEach((s) => s.remove()); seciliRef.current = []; secimYenile();
        kaydetGecmis(); kaydetBelge(); return;
      }
      const a = GRUPLAR.flatMap((g) => g.araclar).find((x) => x.tus.toLowerCase() === k);
      if (a && !mod) { setArac(a.id); aracRef.current = a.id; }
    };
    const ku = (e: KeyboardEvent) => { if (e.key === " ") boslukRef.current = false; };
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    const teker = (e: WheelEvent) => {
      e.preventDefault();
      const v = paper.view;
      // deltaY buyuklugu ölçekli; pinch/touchpad küçük delta -> küçük adım
      const d = Math.max(-60, Math.min(60, e.deltaY));
      const f = Math.pow(1.0025, -d);
      v.zoom = Math.max(0.05, Math.min(80, v.zoom * f));
      setZoom(Math.round(v.zoom * 100));
    };
    cv.addEventListener("wheel", teker, { passive: false });

    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      cv.removeEventListener("wheel", teker);
      ta.remove();
      hazirRef.current = false;
      try { paper.project?.clear(); } catch { /* */ }
    };
    // belge gelince canvas olusur -> paper.setup yeniden (bos LS ile ilk acilista setup kacmasin)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acikSayfaId]);

  // --- pencere boyutu
  useEffect(() => {
    const t = kapRef.current; if (!t) return;
    const ayarla = () => { try { if (hazirRef.current) paper.view.viewSize = new paper.Size(t.clientWidth, t.clientHeight); } catch { /* */ } };
    ayarla();
    const ro = new ResizeObserver(ayarla);
    ro.observe(t);
    return () => ro.disconnect();
  }, []);

  // --- belge yukleme
  useEffect(() => {
    if (!acikSayfaId || !acikSayfa || !acikDefterId || !hazirRef.current) return;
    const anahtar = `${acikDefterId}|${acikSayfaId}`;
    if (aktifIdRef.current === anahtar) return;
    aktifIdRef.current = anahtar;
    setYukleniyor(true);
    const tm = window.setTimeout(() => {
      try {
        paper.project.clear();
        const veri = acikSayfa.s.veri;
        if (veri && veri.trim().startsWith("{")) paper.project.importJSON(veri);
        // acilista %100: kagit merkezde, kutuya sigar; zoom kontrolleri de buradan gider
        paper.view.zoom = 1;
        paper.view.center = new paper.Point(BOYUT / 2, BOYUT_H / 2);
        paper.view.update();
        setZoom(100);
      } catch { /* */ }
      seciliRef.current = [];
      setYukleniyor(false);
    }, 120);
    return () => window.clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acikSayfaId, acikDefterId]);

  // --- gunluk kaydet (800ms) — arka planda sessiz
  useEffect(() => {
    if (!acikSayfaId) return;
    const id = window.setInterval(() => {
      try {
        const [did, sid] = aktifIdRef.current.split("|");
        if (did && sid && acikYaprakId) Dref.current.yuzYaz(did, acikYaprakId, acikYuz ?? "on", JSON.stringify(paper.project.exportJSON()));
      } catch { /* */ }
    }, 800);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acikSayfaId]);

  // noktali izgara overlay (ekran uzayi; view.zoom/center'a gore)
  useEffect(() => {
    const k = izgaraRef.current; if (!k) return;
    let raf = 0; let iptal = false;
    const ciz = () => {
      if (iptal) return;
      const host = kapRef.current;
      if (host && (k.width !== host.clientWidth || k.height !== host.clientHeight)) {
        k.width = host.clientWidth; k.height = host.clientHeight;
      }
      const g = k.getContext("2d");
      if (g) {
        g.clearRect(0, 0, k.width, k.height);
        try {
          const v = paper.view;
          const step = 32 * v.zoom; // ekran px
          if (step >= 8) {
            const o = v.projectToView(new paper.Point(0, 0));
            const x0 = ((o.x % step) + step) % step, y0 = ((o.y % step) + step) % step;
            g.fillStyle = "rgba(0,0,0,0.18)";
            for (let x = x0; x < k.width; x += step) for (let y = y0; y < k.height; y += step) g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
          }
          // SEÇILI materyalin tutma çizgisi: duvarin ~5px üstunde ince mavi paralel + uç çentikleri
          for (const it of seciliRef.current) {
            if (!(it instanceof paper.Path)) continue;
            if (!(it as unknown as { data?: { duvar?: boolean } }).data?.duvar) continue;
            const n = it.segments.length;
            for (let i = 0; i < n; i++) {
              const a = v.projectToView(it.segments[i]!.point);
              // üst yönde 5px ofset (ekranda)
              const b = i + 1 < n ? v.projectToView(it.segments[i + 1]!.point) : null;
              if (!b) continue;
              const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
              const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len; // normal
              g.beginPath();
              g.moveTo(a.x + nx * 5, a.y + ny * 5);
              g.lineTo(b.x + nx * 5, b.y + ny * 5);
              g.strokeStyle = "rgba(74,127,192,0.85)"; g.lineWidth = 1.2; g.stroke();
              for (const q of [a, b]) {
                g.beginPath(); g.arc(q.x + nx * 5, q.y + ny * 5, 2, 0, Math.PI * 2); g.fillStyle = "rgba(74,127,192,0.9)"; g.fill();
              }
            }
          }
          // Super Materyal zincir onizlemesi: son kolondan imlece kesikli cizgi
          if (aracRef.current === "süpermateryal" && duvarBas.current && imlecRef.current) {
            const a = v.projectToView(duvarBas.current), b = v.projectToView(imlecRef.current);
            g.save(); g.setLineDash([6, 4]);
            g.strokeStyle = "#ff5da2"; g.lineWidth = 1.6;
            g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
            g.restore();
          }
          // secim kutusu (lastik bant): ekran koordinati
          if (kutuRef.current) {
            const k = kutuRef.current;
            const a = v.projectToView(new paper.Point(k.x0, k.y0)), b = v.projectToView(new paper.Point(k.x1, k.y1));
            g.save();
            g.setLineDash([5, 4]);
            g.strokeStyle = "#4a7fc0"; g.lineWidth = 1.2;
            g.fillStyle = "rgba(74,127,192,0.08)";
            g.beginPath(); g.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
            g.fill(); g.stroke(); g.restore();
          }
          // snap geri bildirimi: son snap noktasinda pembe halka
          if (snapSonRef.current) {
            const vp = v.projectToView(snapSonRef.current);
            g.beginPath(); g.arc(vp.x, vp.y, 9, 0, Math.PI * 2);
            g.strokeStyle = "#ff5da2"; g.lineWidth = 1.6; g.stroke();
          }
          // materyal dugumleri (eski "kolon"lar): her duvar yolunun segment noktalari -> halka
          for (const it of paper.project.activeLayer.children) {
            if (!(it instanceof paper.Path)) continue;
            const d = (it as unknown as { data?: { duvar?: boolean } }).data;
            if (!d?.duvar) continue;
            for (const seg of it.segments) {
              const vp = v.projectToView(seg.point);
              g.beginPath(); g.arc(vp.x, vp.y, 4.2, 0, Math.PI * 2);
              g.fillStyle = "#ffffff"; g.fill();
              g.lineWidth = 2; g.strokeStyle = "#1b1b19"; g.stroke();
            }
          }
        } catch (err) { if (!(window as unknown as { __izgarahata?: boolean }).__izgarahata) { (window as unknown as { __izgarahata?: boolean }).__izgarahata = true; console.error("izgara", err); } }
      }
      raf = requestAnimationFrame(ciz);
    };
    raf = requestAnimationFrame(ciz);
    return () => { iptal = true; cancelAnimationFrame(raf); };
    // belge degisince canvas yeniden olusur -> overlay dongusu yeniden baslamali
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acikSayfaId]);

  function aracSec(a: Arac) {
    if (a !== aracRef.current) { duvarBas.current = null; duvarPath.current = null; setZincirVar(false); }
    setArac(a); aracRef.current = a;
  }
  /** Yumusak izgara yapistirma: ekran uzakligi R px icindeyse orantili ceker (dunya adimi 32) */
  function snapNokta(pt: paper.Point): paper.Point {
    if (!snapRef.current) return pt;
    const step = 32, R = 8 / Math.max(0.01, paper.view.zoom);
    const yumusak = (v: number) => {
      const t = Math.round(v / step) * step;
      const d = Math.abs(t - v);
      if (d >= R) return v;
      const k = 1 - d / R;
      return v + (t - v) * (k * k);
    };
    return new paper.Point(yumusak(pt.x), yumusak(pt.y));
  }
  /** Shape Builder: kapali path'ler uzerinde boolean (unite/subtract/intersect/exclude) */
  function boolein(op: "unite" | "subtract" | "intersect" | "exclude") {
    const sel = seciliRef.current.filter((x) => x instanceof paper.Path) as paper.Path[];
    if (sel.length < 2) return;
    try {
      const sonuc = op === "subtract" ? (sel[0] as paper.Path)[op](sel[1]!, { insert: true })
        : op === "intersect" ? (sel[0] as paper.Path).intersect(sel.slice(1), { insert: true })
        : op === "unite" ? (sel[0] as paper.Path).unite(sel.slice(1), { insert: true })
        : (sel[0] as paper.Path).exclude(sel.slice(1), { insert: true });
      if (!sonuc) return;
      // sonuc tek path/compound olabilir; bazi path'ler sonucta kalabilir — kaldir
      sel.slice(1).forEach((s) => { try { s.remove(); } catch { /* */ } });
      // unite sonrasi ilk path sonuca donusmus olabilir
      seciliRef.current = [sonuc as unknown as paper.Item];
      yeniRef.current();
      (paper.view as unknown as { __kaydet?: () => void }).__kaydet?.();
      (paper.view as unknown as { __kaydetBelge?: () => void }).__kaydetBelge?.();
    } catch (e) { console.error("boolein", e); }
  }
  /** Bileşik (compound) path'i parçalarına ayır */
  function ayir() {
    const sel = seciliRef.current.filter((x) => x instanceof paper.CompoundPath) as paper.CompoundPath[];
    if (!sel.length) return;
    const cikti: paper.Item[] = [];
    for (const c of sel) {
      try {
        const parcalar = c.children?.slice() ?? [];
        for (const p of parcalar) { (p as paper.Path).fillColor = c.fillColor; (p as paper.Path).strokeColor = c.strokeColor; p.insertAbove(c); cikti.push(p); }
        c.remove();
      } catch { /* */ }
    }
    if (cikti.length) {
      seciliRef.current = cikti;
      yeniRef.current();
      (paper.view as unknown as { __kaydet?: () => void }).__kaydet?.();
      (paper.view as unknown as { __kaydetBelge?: () => void }).__kaydetBelge?.();
    }
  }
  function yakinlastir(d: number) {
    const v = paper.view; if (!v) return;
    v.zoom = Math.max(0.05, Math.min(80, v.zoom * Math.pow(1.08, d)));
    setZoom(Math.round(v.zoom * 100));
  }
  function zoomAyarla(p: number) {
    const v = paper.view; if (!v) return;
    v.zoom = Math.max(0.05, Math.min(80, p / 100));
    v.center = new paper.Point(BOYUT / 2, BOYUT_H / 2);
    setZoom(Math.round(v.zoom * 100));
    setZoomListe(false);
  }
  function sigdir() {
    const v = paper.view; if (!v) return;
    v.zoom = 1; v.center = new paper.Point(BOYUT / 2, BOYUT_H / 2);
    setZoom(100);
    setZoomListe(false);
  }
  // zoom acilir listesi: disari tikla / Esc kapat
  useEffect(() => {
    if (!zoomListe) return;
    const kapat = (ev: PointerEvent) => {
      if (!zoomListeRef.current?.contains(ev.target as Node)) setZoomListe(false);
    };
    const esc = (ev: KeyboardEvent) => { if (ev.key === "Escape") setZoomListe(false); };
    document.addEventListener("pointerdown", kapat, true);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", kapat, true);
      document.removeEventListener("keydown", esc);
    };
  }, [zoomListe]);
  function svgIndir() {
    const s = paper.project.exportSVG({ asString: true }) as string;
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([s], { type: "image/svg+xml" })); a.download = "sakai.svg"; a.click();
  }
  function svgAc() {
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = ".svg,image/svg+xml";
    inp.onchange = () => {
      const f = inp.files?.[0]; if (!f) return;
      void f.text().then((xml) => {
        try {
          const it = paper.project.importSVG(xml, { insert: true, expandShapes: false });
          if (it) { it.position = new paper.Point(100, 100); }
          (paper.view as unknown as { __kaydet?: () => void }).__kaydet?.();
          (paper.view as unknown as { __kaydetBelge?: () => void }).__kaydetBelge?.();
        } catch (e) { console.error("svgAc", e); }
      });
    };
    inp.click();
  }
  function jsonIndir() {
    const s = (paper.view as unknown as { __temizJson?: () => string }).__temizJson?.() ?? JSON.stringify(paper.project.exportJSON());
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([s], { type: "application/json" })); a.download = "sakai.json"; a.click();
  }
  function pngIndir() {
    const cv = cvRef.current; if (!cv) return;
    cv.toBlob((b) => { if (!b) return; const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "sakai.png"; a.click(); }, "image/png");
  }

  /** sayfayi masada 1 tuval (A4) + boslukla kopruleyerek kucuk PNG uretir (pasif onizleme) */
  function onizlemeAl(): Promise<string> {
    return new Promise((resolve) => {
      const cv = document.createElement("canvas");
      const k = 0.36; // ~286×404
      cv.width = Math.round(BOYUT * k); cv.height = Math.round(BOYUT_H * k);
      const g = cv.getContext("2d");
      if (!g) { resolve(""); return; }
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, cv.width, cv.height);
      const src = cvRef.current;
      if (src) { try { g.drawImage(src, 0, 0, cv.width, cv.height); } catch { /* */ } }
      resolve(cv.toDataURL("image/png"));
    });
  }
  async function kaydetCik() {
    if (!acikDefterId || !acikSayfaId) return;
    try {
      const veri = JSON.stringify(paper.project.exportJSON());
      const onizleme = await onizlemeAl();
      if (acikYaprakId) D.yuzYaz(acikDefterId, acikYaprakId, acikYuz ?? "on", veri, onizleme);
    } catch { /* */ }
    aktifIdRef.current = "";
    setAcikSayfaId(null);
  }
  function sayfaAc(defterId: string, sayfaId: string) {
    setAcikDefterId(defterId);
    setMasaSecili(sayfaId);
    setAcikSayfaId(sayfaId);
  }

  // ============ KITAPLIK ============
  if (!acikDefterId) {
    return (
      <div className="geo-edit geo-svgedit geo-defter">
        <div className="geo-df-bas">
          <BookOpen size={16} />
          <span>Kitaplık</span>
          <span className="geo-df-bas-not">Defterlerin — bir deftere tıkla, aç ve sayfaları arasında gez.</span>
        </div>
        <div className="geo-df-kitaplik">
          {D.defterler.map((d) => (
            <button key={d.id} type="button" className="geo-df-kart" onClick={() => setAcikDefterId(d.id)} title={d.ad}>
              <span className="geo-df-kart-sirt" style={{ background: d.renk }} />
              <span className="geo-df-kart-ad">{d.ad}</span>
              <span className="geo-df-kart-alt">{d.yapraklar.length} yaprak · {d.yapraklar.length * 2} yüz</span>
              <span className="geo-df-kart-sayi">{d.yapraklar.length}</span>
            </button>
          ))}
          <button type="button" className="geo-df-kart geo-df-kart-yeni" onClick={() => D.defterEkle()}>
            <Plus size={22} />
            <span>Yeni defter</span>
          </button>
        </div>
      </div>
    );
  }

  // ============ SAYFA TAM EKRAN (Paper.js) ============
  if (acikDefter && acikSayfaId) {
    const yuzListe = acikDefter.yapraklar.flatMap((y, yi) => [{ s: y.on, yuz: "ön", yi }, { s: y.arka, yuz: "arka", yi }]);
    const sayfaIdx = yuzListe.findIndex((x) => x.s.id === acikSayfaId);
    const yuzAd = yuzListe[sayfaIdx]?.yuz ?? "";
    return (
      <div className="geo-edit geo-svgedit">
        <div className="geo-sekmeler">
          <button type="button" className="geo-sekme-ekle" data-on={solAcik ? 1 : 0} title="Araç paneli" aria-label="Araç paneli" onClick={() => setSolAcik((v) => !v)}><PanelLeft size={13} /></button>
          <button type="button" className="geo-sekme-ekle geo-df-geri" title="Kaydet ve çık" aria-label="Kaydet ve çık" onClick={kaydetCik}><ArrowLeft size={13} /></button>
          <div className="geo-df-yol">
            <span className="geo-df-yol-defter">{acikDefter.ad}</span>
            <span className="geo-df-yol-ay">·</span>
            <span>Sayfa {sayfaIdx + 1} <span className="geo-df-yol-yuz">({yuzAd})</span></span>
          </div>
          <span style={{ flex: 1 }} />
          <button type="button" className="geo-sekme-ekle" title="SVG indir" aria-label="SVG indir" onClick={svgIndir}><Download size={13} /></button>
          <button type="button" className="geo-sekme-ekle" title="JSON indir" aria-label="JSON indir" onClick={jsonIndir}><FilePlus2 size={13} /></button>
          <button type="button" className="geo-sekme-ekle" title="SVG içe aktar" aria-label="SVG aç" onClick={svgAc}><FolderOpen size={13} /></button>
          <button type="button" className="geo-sekme-ekle" title="PNG indir" aria-label="PNG indir" onClick={pngIndir}><ImageIcon size={13} /></button>
          <button type="button" className="geo-sekme-ekle" data-on={sagAcik ? 1 : 0} title="Özellikler paneli" aria-label="Özellikler paneli" onClick={() => setSagAcik((v) => !v)}><PanelRight size={13} /></button>
        </div>

        <div className="geo-svgedit-govde">
          {solAcik && (
            <aside className="geo-svg-tools">
              {GRUPLAR.map((g) => (
                <div key={g.ad} className="geo-svg-grup">
                  <div className="geo-svg-grup-ad">{g.ad}</div>
                  <div className="geo-svg-izgara">
                    {g.araclar.map((a) => (
                      <button key={a.id} type="button" className="geo-tool" data-on={arac === a.id ? 1 : 0} title={`${a.ad} (${a.tus})`} aria-label={a.ad} onClick={() => aracSec(a.id)}>{a.ikon}</button>
                    ))}
                  </div>
                </div>
              ))}
              <div className="geo-svg-izgara geo-svg-alt">
                <button type="button" className="geo-tool" title="Izgara yapıştırma" aria-label="Yapıştır" data-on={snapAcik ? 1 : 0}
                  onClick={() => { const y = !snapAcik; setSnapAcik(y); snapRef.current = y; }}><Magnet size={15} /></button>
                <button type="button" className="geo-tool" title="Geri al (Ctrl+Z)" aria-label="Geri al" onClick={() => {
                  const idx = gecmisIdx.current - 1;
                  if (idx < 0 || idx >= gecmisRef.current.length) return;
                  gecmisIdx.current = idx;
                  try { paper.project.clear(); paper.project.importJSON(gecmisRef.current[idx]!); } catch { /* */ }
                }}><Undo2 size={16} /></button>
                <button type="button" className="geo-tool" title="Yinele (Ctrl+Shift+Z)" aria-label="Yinele" onClick={() => {
                  const idx = gecmisIdx.current + 1;
                  if (idx >= gecmisRef.current.length) return;
                  gecmisIdx.current = idx;
                  try { paper.project.clear(); paper.project.importJSON(gecmisRef.current[idx]!); } catch { /* */ }
                }}><Redo2 size={16} /></button>
              </div>
            </aside>
          )}

          <div className="geo-svgtuval" ref={kapRef}>
            <canvas ref={cvRef} className="geo-paper-tuval" />
            <canvas ref={izgaraRef} className="geo-paper-izgara" aria-hidden />
            {yukleniyor && <div className="geo-svg-yukleniyor">Yükleniyor…</div>}
          </div>

          {sagAcik && (
            <aside className="geo-svgpanel">
              <div className="geo-svgpanel-bas">{secim ? `Seçili: ${secim.adet}` : "Özellikler"}</div>
              {secim ? (
                <>
                  <div className="geo-h">Dolgu</div>
                  <div className="geo-swlari">
                    {PALETTE.map((c) => (
                      <button key={c} type="button" className="geo-sw" title={c} style={{ background: c }}
                        onClick={() => { seciliRef.current.forEach((it) => { try { (it as unknown as { fillColor: string }).fillColor = c; } catch { /* */ } }); yeniRef.current(); }} />
                    ))}
                    <button type="button" className="geo-sw geo-sw-yok" title="Dolgu yok"
                      onClick={() => { seciliRef.current.forEach((it) => { try { (it as unknown as { fillColor: unknown }).fillColor = null; } catch { /* */ } }); yeniRef.current(); }}>∅</button>
                  </div>
                  <div className="geo-h">Çizgi</div>
                  <div className="geo-swlari">
                    {PALETTE.map((c) => (
                      <button key={c} type="button" className="geo-sw" title={c} style={{ background: c }}
                        onClick={() => { seciliRef.current.forEach((it) => { try { (it as unknown as { strokeColor: string }).strokeColor = c; } catch { /* */ } }); yeniRef.current(); }} />
                    ))}
                    <button type="button" className="geo-sw geo-sw-yok" title="Çizgi yok"
                      onClick={() => { seciliRef.current.forEach((it) => { try { (it as unknown as { strokeColor: unknown }).strokeColor = null; } catch { /* */ } }); yeniRef.current(); }}>∅</button>
                  </div>
                  <div className="geo-row">
                    <span className="geo-lbl">Kalınlık</span>
                    <input className="geo-input" style={{ width: 56 }} type="number" min={0} max={64} step={0.5} value={Math.round(secim.sw * 10) / 10}
                      onChange={(e) => { const w = Math.max(0, Number(e.target.value) || 0); seciliRef.current.forEach((it) => { try { (it as unknown as { strokeWidth: number }).strokeWidth = w; } catch { /* */ } }); yeniRef.current(); }} />
                  </div>
                  {secim.adet >= 2 && (
                    <>
                      <div className="geo-h">Shape Builder (Shift+tık ile çoklu seç)</div>
                      <div className="geo-swlari">
                        <button type="button" className="geo-btn" onClick={() => boolein("unite")}>Birleştir</button>
                        <button type="button" className="geo-btn" onClick={() => boolein("subtract")}>Çıkar</button>
                        <button type="button" className="geo-btn" onClick={() => boolein("intersect")}>Kesiştir</button>
                        <button type="button" className="geo-btn" onClick={() => boolein("exclude")}>Dışla</button>
                        <button type="button" className="geo-btn" onClick={ayir}>Ayır</button>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <p className="geo-note">Bir öğe seçince dolgu, çizgi ve kalınlık burada görünür.</p>
              )}
            </aside>
          )}

          {zincirVar && (
            <div className="geo-zincir-bar">
              <span className="geo-zincir-nokta" />
              <span>Süper Materyal zinciri</span>
              <button type="button" className="geo-btn-prim" onClick={() => { duvarBas.current = null; duvarPath.current = null; setZincirVar(false); }}>
                Bitir (Esc)
              </button>
            </div>
          )}
          <div className="geo-zoom-float" ref={zoomListeRef}>
            {zoomListe && (
              <div className="geo-zoom-liste" role="listbox" aria-label="Zoom değerleri">
                <button type="button" className="geo-zoom-sec geo-zoom-sigdir" role="option" onClick={sigdir}>
                  <Maximize2 size={13} /> Ekrana sığdır
                </button>
                {Array.from({ length: 16 }, (_, i) => (i + 1) * 5).map((p) => (
                  <button key={p} type="button" className="geo-zoom-sec" role="option" aria-selected={zoom === p}
                    data-on={zoom === p ? 1 : 0} onClick={() => zoomAyarla(p)}>{p}%</button>
                ))}
              </div>
            )}
            <div className="geo-zoom-grup">
              <button type="button" className="geo-tool" title="Uzaklaş" aria-label="Uzaklaş" onClick={() => yakinlastir(-1)}><ZoomOut size={15} /></button>
              <button type="button" className="geo-zoom-yazi" title="Zoom seç" aria-label="Zoom seç" aria-expanded={zoomListe}
                onClick={() => setZoomListe((y) => !y)}>{zoom}%</button>
              <button type="button" className="geo-tool" title="Yakınlaş" aria-label="Yakınlaş" onClick={() => yakinlastir(1)}><ZoomIn size={15} /></button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============ MASA (defter acik — kitap: 1 yaprak = [on | arka] yuz, yaylar kitap sirasi) ============
  // yuz sirasi: [on kapak ici, Y1.ön, Y1.arka, Y2.ön, Y2.arka, ..., YN.arka, arka kapak ici]
  // yay = 2 slot çifti: (0,1) (2,3)... -> [on kapak|Y1.ön] [Y1.arka|Y2.ön] ...[YN.arka|arka kapak]
  const sayfalar = acikDefter ? acikDefter.yapraklar.flatMap((y) => [{ id: y.on.id, s: y.on }, { id: y.arka.id, s: y.arka }]) : [];
  type Slot = { tip: "kapak-on" } | { tip: "kapak-arka" } | { tip: "yuz"; id: string; no: number; s: (typeof sayfalar)[number]["s"] };
  const slotlar: Slot[] = [
    { tip: "kapak-on" },
    ...sayfalar.map((x, i) => ({ tip: "yuz" as const, id: x.id, no: i + 1, s: x.s })),
    { tip: "kapak-arka" },
  ];
  const yaySayisi = Math.max(1, Math.ceil(slotlar.length / 2));
  const yIdx = Math.min(yayKonum, yaySayisi - 1);
  const solSlot = slotlar[yIdx * 2] ?? null;
  const sagSlot = slotlar[yIdx * 2 + 1] ?? null;
  const seciliSayfa = masaSecili ? sayfalar.find((x) => x.id === masaSecili) ?? null : null;
  const seciliIdx = seciliSayfa ? sayfalar.indexOf(seciliSayfa) : -1;
  // yayda gorunen yuzler: alt seritte renkli vurgu
  const gorunenIdler = new Set<string>([
    solSlot?.tip === "yuz" ? solSlot.id : "",
    sagSlot?.tip === "yuz" ? sagSlot.id : "",
  ].filter(Boolean));
  // ilk tık: sadece vurgula; vurgulu yuze ikinci tık: içeri gir
  const kartaTikla = (s: { id: string }) => {
    if (masaSecili === s.id) sayfaAc(acikDefter!.id, s.id);
    else setMasaSecili(s.id);
  };
  const sayfaKart = (s: { id: string; onizleme: string }, no: number) => (
    <button type="button" key={s.id} className={`geo-df-yaprak ${s.id === masaSecili ? "secili" : ""}`} title={s.id === masaSecili ? "Açmak için tıkla" : "Seçmek için tıkla"} onClick={() => kartaTikla(s)}>
      {s.onizleme ? (
        <img src={s.onizleme} alt={`Sayfa ${no}`} draggable={false} />
      ) : (
        <span className="geo-df-bos-yaprak">
          <ImageIcon size={26} />
          <span>Yüz {no}</span>
          <span className="geo-df-bos-not">Boş — düzenlemek için tıkla</span>
        </span>
      )}
      <span className="geo-df-yaprak-no">Yüz {no} · {no % 2 === 1 ? "ön" : "arka"}</span>
    </button>
  );
  const kapakIci = (taraf: "on" | "arka") => (
    <div key={`kapak-${taraf}`} className={`geo-df-yaprak geo-df-kapakici geo-df-kapakici-${taraf}`}>
      <span className="geo-df-kapakici-ic">
        <span className="geo-df-kapakici-baslik">{taraf === "on" ? "Ön kapak içi" : "Arka kapak içi"}</span>
        {acikDefter && <span className="geo-df-kapakici-defter">{acikDefter.ad}</span>}
      </span>
    </div>
  );
  const slotKart = (sl: Slot | null) => {
    if (!sl) return null;
    if (sl.tip === "kapak-on") return kapakIci("on");
    if (sl.tip === "kapak-arka") return kapakIci("arka");
    return sayfaKart(sl.s, sl.no);
  };
  const tekSayfa = !sagSlot;
  return (
    <div className="geo-edit geo-svgedit geo-defter">
      <div className="geo-df-bas">
        <button type="button" className="geo-df-geri-btn" onClick={() => { setAcikDefterId(null); setAcikSayfaId(null); setMasaSecili(null); setYayKonum(0); setKapakAcik(false); }}><ChevronLeft size={14} /> Kitaplık</button>
        <span className="geo-df-bas-ad">{acikDefter?.ad}</span>
        <span className="geo-df-bas-not">{acikDefter ? acikDefter.yapraklar.length : 0} yaprak · {sayfalar.length} yüz · A4</span>
        <span style={{ flex: 1 }} />
        <button type="button" className="geo-df-sil" title="Defteri sil" onClick={() => {
          if (!acikDefter || !confirm(`"${acikDefter.ad}" defteri silinsin mi?`)) return;
          D.defterSil(acikDefter.id); setAcikDefterId(null);
        }}><Trash2 size={13} /></button>
      </div>
      {/* masa: sabit iki-slot cerceve; kapak kapaliyken kapak, acilinca yapraklar */}
      <div className="geo-df-masa">
        {!kapakAcik ? (
          <div className="geo-df-kapak-kaplama">
            <button type="button" className={`geo-df-kapak geo-df-kapak-${kapakYuz}`} style={{ background: acikDefter?.renk ?? "#4a7fc0" }}
              onClick={() => { setKapakAcik(true); setYayKonum(kapakYuz === "arka" ? Math.max(0, yaySayisi - 1) : 0); setMasaSecili(null); }} title="Kapağı aç">
              <span className="geo-df-kapak-sirt" />
              <span className="geo-df-kapak-sticker" aria-hidden>{kapakYuz === "on" ? "sticker alanı" : "arka kapak · sticker alanı"}</span>
              {kapakYuz === "on" ? (
                <>
                  <span className="geo-df-kapak-ad">{acikDefter?.ad}</span>
                  <span className="geo-df-kapak-alt">{acikDefter ? acikDefter.yapraklar.length : 0} yaprak · {sayfalar.length} yüz · A4</span>
                </>
              ) : (
                <span className="geo-df-kapak-alt">Arka kapak · {acikDefter?.ad}</span>
              )}
              <span className="geo-df-kapak-ipucu">Kapağı aç</span>
            </button>
            <button type="button" className="geo-df-kapak-cevir" title={kapakYuz === "on" ? "Arka kapağa çevir" : "Ön kapağa çevir"}
              aria-label="Kapağı çevir" onClick={() => setKapakYuz((y) => (y === "on" ? "arka" : "on"))}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
            </button>
          </div>
        ) : sayfalar.length === 0 ? (
          <div className="geo-df-bos">Defter boş — yeni yaprak ekle.</div>
        ) : (
          <>
            <button type="button" className="geo-df-ok" aria-label="Önceki yay" disabled={yIdx <= 0}
              onClick={() => { setYayKonum(Math.max(0, yIdx - 1)); setMasaSecili(null); }}><ChevronLeft size={22} /></button>
            <div className="geo-df-kasa" style={{ background: acikDefter?.renk ?? "#4a7fc0" }}>
              <div className="geo-df-kasa-sirt" />
              <div className={`geo-df-acilis ${tekSayfa ? "geo-df-acilis-tek" : ""}`}>
                {slotKart(solSlot)}
                {slotKart(sagSlot)}
              </div>
            </div>
            <button type="button" className="geo-df-ok" aria-label="Sonraki yay" disabled={yIdx >= yaySayisi - 1}
              onClick={() => { setYayKonum(Math.min(yaySayisi - 1, yIdx + 1)); setMasaSecili(null); }}><ChevronRight size={22} /></button>
          </>
        )}
      </div>
      {!kapakAcik && (
        <div className="geo-df-kapakbar">
          <span>Defter kapalı — kapağa tıkla ya da</span>
          <button type="button" className="geo-df-geri-btn" onClick={() => { setKapakAcik(true); setYayKonum(0); setMasaSecili(null); }}>Kapağı aç</button>
          <button type="button" className="geo-df-geri-btn" onClick={() => setKapakYuz((y) => (y === "on" ? "arka" : "on"))}>{kapakYuz === "on" ? "Arka kapağa çevir" : "Ön kapağa çevir"}</button>
        </div>
      )}
      {kapakAcik && (
        <div className="geo-df-alt">
        <button type="button" className="geo-df-geri-btn geo-df-kapat" title="Kapağı kapat" onClick={() => { setKapakAcik(false); setMasaSecili(null); setYayKonum(0); }}>Kapağı kapat</button>
        <span className="geo-df-alt-ay" />
        {sayfalar.map((x, i) => (
          <button key={x.id} type="button" className={`geo-df-kucuk ${gorunenIdler.has(x.id) ? "aktif" : ""} ${i === seciliIdx ? "secili" : ""}`} title={`Yüz ${i + 1} · ${i % 2 === 0 ? "ön" : "arka"} yüz`} onClick={() => { setYayKonum(Math.floor((i + 1) / 2)); setMasaSecili(x.id); }}>
            {x.s.onizleme ? <img src={x.s.onizleme} alt="" draggable={false} /> : <span className="geo-df-kucuk-bos" />}
            <span>{i + 1}</span>
          </button>
        ))}
        <button type="button" className="geo-df-kucuk geo-df-kucuk-ekle" title="Yaprak ekle (ön + arka yüz)" onClick={() => { if (acikDefter) { const yeni = D.yaprakEkle(acikDefter.id); const i = sayfalar.length; setYayKonum(Math.floor((i + 1) / 2)); setMasaSecili(yeni); } }}><Plus size={15} /></button>
        {seciliSayfa && acikDefter && acikDefter.yapraklar.length > 1 && (
          <button type="button" className="geo-df-kucuk geo-df-kucuk-sil" title="Bu yaprağı sil (ön + arka yüz)" onClick={() => {
            if (!acikDefter || !seciliSayfa || !confirm(`Bu yaprak (yüz ${seciliIdx + 1} ve eşi) silinsin mi?`)) return;
            const yaprak = acikDefter.yapraklar.find((y) => y.on.id === seciliSayfa.id || y.arka.id === seciliSayfa.id);
            if (!yaprak) return;
            D.yaprakSil(acikDefter.id, yaprak.id);
            setMasaSecili(null);
          }}><Trash2 size={13} /></button>
        )}
        </div>
      )}
    </div>
  );
}

export default Editor;
