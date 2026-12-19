// geometri4/Editor.tsx - vektor editor: Paper.js (MIT) — JSON native belge, SVG/PNG disa
import { useEffect, useRef, useState } from "react";
import paper from "paper";
import {
  ZoomIn, ZoomOut, Download, PanelLeft, PanelRight, Maximize2,
  X, FilePlus2, Image as ImageIcon, FolderOpen, ArrowLeft, ChevronLeft, ChevronRight, BookOpen,
} from "lucide-react";
import { useDefterler, BOYUTLAR, KAGIT_SIRA, KAGIT_AD, IZGARA_ADIM, IZGARA_SIRA, IZGARA_AD, MIN_YAPRAK, sayfaOlcusu, type Kagit, type Boyut, type Izgara } from "./state/useDefterler";
import { overlayDongu } from "./engine/overlay";
import { Kitaplik } from "./ui/Kitaplik";
import { AracCubugu } from "./ui/AracCubugu";
import { GRUPLAR, VARSAYILAN_RENK, VARSAYILAN_KALINLIK, type Arac, type BinaMod } from "./model/araclar";
import { snapTopla as snapToplaHaric, snapEksen, snapNokta as snapNoktaHaric, snapTasima as snapTasimaHaric, type SnapBaglam } from "./engine/snap";
import { objeBul as objeBulHaric, topBounds as topBoundsHaric, stilOzeti } from "./engine/secim";
import { Tutamlar, type TutamKatmani } from "./ui/Tutamlar";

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
  // sayfa olcusu defter boyutuna gore (A4 / A5)
  const boyutTanim = BOYUTLAR[acikDefter?.boyut ?? "A4"];
  const olcu = sayfaOlcusu(acikDefter?.boyut ?? "A4", (acikDefter?.izgara ?? "orta") as Izgara);
  const BOYUT = olcu.w, BOYUT_H = olcu.h;
  const duzYuz = acikDefter?.yapraklar.flatMap((y) => [{ yid: y.id, yuz: "on" as const, s: y.on }, { yid: y.id, yuz: "arka" as const, s: y.arka }]).find((x) => x.s.id === duzenlenen) ?? null;
  // aktif yuzun yaprak id'si + on/arka
  const acikYaprakId = duzYuz?.yid ?? null;
  const acikYuz = duzYuz?.yuz ?? null;
  const acikSayfaId = duzenlenen;
  const kapRef = useRef<HTMLDivElement | null>(null);
  const cvRef = useRef<HTMLCanvasElement | null>(null);
  const aracRef = useRef<Arac>("select");
  const [arac, setArac] = useState<Arac>("select");
  const [binaMod, setBinaMod] = useState<BinaMod>("birlestir");
  const binaModRef = useRef<BinaMod>("birlestir");
  const [panoVar, setPanoVar] = useState(false);
  const [zoom, setZoom] = useState(100);
  // snap (nesneler arası yapışma) — varsayılan açık
  const [snapAcik, setSnapAcik] = useState(true);
  const snapAcikRef = useRef(true);
  /** snap hedef göstergesi (halka/artı) — dünya koordinatı */
  const snapIzRef = useRef<paper.Point | null>(null);
  /** seçim aracı hover öğesi (overlay vurgusu için) */
  const hoverRef = useRef<paper.Item | null>(null);
  /** tutamaç katmanı arayüzü (DOM: ui/Tutamlar) */
  const tutamKatRef = useRef<TutamKatmani | null>(null);
  /** Moveable olay işleyicisi (setup effect'te tanımlanır) */
  const tutamOlayRef = useRef<(o: unknown) => void>(() => {});
  /** geri al / yinele (setup effect'te tanımlanır) */
  const gecmisGitRef = useRef<(idx: number) => void>(() => {});
  /** kılavuz çizgileri: x'li her satır dikey çizgi (tam yükseklik), y'li her satır yatay çizgi */
  const snapKilavuzRef = useRef<{ x: number[]; y: number[] }>({ x: [], y: [] });
  /** eşit aralık etiketleri: { a, b } dünya koordinatı, ortasında mm/sayı yazısı */
  const snapEtiketRef = useRef<{ x: number; y: number; ust: number; alt: number }[]>([]);
  /** Alt basılıyken snap geçici kapalı (yeni nokta serbest) */
  const altBasiliRef = useRef(false);
  /** Shift basılıyken boyutlandırmada oran kilidi (kare/daire) */
  const shiftBasiliRef = useRef(false);
  const kagitRef = useRef<Kagit>("noktali");
  const izgaraAdimRef = useRef<number>(32);
  // kopyala/yapıştır panosu (JSON dizi)
  const panoRef = useRef<string | null>(null);
  // çizim stili: renk + kalınlık (yeni şekillere uygulanır; seçiliyse seçililere)
  const [cizRenk, setCizRenk] = useState(VARSAYILAN_RENK);
  const [cizKal, setCizKal] = useState(VARSAYILAN_KALINLIK);
  const cizRenkRef = useRef(VARSAYILAN_RENK);
  const cizKalRef = useRef(VARSAYILAN_KALINLIK);
  const cizDolguRef = useRef<string | null>(null);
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
  binaModRef.current = binaMod;
  snapAcikRef.current = snapAcik;
  kagitRef.current = (duzYuz?.s.kagit ?? acikDefter?.desen ?? "noktali") as Kagit;
  izgaraAdimRef.current = IZGARA_ADIM[(acikDefter?.izgara ?? "orta") as Izgara] ?? 32;
  const seciliRef = useRef<paper.Item[]>([]);
  const gecmisRef = useRef<string[]>([]);
  const gecmisIdx = useRef(-1);
  const yeniRef = useRef<() => void>(() => {});
  const silRef = useRef<() => void>(() => {});
  const izgaraRef = useRef<HTMLCanvasElement | null>(null);
  const kutuRef = useRef<{ x0: number; y0: number; x1: number; y1: number; shift: boolean } | null>(null);

  // --- Paper.js kurulumu (tek sefer)
  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    paper.setup(cv);
    hazirRef.current = true;
    const view = paper.view;

    const kaydetGecmis = () => {
      try {
        const s = jsonAl();
        const g = gecmisRef.current.slice(0, gecmisIdx.current + 1);
        g.push(s); if (g.length > 60) g.shift();
        gecmisRef.current = g; gecmisIdx.current = g.length - 1;
      } catch { /* */ }
    };
    kaydetGecmis();

    // --- seçim katmanı (tutamaçlar DOM'da: ui/Tutamlar) ---
    const topBounds = (): paper.Rectangle | null => topBoundsHaric(seciliRef.current);
    /** seçim kutusunu ekran koordinatına (view px) çevir ve DOM tutamaç katmanına ver */
    const tutamCiz = () => {
      const b = topBounds();
      if (!b) { tutamKatRef.current?.guncelle(null); return; }
      const tl = view.projectToView(b.topLeft), br = view.projectToView(b.bottomRight);
      const sol = Math.min(tl.x, br.x), ust = Math.min(tl.y, br.y);
      tutamKatRef.current?.guncelle({ left: sol, top: ust, width: Math.abs(br.x - tl.x), height: Math.abs(br.y - tl.y) });
    };
    const tutamGuncelle = () => { tutamCiz(); };
    const secimYenile = () => {
      const sel = seciliRef.current.filter((x) => Boolean((x as { parent?: unknown }).parent));
      setSecim(stilOzeti(sel));
      tutamCiz();
    };
    (view as unknown as { __secimYenile: () => void }).__secimYenile = secimYenile;
    yeniRef.current = secimYenile;
    silRef.current = () => {
      seciliRef.current.forEach((s) => { try { s.remove(); } catch { /* */ } });
      seciliRef.current = []; secimYenile(); kaydetGecmis(); kaydetBelge();
    };

    const temizJson = () => jsonAl();
    (view as unknown as { __temizJson: () => string }).__temizJson = temizJson;
    const kaydetBelge = () => {
      try { if (aktifIdRef.current) { const [did, sid] = aktifIdRef.current.split("|"); if (did && sid && acikYaprakId) Dref.current.yuzYaz(did, acikYaprakId, acikYuz ?? "on", temizJson()); } } catch { /* */ }
    };
    (view as unknown as { __kaydetBelge: () => void }).__kaydetBelge = kaydetBelge;
    (view as unknown as { __kaydet?: () => void }).__kaydet = kaydetGecmis;

    const objeBul = (p: paper.Point): paper.Item | null => objeBulHaric(p);

    /** geri al / yinele: geçmişteki JSON anlık görüntüsünü yükle, seçimi temizle, tutamaçları gizle */
    const gecmisGit = (idx: number) => {
      if (idx < 0 || idx >= gecmisRef.current.length) return;
      gecmisIdx.current = idx;
      try { paper.project.clear(); paper.project.importJSON(gecmisRef.current[idx]!); } catch { /* */ }
      seciliRef.current = [];
      hoverRef.current = null;
      kutuRef.current = null;
      yeniRef.current(); // secimYenile -> setSecim + tutamCiz (gizler)
    };
    gecmisGitRef.current = gecmisGit;

    let bas: paper.Point | null = null;
    let cizen: paper.Path | null = null;
    let serbest: paper.Path | null = null;
    let tasima: { son: paper.Point; ogesel: { it: paper.Item; p: paper.Point }[] } | null = null;

    // ================= SNAP MOTORU ================= (bag: sayfa/kağıt/iz durumu → engine/snap)
    const snapBag: SnapBaglam = {
      getBoyut: () => ({ w: BOYUT, h: BOYUT_H }),
      getKagit: () => kagitRef.current,
      getAdim: () => izgaraAdimRef.current,
      snapAcik: () => snapAcikRef.current,
      altBasili: () => altBasiliRef.current,
      snapIz: snapIzRef,
      snapKilavuz: snapKilavuzRef,
      snapEtiket: snapEtiketRef,
    };
    const snapTopla = (haric: paper.Item[]) => snapToplaHaric(snapBag, haric);
    const snapNokta = (p: paper.Point, haric: paper.Item[] = []) => snapNoktaHaric(snapBag, p, haric);
    const snapTasima = (sel: paper.Item[], b: paper.Rectangle) => snapTasimaHaric(snapBag, sel, b);

    const ta = new paper.Tool();
    // shape builder hover önizlemesi: imlecin altındaki şekilleri kırmızımsı vurgula
    let binaHover: paper.Item[] = [];
    let binaOrij: Map<paper.Item, unknown> = new Map();
    const binaHoverTemizle = () => {
      for (const it of binaHover) {
        try { const o = binaOrij.get(it); if (o !== undefined) (it as unknown as { strokeColor: unknown }).strokeColor = o; } catch { /* */ }
      }
      binaHover = []; binaOrij.clear();
    };
    ta.onMouseMove = (e: paper.ToolEvent) => {
      if (aracRef.current === "select") {
        // hover geri bildirimi: tutamaçlar DOM'da (kendi imlecini kendisi verir), tuvaldeki öğe için ok
        const hv = objeBul(e.point);
        const sel = seciliRef.current;
        const seciliMi = hv instanceof paper.Item && (sel.includes(hv) || (hv.parent instanceof paper.Group && sel.includes(hv.parent)));
        hoverRef.current = hv && !seciliMi ? hv : null;
        cvRef.current?.style.setProperty("cursor", hv ? "pointer" : "default");
      } else {
        hoverRef.current = null;
        cvRef.current?.style.setProperty("cursor", "crosshair");
      }
      if (aracRef.current === "bina") {
        try {
          const secili = (seciliRef.current.length ? seciliRef.current : paper.project.activeLayer.children).filter((x) => (x instanceof paper.Path || x instanceof paper.CompoundPath) && !x.data?.gecici) as paper.Path[];
          const icinde = secili.filter((it) => { try { return (it as unknown as { contains?: (pt: paper.Point) => boolean }).contains?.(e.point) ?? false; } catch { return false; } });
          const ayni = icinde.length === binaHover.length && icinde.every((it) => binaHover.includes(it));
          if (!ayni) {
            binaHoverTemizle();
            binaHover = icinde;
            if (icinde.length >= 2) {
              for (const it of icinde) { try { binaOrij.set(it, (it as unknown as { strokeColor: unknown }).strokeColor); (it as unknown as { strokeColor: unknown }).strokeColor = new paper.Color("#e05a5a"); } catch { /* */ } }
            }
          }
        } catch { /* */ }
      } else if (binaHover.length) binaHoverTemizle();
    };

    ta.onMouseDown = (e: paper.ToolEvent) => {
      const a = aracRef.current;
      let p = e.point;
      const z = view.zoom;
      if (a === "select") {
        // çift tık: metin düzenle
        if (((e as unknown as { event?: MouseEvent }).event)?.detail === 2) {
          const ht2 = paper.project.hitTest(p, { fill: true, stroke: true, tolerance: 8 / z });
          if (ht2?.item instanceof paper.PointText) {
            const vp = view.projectToView(p);
            const r = cvRef.current?.getBoundingClientRect();
            if (r) setMetinGiris({ x: vp.x + r.left, y: vp.y + r.top, deger: ht2.item.content, duzenlenen: ht2.item });
            return;
          }
        }
        const hit = objeBul(p);
        if (!hit) {
          kutuRef.current = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, shift: e.modifiers.shift };
          return;
        }
        const eid = hit;
        if (e.modifiers.shift) {
          const var_ = seciliRef.current.includes(eid);
          seciliRef.current = var_ ? seciliRef.current.filter((x) => x !== eid) : [...seciliRef.current, eid];
        } else if (!seciliRef.current.includes(eid)) {
          seciliRef.current = [eid];
        }
        secimYenile();
        tutamCiz();
        tasima = { son: p.clone(), ogesel: seciliRef.current.map((it) => ({ it, p: it.position.clone() })) };
      } else if (a === "eraser") {
        const hedef = objeBul(p);
        if (hedef) {
          hedef.remove();
          seciliRef.current = seciliRef.current.filter((x) => x !== hedef);
          hoverRef.current = null;
          secimYenile(); kaydetGecmis(); kaydetBelge();
        }
      } else if (a === "boya") {
        // Boya kovası: noktanın içinde olduğu en üstteki şekli mevcut renkle doldur
        const adaylar = paper.project.activeLayer.children.filter((it) => !it.data?.gecici && (it instanceof paper.Path || it instanceof paper.CompoundPath));
        let hedef: paper.Item | null = null;
        for (const it of adaylar) {
          try { if ((it as unknown as { contains?: (pt: paper.Point) => boolean }).contains?.(p)) hedef = it; } catch { /* */ }
        }
        if (hedef) {
          const rk = cizRenkRef.current;
          try { (hedef as unknown as { fillColor: string }).fillColor = rk; } catch { /* */ }
          seciliRef.current = [hedef];
          secimYenile(); tutamCiz(); kaydetGecmis(); kaydetBelge();
        }
      } else if (a === "bina") {
        // Şekil Oluşturucu: seçili moda göre (Birleştir/Çıkar/Kesiştir/Dışla) tıklanan noktadaki şekillere uygula
        const secili = (seciliRef.current.length ? seciliRef.current : paper.project.activeLayer.children)
          .filter((x) => (x instanceof paper.Path || x instanceof paper.CompoundPath) && !x.data?.gecici) as paper.Path[];
        const icinde = secili.filter((it) => {
          try { return (it as unknown as { contains?: (pt: paper.Point) => boolean }).contains?.(p) ?? false; } catch { return false; }
        });
        if (icinde.length >= 2) binaUygula(binaModRef.current, icinde);
      } else if (a === "text") {
        const sp = snapNokta(p);
        const vp = view.projectToView(sp);
        const r = cvRef.current?.getBoundingClientRect();
        if (r) setMetinGiris({ x: vp.x + r.left, y: vp.y + r.top, deger: "" });
      } else {
        const sp = snapNokta(p);
        p = sp;
        const rk = cizRenkRef.current;
        const kl = cizKalRef.current / z;
        if (a === "rect") {
          cizen = new paper.Path.Rectangle({ rectangle: new paper.Rectangle(p.x, p.y, 0, 0), strokeColor: rk, strokeWidth: kl, fillColor: cizDolguRef.current ? cizDolguRef.current : null });
        } else if (a === "ellipse") {
          cizen = new paper.Path.Ellipse({ rectangle: new paper.Rectangle(p.x, p.y, 0, 0), strokeColor: rk, strokeWidth: kl, fillColor: cizDolguRef.current ? cizDolguRef.current : null });
        } else if (a === "line") {
          cizen = new paper.Path.Line({ from: p, to: p, strokeColor: rk, strokeWidth: kl });
        } else if (a === "arrow") {
          cizen = new paper.Path.Line({ from: p, to: p, strokeColor: rk, strokeWidth: kl });
          cizen.data = { arrow: true };
        } else if (a === "pen") {
          serbest = new paper.Path({ segments: [p], strokeColor: rk, strokeWidth: kl, strokeCap: "round", strokeJoin: "round", fillColor: null });
        } else {
          return;
        }
        bas = p;
      }
    };

    ta.onMouseDrag = (e: paper.ToolEvent) => {
      const a = aracRef.current;
      const p = e.point;
      const z = view.zoom;
      if (a === "select") {
        if (kutuRef.current) { kutuRef.current.x1 = p.x; kutuRef.current.y1 = p.y; return; }
        if (tasima) {
          const d = p.subtract(tasima.son);
          seciliRef.current.forEach((it) => { try { it.translate(d); } catch { /* */ } });
          tasima.son = p.clone();
          // taşıma snap'i: X/Y eksen kılavuzları + sayfa kenar/merkez + daire merkezleri + grid + eşit aralık
          const sel = seciliRef.current.filter((x) => Boolean((x as { parent?: unknown }).parent));
          const b = topBounds();
          if (sel.length && b) {
            const s = snapTasima(sel, b);
            if (s.kayX !== 0 || s.kayY !== 0) {
              const kay = new paper.Point(s.kayX, s.kayY);
              seciliRef.current.forEach((it) => { try { it.translate(kay); } catch { /* */ } });
              tasima.son = tasima.son.add(kay);
            }
            snapIzRef.current = s.iz;
            snapKilavuzRef.current = { x: s.kilX, y: s.kilY };
          } else {
            snapIzRef.current = null; snapKilavuzRef.current = { x: [], y: [] }; snapEtiketRef.current = [];
          }
          tutamCiz(); kaydetBelge();
        }
        return;
      }
      if (a === "pen" && serbest) { serbest.add(p); return; }
      if (!cizen || !bas) return;
      // çizim: bitiş noktası da agresif snap (X/Y eksen + ızgara); Shift = kare/daire, Alt = snap kapalı
      let ep = p;
      if (snapAcikRef.current && !altBasiliRef.current) {
        const tol = 12 / view.zoom;
        // ilk noktaya geri dönüş snap'i
        if (bas.getDistance(p) < tol) {
          ep = bas.clone(); snapIzRef.current = ep;
          snapKilavuzRef.current = { x: [ep.x], y: [ep.y] };
        } else {
          ep = snapNokta(p, cizen ? [cizen] : []);
        }
      } else { snapIzRef.current = null; snapKilavuzRef.current = { x: [], y: [] }; snapEtiketRef.current = []; }
      // Shift: kare / daire / 45 derece açı kilidi
      if (shiftBasiliRef.current && bas) {
        if (a === "rect" || a === "ellipse") {
          const dx = ep.x - bas.x, dy = ep.y - bas.y, k = Math.max(Math.abs(dx), Math.abs(dy));
          ep = new paper.Point(bas.x + Math.sign(dx || 1) * k, bas.y + Math.sign(dy || 1) * k);
          snapKilavuzRef.current = { x: [], y: [] };
        } else if (a === "line" || a === "arrow") {
          const dx = ep.x - bas.x, dy = ep.y - bas.y;
          const aci = Math.atan2(dy, dx); const k = Math.hypot(dx, dy);
          const kilit = Math.round(aci / (Math.PI / 4)) * (Math.PI / 4);
          ep = new paper.Point(bas.x + Math.cos(kilit) * k, bas.y + Math.sin(kilit) * k);
          snapKilavuzRef.current = { x: [], y: [] };
        }
      }
      const x = Math.min(bas.x, ep.x), y = Math.min(bas.y, ep.y);
      const w = Math.abs(ep.x - bas.x), h = Math.abs(ep.y - bas.y);
      if (a === "rect" || a === "ellipse") {
        const oz = { strokeColor: cizen.strokeColor, strokeWidth: cizen.strokeWidth, fillColor: cizen.fillColor };
        cizen.remove();
        cizen = a === "rect"
          ? new paper.Path.Rectangle({ rectangle: new paper.Rectangle(x, y, w, h), ...oz })
          : new paper.Path.Ellipse({ rectangle: new paper.Rectangle(x, y, w, h), ...oz });
      } else if (a === "line" || a === "arrow") {
        try { cizen.segments[1]!.point = ep; } catch { /* */ }
      }
    };

    ta.onMouseUp = (e: paper.ToolEvent) => {
      const a = aracRef.current;
      // snap göstergesi/kılavuzları bırakınca temizle
      snapIzRef.current = null; snapKilavuzRef.current = { x: [], y: [] }; snapEtiketRef.current = [];
      if (kutuRef.current && a === "select") {
        const k = kutuRef.current; kutuRef.current = null;
        const x0 = Math.min(k.x0, k.x1), x1 = Math.max(k.x0, k.x1), y0 = Math.min(k.y0, k.y1), y1 = Math.max(k.y0, k.y1);
        if (x1 - x0 > 4 / view.zoom && y1 - y0 > 4 / view.zoom) {
          const b = new paper.Rectangle(x0, y0, x1 - x0, y1 - y0);
          const bulunan = paper.project.activeLayer.children.filter((it) => !it.data?.gecici && it.bounds.intersects(b));
          if (k.shift) { for (const it of bulunan) if (!seciliRef.current.includes(it)) seciliRef.current.push(it); }
          else seciliRef.current = bulunan;
          secimYenile(); tutamCiz();
        } else if (!k.shift) {
          // boş alana tık: seçimi temizle
          seciliRef.current = []; secimYenile(); tutamCiz();
        }
        return;
      }
      if (a === "select" && tasima) { tasima = null; kaydetGecmis(); return; }
      if (a === "pen" && serbest) { serbest = null; kaydetGecmis(); kaydetBelge(); return; }
      if (!cizen) return;
      // ok: çizgiye uc (V) ekle — aynı gruba koy (birlikte taşınır)
      if (a === "arrow" && bas) {
        try {
          const s = cizen.segments[0]!.point, e2 = cizen.segments[1]!.point;
          const yon = e2.subtract(s); const len = yon.length || 1;
          const birim = yon.divide(len); const dik = new paper.Point(-birim.y, birim.x);
          const basU = Math.max(10, cizen.strokeWidth * 3.2);
          const u1 = e2.subtract(birim.multiply(basU)).add(dik.multiply(basU * 0.45));
          const u2 = e2.subtract(birim.multiply(basU)).subtract(dik.multiply(basU * 0.45));
          const uc = new paper.Path({ segments: [u1, e2, u2], strokeColor: cizen.strokeColor, strokeWidth: cizen.strokeWidth, fillColor: null, strokeCap: "round", strokeJoin: "round" });
          new paper.Group([cizen, uc]);
        } catch { /* */ }
      }
      cizen = null; bas = null;
      kaydetGecmis(); kaydetBelge();
    };

    /** Moveable olayları → Paper (taşıma/ölçekleme/döndürme). Ekran px ↔ dünya: / view.zoom */
    type TOlay =
      | { tip: "resizeStart" } | { tip: "resize"; width: number; height: number; direction: number[] } | { tip: "resizeEnd" }
      | { tip: "rotateStart" } | { tip: "rotate"; aci: number } | { tip: "rotateEnd" };
    let tRes: { b: paper.Rectangle; kx: number; ky: number; basEkran: { w: number; h: number }; sabit: paper.Point } | null = null;
    let tRot: { merkez: paper.Point; son: number } | null = null;
    const tutamOlay = (ev: TOlay) => {
      if (aracRef.current !== "select") return;
      const z = view.zoom || 1;
      if (ev.tip === "resizeStart") {
        const tb = topBounds();
        if (!tb) return;
        const tl = view.projectToView(tb.topLeft), br = view.projectToView(tb.bottomRight);
        tRes = { b: tb.clone(), kx: 1, ky: 1, basEkran: { w: Math.abs(br.x - tl.x), h: Math.abs(br.y - tl.y) }, sabit: new paper.Point(tb.left, tb.top) };
        return;
      }
      if (ev.tip === "resize" && tRes) {
        const r = tRes;
        const dw = ev.width / z, dh = ev.height / z; // ekran hedef → dünya hedef
        const dx = ev.direction[0] ?? 0, dy = ev.direction[1] ?? 0;
        // yön: +1 = sağ/alt kenar (sol/üst sabit), -1 = sol/üst kenar (sağ/alt sabit), 0 = o eksen değişmiyor
        let x0 = r.b.left, x1 = r.b.right, y0 = r.b.top, y1 = r.b.bottom;
        if (dx > 0) x1 = r.b.left + dw; else if (dx < 0) x0 = r.b.right - dw;
        if (dy > 0) y1 = r.b.top + dh; else if (dy < 0) y0 = r.b.bottom - dh;
        // snap: oynayan kenar grid/nesne adayına yapışsın
        const kilX: number[] = [], kilY: number[] = [];
        if (snapAcikRef.current && !altBasiliRef.current) {
          const sel = seciliRef.current.filter((x) => Boolean((x as { parent?: unknown }).parent));
          const c = snapTopla(sel);
          const tol = 12 / z;
          const kg = kagitRef.current;
          const desenli = kg === "noktali" || kg === "kareli" || kg === "axonometrik";
          const st = izgaraAdimRef.current, sty = kg === "axonometrik" ? st * 0.8660254 : st;
          const objTol = desenli ? 4 / z : tol;
          if (dx !== 0) {
            let px = dx > 0 ? x1 : x0;
            if (desenli) { const tx = Math.round(px / st) * st; if (Math.abs(tx - px) < tol) { px = tx; kilX.push(tx); } }
            const sx2 = snapEksen(px, c.xs, objTol);
            if (sx2 && Math.abs(sx2.deger - px) < objTol && !(kilX.length && Math.abs(sx2.deger - px) > tol)) { px = sx2.deger; kilX.length = 0; kilX.push(px); }
            if (dx > 0) x1 = px; else x0 = px;
          }
          if (dy !== 0) {
            let py = dy > 0 ? y1 : y0;
            if (desenli) { const ty = Math.round(py / sty) * sty; if (Math.abs(ty - py) < tol) { py = ty; kilY.push(ty); } }
            const sy2 = snapEksen(py, c.ys, objTol);
            if (sy2 && Math.abs(sy2.deger - py) < objTol && !(kilY.length && Math.abs(sy2.deger - py) > tol)) { py = sy2.deger; kilY.length = 0; kilY.push(py); }
            if (dy > 0) y1 = py; else y0 = py;
          }
        }
        // Shift: oran kilidi (kare) — büyük orana göre
        if (shiftBasiliRef.current && dx !== 0 && dy !== 0) {
          const kw = Math.abs(x1 - x0), kh = Math.abs(y1 - y0);
          const k = Math.max(kw, kh);
          if (dx > 0) x1 = x0 + k; else x0 = x1 - k;
          if (dy > 0) y1 = y0 + k; else y0 = y1 - k;
        }
        const hedefW = Math.max(1, Math.abs(x1 - x0)), hedefH = Math.max(1, Math.abs(y1 - y0));
        const kx = hedefW / Math.max(1, r.b.width), ky = hedefH / Math.max(1, r.b.height);
        const kxAdim = kx / r.kx, kyAdim = ky / r.ky;
        // sabit köşe: yönün karşı tarafı
        const sabitX = dx > 0 ? r.b.left : dx < 0 ? r.b.right : r.b.left;
        const sabitY = dy > 0 ? r.b.top : dy < 0 ? r.b.bottom : r.b.top;
        const sabit = new paper.Point(sabitX, sabitY);
        seciliRef.current.forEach((it) => { try { it.scale(kxAdim, kyAdim, sabit); } catch { /* */ } });
        r.kx = kx; r.ky = ky;
        snapKilavuzRef.current = { x: kilX, y: kilY };
        snapIzRef.current = null; snapEtiketRef.current = [];
        tutamCiz(); kaydetBelge();
        return;
      }
      if (ev.tip === "resizeEnd") { tRes = null; snapKilavuzRef.current = { x: [], y: [] }; snapIzRef.current = null; kaydetGecmis(); kaydetBelge(); return; }

      if (ev.tip === "rotateStart") {
        const tb = topBounds();
        if (!tb) return;
        tRot = { merkez: tb.center.clone(), son: 0 };
        return;
      }
      if (ev.tip === "rotate" && tRot) {
        // 5° adım (Shift → 1°) — eski davranış
        const adim = shiftBasiliRef.current ? 1 : 5;
        const hedef = Math.round(ev.aci / adim) * adim;
        const fark = hedef - tRot.son;
        if (Math.abs(fark) >= 0.01) {
          seciliRef.current.forEach((it) => { try { it.rotate(fark, tRot!.merkez); } catch { /* */ } });
          tRot.son = hedef;
        }
        tutamCiz(); kaydetBelge();
        return;
      }
      if (ev.tip === "rotateEnd") { tRot = null; snapKilavuzRef.current = { x: [], y: [] }; snapIzRef.current = null; kaydetGecmis(); kaydetBelge(); return; }
    };

    tutamOlayRef.current = tutamOlay as unknown as (o: unknown) => void;

    const kd = (e: KeyboardEvent) => {
      if (e.key === "Alt") { altBasiliRef.current = true; return; }
      if (e.key === "Shift") { shiftBasiliRef.current = true; }
      const tg = (e.target as HTMLElement | null)?.tagName ?? "";
      if (tg === "INPUT" || tg === "TEXTAREA" || tg === "SELECT") return;
      const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
      if (mod && k === "z") {
        e.preventDefault();
        gecmisGit(mod && e.shiftKey ? gecmisIdx.current + 1 : gecmisIdx.current - 1);
        return;
      }
      if (mod && k === "c") { e.preventDefault(); kopyala(); return; }
      if (mod && k === "v") { e.preventDefault(); yapistir(); return; }
      if (mod && k === "d") {
        e.preventDefault();
        // kopyala: seçililerin klonları 12px kaydırılmış
        const kopyalar = seciliRef.current.map((s) => { try { return s.clone({ insert: true }); } catch { return null; } }).filter(Boolean) as paper.Item[];
        kopyalar.forEach((c) => { try { c.translate(new paper.Point(12, 12)); } catch { /* */ } });
        if (kopyalar.length) { seciliRef.current = kopyalar; secimYenile(); kaydetGecmis(); kaydetBelge(); }
        return;
      }
      if (k === "delete" || k === "backspace") { silRef.current(); return; }
      if (k === "escape") { seciliRef.current = []; secimYenile(); return; }
      const a = GRUPLAR.flatMap((g) => g.araclar).find((x) => x.tus.toLowerCase() === k);
      if (a && !mod) { aracRef.current = a.id; setArac(a.id); }
    };
    const ku = (e: KeyboardEvent) => { if (e.key === "Alt") altBasiliRef.current = false; if (e.key === "Shift") shiftBasiliRef.current = false; };
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    const teker = (e: WheelEvent) => { e.preventDefault(); };
    cv.addEventListener("wheel", teker, { passive: false });

    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      cv.removeEventListener("wheel", teker);
      ta.remove();
      hazirRef.current = false;
      try { paper.project?.clear(); } catch { /* */ }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acikSayfaId, acikDefter?.boyut]);

  // --- pencere boyutu
  useEffect(() => {
    const t = kapRef.current; if (!t) return;
    const ayarla = () => { try { if (hazirRef.current) { paper.view.viewSize = new paper.Size(t.clientWidth, t.clientHeight); const vs = paper.view.viewSize; const z = vs.width && vs.height ? Math.min(vs.width / BOYUT, vs.height / BOYUT_H) : 1; paper.view.zoom = Math.max(0.05, z); paper.view.center = new paper.Point(BOYUT / 2, BOYUT_H / 2); setZoom(Math.round(paper.view.zoom * 100)); } } catch { /* */ } };
    ayarla();
    const ro = new ResizeObserver(ayarla);
    ro.observe(t);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acikDefter?.boyut]);

  // --- düzenleme kapatılınca (duzenlenen null) aktif anahtarı sıfırla: aynı yüz yeniden açılabilsin
  useEffect(() => {
    if (!duzenlenen) { aktifIdRef.current = ""; }
  }, [duzenlenen]);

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
        // veri: JSON string (exportJSON ciktisi) ya da eski kayitlarda dizi olabilir
        let d: unknown = veri;
        try {
          for (let i = 0; i < 3 && typeof d === "string"; i++) {
            const t = (d as string).trim();
            if (!t.startsWith("[") && !t.startsWith("{") && !t.startsWith('"')) break;
            d = JSON.parse(t);
          }
        } catch { d = null; }
        if (Array.isArray(d) && d.length) paper.project.importJSON(d as unknown as string);
        // yuz sabit A4: kutuya sigdir (zoom yok, pan yok)
        const vs = paper.view.viewSize;
        const z = vs.width && vs.height ? Math.min(vs.width / BOYUT, vs.height / BOYUT_H) : 1;
        paper.view.zoom = Math.max(0.05, z);
        paper.view.center = new paper.Point(BOYUT / 2, BOYUT_H / 2);
        paper.view.update();
        setZoom(Math.round(paper.view.zoom * 100));
        // geçmişi bu yüzün yüklenen haliyle başlat (eski yüzün/boş projenin anlık görüntüsü kalmasın)
        gecmisRef.current = [];
        gecmisIdx.current = -1;
        (paper.view as unknown as { __kaydet?: () => void }).__kaydet?.();
      } catch { /* */ }
      seciliRef.current = [];
      hoverRef.current = null;
      kutuRef.current = null;
      setSecim(null);
      setMetinGiris(null);
      tutamKatRef.current?.guncelle(null);
      setYukleniyor(false);
    }, 120);
    return () => window.clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acikSayfaId, acikDefterId, acikDefter?.boyut]);

  // --- gunluk kaydet (800ms) — arka planda sessiz (değişmediyse yazma)
  useEffect(() => {
    if (!acikSayfaId) return;
    let son = duzYuz?.s.veri ?? "";
    const id = window.setInterval(() => {
      try {
        const [did, sid] = aktifIdRef.current.split("|");
        if (!did || !sid || !acikYaprakId) return;
        const j = jsonAl();
        if (j === son) return;
        son = j;
        Dref.current.yuzYaz(did, acikYaprakId, acikYuz ?? "on", j);
      } catch { /* */ }
    }, 800);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acikSayfaId]);

  // noktalı izgara overlay + snap göstergeleri + seçim çerçevesi (engine/overlay)
  useEffect(() => {
    const k = izgaraRef.current; if (!k) return;
    return overlayDongu(k, () => ({
      kagit: kagitRef.current,
      adim: izgaraAdimRef.current,
      boyut: { w: BOYUT, h: BOYUT_H },
      backYuz: acikYuz === "arka",
      snapIz: snapIzRef.current,
      snapKilavuz: snapKilavuzRef.current,
      snapEtiket: snapEtiketRef.current,
      kutu: kutuRef.current,
      hover: hoverRef.current,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acikSayfaId]);

  /** projeyi JSON'a cevir — seçim tutamaç grubu hariç (kayda girmesin) */
  /** projeyi JSON'a cevir — tutamaçlar artık DOM'da (Paper projesine hiç girmez) */
  function jsonAl(): string {
    return paper.project.exportJSON();
  }
  function aracSec(a: Arac) {
    setArac(a); aracRef.current = a;
    hoverRef.current = null;
    cvRef.current?.style.setProperty("cursor", a === "select" ? "default" : "crosshair");
  }
  /** Şekil Oluşturucu: verilen şekillere seçili modu uygula → tek sonuç seç */
  function binaUygula(mod: BinaMod, sekiller: paper.Path[]): boolean {
    if (sekiller.length < 2) return false;
    try {
      const alt = sekiller[0]!;
      const stil = { strokeColor: alt.strokeColor, strokeWidth: alt.strokeWidth, fillColor: alt.fillColor };
      let sonuc: paper.Path | null = null;
      if (mod === "birlestir") {
        let b: paper.Path = alt;
        for (const s of sekiller.slice(1)) { const n = b.unite(s, { insert: false }) as paper.Path; if (n) b = n; }
        sonuc = b;
      } else if (mod === "kestir") {
        let b: paper.Path = alt.clone({ insert: false }) as paper.Path;
        let bos = false;
        for (const s of sekiller.slice(1)) {
          const n = b.intersect(s, { insert: false }) as paper.Path | null;
          if (!n) { bos = true; break; }
          b = n;
        }
        if (!bos) sonuc = b;
      } else if (mod === "cikar") {
        // üstteki (en son) şekli, alttakilerin birleşiminden çıkar
        const ust = sekiller[sekiller.length - 1]!;
        const altlar = sekiller.slice(0, -1);
        let b: paper.Path = altlar[0]!;
        for (const s of altlar.slice(1)) { const n = b.unite(s, { insert: false }) as paper.Path; if (n) b = n; }
        sonuc = b.subtract(ust, { insert: false }) as paper.Path | null;
      } else {
        // disla: XOR
        let b: paper.Path = alt;
        for (const s of sekiller.slice(1)) { const n = b.exclude(s, { insert: false }) as paper.Path; if (n) b = n; }
        sonuc = b;
      }
      if (!sonuc) return false;
      if (!sonuc.parent) paper.project.activeLayer.addChild(sonuc);
      try {
        sonuc.strokeColor = stil.strokeColor;
        sonuc.strokeWidth = stil.strokeWidth;
        if (stil.fillColor) sonuc.fillColor = stil.fillColor;
      } catch { /* */ }
      for (const s of sekiller) { if (s !== sonuc) { try { s.remove(); } catch { /* */ } } }
      seciliRef.current = [sonuc];
      yeniRef.current();
      (paper.view as unknown as { __kaydet?: () => void }).__kaydet?.();
      (paper.view as unknown as { __kaydetBelge?: () => void }).__kaydetBelge?.();
      return true;
    } catch (e) { console.error("bina", e); return false; }
  }
  /** Şekil modu butonu: modu seç; 2+ seçili varsa seçili şekillere hemen uygula */
  function binaModSec(m: BinaMod) {
    setBinaMod(m);
    binaModRef.current = m;
    const sel = seciliRef.current.filter((x) => x instanceof paper.Path || x instanceof paper.CompoundPath) as paper.Path[];
    if (sel.length >= 2) binaUygula(m, sel);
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
    const s = (paper.view as unknown as { __temizJson?: () => string }).__temizJson?.() ?? paper.project.exportJSON();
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
      // zemin seffaf: kağıt deseni (CSS arka plan) altta görünsün
      const src = cvRef.current;
      if (src) { try { g.drawImage(src, 0, 0, cv.width, cv.height); } catch { /* */ } }
      resolve(cv.toDataURL("image/png"));
    });
  }
  /** projede (seçim dışı) hiç öğe yok mu? */
  function projeBos(): boolean {
    try {
      const l = paper.project.activeLayer;
      return !l || l.children.filter((c) => !c.data?.gecici).length === 0;
    } catch { return true; }
  }
  /** yuz icerigi + onizleme anlik kaydet (yuz degistirirken / bitirirken) */
  function kaydetYuzSonrasi() {
    if (!acikDefterId || !acikYaprakId) return;
    try {
      const yuz = acikYuz ?? "on";
      // boş yüz: veri/önizleme "" kalsın (kart "Boş — düzenlemek için tıkla" göstersin)
      if (projeBos()) { Dref.current.yuzYaz(acikDefterId, acikYaprakId, yuz, "", ""); return; }
      const veri = jsonAl();
      void onizlemeAl().then((onizleme) => Dref.current.yuzYaz(acikDefterId, acikYaprakId, yuz, veri, onizleme));
    } catch { /* */ }
  }
  /** yuz icerigini temizle (yaprak + diger yuz kalir) */
  function yuzTemizleB(sayfaId: string) {
    if (!acikDefter) return;
    const y = acikDefter.yapraklar.find((x) => x.on.id === sayfaId || x.arka.id === sayfaId);
    if (!y) return;
    const yuz = y.on.id === sayfaId ? "on" : "arka";
    D.yuzTemizle(acikDefter.id, y.id, yuz);
    seciliRef.current = []; hoverRef.current = null; kutuRef.current = null;
    setSecim(null); setMetinGiris(null);
    tutamKatRef.current?.guncelle(null);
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
    (paper.view as unknown as { __kaydetBelge?: () => void }).__kaydetBelge?.();
  }
  /** seçili nesneleri hizala (2+ seçim): sol/orta/sağ/üst/orta/alt */
  function hizala(yon: "sol" | "ortaY" | "sag" | "ust" | "ortaX" | "alt") {
    const sel = seciliRef.current.filter((x) => Boolean((x as { parent?: unknown }).parent));
    if (sel.length < 2) return;
    let b = sel[0]!.bounds.clone();
    for (const it of sel.slice(1)) b = b.unite(it.bounds);
    for (const it of sel) {
      try {
        const ib = it.bounds;
        if (yon === "sol") it.translate(new paper.Point(b.left - ib.left, 0));
        else if (yon === "sag") it.translate(new paper.Point(b.right - ib.right, 0));
        else if (yon === "ortaY") it.translate(new paper.Point(b.center.x - ib.center.x, 0));
        else if (yon === "ust") it.translate(new paper.Point(0, b.top - ib.top));
        else if (yon === "alt") it.translate(new paper.Point(0, b.bottom - ib.bottom));
        else it.translate(new paper.Point(0, b.center.y - ib.center.y));
      } catch { /* */ }
    }
    yeniRef.current();
    (paper.view as unknown as { __kaydet?: () => void }).__kaydet?.();
    (paper.view as unknown as { __kaydetBelge?: () => void }).__kaydetBelge?.();
  }
  /** z sırası: seçiliyi öne getir / arkaya gönder */
  function zSira(yon: "one" | "arka") {
    seciliRef.current.forEach((it) => { try { if (yon === "one") it.bringToFront(); else it.sendToBack(); } catch { /* */ } });
    (paper.view as unknown as { __kaydet?: () => void }).__kaydet?.();
    (paper.view as unknown as { __kaydetBelge?: () => void }).__kaydetBelge?.();
  }
  /** seçilileri panoya kopyala (exportJSON çıktısı) */
  function kopyala() {
    const sel = seciliRef.current.filter((x) => Boolean((x as { parent?: unknown }).parent));
    if (!sel.length) return;
    try {
      const cocuklar = sel.map((it) => { try { return it.exportJSON({ asString: false } as unknown as { asString: boolean }); } catch { return null; } }).filter(Boolean);
      panoRef.current = JSON.stringify([["Layer", { applyMatrix: true, children: cocuklar }]]);
      setPanoVar(true);
    } catch { /* */ }
  }
  /** panodan yapıştır (12px kaydırılmış, seçili olur) */
  function yapistir() {
    if (!panoRef.current) return;
    try {
      const akt = paper.project.activeLayer; // ⚠️ importJSON yeni katmanı aktif yapar — önce sakla
      const dizi = JSON.parse(panoRef.current) as unknown;
      paper.project.importJSON(dizi as unknown as string);
      const yeniKatman = paper.project.layers[paper.project.layers.length - 1];
      if (!yeniKatman || yeniKatman === akt) return;
      const sec: paper.Item[] = [];
      for (const c of [...yeniKatman.children]) {
        try {
          c.translate(new paper.Point(12, 12));
          akt.addChild(c);
          sec.push(c);
        } catch { /* */ }
      }
      try { yeniKatman.remove(); } catch { /* */ }
      akt.activate();
      seciliRef.current = sec;
      yeniRef.current();
      (paper.view as unknown as { __kaydet?: () => void }).__kaydet?.();
      (paper.view as unknown as { __kaydetBelge?: () => void }).__kaydetBelge?.();
    } catch { /* */ }
  }
  /** kağıt türünü sıradaki türe geçir */
  function kagitDegistir() {
    if (!acikDefterId || !acikYaprakId || !duzYuz) return;
    const k = (duzYuz.s.kagit ?? "noktali") as Kagit;
    const yeni = KAGIT_SIRA[(KAGIT_SIRA.indexOf(k) + 1) % KAGIT_SIRA.length]!;
    D.yuzKagit(acikDefterId, acikYaprakId, acikYuz ?? "on", yeni);
  }
  // ============ KITAPLIK ============
  if (!acikDefterId) {
    return (
      <Kitaplik
        defterler={D.defterler}
        onAc={(id) => { setAcikDefterId(id); setKapakAcik(false); setKapakYuz("on"); setYayKonum(0); setDuzenlenen(null); }}
        onSil={(id) => D.defterSil(id)}
        onAd={(id, ad) => D.defterAd(id, ad)}
        onEkle={(f) => D.defterEkle({ ad: f.ad, aciklama: f.aciklama, renk: f.renk, boyut: f.boyut, desen: f.desen, izgara: f.izgara, yaprakSayisi: f.yaprak })}
      />
    );
  }

  // ============ DÜZENLEYİCİ: yaprak yüzü = sadece çizim alanı (araçlar üst bar'da) ============
  const duzenleyici = (acikDefter && duzYuz) ? (
    <div className="geo-df-duzenle">
      <div className="geo-df-tuval" ref={kapRef}>
        <canvas ref={cvRef} className="geo-paper-tuval" />
        <canvas ref={izgaraRef} className="geo-paper-izgara" aria-hidden />
        {yukleniyor && <div className="geo-svg-yukleniyor">Yükleniyor…</div>}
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
        {duzenlenen && <Tutamlar katRef={tutamKatRef} onOlay={(o) => tutamOlayRef.current(o)} />}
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
  const sayfaKart = (s: { id: string; onizleme: string; kagit?: Kagit }, no: number) => (
    <button type="button" key={s.id} className={`geo-df-yaprak ${duzenlenen === s.id ? "secili" : ""}`}
      data-kagit={(s.kagit ?? acikDefter?.desen ?? "noktali") as Kagit}
      title={duzenlenen === s.id ? "Düzenleniyor" : "Düzenlemek için tıkla"} onClick={() => kartaTikla(s)}>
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
    if (duzenlenen) kaydetYuzSonrasi(); // düzenlenen yüzü önizlemesiyle kaydet
    if (yIdx < yaySayisi - 1) { setYayKonum(yIdx + 1); setDuzenlenen(null); return; }
    setKapakAcik(false); setKapakYuz("arka"); setDuzenlenen(null);
  };
  const geriTikla = () => {
    if (duzenlenen) kaydetYuzSonrasi();
    if (yIdx > 0) { setYayKonum(yIdx - 1); setDuzenlenen(null); return; }
    setKapakAcik(false); setKapakYuz("on"); setDuzenlenen(null);
  };
  const tekSayfa = !sagSlot;
  // yaydaki düzenlenen yüz sağda mı solda mı? (kitap buna göre merkeze kayar)
  // (eski duzTaraf kaldirildi: duzenleme modu normal yay ile ayni gorunum kullanir)  // duzenlenen yüzün yaydaki yeri (yüz numarasi)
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
              {kapakYuz === "on" ? (
                <>
                  <span className="geo-df-kapak-ad">{acikDefter?.ad}</span>
                  <span className="geo-df-kapak-alt">{acikDefter?.altYazi || `${acikDefter ? acikDefter.yapraklar.length : 0} yaprak · ${sayfalar.length} yüz · ${acikDefter?.boyut ?? "A4"}`}</span>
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
        ) : sayfalar.length === 0 ? (
          <div className="geo-df-bos">Defter boş — yeni yaprak ekle.</div>
        ) : (
          <>
            <button type="button" className="geo-df-ok" aria-label="Önceki yay" onClick={geriTikla}><ChevronLeft size={22} /></button>
            <div className="geo-df-kasa" style={{ background: acikDefter?.renk ?? "#4a7fc0" }}>
              <div className="geo-df-kasa-sirt" />
              <div className={`geo-df-acilis ${tekSayfa ? "geo-df-acilis-tek" : ""}`}
                style={{
                  aspectRatio: `${2 * BOYUT} / ${BOYUT_H}`,
                  height: `min(74vh, 610px, calc((100vw - 260px) * ${BOYUT_H} / ${2 * BOYUT}))`,
                  width: "auto",
                }}>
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
          <AracCubugu
            arac={arac}
            aracSec={aracSec}
            snapAcik={snapAcik}
            snapDegistir={() => setSnapAcik((v) => !v)}
            kagit={(duzYuz?.s.kagit ?? acikDefter?.desen ?? "noktali") as Kagit}
            kagitDegistir={kagitDegistir}
            secim={secim}
            geriAl={() => gecmisGitRef.current(gecmisIdx.current - 1)}
            yinele={() => gecmisGitRef.current(gecmisIdx.current + 1)}
            sil={() => silRef.current()}
            kopyala={kopyala}
            yapistir={yapistir}
            oneGetir={() => zSira("one")}
            arkayaGonder={() => zSira("arka")}
            hizala={hizala}
            binaMod={binaMod}
            binaModSec={binaModSec}
            panoVar={panoVar}
            cizRenk={cizRenk}
            renkSec={(c) => { setCizRenk(c); cizRenkRef.current = c; if (seciliRef.current.length) stilUygula(c, undefined); }}
            cizKal={cizKal}
            kalSec={(k) => { setCizKal(k); cizKalRef.current = k; if (seciliRef.current.length) stilUygula(undefined, k); }}
            temizle={() => { if (duzenlenen && confirm("Bu yüzün içeriği temizlensin mi?")) yuzTemizleB(duzenlenen); }}
            bitir={() => { kaydetYuzSonrasi(); setDuzenlenen(null); }}
          />
        )}
      </div>
    </div>
  );
}

export default Editor;
