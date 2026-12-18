// geometri4/Editor.tsx - vektor editor: Paper.js (MIT) — JSON native belge, SVG/PNG disa
import { useEffect, useRef, useState } from "react";
import paper from "paper";
import {
  MousePointer2, PenLine, Square, Circle, Type, Eraser,
  Undo2, Redo2, ZoomIn, ZoomOut, Download, PanelLeft, PanelRight, Maximize2, Magnet,
  Plus, X, FilePlus2, Image as ImageIcon, FolderOpen, ArrowLeft, ChevronLeft, ChevronRight, Trash2, BookOpen, Minus,
} from "lucide-react";
import { useDefterler, SAYFA_W, SAYFA_H } from "./state/useDefterler";

type Arac = "select" | "süpermateryal" | "rect" | "ellipse" | "text" | "line" | "eraser";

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
      { id: "line", ad: "Çizgi", tus: "L", ikon: <Minus size={16} /> },
    ],
  },
  { ad: "Sil", araclar: [{ id: "eraser", ad: "Silgi", tus: "X", ikon: <Eraser size={16} /> }] },
];

const BOYUT = SAYFA_W;
const BOYUT_H = SAYFA_H;
const PALETTE = ["#1b1b19", "#4a7fc0", "#e05a5a", "#4caf50", "#f0a030", "#9b59b6", "#22b8cf", "#7c7972"];
/** çizim için varsayılan stil: dolgu yok, ince çizgi (tasarım sistemiyle uyumlu) */
const VARSAYILAN_RENK = "#1b1b19";
const VARSAYILAN_KALINLIK = 2;

