// geometri4/Editor.tsx - vektor editor: Paper.js (MIT) — JSON native belge, SVG/PNG disa
import { useEffect, useRef, useState } from "react";
import paper from "paper";
import {
  MousePointer2, PenLine, Square, Circle, Type, Eraser,
  Undo2, Redo2, ZoomIn, ZoomOut, Download, PanelLeft, PanelRight, Maximize2, Magnet,
  Plus, X, FilePlus2, Image as ImageIcon, FolderOpen, ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, Trash2, BookOpen, Minus, Combine, PaintBucket,
} from "lucide-react";
import { useDefterler, BOYUTLAR, KAGIT_SIRA, KAGIT_AD, IZGARA_ADIM, IZGARA_SIRA, IZGARA_AD, MIN_YAPRAK, sayfaOlcusu, type Kagit, type Boyut, type Izgara } from "./state/useDefterler";

type Arac = "select" | "rect" | "ellipse" | "text" | "line" | "arrow" | "pen" | "eraser" | "bina" | "boya";

const GRUPLAR: { ad: string; araclar: { id: Arac; ad: string; tus: string; ikon: React.ReactNode }[] }[] = [
  { ad: "Seçim", araclar: [{ id: "select", ad: "Seç", tus: "V", ikon: <MousePointer2 size={16} /> }] },
  { ad: "Metin", araclar: [{ id: "text", ad: "Metin", tus: "T", ikon: <Type size={16} /> }] },
  {
    ad: "Şekiller",
    araclar: [
      { id: "rect", ad: "Dikdörtgen", tus: "R", ikon: <Square size={16} /> },
      { id: "ellipse", ad: "Elips", tus: "E", ikon: <Circle size={16} /> },
      { id: "line", ad: "Çizgi", tus: "L", ikon: <Minus size={16} /> },
      { id: "arrow", ad: "Ok", tus: "A", ikon: <ArrowUpRight size={16} /> },
    ],
  },
  { ad: "Kalem", araclar: [{ id: "pen", ad: "Serbest çizgi", tus: "P", ikon: <PenLine size={16} /> }] },
  { ad: "Şekil Oluşturucu", araclar: [{ id: "bina", ad: "Şekil Oluşturucu", tus: "B", ikon: <Combine size={16} /> }] },
  { ad: "Boya", araclar: [{ id: "boya", ad: "Boya kovası", tus: "F", ikon: <PaintBucket size={16} /> }] },
  { ad: "Sil", araclar: [{ id: "eraser", ad: "Silgi", tus: "X", ikon: <Eraser size={16} /> }] },
];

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
  // kitaplik: yeni defter formu (modal kart) + sag tik menüsü
  const [defterForm, setDefterForm] = useState<{ ad: string; aciklama: string; renk: string; boyut: Boyut; desen: Kagit; izgara: Izgara; yaprak: number } | null>(null);
  const [rafMenu, setRafMenu] = useState<{ defterId: string; x: number; y: number } | null>(null);
  const [rafYenidenAd, setRafYenidenAd] = useState<{ defterId: string; ad: string } | null>(null);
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
  const [zoom, setZoom] = useState(100);
  // snap (nesneler arası yapışma) — varsayılan açık
  const [snapAcik, setSnapAcik] = useState(true);
  const snapAcikRef = useRef(true);
  /** snap hedef göstergesi (halka/artı) — dünya koordinatı */
  const snapIzRef = useRef<paper.Point | null>(null);
  /** seçim aracı hover öğesi (overlay vurgusu için) */
  const hoverRef = useRef<paper.Item | null>(null);
  /** seçim tutamaç grubu (export dışı: kayda girmesin) */
  const tutamGrpRef = useRef<paper.Group | null>(null);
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
  // secim kutusu + tutamac boyutlandirma verileri
  const secimKutuRef = useRef<{ boyut?: paper.Rectangle | null }>({ boyut: null });
  const tutamRef = useRef<{ b: paper.Rectangle; kx: number; ky: number; aci0?: number; aciSon?: number } | null>(null);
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
  snapAcikRef.current = snapAcik;
  kagitRef.current = (duzYuz?.s.kagit ?? acikDefter?.desen ?? "noktali") as Kagit;
  izgaraAdimRef.current = IZGARA_ADIM[(acikDefter?.izgara ?? "orta") as Izgara] ?? 32;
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

    // --- seçim tutamaçları (köşe kareleri) — sadece seçim varken
    const tutamGrp = new paper.Group();
    tutamGrp.data = { gecici: true };
    // tutam grubu projeye eklenmezse görünmez (sadece hit-test edilir)
    try { paper.project.activeLayer.addChild(tutamGrp); } catch { /* */ }
    tutamGrpRef.current = tutamGrp;
    const secimYenile = () => {
      const sel = seciliRef.current.filter((x) => Boolean((x as { parent?: unknown }).parent));
      const it = sel[0] as unknown as { fillColor?: paper.Color | null; strokeColor?: paper.Color | null; strokeWidth?: number } | undefined;
      setSecim(sel.length ? {
        adet: sel.length,
        fill: it?.fillColor ? String((it.fillColor as paper.Color).toCSS(true)) : "",
        stroke: it?.strokeColor ? String((it.strokeColor as paper.Color).toCSS(true)) : "",
        sw: Number(it?.strokeWidth ?? 0) || 0,
      } : null);
      if (!sel.length) { secimKutuRef.current.boyut = null; tutamGoster(false); return; }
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

    /** seçili öğelerin birleşik sınırı */
    const topBounds = (): paper.Rectangle | null => {
      const sel = seciliRef.current.filter((x) => Boolean((x as { parent?: unknown }).parent)) as paper.Item[];
      if (!sel.length) return null;
      let b = sel[0]!.bounds.clone();
      for (const it of sel.slice(1)) b = b.unite(it.bounds);
      return b;
    };
    /** seçim köşe tutamaçları — sabit 7 nesne, her seferinde yeniden yaratılmaz (iz/performans) */
    const TUTAM_ADLAR = ["tl", "tr", "bl", "br"] as const;
    const tutamSekil: paper.Item[] = [];
    const tutamZ = () => (view.zoom || 1);
    const tutamOlustur = () => {
      for (let i = 0; i < 4; i++) {
        const k = new paper.Path.Rectangle({ rectangle: new paper.Rectangle(0, 0, 10, 10), fillColor: "#ffffff", strokeColor: "#4a7fc0", strokeWidth: 2 });
        k.data = { tutam: TUTAM_ADLAR[i] };
        tutamGrp.addChild(k); tutamSekil.push(k);
      }
      const cizgi = new paper.Path.Line(new paper.Point(0, 0), new paper.Point(0, 0));
      cizgi.strokeColor = new paper.Color("#4a7fc0"); cizgi.strokeWidth = 1; cizgi.opacity = 0.5; cizgi.data = { tutam: "rot" };
      tutamGrp.addChild(cizgi); tutamSekil.push(cizgi);
      const r = new paper.Path.Circle({ center: new paper.Point(0, 0), radius: 6, fillColor: "#ffffff", strokeColor: "#4a7fc0", strokeWidth: 2 });
      r.data = { tutam: "rot" };
      tutamGrp.addChild(r); tutamSekil.push(r);
    };
    tutamOlustur();
    let tutamGorunur = true;
    const tutamGoster = (g: boolean) => {
      if (tutamGorunur === g) return;
      tutamGorunur = g;
      tutamGrp.visible = g;
    };
    tutamGoster(false);
    const tutamCiz = () => {
      const b = topBounds();
      secimKutuRef.current.boyut = b;
      if (!b) { tutamGoster(false); return; }
      tutamGoster(true);
      const z = tutamZ();
      const kose: [number, number][] = [[b.left, b.top], [b.right, b.top], [b.left, b.bottom], [b.right, b.bottom]];
      for (let i = 0; i < 4; i++) {
        const [x, y] = kose[i]!;
        const k = tutamSekil[i] as paper.Path;
        k.bounds = new paper.Rectangle(x - 5 / z, y - 5 / z, 10 / z, 10 / z);
        k.strokeWidth = 2 / z;
      }
      const rx = b.center.x, ry = b.top - 26 / z;
      const cizgi = tutamSekil[4] as paper.Path;
      cizgi.removeSegments();
      cizgi.add(new paper.Point(b.center.x, b.top), new paper.Point(rx, ry));
      cizgi.strokeWidth = 1 / z;
      const r = tutamSekil[5] as paper.Path;
      r.position = new paper.Point(rx, ry);
      // yarıçapı ekran 6px'e sabitle (zoom değişirse ölçeklenir)
      const mevcutR = r.bounds.width / 2 || 1;
      const istenenR = 6 / z;
      if (Math.abs(mevcutR - istenenR) > 0.001) r.scale(istenenR / mevcutR, new paper.Point(rx, ry));
      r.strokeWidth = 2 / z;
    };
    /** seçim görünürken tutamaçları sürekli güncelle (taşıma/boyut değişiminde) */
    const tutamGuncelle = () => { tutamCiz(); };

    let bas: paper.Point | null = null;
    let cizen: paper.Path | null = null;
    let serbest: paper.Path | null = null;
    let tutamAd: string | null = null;
    let tasima: { son: paper.Point; ogesel: { it: paper.Item; p: paper.Point }[] } | null = null;

    /** seçim/hit için nokta-bulucu: dolgusuz şekillerin içine tıklamayı da yakalar */
    const objeBul = (p: paper.Point): paper.Item | null => {
      const tol = 6 / view.zoom;
      const hit = paper.project.hitTest(p, { fill: true, stroke: true, tolerance: tol });
      let hedef: paper.Item | null = hit?.item ?? null;
      if (hedef?.data?.gecici) hedef = null;
      // dolgusuz kapalı şekillerde hitTest dönmeyebilir → contains / kenara yakınlık
      const layer = paper.project.activeLayer;
      if (!hedef) {
        for (let i = layer.children.length - 1; i >= 0; i--) {
          const it = layer.children[i]!;
          if (it.data?.gecici) continue;
          if (!(it instanceof paper.Path || it instanceof paper.CompoundPath)) continue;
          try {
            const c = it as unknown as { contains?: (pt: paper.Point) => boolean };
            if (c.contains?.(p)) { hedef = it; break; }
            const loc = (it as unknown as { getNearestLocation?: (pt: paper.Point) => { point: paper.Point } | null }).getNearestLocation?.(p);
            if (loc && loc.point.getDistance(p) <= tol * 2.2) { hedef = it; break; }
          } catch { /* */ }
        }
      }
      if (hedef && hedef.parent instanceof paper.Group && !(hedef.parent instanceof paper.Layer)) hedef = hedef.parent;
      return hedef;
    };

    // ================= SNAP MOTORU =================
    // Adaylar: nesnelerin X/Y eksenleri (köşe/kenar/merkez), düğüm uçları, sayfa kenarları,
    // daire merkezleri (kuvvetli), kağıt ızgarası. Tolerans 12px (ekran), düğüm uçları 16px.
    type SnapAday = { deger: number; guclu: boolean };
    const snapTopla = (haric: paper.Item[]): { xs: SnapAday[]; ys: SnapAday[]; noktalar: paper.Point[]; daireMerkez: paper.Point[]; nesneler: paper.Item[] } => {
      const xs: SnapAday[] = []; const ys: SnapAday[] = [];
      const noktalar: paper.Point[] = []; const daireMerkez: paper.Point[] = []; const nesneler: paper.Item[] = [];
      // sayfa kenarları + merkez (kuvvetli)
      xs.push({ deger: 0, guclu: true }, { deger: BOYUT, guclu: true }, { deger: BOYUT / 2, guclu: true });
      ys.push({ deger: 0, guclu: true }, { deger: BOYUT_H, guclu: true }, { deger: BOYUT_H / 2, guclu: true });
      for (const it of paper.project.activeLayer.children) {
        if (it.data?.gecici || haric.includes(it)) continue;
        nesneler.push(it);
        const b = it.bounds;
        // güçlü: kutu köşeleri/kenarları/merkezi; zayıf: orta noktalar
        xs.push({ deger: b.left, guclu: true }, { deger: b.right, guclu: true }, { deger: b.center.x, guclu: true }, { deger: (b.left + b.center.x) / 2, guclu: false }, { deger: (b.right + b.center.x) / 2, guclu: false });
        ys.push({ deger: b.top, guclu: true }, { deger: b.bottom, guclu: true }, { deger: b.center.y, guclu: true }, { deger: (b.top + b.center.y) / 2, guclu: false }, { deger: (b.bottom + b.center.y) / 2, guclu: false });
        noktalar.push(b.topLeft, b.topCenter, b.topRight, b.leftCenter, b.center, b.rightCenter, b.bottomLeft, b.bottomCenter, b.bottomRight);
        const yol = (p: paper.Item | paper.Path) => {
          if (p instanceof paper.Path) {
            for (const s of p.segments) { noktalar.push(s.point); xs.push({ deger: s.point.x, guclu: false }); ys.push({ deger: s.point.y, guclu: false }); }
            // daire/elips kontrolü: tek seg veya 4 seg elips -> merkez kuvvetli
            if (p.segments.length === 4 && p.closed) daireMerkez.push(p.bounds.center);
          }
        };
        yol(it as paper.Path);
        if (it instanceof paper.Group) for (const c of it.children) yol(c as paper.Path);
      }
      for (const m of daireMerkez) { xs.push({ deger: m.x, guclu: true }); ys.push({ deger: m.y, guclu: true }); noktalar.push(m); }
      return { xs, ys, noktalar, daireMerkez, nesneler };
    };
    /** bir eksen değeri için en yakın adayı bul: kuvvetli aday 2px içindeyse o kazanır */
    const snapEksen = (xv: number, adaylar: SnapAday[], tol: number): { deger: number; fark: number } | null => {
      let enZ: { deger: number; fark: number } | null = null, enG: { deger: number; fark: number } | null = null;
      for (const a of adaylar) {
        const fark = a.deger - xv, d = Math.abs(fark);
        if (d > tol) continue;
        if (a.guclu) { if (!enG || d < Math.abs(enG.fark)) enG = { deger: a.deger, fark }; }
        else if (!enZ || d < Math.abs(enZ.fark)) enZ = { deger: a.deger, fark };
      }
      if (enG && enZ) return Math.abs(enG.fark) <= Math.abs(enZ.fark) + 2 ? enG : enZ;
      return enG ?? enZ;
    };
    /** tek nokta snap'i (çizim başlangıç/bitiş, metin): X/Y bağımsız — hem nokta hem eksen */
    const snapNokta = (p: paper.Point, haric: paper.Item[] = []): paper.Point => {
      if (!snapAcikRef.current || altBasiliRef.current) { snapIzRef.current = null; snapKilavuzRef.current = { x: [], y: [] }; snapEtiketRef.current = []; return p; }
      const tol = 12 / view.zoom;
      const { xs, ys, noktalar } = snapTopla(haric);
      let x = p.x, y = p.y;
      const kilX: number[] = [], kilY: number[] = [];
      // ⚠️ desenli kağıtta desene yapışmak ÖNCELİKLİ (sayfa merkezi/kenarı gibi kuvvetli adaylar
      // grid'i ezmesin — merkez 561.5 gibi kesirli değerler "kayma" gibi görünüyordu)
      const kg = kagitRef.current;
      const desenli = kg === "noktali" || kg === "kareli" || kg === "axonometrik";
      const st = izgaraAdimRef.current, sty = kg === "axonometrik" ? st * 0.8660254 : st;
      if (desenli) {
        const tx = Math.round(p.x / st) * st, ty = Math.round(p.y / sty) * sty;
        if (Math.abs(tx - p.x) < tol) { x = tx; kilX.push(tx); }
        if (Math.abs(ty - p.y) < tol) { y = ty; kilY.push(ty); }
      }
      // nesne adayları: desenli kağıtta yalnızca ızgaradan belirgin yakınsa (4px) kazanır
      const objTol = desenli ? 4 / view.zoom : tol;
      const kx = snapEksen(p.x, xs, objTol), ky = snapEksen(p.y, ys, objTol);
      if (kx) { if (Math.abs(kx.deger - x) > 0.01) { x = kx.deger; kilX.length = 0; kilX.push(kx.deger); } }
      else if (!desenli) { /* grid yok */ }
      if (ky) { if (Math.abs(ky.deger - y) > 0.01) { y = ky.deger; kilY.length = 0; kilY.push(ky.deger); } }
      // yakın düğüm/köşe noktası: tamamen yapış (daha güçlü)
      let hedef: paper.Point | null = null; let enD = (desenli ? 5 : tol * 0.9) / view.zoom;
      for (const a of noktalar) { const d = a.getDistance(new paper.Point(x, y)); if (d < enD) { enD = d; hedef = a; } }
      if (hedef) { x = hedef.x; y = hedef.y; kilX.length = 0; kilY.length = 0; kilX.push(x); kilY.push(y); }
      snapIzRef.current = (kilX.length || kilY.length) ? new paper.Point(x, y) : null;
      snapKilavuzRef.current = { x: kilX, y: kilY };
      snapEtiketRef.current = [];
      return new paper.Point(x, y);
    };
    /**
     * Taşıma snap'i: seçili sınırın X/Y adayları diğer nesnelerin/daire merkezlerinin/sayfanın
     * adaylarına yapışır. Kılavuz çizgilerini döndürür; isimli aksiyon: delta kaydırma.
     */
    const snapTasima = (sel: paper.Item[], b: paper.Rectangle): { kayX: number; kayY: number; kilX: number[]; kilY: number[]; iz: paper.Point | null } => {
      if (!snapAcikRef.current || altBasiliRef.current) return { kayX: 0, kayY: 0, kilX: [], kilY: [], iz: null };
      const tol = 12 / view.zoom;
      const { xs, ys } = snapTopla(sel);
      // seçili sınırın adayları (sol/orta/sağ; üst/orta/alt) — her biri kendi değeri
      const kendX = [b.left, b.center.x, b.right, (b.left + b.center.x) / 2, (b.right + b.center.x) / 2];
      const kendY = [b.top, b.center.y, b.bottom, (b.top + b.center.y) / 2, (b.bottom + b.center.y) / 2];
      let kayX = 0, kayY = 0;
      const kilX: number[] = [], kilY: number[] = [];
      // ⚠️ desenli kağıtta ızgara (32px) ÖNCELİKLİ: seçili sınırın sol/üst kenarı ızgaraya yapışır
      const kg = kagitRef.current;
      const desenli = kg === "noktali" || kg === "kareli" || kg === "axonometrik";
      const st = izgaraAdimRef.current, sty = kg === "axonometrik" ? st * 0.8660254 : st;
      if (desenli) {
        const tx = Math.round(b.left / st) * st, dX = tx - b.left;
        if (Math.abs(dX) > 0.01 && Math.abs(dX) < tol) { kayX = dX; kilX.push(tx); }
        const ty = Math.round(b.top / sty) * sty, dY = ty - b.top;
        if (Math.abs(dY) > 0.01 && Math.abs(dY) < tol) { kayY = dY; kilY.push(ty); }
      }
      // nesne adayları: desenli kağıtta yalnızca ızgaradan belirgin yakınsa (4px) ezer
      const objTol = desenli ? 4 / view.zoom : tol;
      let enDX = objTol, enDY = objTol;
      for (const k of kendX) { const s = snapEksen(k, xs, objTol); if (s && Math.abs(s.fark) < enDX) { enDX = Math.abs(s.fark); if (!desenli || Math.abs(s.fark) < Math.abs(kayX)) { kayX = s.fark; } } }
      for (const k of kendY) { const s = snapEksen(k, ys, objTol); if (s && Math.abs(s.fark) < enDY) { enDY = Math.abs(s.fark); if (!desenli || Math.abs(s.fark) < Math.abs(kayY)) { kayY = s.fark; } } }
      if (kayX !== 0) { kilX.length = 0; for (const k of kendX) { const v = k + kayX; if (xs.some((a) => Math.abs(a.deger - v) < 0.01)) kilX.push(v); } }
      if (kayY !== 0) { kilY.length = 0; for (const k of kendY) { const v = k + kayY; if (ys.some((a) => Math.abs(a.deger - v) < 0.01)) kilY.push(v); } }
      // eşit aralık: seçili sınırın dışında, aynı sırada duran diğer nesnelerle boşluk eşit mi?
      const etiketler: { x: number; y: number; ust: number; alt: number }[] = [];
      {
        const diger = paper.project.activeLayer.children.filter((it) => !it.data?.gecici && it !== sel[0] && !sel.includes(it) && it.bounds.intersects(new paper.Rectangle(0, 0, BOYUT, BOYUT)));
        // yatay komşuluk: b'nin sağında / solunda kutu var mı?
        const sag = diger.filter((it) => { const o = it.bounds; return o.left >= b.right - 1 && o.top < b.bottom && o.bottom > b.top; }).sort((a, c) => a.bounds.left - c.bounds.left);
        const sol = diger.filter((it) => { const o = it.bounds; return o.right <= b.left + 1 && o.top < b.bottom && o.bottom > b.top; }).sort((a, c) => c.bounds.right - a.bounds.right);
        if (sag.length && sol.length) {
          const aK = sol[0]!.bounds.right, bK = b.left, cK = sag[0]!.bounds.left;
          const bosluk1 = bK - aK, bosluk2 = cK - b.right;
          // sol boşluk "yakın" değilse yalnız sağ boşluğu kullan: eşit ise etiket
          if (bosluk1 > 4 && bosluk2 > 4 && Math.abs(bosluk1 - bosluk2) < 10) {
            etiketler.push({ x: (aK + bK) / 2, y: b.center.y, ust: aK, alt: bK });
          }
        }
        // dikey komşuluk
        const alt = diger.filter((it) => { const o = it.bounds; return o.top >= b.bottom - 1 && o.left < b.right && o.right > b.left; }).sort((a, c) => a.bounds.top - c.bounds.top);
        const ust = diger.filter((it) => { const o = it.bounds; return o.bottom <= b.top + 1 && o.left < b.right && o.right > b.left; }).sort((a, c) => c.bounds.bottom - a.bounds.bottom);
        if (alt.length && ust.length) {
          const bK = b.top, cK = alt[0]!.bounds.top, aK = ust[0]!.bounds.bottom;
          if (bK - aK > 4 && cK - b.bottom > 4 && Math.abs((bK - aK) - (cK - b.bottom)) < 10) {
            etiketler.push({ x: b.center.x, y: (bK + cK) / 2, ust: bK, alt: cK });
          }
        }
      }
      snapEtiketRef.current = etiketler;
      // iz: çizgi kesişiminde hedef halkası (sadece snapped eksen varsa)
      let iz: paper.Point | null = null;
      if (kilX.length && kilY.length) iz = new paper.Point(kilX[0]!, kilY[0]!);
      else if (kilX.length) iz = new paper.Point(kilX[0]!, b.center.y);
      else if (kilY.length) iz = new paper.Point(b.center.x, kilY[0]!);
      return { kayX, kayY, kilX, kilY, iz };
    };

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
      if (boslukRef.current) { /* pan yok (sabit yüz) */ }
      if (aracRef.current === "select") {
        // hover geri bildirimi: imlecin altındaki öğe (tutamaçlar dahil)
        let h: paper.Item | null = null;
        let cur = "default";
        try {
          const ht = tutamGrp.hitTest(e.point, { fill: true, stroke: true, tolerance: 8 / view.zoom });
          if (ht?.item?.data?.tutam) {
            h = ht.item;
            const t = String(ht.item.data.tutam);
            cur = t === "rot" ? "grab" : (t === "tl" || t === "br") ? "nwse-resize" : "nesw-resize";
          } else {
            h = objeBul(e.point);
            if (h) cur = "pointer";
          }
        } catch { /* */ }
        hoverRef.current = h;
        cvRef.current?.style.setProperty("cursor", cur);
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
        // tutamaçlar
        const ht = tutamGrp.hitTest(p, { fill: true, stroke: true, tolerance: 8 / z });
        if (ht?.item?.data?.tutam) {
          tutamAd = String(ht.item.data.tutam);
          const tb = topBounds();
          if (tb) tutamRef.current = { b: tb.clone(), kx: 1, ky: 1 };
          return;
        }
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
        // Şekil Oluşturucu (Inkscape/Illustrator mantığı): seçili 2+ kapalı şekilde
        // tıklanan bölgedeki şekiller birleşir; Alt+tıkla → kesişim bölgesini çıkar
        const secili = (seciliRef.current.length ? seciliRef.current : paper.project.activeLayer.children).filter((x) => (x instanceof paper.Path || x instanceof paper.CompoundPath) && !x.data?.gecici) as paper.Path[];
        const icinde = secili.filter((it) => {
          try { return (it as unknown as { contains?: (pt: paper.Point) => boolean }).contains?.(p) ?? false; } catch { return false; }
        });
        if (icinde.length >= 2) {
          try {
            if (altBasiliRef.current) {
              // kesişim bölgesini hepsinden çıkar
              const kes = icinde[0]!.clone({ insert: false }) as paper.Path;
              let k: paper.Path = kes;
              for (const s of icinde.slice(1)) { const n = k.intersect(s, { insert: false }) as paper.Path; if (n) k = n; }
              if (k && k !== kes) kes.remove();
              for (const s of icinde) { try { s.subtract(k, { insert: true }); } catch { /* */ } }
              try { k.remove(); } catch { /* */ }
              secimYenile(); tutamCiz(); kaydetGecmis(); kaydetBelge();
            } else {
              // birleştir (union), orijinalleri kaldır, birleşik sonucu seç
              let b: paper.Path = icinde[0]!;
              try {
                for (const s of icinde.slice(1)) { const n = b.unite(s, { insert: false }) as paper.Path; if (n) b = n; }
              } catch { /* */ }
              if (b && !icinde.includes(b)) {
                b.strokeColor = icinde[0]!.strokeColor; b.strokeWidth = icinde[0]!.strokeWidth;
                if (icinde[0]!.fillColor) b.fillColor = icinde[0]!.fillColor;
              }
              // birleşik sonuç projeye eklenmemiş olabilir (insert:false) — ekle
              if (b && !b.parent) paper.project.activeLayer.addChild(b);
              for (const s of icinde) { try { s.remove(); } catch { /* */ } }
              seciliRef.current = seciliRef.current.filter((x) => !icinde.includes(x as unknown as paper.Path));
              if (b) seciliRef.current = [b, ...seciliRef.current];
              secimYenile(); tutamCiz(); kaydetGecmis(); kaydetBelge();
            }
          } catch (er) { console.error("bina", er); }
        }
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
        if (tutamAd && tutamRef.current) {
          const o = tutamRef.current; // { b: Rectangle, kx, ky }
          if (tutamAd === "rot") {
            // döndürme: sınır merkezi etrafında, 5° adım (Shift → 1°)
            const merkez = o.b.center;
            const aci = Math.atan2(p.y - merkez.y, p.x - merkez.x);
            const derece = ((aci * 180) / Math.PI) + 90; // tutamak üstte başlar
            const adim = shiftBasiliRef.current ? 1 : 5;
            const yuv = Math.round(derece / adim) * adim;
            const fark = yuv - (o.aciSon ?? 0);
            if (Math.abs(fark) >= 0.01) {
              seciliRef.current.forEach((it) => { try { it.rotate(fark, merkez); } catch { /* */ } });
              o.aciSon = yuv;
              kaydetBelge();
            }
            tutamCiz();
            return;
          }
          // boyutlandırmada kenar snap'i: desenli kağıtta izgaraya (öncelikli), ayrıca nesnelere
          let px = p.x, py = p.y;
          const kilX: number[] = [], kilY: number[] = [];
          if (snapAcikRef.current && !altBasiliRef.current) {
            const sel = seciliRef.current.filter((x) => Boolean((x as { parent?: unknown }).parent));
            const c = snapTopla(sel);
            const tol = 12 / view.zoom;
            const kg = kagitRef.current;
            const desenli = kg === "noktali" || kg === "kareli" || kg === "axonometrik";
            const st = izgaraAdimRef.current, sty = kg === "axonometrik" ? st * 0.8660254 : st;
            if (desenli) {
              const tx = Math.round(p.x / st) * st, ty = Math.round(p.y / sty) * sty;
              if (Math.abs(tx - p.x) < tol) { px = tx; kilX.push(tx); }
              if (Math.abs(ty - p.y) < tol) { py = ty; kilY.push(ty); }
            }
            // nesne adayları: desenli kağıtta yalnızca 4px içindeyse grid'i ezer
            const objTol = desenli ? 4 / view.zoom : tol;
            const sx = snapEksen(p.x, c.xs, objTol), sy = snapEksen(p.y, c.ys, objTol);
            if (sx && Math.abs(sx.deger - px) > 0.01) { px = sx.deger; kilX.length = 0; kilX.push(sx.deger); }
            if (sy && Math.abs(sy.deger - py) > 0.01) { py = sy.deger; kilY.length = 0; kilY.push(sy.deger); }
          }
          const fw = Math.max(0.05, (tutamAd === "tl" || tutamAd === "bl" ? (o.b.right - px) : (px - o.b.left)) / Math.max(1, o.b.width));
          const fh = Math.max(0.05, (tutamAd === "tl" || tutamAd === "tr" ? (o.b.bottom - py) : (py - o.b.top)) / Math.max(1, o.b.height));
          // Shift: oran kilidi (genişlik/yükseklik aynı oranda)
          let fwS = fw, fhS = fh;
          if (shiftBasiliRef.current) { const k = Math.max(fw, fh); fwS = k; fhS = k; }
          const kx = fwS / o.kx, ky = fhS / o.ky;
          // karşı köşe sabit kalır (kenar tutamağı sürüklerken karşı taraf oynamasın)
          const karsi = new paper.Point((tutamAd === "tl" || tutamAd === "bl") ? o.b.right : o.b.left, (tutamAd === "tl" || tutamAd === "tr") ? o.b.bottom : o.b.top);
          seciliRef.current.forEach((it) => { try { it.scale(kx, ky, karsi); } catch { /* */ } });
          o.kx = fwS; o.ky = fhS;
          // ölçekleme sonrası sınır kaymış olabilir: tutamları doğru yerde göster
          // (o.b sabit — hedef oran o.b'ye göre; karşı köşe sabit olduğu için hizalama korunur)
          snapKilavuzRef.current = { x: kilX, y: kilY };
          snapIzRef.current = null; snapEtiketRef.current = [];
          tutamCiz(); kaydetBelge();
          return;
        }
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
      if (tutamAd) { tutamAd = null; tutamRef.current = null; kaydetGecmis(); kaydetBelge(); return; }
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

    const kd = (e: KeyboardEvent) => {
      if (e.key === "Alt") { altBasiliRef.current = true; return; }
      if (e.key === "Shift") { shiftBasiliRef.current = true; }
      const tg = (e.target as HTMLElement | null)?.tagName ?? "";
      if (tg === "INPUT" || tg === "TEXTAREA" || tg === "SELECT") return;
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
      if (k === "escape") { tutamAd = null; seciliRef.current = []; secimYenile(); return; }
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
      } catch { /* */ }
      seciliRef.current = [];
      setYukleniyor(false);
    }, 120);
    return () => window.clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acikSayfaId, acikDefterId, acikDefter?.boyut]);

  // --- gunluk kaydet (800ms) — arka planda sessiz
  useEffect(() => {
    if (!acikSayfaId) return;
    const id = window.setInterval(() => {
      try {
        const [did, sid] = aktifIdRef.current.split("|");
        if (did && sid && acikYaprakId) Dref.current.yuzYaz(did, acikYaprakId, acikYuz ?? "on", jsonAl());
      } catch { /* */ }
    }, 800);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acikSayfaId]);

  // noktali izgara overlay + lastik kutu
  useEffect(() => {
    const k = izgaraRef.current; if (!k) return;
    let raf = 0; let iptal = false;
    const ciz = () => {
      if (iptal) return;
      const host = kapRef.current;
      if (host && (k.width !== host.clientWidth || k.height !== host.clientHeight)) { k.width = host.clientWidth; k.height = host.clientHeight; }
      const g = k.getContext("2d");
      if (g) {
        g.clearRect(0, 0, k.width, k.height);
        try {
          const v = paper.view;
          const kg = kagitRef.current;
          const step = izgaraAdimRef.current * v.zoom;
          const o = v.projectToView(new paper.Point(0, 0));
          if (kg === "noktali") {
            if (step >= 8) {
              const x0 = ((o.x % step) + step) % step, y0 = ((o.y % step) + step) % step;
              g.fillStyle = "rgba(0,0,0,0.18)";
              for (let x = x0; x < k.width; x += step) for (let y = y0; y < k.height; y += step) g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
            }
          } else if (kg === "kareli") {
            if (step >= 6) {
              const x0 = ((o.x % step) + step) % step, y0 = ((o.y % step) + step) % step;
              g.strokeStyle = "rgba(0,0,0,0.07)"; g.lineWidth = 1;
              g.beginPath();
              for (let x = x0; x < k.width; x += step) { g.moveTo(Math.round(x) + 0.5, 0); g.lineTo(Math.round(x) + 0.5, k.height); }
              for (let y = y0; y < k.height; y += step) { g.moveTo(0, Math.round(y) + 0.5); g.lineTo(k.width, Math.round(y) + 0.5); }
              g.stroke();
            }
          } else if (kg === "cizgili") {
            if (step >= 6) {
              const y0 = ((o.y % step) + step) % step;
              g.strokeStyle = "rgba(0,0,0,0.10)"; g.lineWidth = 1;
              g.beginPath();
              for (let y = y0; y < k.height; y += step) { g.moveTo(0, Math.round(y) + 0.5); g.lineTo(k.width, Math.round(y) + 0.5); }
              g.stroke();
            }
          } else if (kg === "axonometrik") {
            // izometrik noktalı kağıt: satır aralığı step*√3/2, satırlar kaydırmalı (step/2)
            if (step >= 10) {
              const dy = step * 0.8660254;
              const x0 = ((o.x % step) + step) % step;
              const y0 = ((o.y % dy) + dy) % dy;
              g.fillStyle = "rgba(0,0,0,0.22)";
              for (let y = y0 - dy; y < k.height + dy; y += dy) {
                const satir = Math.round((y + o.y) / dy);
                const kaydir = ((satir % 2) + 2) % 2 === 0 ? 0 : step / 2;
                for (let x = x0 - step + kaydir; x < k.width + step; x += step) {
                  if (x >= -1 && y >= -1) g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
                }
              }
            }
          }
          // okul defteri kenar çizgisi: zımba/cilt tarafında dikey kırmızı marj çizgisi
          // (ön yüz → sol kenar, arka yüz → sağ kenar — kitap çevrildiğinde cilt hep aynı yerde kalır)
          {
            const kenar = 26 * v.zoom;
            if (kenar > 4) {
              const p0 = v.projectToView(new paper.Point(0, 0));
              const p1 = v.projectToView(new paper.Point(BOYUT, BOYUT_H));
              const sol = acikYuz !== "arka";
              const xCizgi = sol ? p0.x + kenar : p1.x - kenar;
              g.save(); g.strokeStyle = "rgba(224,90,90,0.75)"; g.lineWidth = 1;
              g.beginPath(); g.moveTo(Math.round(xCizgi) + 0.5, p0.y); g.lineTo(Math.round(xCizgi) + 0.5, p1.y); g.stroke(); g.restore();
            }
          }
          // snap göstergesi: hedef nokta çarpı + halka
          if (snapIzRef.current) {
            const sp = v.projectToView(snapIzRef.current);
            g.save();
            g.strokeStyle = "#ff2d78"; g.lineWidth = 1.6;
            g.beginPath(); g.arc(sp.x, sp.y, 7, 0, Math.PI * 2); g.stroke();
            g.beginPath(); g.moveTo(sp.x - 9, sp.y); g.lineTo(sp.x + 9, sp.y); g.moveTo(sp.x, sp.y - 9); g.lineTo(sp.x, sp.y + 9); g.stroke();
            g.restore();
          }
          // snap kılavuz çizgileri: birden fazla eksen olabilir (dikey x'ler, yatay y'ler)
          {
            const kl = snapKilavuzRef.current;
            g.save(); g.strokeStyle = "#ff2d78"; g.lineWidth = 1; g.setLineDash([4, 4]);
            for (const xv of kl.x) {
              const vx = v.projectToView(new paper.Point(xv, 0)).x;
              g.beginPath(); g.moveTo(Math.round(vx) + 0.5, 0); g.lineTo(Math.round(vx) + 0.5, k.height); g.stroke();
            }
            for (const yv of kl.y) {
              const vy = v.projectToView(new paper.Point(0, yv)).y;
              g.beginPath(); g.moveTo(0, Math.round(vy) + 0.5); g.lineTo(k.width, Math.round(vy) + 0.5); g.stroke();
            }
            g.restore();
          }
          // eşit aralık etiketleri (boşluk ölçüsü)
          for (const et of snapEtiketRef.current) {
            const a = v.projectToView(new paper.Point(et.x, et.y));
            g.save();
            g.fillStyle = "#ff2d78";
            g.beginPath(); g.arc(a.x, a.y, 2.5, 0, Math.PI * 2); g.fill();
            g.restore();
          }
          if (kutuRef.current) {
            const kk = kutuRef.current;
            const a = v.projectToView(new paper.Point(kk.x0, kk.y0)), b = v.projectToView(new paper.Point(kk.x1, kk.y1));
            g.save();
            g.setLineDash([5, 4]);
            g.strokeStyle = "#4a7fc0"; g.lineWidth = 1.2;
            g.fillStyle = "rgba(74,127,192,0.08)";
            g.beginPath(); g.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
            g.fill(); g.stroke(); g.restore();
          }
          // seçili öğelerin çerçevesi (mavi kesikli) — dolgusuz şekilde nerede olduğu görünsün
          {
            const sel = seciliRef.current.filter((x) => Boolean((x as { parent?: unknown }).parent));
            if (sel.length) {
              let bb: paper.Rectangle | null = null;
              for (const it of sel) { try { bb = bb ? bb.unite(it.bounds) : it.bounds.clone(); } catch { /* */ } }
              if (bb) {
                const a = v.projectToView(bb.topLeft), b = v.projectToView(bb.bottomRight);
                g.save(); g.strokeStyle = "#4a7fc0"; g.lineWidth = 1.2; g.setLineDash([6, 4]);
                g.strokeRect(Math.round(a.x) + 0.5, Math.round(a.y) + 0.5, Math.round(b.x - a.x), Math.round(b.y - a.y));
                g.restore();
              }
            }
          }
          // hover önizleme: imlecin altındaki şekil (seçili değilse) açık mavi kesikli kutu
          {
            const hv = hoverRef.current;
            const sel = seciliRef.current;
            let hedef: paper.Item | null = hv;
            if (hedef && (sel.includes(hedef) || (hedef.parent && sel.includes(hedef.parent)))) hedef = null;
            if (hedef && !hedef.data?.gecici && !(hedef instanceof paper.Group)) {
              try {
                const b = hedef.bounds;
                const a = v.projectToView(b.topLeft), bb = v.projectToView(b.bottomRight);
                g.save(); g.strokeStyle = "rgba(74,127,192,0.55)"; g.lineWidth = 1; g.setLineDash([4, 3]);
                g.strokeRect(Math.round(a.x) + 0.5, Math.round(a.y) + 0.5, Math.round(bb.x - a.x), Math.round(bb.y - a.y));
                g.restore();
              } catch { /* */ }
            }
          }
        } catch { /* */ }
      }
      raf = requestAnimationFrame(ciz);
    };
    raf = requestAnimationFrame(ciz);
    return () => { iptal = true; cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acikSayfaId]);

  /** projeyi JSON'a cevir — seçim tutamaç grubu hariç (kayda girmesin) */
  function jsonAl(): string {
    const tg = tutamGrpRef.current;
    let eklendi = false;
    try { if (tg && tg.parent) { tg.remove(); eklendi = true; } } catch { /* */ }
    try { return paper.project.exportJSON(); } finally { try { if (eklendi && tg) paper.project.activeLayer.addChild(tg); } catch { /* */ } }
  }
  function aracSec(a: Arac) {
    setArac(a); aracRef.current = a;
    hoverRef.current = null;
    cvRef.current?.style.setProperty("cursor", a === "select" ? "default" : "crosshair");
  }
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
  /** yuz icerigi + onizleme anlik kaydet (yuz degistirirken / bitirirken) */
  function kaydetYuzSonrasi() {
    if (!acikDefterId || !acikYaprakId) return;
    try {
      const veri = jsonAl();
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
    (paper.view as unknown as { __secimYenile?: () => void }).__secimYenile?.();
  }
  /** z sırası: seçiliyi öne getir / arkaya gönder */
  function zSira(yon: "one" | "arka") {
    seciliRef.current.forEach((it) => { try { if (yon === "one") it.bringToFront(); else it.sendToBack(); } catch { /* */ } });
    (paper.view as unknown as { __kaydet?: () => void }).__kaydet?.();
  }
  /** seçilileri panoya kopyala (exportJSON çıktısı) */
  function kopyala() {
    const sel = seciliRef.current.filter((x) => Boolean((x as { parent?: unknown }).parent));
    if (!sel.length) return;
    try {
      const cocuklar = sel.map((it) => { try { return it.exportJSON({ asString: false } as unknown as { asString: boolean }); } catch { return null; } }).filter(Boolean);
      panoRef.current = JSON.stringify([["Layer", { applyMatrix: true, children: cocuklar }]]);
    } catch { /* */ }
  }
  /** panodan yapıştır (12px kaydırılmış, seçili olur) */
  function yapistir() {
    if (!panoRef.current) return;
    try {
      const dizi = JSON.parse(panoRef.current) as unknown;
      paper.project.importJSON(dizi as unknown as string);
      const yeniKatman = paper.project.layers[paper.project.layers.length - 1];
      if (!yeniKatman) return;
      const akt = paper.project.activeLayer;
      const sec: paper.Item[] = [];
      for (const c of [...yeniKatman.children]) {
        try {
          c.translate(new paper.Point(12, 12));
          const son = akt.children[akt.children.length - 1];
          if (son) c.insertAbove(son); else akt.addChild(c);
          sec.push(c);
        } catch { /* */ }
      }
      try { if (yeniKatman !== akt) yeniKatman.remove(); } catch { /* */ }
      seciliRef.current = sec;
      yeniRef.current();
      (paper.view as unknown as { __kaydet?: () => void }).__kaydet?.();
    } catch { /* */ }
  }
  /** kağıt türünü sıradaki türe geçir */
  function kagitDegistir() {
    if (!acikDefterId || !acikYaprakId || !duzYuz) return;
    const k = (duzYuz.s.kagit ?? "noktali") as Kagit;
    const yeni = KAGIT_SIRA[(KAGIT_SIRA.indexOf(k) + 1) % KAGIT_SIRA.length]!;
    D.yuzKagit(acikDefterId, acikYaprakId, acikYuz ?? "on", yeni);
  }
  // ============ KITAPLIK (raf: dikey kitaplar, sırt ekrana bakar) ============
  if (!acikDefterId) {
    const form = defterForm;
    return (
      <div className="geo-edit geo-svgedit geo-defter geo-raf">
        <div className="geo-raf-ust">
          <BookOpen size={16} />
          <span>Kitaplık</span>
          <span className="geo-raf-not">Bir deftere tıkla, kapağını aç. Sağ tık: işlemler.</span>
          <span style={{ flex: 1 }} />
          <button type="button" className="geo-raf-yeni" onClick={() => setDefterForm({ ad: "", aciklama: "", renk: PALETTE[1]!, boyut: "A4", desen: "noktali", izgara: "orta", yaprak: MIN_YAPRAK })}><Plus size={15} /> Yeni defter</button>
        </div>
        <div className="geo-raf-alan" onClick={() => setRafMenu(null)}>
          <div className="geo-raf-icerik">
            {D.defterler.map((d) => (
              <button key={d.id} type="button" className="geo-raf-kitap" style={{ background: d.renk, height: 220 + Math.min(140, d.yapraklar.length * 16) }}
                data-boyut={d.boyut ?? "A4"} data-desen={d.desen ?? "noktali"}
                onClick={() => { setAcikDefterId(d.id); setKapakAcik(false); setKapakYuz("on"); setYayKonum(0); setDuzenlenen(null); }}
                onContextMenu={(e) => { e.preventDefault(); setRafMenu({ defterId: d.id, x: e.clientX, y: e.clientY }); }}
                title={`${d.ad} · ${d.yapraklar.length} yaprak · ${d.boyut ?? "A4"} · ${KAGIT_AD[d.desen ?? "noktali"]}`}>
                <span className="geo-raf-sirt-ic">
                  <span className="geo-raf-sirt-ad">{d.ad}</span>
                  <span className="geo-raf-sirt-sayi">{d.yapraklar.length * 2}</span>
                </span>
              </button>
            ))}
            {D.defterler.length === 0 && (
              <div className="geo-raf-bos">Henüz defter yok — <b>+ Yeni defter</b> ile başla.</div>
            )}
          </div>
          <div className="geo-raf-tahta" />
        </div>

        {/* sağ tık menüsü */}
        {rafMenu && (() => {
          const d = D.defterler.find((x) => x.id === rafMenu.defterId);
          if (!d) return null;
          const kapat = () => setRafMenu(null);
          return (
            <div className="geo-raf-menu" style={{ left: rafMenu.x, top: rafMenu.y }} onMouseDown={(e) => e.stopPropagation()}>
              <button type="button" onClick={() => { setRafYenidenAd({ defterId: d.id, ad: d.ad }); kapat(); }}>Yeniden adlandır</button>
              <hr />
              <button type="button" className="tehlike" onClick={() => { if (confirm(`"${d.ad}" defteri silinsin mi?`)) D.defterSil(d.id); kapat(); }}>Defteri sil</button>
            </div>
          );
        })()}

        {/* yeniden adlandırma */}
        {rafYenidenAd && (
          <div className="geo-raf-modal" onClick={() => setRafYenidenAd(null)}>
            <form className="geo-raf-kart" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); const y = rafYenidenAd.ad.trim(); if (y) D.defterAd(rafYenidenAd.defterId, y); setRafYenidenAd(null); }}>
              <h3>Defteri yeniden adlandır</h3>
              <label>Ad<input autoFocus value={rafYenidenAd.ad} onChange={(e) => setRafYenidenAd({ ...rafYenidenAd, ad: e.target.value })} maxLength={40} /></label>
              <div className="geo-raf-form-btn">
                <button type="button" className="geo-df-geri-btn" onClick={() => setRafYenidenAd(null)}>Vazgeç</button>
                <button type="submit" className="geo-df-bitir">Tamam</button>
              </div>
            </form>
          </div>
        )}

        {/* yeni defter formu */}
        {form && (
          <div className="geo-raf-modal" onClick={() => setDefterForm(null)}>
            <form className="geo-raf-kart" onClick={(e) => e.stopPropagation()} onSubmit={(e) => {
              e.preventDefault();
              D.defterEkle({ ad: form.ad, aciklama: form.aciklama, renk: form.renk, boyut: form.boyut, desen: form.desen, izgara: form.izgara, yaprakSayisi: form.yaprak });
              setDefterForm(null);
            }}>
              <h3>Yeni defter</h3>
              <label>Ad<input autoFocus value={form.ad} placeholder={`Defter ${D.defterler.length + 1}`} onChange={(e) => setDefterForm({ ...form, ad: e.target.value })} maxLength={40} /></label>
              <label>Açıklama (kapak alt yazısı)<input value={form.aciklama} placeholder="isteğe bağlı" onChange={(e) => setDefterForm({ ...form, aciklama: e.target.value })} maxLength={60} /></label>
              <div className="geo-raf-form-satir">
                <div>
                  <span className="geo-raf-form-lbl">Renk</span>
                  <div className="geo-raf-form-renkler">
                    {PALETTE.map((c) => (
                      <button key={c} type="button" className="geo-df-renk" style={{ background: c }} data-on={form.renk === c ? 1 : 0}
                        title={`Renk ${c}`} aria-label={`Renk ${c}`} onClick={() => setDefterForm({ ...form, renk: c })} />
                    ))}
                  </div>
                </div>
                <div>
                  <span className="geo-raf-form-lbl">Boyut</span>
                  <div className="geo-raf-form-sec">
                    {(["A4", "A5"] as Boyut[]).map((b) => (
                      <button key={b} type="button" data-on={form.boyut === b ? 1 : 0} onClick={() => setDefterForm({ ...form, boyut: b })}>{BOYUTLAR[b].ad}</button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="geo-raf-form-satir">
                <div>
                  <span className="geo-raf-form-lbl">Yaprak deseni</span>
                  <div className="geo-raf-form-sec">
                    {KAGIT_SIRA.map((k) => (
                      <button key={k} type="button" data-on={form.desen === k ? 1 : 0} onClick={() => setDefterForm({ ...form, desen: k })}>{KAGIT_AD[k]}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="geo-raf-form-lbl">Desen boyutu</span>
                  <div className="geo-raf-form-sec">
                    {IZGARA_SIRA.map((z) => (
                      <button key={z} type="button" data-on={form.izgara === z ? 1 : 0} onClick={() => setDefterForm({ ...form, izgara: z })}>{IZGARA_AD[z]} ({IZGARA_ADIM[z]}px)</button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="geo-raf-form-lbl">Yaprak sayısı (min {MIN_YAPRAK})</span>
                  <input type="number" min={MIN_YAPRAK} max={40} value={form.yaprak} onChange={(e) => setDefterForm({ ...form, yaprak: Math.max(MIN_YAPRAK, Math.min(40, Number(e.target.value) || MIN_YAPRAK)) })} />
                </div>
              </div>
              <p className="geo-raf-form-not">Boyut, desen ve yaprak sayısı defter oluşturulunca değiştirilemez.</p>
              <div className="geo-raf-form-btn">
                <button type="button" className="geo-df-geri-btn" onClick={() => setDefterForm(null)}>Vazgeç</button>
                <button type="submit" className="geo-df-bitir">Oluştur</button>
              </div>
            </form>
          </div>
        )}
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
    if (yIdx < yaySayisi - 1) { setYayKonum(yIdx + 1); setDuzenlenen(null); return; }
    setKapakAcik(false); setKapakYuz("arka"); setDuzenlenen(null);
  };
  const geriTikla = () => {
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
        ) : sayfalar.length === 0 ? (
          <div className="geo-df-bos">Defter boş — yeni yaprak ekle.</div>
        ) : (
          <>
            <button type="button" className="geo-df-ok" aria-label="Önceki yay" onClick={geriTikla}><ChevronLeft size={22} /></button>
            <div className="geo-df-kasa" style={{ background: acikDefter?.renk ?? "#4a7fc0" }}>
              <div className="geo-df-kasa-sirt" />
              <div className={`geo-df-acilis ${tekSayfa ? "geo-df-acilis-tek" : ""}`} style={{ aspectRatio: `${2 * BOYUT} / ${BOYUT_H}` }}>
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
              <button type="button" className="geo-tool" title="Yapıştırma (snap) — Aç/Kapa" aria-label="Yapıştırma" data-on={snapAcik ? 1 : 0}
                onClick={() => setSnapAcik((v) => !v)}><Magnet size={15} /></button>
              <button type="button" className="geo-tool geo-df-kagit" title={`Kağıt: ${KAGIT_AD[(duzYuz?.s.kagit ?? acikDefter?.desen ?? "noktali") as Kagit]} — tıkla, değiştir`} aria-label="Kağıt türü"
                onClick={kagitDegistir}><span className="geo-df-yaz">{((duzYuz?.s.kagit ?? acikDefter?.desen ?? "noktali") === "noktali" ? "⋮" : ((duzYuz?.s.kagit ?? acikDefter?.desen) === "kareli" ? "▦" : ((duzYuz?.s.kagit ?? acikDefter?.desen) === "cizgili" ? "≡" : ((duzYuz?.s.kagit ?? acikDefter?.desen) === "axonometrik" ? "◈" : "▢"))))}</span></button>
            </div>
            <div className="geo-df-aracgrup">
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
                <button type="button" className="geo-tool" title="Kopyala (Ctrl+C)" aria-label="Kopyala" onClick={() => kopyala()}><span className="geo-df-yaz">⧉</span></button>
                <button type="button" className="geo-tool" title="Yapıştır (Ctrl+V)" aria-label="Yapıştır" onClick={() => yapistir()}><span className="geo-df-yaz">📋</span></button>
                <button type="button" className="geo-tool" title="Öne getir" aria-label="Öne getir" onClick={() => zSira("one")}><span className="geo-df-yaz">↑</span></button>
                <button type="button" className="geo-tool" title="Arkaya gönder" aria-label="Arkaya gönder" onClick={() => zSira("arka")}><span className="geo-df-yaz">↓</span></button>
              </div>
            )}
            {secim && secim.adet >= 2 && (
              <div className="geo-df-aracgrup">
                <button type="button" className="geo-tool" title="Sola hizala" aria-label="Sola hizala" onClick={() => hizala("sol")}><span className="geo-df-yaz">⇤</span></button>
                <button type="button" className="geo-tool" title="Yatay ortala" aria-label="Yatay ortala" onClick={() => hizala("ortaY")}><span className="geo-df-yaz">⇔</span></button>
                <button type="button" className="geo-tool" title="Sağa hizala" aria-label="Sağa hizala" onClick={() => hizala("sag")}><span className="geo-df-yaz">⇥</span></button>
                <button type="button" className="geo-tool" title="Üste hizala" aria-label="Üste hizala" onClick={() => hizala("ust")}><span className="geo-df-yaz">⤒</span></button>
                <button type="button" className="geo-tool" title="Dikey ortala" aria-label="Dikey ortala" onClick={() => hizala("ortaX")}><span className="geo-df-yaz">⇕</span></button>
                <button type="button" className="geo-tool" title="Alta hizala" aria-label="Alta hizala" onClick={() => hizala("alt")}><span className="geo-df-yaz">⤓</span></button>
              </div>
            )}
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