export function Editor(_props: { t?: (k: string) => string }) {
  const D = useDefterler();
  // --- görünüm durumu: kitaplik -> masa (defter acik) -> sayfa (tam ekran Paper.js)
  const [acikDefterId, setAcikDefterId] = useState<string | null>(null);
  // duzenlenen yuz (masada dogrudan Paper.js tuvali) — yoksa tum yuzler pasif onizleme
  const [duzenlenen, setDuzenlenen] = useState<string | null>(null);
  // masa yay konumu (0,1,2...; oklarla degisir)
  const [yayKonum, setYayKonum] = useState(0);
  // defter kapagi acik mi (masaya ilk giriste kapak kapali gelir)
  const [kapakAcik, setKapakAcik] = useState(false);
  // kapak kapaliyken hangi dis yuz gorunur: on kapak | arka kapak
  const [kapakYuz, setKapakYuz] = useState<"on" | "arka">("on");
  const acikDefter = D.defterler.find((d) => d.id === acikDefterId) ?? null;
  const duzYuz = acikDefter?.yapraklar.flatMap((y) => [{ yid: y.id, yuz: "on" as const, s: y.on }, { yid: y.id, yuz: "arka" as const, s: y.arka }]).find((x) => x.s.id === duzenlenen) ?? null;
  // aktif yuzun yaprak id'si + on/arka
  const acikYaprakId = duzYuz?.yid ?? null;
  const acikYuz = duzYuz?.yuz ?? null;
  const acikSayfaId = duzenlenen;
  const kapRef = useRef<HTMLDivElement | null>(null);
  const cvRef = useRef<HTMLCanvasElement | null>(null);
  const aracRef = useRef<Arac>("select");
  const [arac, setArac] = useState<Arac>("select");
  const [zoom, setZoom] = useState(100);
  // çizim stili: renk + kalınlık (yeni şekillere uygulanır; seçiliyse seçililere)
  const [cizRenk, setCizRenk] = useState(VARSAYILAN_RENK);
  const [cizKal, setCizKal] = useState(VARSAYILAN_KALINLIK);
  const cizRenkRef = useRef(VARSAYILAN_RENK);
  const cizKalRef = useRef(VARSAYILAN_KALINLIK);
  // inline metin girişi: yüzeye tıklayınca açılan textarea
  const [metinGiris, setMetinGiris] = useState<{ x: number; y: number; deger: string; duzenlenen?: paper.PointText } | null>(null);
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
  cizRenkRef.current = cizRenk;
  cizKalRef.current = cizKal;
  const seciliRef = useRef<paper.Item[]>([]);
  const cizenRef = useRef<paper.Path | null>(null);
  const basRef = useRef<paper.Point | null>(null);
  const boslukRef = useRef(false);
  const sonRef = useRef<paper.Point | null>(null);
  const gecmisRef = useRef<string[]>([]);
  const gecmisIdx = useRef(-1);
  const yeniRef = useRef<() => void>(() => {});
  const silRef = useRef<() => void>(() => {});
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
    silRef.current = () => {
      seciliRef.current.forEach((s) => { try { s.remove(); } catch { /* */ } });
      seciliRef.current = []; secimYenile(); kaydetGecmis(); kaydetBelge();
    };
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
        // çift tık: metin varsa inline düzenle (textarea aç)
        if (((e as unknown as { event?: MouseEvent }).event)?.detail === 2) {
          const ht = paper.project.hitTest(p, { fill: true, stroke: true, tolerance: 8 / view.zoom });
          const itm = ht?.item;
          if (itm instanceof paper.PointText) {
            const vp = paper.view.projectToView(p);
            const kutu = cvRef.current?.getBoundingClientRect();
            if (kutu) {
              setMetinGiris({ x: vp.x + kutu.left, y: vp.y + kutu.top, deger: itm.content, duzenlenen: itm });
            }
            return;
          }
        }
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
        // inline metin girişi: prompt yerine yüzeyde textarea aç (view -> ekran koordinatı)
        const vp = paper.view.projectToView(p);
        const kutu = cvRef.current?.getBoundingClientRect();
        if (kutu) {
          setMetinGiris({ x: vp.x + kutu.left, y: vp.y + kutu.top, deger: "" });
        }
      } else {
        // cizim araclari: varsayilan dolgu yok, ince cizgi (tasarim sistemiyle uyumlu)
        let it: paper.Path;
        const rk = cizRenkRef.current, kl = cizKalRef.current / view.zoom;
        if (a === "rect") {
          it = new paper.Path.Rectangle({ rectangle: new paper.Rectangle(p.x, p.y, 0, 0), strokeColor: rk, strokeWidth: kl, fillColor: null, data: { duvar: true } });
        } else if (a === "ellipse") {
          it = new paper.Path.Ellipse({ rectangle: new paper.Rectangle(p.x, p.y, 0, 0), strokeColor: rk, strokeWidth: kl, fillColor: null, data: { duvar: true } });
        } else if (a === "line") {
          it = new paper.Path.Line({ from: p, to: p, strokeColor: rk, strokeWidth: kl, fillColor: null, data: { duvar: true } });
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
      } else if (a === "line") {
        try { it.segments[1]!.point = e.point; } catch { /* */ }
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
      if (k === "delete" || k === "backspace") { silRef.current(); return; }
      const a = GRUPLAR.flatMap((g) => g.araclar).find((x) => x.tus.toLowerCase() === k);
      if (a && !mod) { setArac(a.id); aracRef.current = a.id; }
    };
    const ku = (e: KeyboardEvent) => { if (e.key === " ") boslukRef.current = false; };
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    const teker = (e: WheelEvent) => { e.preventDefault(); }; // yuz sabit A4: zoom yok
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
    const ayarla = () => { try { if (hazirRef.current) { paper.view.viewSize = new paper.Size(t.clientWidth, t.clientHeight); const vs = paper.view.viewSize; const z = vs.width && vs.height ? Math.min(vs.width / BOYUT, vs.height / BOYUT_H) : 1; paper.view.zoom = Math.max(0.05, z); paper.view.center = new paper.Point(BOYUT / 2, BOYUT_H / 2); setZoom(Math.round(paper.view.zoom * 100)); } } catch { /* */ } };
    ayarla();
    const ro = new ResizeObserver(ayarla);
    ro.observe(t);
    return () => ro.disconnect();
  }, []);

  // --- belge yukleme
  useEffect(() => {
    if (!acikSayfaId || !duzYuz || !acikDefterId || !hazirRef.current) return;
    const anahtar = `${acikDefterId}|${acikSayfaId}`;
    if (aktifIdRef.current === anahtar) return;
    aktifIdRef.current = anahtar;
    setYukleniyor(true);
    const tm = window.setTimeout(() => {
      try {
        paper.project.clear();
        const veri = duzYuz.s.veri;
        if (veri && veri.trim().startsWith("{")) paper.project.importJSON(veri);
        // yuz sabit A4: kutuya sigdir (zoom yok, pan yok)
        const vs = paper.view.viewSize;
        const z = vs.width && vs.height ? Math.min(vs.width / BOYUT, vs.height / BOYUT_H) : 1;
        paper.view.zoom = Math.max(0.05, z);
        paper.view.center = new paper.Point(BOYUT / 2, BOYUT_H / 2);
        paper.view.update();
        setZoom(Math.round(paper.view.zoom * 100));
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
  /** yuz icerigi + onizleme anlik kaydet (yuz degistirirken / bitirirken) */
  function kaydetYuzSonrasi() {
    if (!acikDefterId || !acikYaprakId) return;
    try {
      const veri = JSON.stringify(paper.project.exportJSON());
      void onizlemeAl().then((onizleme) => Dref.current.yuzYaz(acikDefterId, acikYaprakId, acikYuz ?? "on", veri, onizleme));
    } catch { /* */ }
  }
  /** yuz icerigini temizle (yaprak + diger yuz kalir) */
  function yuzTemizleB(sayfaId: string) {
    if (!acikDefter) return;
    const y = acikDefter.yapraklar.find((x) => x.on.id === sayfaId || x.arka.id === sayfaId);
    if (!y) return;
    const yuz = y.on.id === sayfaId ? "on" : "arka";
    D.yuzTemizle(acikDefter.id, y.id, yuz);
    if (duzenlenen === sayfaId) { try { paper.project.clear(); setDuzenlenen(null); } catch { /* */ } }
  }
  function sayfaAc(defterId: string, sayfaId: string) {
    setAcikDefterId(defterId);
    setDuzenlenen(sayfaId);
  }
  /** inline metin girişini uygula: yeni PointText oluştur ya da mevcutu güncelle */
  function metinUygula() {
    const mg = metinGiris;
    if (!mg) return;
    const yazi = mg.deger.replace(/\s+$/, "");
    setMetinGiris(null);
    if (!yazi) return;
    try {
      const kutu = cvRef.current?.getBoundingClientRect();
      const vp = kutu ? new paper.Point(mg.x - kutu.left, mg.y - kutu.top) : new paper.Point(0, 0);
      const pt = paper.view.viewToProject(vp);
      if (mg.duzenlenen) {
        mg.duzenlenen.content = yazi;
      } else {
        const t = new paper.PointText({ point: pt, content: yazi, fillColor: cizRenkRef.current, fontSize: Math.max(14, 20 / paper.view.zoom) * (paper.view.zoom < 0.7 ? 1.4 : 1), fontFamily: "Inter, system-ui, sans-serif", data: { duvar: false } });
        t.selected = false;
      }
      (paper.view as unknown as { __temizJson?: () => string });
      (paper.view as unknown as { __kaydet?: () => void }).__kaydet?.();
      (paper.view as unknown as { __kaydetBelge?: () => void }).__kaydetBelge?.();
    } catch { /* */ }
  }
  /** seçili öğelere stil uygula (renk / kalınlık) */
  function stilUygula(renk?: string, kal?: number) {
    seciliRef.current.forEach((it) => {
      try {
        if (renk !== undefined) {
          const p = it as unknown as { strokeColor: unknown; fillColor: unknown };
          p.strokeColor = renk;
          if (p.fillColor) p.fillColor = renk;
        }
        if (kal !== undefined) { (it as unknown as { strokeWidth: number }).strokeWidth = kal / paper.view.zoom; }
      } catch { /* */ }
    });
    yeniRef.current();
    (paper.view as unknown as { __kaydet?: () => void }).__kaydet?.();
  }
  // ============ KITAPLIK (raf: dikey kitaplar, sırt ekrana bakar) ============
  if (!acikDefterId) {
    return (
      <div className="geo-edit geo-svgedit geo-defter geo-raf">
        <div className="geo-raf-ust">
          <BookOpen size={16} />
          <span>Kitaplık</span>
          <span className="geo-raf-not">Bir deftere tıkla, kapağını aç.</span>
          <span style={{ flex: 1 }} />
          <button type="button" className="geo-raf-yeni" onClick={() => D.defterEkle()}><Plus size={15} /> Yeni defter</button>
        </div>
        <div className="geo-raf-alan">
          <div className="geo-raf-icerik">
            {D.defterler.map((d, i) => (
              <button key={d.id} type="button" className="geo-raf-kitap" style={{ background: d.renk, height: 220 + Math.min(140, d.yapraklar.length * 16) }}
                onClick={() => { setAcikDefterId(d.id); setKapakAcik(false); setKapakYuz("on"); setYayKonum(0); setDuzenlenen(null); }}
                title={`${d.ad} — ${d.yapraklar.length} yaprak`}>
                <span className="geo-raf-sirt-ic">
                  <span className="geo-raf-sirt-ad">{d.ad}</span>
                  <span className="geo-raf-sirt-sayi">{d.yapraklar.length * 2}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="geo-raf-tahta" />
        </div>
      </div>
    );
  }

  // ============ DÜZENLEYİCİ: yaprak yüzü = sadece çizim alanı (araçlar üst bar'da) ============
  const duzenleyici = (acikDefter && duzYuz) ? (
    <div className="geo-df-duzenle">
      <div className="geo-df-tuval" ref={kapRef}>
        <canvas ref={cvRef} className="geo-paper-tuval" />
        <canvas ref={izgaraRef} className="geo-paper-izgara" aria-hidden />
        {yukleniyor && <div className="geo-svg-yukleniyor">Yükleniyor…</div>}
        {zincirVar && (
          <div className="geo-zincir-bar">
            <span className="geo-zincir-nokta" />
            <span>Süper Materyal zinciri</span>
            <button type="button" className="geo-btn-prim" onClick={() => { duvarBas.current = null; duvarPath.current = null; setZincirVar(false); }}>
              Bitir (Esc)
            </button>
          </div>
        )}
        {metinGiris && (
          <textarea
            className="geo-df-metin"
            style={{ left: metinGiris.x, top: metinGiris.y }}
            autoFocus
            rows={2}
            value={metinGiris.deger}
            placeholder="Metin yaz…"
            onChange={(e) => setMetinGiris((m) => (m ? { ...m, deger: e.target.value } : m))}
            onKeyDown={(e) => {
              if (e.key === "Escape") { e.stopPropagation(); setMetinGiris(null); }
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); metinUygula(); }
            }}
            onBlur={() => { metinUygula(); }}
          />
        )}
      </div>
    </div>
  ) : null;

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
  const seciliSayfa = duzenlenen ? sayfalar.find((x) => x.id === duzenlenen) ?? null : null;
  const seciliIdx = seciliSayfa ? sayfalar.indexOf(seciliSayfa) : -1;
  // yayda gorunen yuzler: alt seritte renkli vurgu
  const gorunenIdler = new Set<string>([
    solSlot?.tip === "yuz" ? solSlot.id : "",
    sagSlot?.tip === "yuz" ? sagSlot.id : "",
  ].filter(Boolean));
  // bir yuze tıkla -> o yüzü düzenlemeye al (masada doğrudan çizim); zaten düzenleniyorsa çık
  const kartaTikla = (s: { id: string }) => {
    if (duzenlenen === s.id) return;
    if (duzenlenen) kaydetYuzSonrasi();
    setDuzenlenen(s.id);
  };
  const sayfaKart = (s: { id: string; onizleme: string }, no: number) => (
    <button type="button" key={s.id} className={`geo-df-yaprak ${duzenlenen === s.id ? "secili" : ""}`} title={duzenlenen === s.id ? "Düzenleniyor" : "Düzenlemek için tıkla"} onClick={() => kartaTikla(s)}>
      {s.onizleme ? (
        <img src={s.onizleme} alt={`Yüz ${no}`} draggable={false} />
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
  const slotKart = (sl: Slot | null, taraf: "sol" | "sag") => {
    if (!sl) return null;
    if (sl.tip === "kapak-on") return kapakIci("on");
    if (sl.tip === "kapak-arka") return kapakIci("arka");
    // duzenlenen yuz -> dogrudan Paper.js tuvali (duzenleyici bar) bu slotta
    if (duzenlenen === sl.id) return (
      <div key={sl.id} className={`geo-df-duzslot geo-df-duzslot-${taraf}`}>{duzenleyici}</div>
    );
    return sayfaKart(sl.s, sl.no);
  };
  // ileri: son yaydan sonra arka kapak disi (kitap kapanir)
  const ileriTikla = () => {
    if (yIdx < yaySayisi - 1) { setYayKonum(yIdx + 1); setDuzenlenen(null); return; }
    setKapakAcik(false); setKapakYuz("arka"); setDuzenlenen(null);
  };
  const geriTikla = () => {
    if (yIdx > 0) { setYayKonum(yIdx - 1); setDuzenlenen(null); return; }
    setKapakAcik(false); setKapakYuz("on"); setDuzenlenen(null);
  };
  const tekSayfa = !sagSlot;
  // yaydaki düzenlenen yüz sağda mı solda mı? (kitap buna göre merkeze kayar)
  const duzTaraf = duzenlenen && solSlot?.tip === "yuz" && solSlot.id === duzenlenen ? "sol" as const
    : duzenlenen && sagSlot?.tip === "yuz" && sagSlot.id === duzenlenen ? "sag" as const : null;
  // duzenlenen yüzün yaydaki yeri (yüz numarasi)
  const duzYuzNo = (acikDefter?.yapraklar.flatMap((y) => [y.on, y.arka]) ?? []).findIndex((s) => s.id === duzenlenen) + 1;
  return (
    <div className={`geo-edit geo-svgedit geo-defter ${duzenlenen ? "duz" : ""}`}>
      {/* masa: yalniz kitap/kapak/yuz — barlar yok, kontroller yuzer */}
      <div className={`geo-df-masa ${duzenlenen ? "duzenleme" : ""}`}>
        {!kapakAcik ? (
          <div className="geo-df-kapak-kaplama">
            <button type="button" className={`geo-df-kapak geo-df-kapak-${kapakYuz}`} style={{ background: acikDefter?.renk ?? "#4a7fc0" }}
              onClick={() => { setKapakAcik(true); setYayKonum(kapakYuz === "arka" ? Math.max(0, yaySayisi - 1) : 0); setDuzenlenen(null); }} title="Kapağı aç">
              <span className="geo-df-kapak-sirt" />
              <span className="geo-df-kapak-sticker" aria-hidden>{kapakYuz === "on" ? "sticker alanı" : "arka kapak · sticker alanı"}</span>
              {kapakYuz === "on" ? (
                <>
                  <span className="geo-df-kapak-ad">{acikDefter?.ad}</span>
                  <span className="geo-df-kapak-alt">{acikDefter?.altYazi || `${acikDefter ? acikDefter.yapraklar.length : 0} yaprak · ${sayfalar.length} yüz · A4`}</span>
                </>
              ) : (
                <span className="geo-df-kapak-alt">Arka kapak · {acikDefter?.ad}</span>
              )}
            </button>
            {kapakYuz === "on" && (
              <button type="button" className="geo-df-kapak-cevir" title="Arka kapağı gör"
                aria-label="Arka kapağı gör" onClick={() => setKapakYuz("arka")}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
              </button>
            )}
          </div>
        ) : duzenlenen ? (
          /* düzenleme: kitabın yanindaki yuz çizim alanı olur; kitap yuzu merkeze getirecek kadar kayar */
          <div className={`geo-df-duzkitap ${duzTaraf === "sag" ? "kay-sol" : duzTaraf === "sol" ? "kay-sag" : ""}`}>
            <div className="geo-df-kasa" style={{ background: acikDefter?.renk ?? "#4a7fc0" }}>
              <div className="geo-df-acilis">
                {duzTaraf === "sag" && (
                  <div className="geo-df-yaprak geo-df-kapakici">
                    <span className="geo-df-kapakici-ic"><span className="geo-df-kapakici-baslik">Ön kapak içi</span></span>
                  </div>
                )}
                <div className="geo-df-duzyuz">{duzenleyici}</div>
                {duzTaraf !== "sag" && (
                  <div className="geo-df-yaprak geo-df-kapakici">
                    <span className="geo-df-kapakici-ic"><span className="geo-df-kapakici-baslik">Arka kapak içi</span></span>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : sayfalar.length === 0 ? (
          <div className="geo-df-bos">Defter boş — yeni yaprak ekle.</div>
        ) : (
          <>
            <button type="button" className="geo-df-ok" aria-label="Önceki yay" onClick={geriTikla}><ChevronLeft size={22} /></button>
            <div className="geo-df-kasa" style={{ background: acikDefter?.renk ?? "#4a7fc0" }}>
              <div className="geo-df-kasa-sirt" />
              <div className={`geo-df-acilis ${tekSayfa ? "geo-df-acilis-tek" : ""}`}>
                {slotKart(solSlot, "sol")}
                {slotKart(sagSlot, "sag")}
              </div>
            </div>
            <button type="button" className="geo-df-ok" aria-label="Sonraki yay" onClick={ileriTikla}><ChevronRight size={22} /></button>
          </>
        )}

        {/* yüzen kontroller: kitabin üstünde/masanin ustunde */}
        <button type="button" className="geo-df-yuz-geri" title="Kitaplık" aria-label="Kitaplık"
          onClick={() => { if (duzenlenen) kaydetYuzSonrasi(); setAcikDefterId(null); setDuzenlenen(null); setYayKonum(0); setKapakAcik(false); setKapakYuz("on"); }}>
          <ChevronLeft size={16} />
        </button>
        <div className="geo-df-ad">
          <span className="geo-df-ad-ad">{acikDefter?.ad}</span>
          {duzenlenen ? <span className="geo-df-ad-yuz">Yüz {duzYuzNo}</span> : null}
        </div>
        {kapakAcik && !duzenlenen && (
          <button type="button" className="geo-df-kapat-yuz" title="Kapağı kapat" aria-label="Kapağı kapat"
            onClick={() => { kaydetYuzSonrasi(); setKapakAcik(false); setKapakYuz("on"); setDuzenlenen(null); setYayKonum(0); }}>
            <span className="geo-df-kapat-yaz">Kapağı kapat</span>
          </button>
        )}
        {duzenlenen && (
          <div className="geo-df-duzbar">
            {GRUPLAR.map((g) => (
              <div key={g.ad} className="geo-df-aracgrup" title={g.ad}>
                {g.araclar.map((a) => (
                  <button key={a.id} type="button" className="geo-tool" data-on={arac === a.id ? 1 : 0}
                    title={`${a.ad} (${a.tus})`} aria-label={a.ad} onClick={() => aracSec(a.id)}>{a.ikon}</button>
                ))}
              </div>
            ))}
            <span className="geo-df-aracayir" />
            <div className="geo-df-aracgrup">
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
            {secim && secim.adet > 0 && (
              <div className="geo-df-aracgrup">
                <button type="button" className="geo-tool" title="Seçilileri sil (Del)" aria-label="Seçilileri sil" onClick={() => silRef.current()}><Trash2 size={15} /></button>
                <button type="button" className="geo-tool" title="Birleştir (2+ seç)" aria-label="Birleştir" onClick={() => { if (secim.adet >= 2) boolein("unite"); }}><span className="geo-df-yaz">∪</span></button>
                <button type="button" className="geo-tool" title="Çıkar (2+ seç)" aria-label="Çıkar" onClick={() => { if (secim.adet >= 2) boolein("subtract"); }}><span className="geo-df-yaz">−</span></button>
                <button type="button" className="geo-tool" title="Kesiştir (2+ seç)" aria-label="Kesiştir" onClick={() => { if (secim.adet >= 2) boolein("intersect"); }}><span className="geo-df-yaz">∩</span></button>
                <button type="button" className="geo-tool" title="Dışla (2+ seç)" aria-label="Dışla" onClick={() => { if (secim.adet >= 2) boolein("exclude"); }}><span className="geo-df-yaz">⊥</span></button>
              </div>
            )}
            <span className="geo-df-aracayir" />
            <div className="geo-df-aracgrup geo-df-renkler" role="group" aria-label="Çizgi rengi">
              {PALETTE.map((c) => (
                <button key={c} type="button" className="geo-df-renk" style={{ background: c }} data-on={cizRenk === c ? 1 : 0}
                  title={`Renk ${c}`} aria-label={`Renk ${c}`} onClick={() => { setCizRenk(c); cizRenkRef.current = c; if (seciliRef.current.length) stilUygula(c, undefined); }} />
              ))}
            </div>
            <div className="geo-df-aracgrup geo-df-kalinliklar" role="group" aria-label="Çizgi kalınlığı">
              {[1, 2, 4, 8].map((k) => (
                <button key={k} type="button" className="geo-df-kalin" data-on={cizKal === k ? 1 : 0}
                  title={`Kalınlık ${k}px`} aria-label={`Kalınlık ${k}px`} onClick={() => { setCizKal(k); cizKalRef.current = k; if (seciliRef.current.length) stilUygula(undefined, k); }}>
                  <span style={{ height: k, width: 14, background: "currentColor", borderRadius: k, display: "block" }} />
                </button>
              ))}
            </div>
            <span className="geo-df-aracayir" />
            <button type="button" className="geo-tool" title="Yüz içeriğini temizle" aria-label="Yüzü temizle" onClick={() => { if (duzenlenen) { if (confirm("Bu yüzün içeriği temizlensin mi?")) yuzTemizleB(duzenlenen); } }}><Eraser size={15} /></button>
            <button type="button" className="geo-sekme-ekle geo-df-bitir" title="Bitir" aria-label="Bitir" onClick={() => { kaydetYuzSonrasi(); setDuzenlenen(null); }}>✓ Bitir</button>
          </div>
        )}
      </div>
    </div>
  );
}

export default Editor;
