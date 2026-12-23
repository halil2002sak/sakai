// studio.tsx - Sakai Studio: monocolor tasarim uygulamasi (vektor sekiller, metin, katmanlar, ozellikler, SVG/PNG disa aktarma).
// AI Chat, gateway uzerinden studio_* araclariyla belgeyi dogrudan degistirebilir (studio.apply inbox olayi).
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  Button,
  ChevronDownIcon,
  ChevronUpIcon,
  CircleIcon,
  cn,
  CopyIcon,
  DownloadIcon,
  FolderOpenIcon,
  Grid3x3Icon,
  IconButton,
  Input,
  LayersIcon,
  MinusIcon,
  MousePointer2Icon,
  PanelLeftIcon,
  PanelRightIcon,
  PenToolIcon,
  RedoIcon,
  SaveIcon,
  ScanIcon,
  Separator,
  SquareIcon,
  Text,
  TrashIcon,
  TypeIcon,
  UndoIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "monocolor/react";
import { appsApi } from "./api";
import {
  STUDIO_PALET,
  studioAl,
  studioDinle,
  studioDosyaAl,
  studioDosyaYaz,
  studioNormalize,
  studioUzakUygula,
  studioYaz,
  studioYeniId,
  type StudioDoc,
  type StudioFont,
  type StudioOge,
} from "./studio-state";
import { svgDenDoc } from "./studio-svg";
import { winApi } from "./win";
import { Secim } from "./ui";
import { tonPaleti } from "./theme";
import { booleanHesapla, type BooleanIslem } from "./studio-boolean";
import { ustKatmanAyarla } from "./overlay-layer";

type Arac = "select" | "rect" | "ellipse" | "line" | "text" | "pen";
const IZGARA = 20;

const FONT_CSS: Record<StudioFont, string> = {
  sans: "var(--font-sans)",
  serif: "var(--font-serif)",
  mono: "var(--font-mono)",
};

const FONT_EXPORT: Record<StudioFont, string> = {
  sans: "Inter, Segoe UI, sans-serif",
  serif: "Source Serif 4, Georgia, serif",
  mono: "JetBrains Mono, Consolas, monospace",
};

const RENK_SINIF: Record<string, string> = {
  "var(--color-black-2)": "bg-black-2",
  "var(--color-black-6)": "bg-black-6",
  "var(--color-gray-2)": "bg-gray-2",
  "var(--color-gray-4)": "bg-gray-4",
  "var(--color-gray-6)": "bg-gray-6",
  "var(--color-white-2)": "bg-white-2",
  "var(--color-white-6)": "bg-white-6",
  "var(--color-blue-3)": "bg-blue-3",
  "var(--color-red-3)": "bg-red-3",
  "var(--color-green-3)": "bg-green-3",
  "var(--color-amber-3)": "bg-amber-3",
  "var(--color-violet-3)": "bg-violet-3",
};

function cozRenk(deger: string | undefined): string {
  if (!deger || deger === "transparent") return "transparent";
  const m = /^var\((--[\w-]+)\)$/.exec(deger.trim());
  if (!m) return deger;
  const v = getComputedStyle(document.documentElement).getPropertyValue(m[1]!).trim();
  return v || "#000000";
}

function ogeKutu(e: StudioOge): { x: number; y: number; w: number; h: number } | null {
  if (e.type === "rect" || e.type === "ellipse") {
    return { x: e.x ?? 0, y: e.y ?? 0, w: e.w ?? 0, h: e.h ?? 0 };
  }
  if (e.type === "text") {
    const size = e.size ?? 32;
    const metin = e.text ?? "";
    const satirlar = metin.split("\n");
    const en = Math.max(size * 0.5, ...satirlar.map((s) => s.length * size * 0.56));
    return { x: e.x ?? 0, y: e.y ?? 0, w: en, h: size * 1.16 * satirlar.length };
  }
  if (e.type === "line") {
    const x1 = e.x1 ?? 0;
    const y1 = e.y1 ?? 0;
    const x2 = e.x2 ?? 0;
    const y2 = e.y2 ?? 0;
    return { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
  }
  if (e.type === "path" && e.x !== undefined && e.y !== undefined && e.w !== undefined && e.h !== undefined) {
    return { x: e.x, y: e.y, w: e.w, h: e.h };
  }
  return null;
}

function ogeEtiket(e: StudioOge): string {
  if (e.name) return e.name;
  if (e.type === "text") return (e.text ?? "").trim().slice(0, 24) || "Text";
  if (e.type === "rect") return "Rectangle";
  if (e.type === "ellipse") return "Ellipse";
  if (e.type === "line") return "Line";
  return "Path";
}

function OgeSvg({ e }: { e: StudioOge }) {
  const op = e.opacity ?? 1;
  const sw = e.strokeWidth ?? 0;
  const dolgu = e.fill && e.fill !== "transparent" ? e.fill : "none";
  const cizgi = e.stroke && e.stroke !== "transparent" ? e.stroke : "none";
  let icerik: ReactNode = null;
  if (e.type === "rect") {
    icerik = (
      <rect
        data-el-id={e.id}
        x={e.x ?? 0}
        y={e.y ?? 0}
        width={Math.max(0, e.w ?? 0)}
        height={Math.max(0, e.h ?? 0)}
        rx={e.radius ?? 0}
        fill={dolgu}
        stroke={sw > 0 ? cizgi : "none"}
        strokeWidth={sw}
        opacity={op}
      />
    );
  } else if (e.type === "ellipse") {
    icerik = (
      <ellipse
        data-el-id={e.id}
        cx={(e.x ?? 0) + (e.w ?? 0) / 2}
        cy={(e.y ?? 0) + (e.h ?? 0) / 2}
        rx={Math.max(0, (e.w ?? 0) / 2)}
        ry={Math.max(0, (e.h ?? 0) / 2)}
        fill={dolgu}
        stroke={sw > 0 ? cizgi : "none"}
        strokeWidth={sw}
        opacity={op}
      />
    );
  } else if (e.type === "line") {
    icerik = (
      <line
        data-el-id={e.id}
        x1={e.x1 ?? 0}
        y1={e.y1 ?? 0}
        x2={e.x2 ?? 0}
        y2={e.y2 ?? 0}
        stroke={e.stroke && e.stroke !== "transparent" ? e.stroke : "var(--color-black-2)"}
        strokeWidth={sw || 3}
        strokeLinecap="round"
        opacity={op}
      />
    );
  } else if (e.type === "text") {
    icerik = (
      <text
        data-el-id={e.id}
        x={e.x ?? 0}
        y={e.y ?? 0}
        fill={dolgu}
        opacity={op}
        dominantBaseline="hanging"
        style={{
          fontFamily: FONT_CSS[e.font ?? "sans"],
          fontSize: e.size ?? 32,
          fontWeight: e.weight ?? 500,
          whiteSpace: "pre",
        }}
      >
        {e.text ?? ""}
      </text>
    );
  } else if (e.type === "path") {
    const bw = e.bw ?? e.w ?? 1;
    const bh = e.bh ?? e.h ?? 1;
    const sx = (e.w ?? bw) / Math.max(0.0001, bw);
    const sy = (e.h ?? bh) / Math.max(0.0001, bh);
    icerik = (
      <path
        data-el-id={e.id}
        transform={`translate(${e.x ?? 0} ${e.y ?? 0}) scale(${sx} ${sy})`}
        d={e.d ?? ""}
        fill={dolgu}
        stroke={cizgi}
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={op}
      />
    );
  }
  if (!icerik) return null;
  const rot = e.rotation ?? 0;
  const k = ogeKutu(e);
  if (!rot || !k) return <>{icerik}</>;
  return <g transform={`rotate(${rot} ${k.x + k.w / 2} ${k.y + k.h / 2})`}>{icerik}</g>;
}

function RenkSecici(props: {
  etiket: string;
  deger: string;
  onChange: (v: string) => void;
  izinVerYok?: boolean;
}) {
  const { etiket, deger, onChange } = props;
  return (
    <div className="flex flex-col gap-1.5">
      <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
        {etiket}
      </Text>
      <div className="grid grid-cols-8 gap-1.5">
        {STUDIO_PALET.map((renk) => {
          const yok = renk === "transparent";
          const secili = deger === renk || (yok && (!deger || deger === "transparent"));
          const sinif = RENK_SINIF[renk];
          return (
            <button
              key={renk}
              type="button"
              title={yok ? "none" : renk.replace("var(--color-", "").replace(")", "")}
              aria-label={yok ? "none" : renk}
              className={cn(
                "size-5 rounded-md border border-border-strong transition-transform hover:scale-110",
                sinif ?? "",
                yok && "border-dashed bg-transparent",
                secili && "outline outline-2 outline-offset-1 outline-accent",
              )}
              style={!yok && !sinif ? { background: renk } : undefined}
              onClick={() => onChange(renk)}
            />
          );
        })}
      </div>
    </div>
  );
}

export function StudioView({ gateway, t, solAcik, sagAcik, aktif, gomulu, ustHedefId = "sakai-studio-ust" }: { gateway: string; t: (k: string) => string; solAcik?: boolean; sagAcik?: boolean; aktif?: boolean; gomulu?: boolean; ustHedefId?: string }) {
  const doc = useSyncExternalStore(studioDinle, studioAl, studioAl);
  const [arac, setArac] = useState<Arac>("select");
  const [seciliId, setSeciliId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0.7);
  const [, setHistVer] = useState(0);
  const gecmisRef = useRef<StudioDoc[]>([]);
  const ileriRef = useRef<StudioDoc[]>([]);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const metinRef = useRef<HTMLTextAreaElement | null>(null);
  const [ustHedef, setUstHedef] = useState<HTMLElement | null>(null);
  const [solHedef, setSolHedef] = useState<HTMLElement | null>(null);
  const [sagHedef, setSagHedef] = useState<HTMLElement | null>(null);
  const [katmanAcik, setKatmanAcik] = useState(false);
  const [bosluk, setBosluk] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const [izgaraAcik, setIzgaraAcik] = useState(() => localStorage.getItem("sakai_studio_grid") !== "0");
  const [snapAcik, setSnapAcik] = useState(() => localStorage.getItem("sakai_studio_snap") !== "0");
  const [kilavuz, setKilavuz] = useState<{ x?: number; y?: number }>({});
  const panRef = useRef<{ x: number; y: number; l: number; t: number } | null>(null);
  const [ozellikAcik, setOzellikAcik] = useState(true);
  const [dosya, setDosya] = useState(() => studioDosyaAl());
  const [dosyaHata, setDosyaHata] = useState("");
  const [paletTaban, setPaletTaban] = useState("#4a91f8");
  const [paletKopya, setPaletKopya] = useState("");
  const paletTon = useMemo(() => tonPaleti(paletTaban, 8), [paletTaban]);

  useEffect(() => {
    const yenile = () => setDosya(studioDosyaAl());
    window.addEventListener("sakai:studio-dosya", yenile);
    return () => window.removeEventListener("sakai:studio-dosya", yenile);
  }, []);

  useEffect(() => {
    const yazili = (e: KeyboardEvent) => {
      const h = e.target as HTMLElement | null;
      return Boolean(h && ["INPUT", "TEXTAREA", "SELECT"].includes(h.tagName));
    };
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat && !yazili(e)) {
        e.preventDefault();
        setBosluk(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") setBosluk(false);
    };
    const blur = () => setBosluk(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setZoom((z) => Math.max(0.1, Math.min(4, Math.round((z + (e.deltaY > 0 ? -0.08 : 0.08)) * 100) / 100)));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  useEffect(() => {
    ustKatmanAyarla("studio-menu", Boolean(ctxMenu));
  }, [ctxMenu]);

  useEffect(() => {
    if (!ctxMenu) return;
    const kapat = (e: PointerEvent) => {
      if (e.button === 2) return;
      const el = document.querySelector("[data-studio-ctx]");
      if (el && e.target instanceof Node && el.contains(e.target)) return;
      setCtxMenu(null);
    };
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCtxMenu(null);
    };
    const blur = () => setCtxMenu(null);
    window.addEventListener("pointerdown", kapat, true);
    window.addEventListener("keydown", tus);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("pointerdown", kapat, true);
      window.removeEventListener("keydown", tus);
      window.removeEventListener("blur", blur);
    };
  }, [ctxMenu]);

  useEffect(() => {
    const goster = aktif !== false;
    setUstHedef(goster ? document.getElementById(ustHedefId) : null);
    if (gomulu) {
      setSolHedef(null);
      setSagHedef(null);
    } else {
      setSolHedef(goster && solAcik ? document.getElementById("sakai-sol-slot") : null);
      setSagHedef(goster && sagAcik ? document.getElementById("sakai-sag-slot") : null);
    }
  }, [solAcik, sagAcik, aktif, gomulu, ustHedefId]);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const basDocRef = useRef<StudioDoc | null>(null);
  const suruklemeRef = useRef<
    | { tip: "tasima"; idler: string[]; bas: { x: number; y: number }; ogeler: StudioOge[] }
    | { tip: "cizim"; id: string; arac: "rect" | "ellipse" | "line"; bas: { x: number; y: number } }
    | { tip: "boyut"; id: string; kol: string; bas: { x: number; y: number }; oge: StudioOge }
    | { tip: "dondur"; id: string; merkez: { x: number; y: number }; basAci: number; basRot: number }
    | { tip: "kalem"; id: string; noktalar: [number, number][] }
    | { tip: "marquee"; bas: { x: number; y: number }; ekle: boolean }
    | null
  >(null);
  const [ekstraSecili, setEkstraSecili] = useState<string[]>([]);
  const [marquee, setMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const seciliIdRef = useRef(seciliId);
  seciliIdRef.current = seciliId;

  const seciliIdler = useMemo(() => {
    const ids = seciliId ? [seciliId, ...ekstraSecili] : [];
    return [...new Set(ids)].filter((id) => doc.elements.some((e) => e.id === id));
  }, [seciliId, ekstraSecili, doc.elements]);
  const seciliIdlerRef = useRef(seciliIdler);
  seciliIdlerRef.current = seciliIdler;

  const secili = useMemo(() => doc.elements.find((e) => e.id === seciliId) ?? null, [doc, seciliId]);
  const kutu = secili ? ogeKutu(secili) : null;
  const seciliKutular = useMemo(
    () =>
      seciliIdler
        .map((id) => {
          const el = doc.elements.find((e) => e.id === id);
          const k = el ? ogeKutu(el) : null;
          return k ? { id, k } : null;
        })
        .filter((x): x is { id: string; k: { x: number; y: number; w: number; h: number } } => Boolean(x)),
    [seciliIdler, doc.elements],
  );

  function secimAyarla(ids: string[], birincil?: string | null) {
    const benzersiz = [...new Set(ids)];
    const aktif =
      birincil === null ? null : birincil !== undefined ? birincil : (benzersiz[benzersiz.length - 1] ?? null);
    setSeciliId(aktif);
    setEkstraSecili(benzersiz.filter((id) => id !== aktif));
  }

  const histYenile = useCallback(() => setHistVer((v) => v + 1), []);

  const histKaydet = useCallback((once: StudioDoc) => {
    gecmisRef.current.push(once);
    if (gecmisRef.current.length > 60) gecmisRef.current.shift();
    ileriRef.current = [];
    histYenile();
  }, [histYenile]);

  const geriAl = useCallback(() => {
    const once = gecmisRef.current.pop();
    if (!once) return;
    ileriRef.current.push(studioAl());
    studioYaz(once);
    histYenile();
  }, [histYenile]);

  const yinele = useCallback(() => {
    const sonra = ileriRef.current.pop();
    if (!sonra) return;
    gecmisRef.current.push(studioAl());
    studioYaz(sonra);
    histYenile();
  }, [histYenile]);

  const guncelleOge = useCallback((id: string, patch: Partial<StudioOge>, hist = true) => {
    const once = studioAl();
    const oge = once.elements.find((e) => e.id === id);
    if (!oge) return;
    if (hist) histKaydet(once);
    studioYaz({ ...once, elements: once.elements.map((e) => (e.id === id ? { ...e, ...patch, id: e.id, type: e.type } : e)) });
  }, [histKaydet]);

  const ogeSil = useCallback((id: string) => {
    const once = studioAl();
    histKaydet(once);
    studioYaz({ ...once, elements: once.elements.filter((e) => e.id !== id) });
    setSeciliId((s) => (s === id ? null : s));
    setEkstraSecili((l) => l.filter((x) => x !== id));
  }, [histKaydet]);

  const secimSil = useCallback(() => {
    const ids = seciliIdlerRef.current;
    if (!ids.length) return;
    const once = studioAl();
    histKaydet(once);
    studioYaz({ ...once, elements: once.elements.filter((e) => !ids.includes(e.id)) });
    secimAyarla([]);
  }, [histKaydet]);

  const cogalt = useCallback(() => {
    const ids = seciliIdlerRef.current;
    if (!ids.length) return;
    const once = studioAl();
    const kaynaklar = once.elements.filter((e) => ids.includes(e.id));
    if (!kaynaklar.length) return;
    histKaydet(once);
    const kopyalar: StudioOge[] = kaynaklar.map((kaynak) => ({
      ...kaynak,
      id: studioYeniId(),
      x: (kaynak.x ?? 0) + 24,
      y: (kaynak.y ?? 0) + 24,
      x1: kaynak.x1 !== undefined ? kaynak.x1 + 24 : undefined,
      y1: kaynak.y1 !== undefined ? kaynak.y1 + 24 : undefined,
      x2: kaynak.x2 !== undefined ? kaynak.x2 + 24 : undefined,
      y2: kaynak.y2 !== undefined ? kaynak.y2 + 24 : undefined,
      name: undefined,
    }));
    studioYaz({ ...once, elements: [...once.elements, ...kopyalar] });
    const son = kopyalar[kopyalar.length - 1];
    if (son) {
      setSeciliId(son.id);
      setEkstraSecili(kopyalar.slice(0, -1).map((k) => k.id));
    }
  }, [histKaydet]);

  const booleanUygula = useCallback(
    async (islem: BooleanIslem) => {
      const ids = seciliIdlerRef.current;
      if (ids.length < 2) return;
      const once = studioAl();
      const secilenler = once.elements.filter((e) => ids.includes(e.id));
      const sonuc = await booleanHesapla(secilenler, islem);
      if (!sonuc) return;
      const guncel = studioAl();
      histKaydet(guncel);
      studioYaz({ ...guncel, elements: [...guncel.elements.filter((e) => !ids.includes(e.id)), sonuc] });
      setSeciliId(sonuc.id);
      setEkstraSecili([]);
    },
    [histKaydet],
  );

  const katmanTasi = useCallback((yon: 1 | -1) => {
    const id = seciliIdRef.current;
    if (!id) return;
    const once = studioAl();
    const i = once.elements.findIndex((e) => e.id === id);
    const j = i + yon;
    if (i < 0 || j < 0 || j >= once.elements.length) return;
    const kopya = [...once.elements];
    [kopya[i], kopya[j]] = [kopya[j]!, kopya[i]!];
    histKaydet(once);
    studioYaz({ ...once, elements: kopya });
  }, [histKaydet]);

  const sigdir = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const z = Math.min((el.clientWidth - 64) / doc.width, (el.clientHeight - 64) / doc.height);
    if (Number.isFinite(z) && z > 0) setZoom(Math.max(0.1, Math.min(4, z)));
  }, [doc.width, doc.height]);

  useEffect(() => {
    const zaman = window.setTimeout(() => sigdir(), 60);
    return () => window.clearTimeout(zaman);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // belge degisince gateway uygulama durumuna yaz (AI araclari ayni belgeyi okur)
  useEffect(() => {
    const zaman = window.setTimeout(() => {
      void appsApi.stateYaz(gateway, "studio", doc).catch(() => {});
    }, 400);
    return () => window.clearTimeout(zaman);
  }, [doc, gateway]);

  function noktaAl(e: ReactPointerEvent<SVGSVGElement>): { x: number; y: number } {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / Math.max(1, r.width)) * doc.width,
      y: ((e.clientY - r.top) / Math.max(1, r.height)) * doc.height,
    };
  }

  function bosOge(tip: Arac, p: { x: number; y: number }): StudioOge | null {
    const id = studioYeniId();
    if (tip === "rect") {
      return { id, type: "rect", x: p.x, y: p.y, w: 1, h: 1, fill: "var(--color-blue-3)", stroke: "var(--color-black-2)", strokeWidth: 0, radius: 0, opacity: 1 };
    }
    if (tip === "ellipse") {
      return { id, type: "ellipse", x: p.x, y: p.y, w: 1, h: 1, fill: "var(--color-blue-3)", stroke: "var(--color-black-2)", strokeWidth: 0, opacity: 1 };
    }
    if (tip === "line") {
      return { id, type: "line", x1: p.x, y1: p.y, x2: p.x, y2: p.y, stroke: "var(--color-black-2)", strokeWidth: 4, opacity: 1 };
    }
    if (tip === "text") {
      return { id, type: "text", x: p.x, y: p.y, text: "Text", size: 64, font: "sans", weight: 600, fill: "var(--color-black-2)", opacity: 1 };
    }
    if (tip === "pen") {
      return { id, type: "path", x: 0, y: 0, w: 0, h: 0, d: `M ${p.x} ${p.y}`, stroke: "var(--color-black-2)", strokeWidth: 5, fill: "transparent", opacity: 1 };
    }
    return null;
  }

  function metinOdakla() {
    setOzellikAcik(true);
    window.setTimeout(() => {
      const el = metinRef.current;
      if (!el) return;
      el.focus();
      el.select();
    }, 90);
  }

  function izgaraNokta(p: { x: number; y: number }) {
    if (!snapAcik) return p;
    return { x: Math.round(p.x / IZGARA) * IZGARA, y: Math.round(p.y / IZGARA) * IZGARA };
  }

  function pointerDown(e: ReactPointerEvent<SVGSVGElement>) {
    if (e.button !== 0) return;
    setKilavuz({});
    let p = noktaAl(e);
    const hedef = e.target as Element;
    const tutam = hedef.closest("[data-handle]")?.getAttribute("data-handle");
    if (arac === "select") {
      if (tutam && secili && kutu && seciliIdler.length === 1) {
        basDocRef.current = studioAl();
        if (tutam === "rotate") {
          const merkez = { x: kutu.x + kutu.w / 2, y: kutu.y + kutu.h / 2 };
          suruklemeRef.current = {
            tip: "dondur",
            id: secili.id,
            merkez,
            basAci: Math.atan2(p.y - merkez.y, p.x - merkez.x),
            basRot: secili.rotation ?? 0,
          };
        } else {
          suruklemeRef.current = { tip: "boyut", id: secili.id, kol: tutam, bas: p, oge: secili };
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      const elId = hedef.closest("[data-el-id]")?.getAttribute("data-el-id");
      if (elId) {
        const oge = doc.elements.find((x) => x.id === elId);
        if (!oge) return;
        if (e.shiftKey) {
          const varMi = seciliIdler.includes(elId);
          const yeni = varMi ? seciliIdler.filter((x) => x !== elId) : [...seciliIdler, elId];
          secimAyarla(yeni, varMi ? (yeni[yeni.length - 1] ?? null) : elId);
          return;
        }
        let idler: string[];
        if (seciliIdler.includes(elId)) idler = seciliIdler;
        else {
          secimAyarla([elId]);
          idler = [elId];
        }
        const secilenler = doc.elements.filter((x) => idler.includes(x.id));
        basDocRef.current = studioAl();
        suruklemeRef.current = { tip: "tasima", idler, bas: p, ogeler: secilenler };
        e.currentTarget.setPointerCapture(e.pointerId);
      } else {
        if (!e.shiftKey) secimAyarla([]);
        basDocRef.current = studioAl();
        suruklemeRef.current = { tip: "marquee", bas: p, ekle: e.shiftKey };
        setMarquee({ x1: p.x, y1: p.y, x2: p.x, y2: p.y });
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      return;
    }
    if (arac !== "pen") p = izgaraNokta(p);
    if (arac === "text") {
      const oge = bosOge("text", p);
      if (!oge) return;
      histKaydet(studioAl());
      studioYaz({ ...studioAl(), elements: [...studioAl().elements, oge] });
      secimAyarla([oge.id]);
      setArac("select");
      metinOdakla();
      return;
    }
    const oge = bosOge(arac, p);
    if (!oge) return;
    basDocRef.current = studioAl();
    histKaydet(basDocRef.current);
    studioYaz({ ...studioAl(), elements: [...studioAl().elements, oge] });
    secimAyarla([oge.id]);
    if (arac === "pen") {
      suruklemeRef.current = { tip: "kalem", id: oge.id, noktalar: [[p.x, p.y]] };
    } else {
      suruklemeRef.current = { tip: "cizim", id: oge.id, arac, bas: p };
      setArac("select");
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function pointerMove(e: ReactPointerEvent<SVGSVGElement>) {
    const s = suruklemeRef.current;
    if (!s) return;
    const p = noktaAl(e);
    const cur = studioAl();
    if (s.tip === "tasima") {
      let dx = p.x - s.bas.x;
      let dy = p.y - s.bas.y;
      let kilavuzX: number | undefined;
      let kilavuzY: number | undefined;
      if (snapAcik) {
        const kutular = s.ogeler.map(ogeKutu).filter((k): k is { x: number; y: number; w: number; h: number } => Boolean(k));
        if (kutular.length) {
          const minX = Math.min(...kutular.map((k) => k.x));
          const maxX = Math.max(...kutular.map((k) => k.x + k.w));
          const minY = Math.min(...kutular.map((k) => k.y));
          const maxY = Math.max(...kutular.map((k) => k.y + k.h));
          const secilenIdler = new Set(s.idler);
          const hedefX: number[] = [];
          const hedefY: number[] = [];
          for (const el of cur.elements) {
            if (secilenIdler.has(el.id)) continue;
            const k = ogeKutu(el);
            if (!k) continue;
            hedefX.push(k.x, k.x + k.w / 2, k.x + k.w);
            hedefY.push(k.y, k.y + k.h / 2, k.y + k.h);
          }
          const esik = 6 / zoom;
          let enIyiX: { fark: number; konum: number } | null = null;
          const dxAday = [minX + dx, (minX + maxX) / 2 + dx, maxX + dx];
          for (const a of dxAday) {
            for (const h of hedefX) {
              const f = h - a;
              if (Math.abs(f) <= esik && (!enIyiX || Math.abs(f) < Math.abs(enIyiX.fark))) {
                enIyiX = { fark: f, konum: h };
              }
            }
          }
          if (enIyiX) {
            dx += enIyiX.fark;
            kilavuzX = enIyiX.konum;
          } else {
            dx = Math.round((minX + dx) / IZGARA) * IZGARA - minX;
          }
          let enIyiY: { fark: number; konum: number } | null = null;
          const dyAday = [minY + dy, (minY + maxY) / 2 + dy, maxY + dy];
          for (const a of dyAday) {
            for (const h of hedefY) {
              const f = h - a;
              if (Math.abs(f) <= esik && (!enIyiY || Math.abs(f) < Math.abs(enIyiY.fark))) {
                enIyiY = { fark: f, konum: h };
              }
            }
          }
          if (enIyiY) {
            dy += enIyiY.fark;
            kilavuzY = enIyiY.konum;
          } else {
            dy = Math.round((minY + dy) / IZGARA) * IZGARA - minY;
          }
        }
      }
      setKilavuz({ x: kilavuzX, y: kilavuzY });
      const harita = new Map(s.ogeler.map((o) => [o.id, o]));
      studioYaz({
        ...cur,
        elements: cur.elements.map((x) => {
          const o = harita.get(x.id);
          if (!o) return x;
          const yama: Partial<StudioOge> =
            o.type === "line"
              ? { x1: (o.x1 ?? 0) + dx, y1: (o.y1 ?? 0) + dy, x2: (o.x2 ?? 0) + dx, y2: (o.y2 ?? 0) + dy }
              : { x: (o.x ?? 0) + dx, y: (o.y ?? 0) + dy };
          return { ...x, ...yama };
        }),
      });
      return;
    }
    if (s.tip === "marquee") {
      setMarquee({ x1: s.bas.x, y1: s.bas.y, x2: p.x, y2: p.y });
      return;
    }
    if (s.tip === "cizim") {
      const pc = izgaraNokta(p);
      const dx = pc.x - s.bas.x;
      const dy = pc.y - s.bas.y;
      const yama: Partial<StudioOge> =
        s.arac === "line"
          ? { x2: pc.x, y2: pc.y }
          : { x: Math.min(s.bas.x, pc.x), y: Math.min(s.bas.y, pc.y), w: Math.abs(dx), h: Math.abs(dy) };
      studioYaz({ ...cur, elements: cur.elements.map((x) => (x.id === s.id ? { ...x, ...yama } : x)) });
      return;
    }
    if (s.tip === "dondur") {
      const aci = Math.atan2(p.y - s.merkez.y, p.x - s.merkez.x);
      let derece = s.basRot + ((aci - s.basAci) * 180) / Math.PI;
      derece = e.shiftKey ? Math.round(derece / 15) * 15 : Math.round(derece);
      derece = ((derece % 360) + 360) % 360;
      studioYaz({ ...cur, elements: cur.elements.map((x) => (x.id === s.id ? { ...x, rotation: derece } : x)) });
      return;
    }
    if (s.tip === "boyut") {
      const o = s.oge;
      const k = ogeKutu(o);
      if (!k) return;
      const rot = o.rotation ?? 0;
      const dx = p.x - s.bas.x;
      const dy = p.y - s.bas.y;
      const rad = (-rot * Math.PI) / 180;
      const rdx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const rdy = dx * Math.sin(rad) + dy * Math.cos(rad);
      let x0 = k.x;
      let y0 = k.y;
      let x1 = k.x + k.w;
      let y1 = k.y + k.h;
      if (s.kol.includes("w")) x0 += rdx;
      if (s.kol.includes("e")) x1 += rdx;
      if (s.kol.includes("n")) y0 += rdy;
      if (s.kol.includes("s")) y1 += rdy;
      let nx = Math.min(x0, x1);
      let ny = Math.min(y0, y1);
      let nw = Math.max(1, Math.abs(x1 - x0));
      let nh = Math.max(1, Math.abs(y1 - y0));
      if (snapAcik && rot === 0) {
        let sx0 = nx;
        let sy0 = ny;
        let sx1 = nx + nw;
        let sy1 = ny + nh;
        if (s.kol.includes("w")) sx0 = Math.round(sx0 / IZGARA) * IZGARA;
        if (s.kol.includes("e")) sx1 = Math.round(sx1 / IZGARA) * IZGARA;
        if (s.kol.includes("n")) sy0 = Math.round(sy0 / IZGARA) * IZGARA;
        if (s.kol.includes("s")) sy1 = Math.round(sy1 / IZGARA) * IZGARA;
        nx = Math.min(sx0, sx1);
        ny = Math.min(sy0, sy1);
        nw = Math.max(1, Math.abs(sx1 - sx0));
        nh = Math.max(1, Math.abs(sy1 - sy0));
      }
      studioYaz({
        ...cur,
        elements: cur.elements.map((x) => {
          if (x.id !== s.id) return x;
          if (x.type === "rect" || x.type === "ellipse") return { ...x, x: nx, y: ny, w: nw, h: nh };
          if (x.type === "path") return { ...x, x: nx, y: ny, w: nw, h: nh, bw: o.bw ?? o.w ?? 1, bh: o.bh ?? o.h ?? 1 };
          if (x.type === "text") {
            const f = Math.max(nw / Math.max(1, k.w), nh / Math.max(1, k.h));
            const yeniBoyut = Math.max(8, Math.round((o.size ?? 32) * f * 10) / 10);
            return { ...x, x: nx, y: ny, size: yeniBoyut };
          }
          if (x.type === "line") {
            const sx = k.w > 0 ? nw / k.w : 1;
            const sy = k.h > 0 ? nh / k.h : 1;
            const ox = o.x1 ?? 0;
            const oy = o.y1 ?? 0;
            const ex = o.x2 ?? 0;
            const ey = o.y2 ?? 0;
            return {
              ...x,
              x1: nx + (ox - k.x) * sx,
              y1: ny + (oy - k.y) * sy,
              x2: nx + (ex - k.x) * sx,
              y2: ny + (ey - k.y) * sy,
            };
          }
          return x;
        }),
      });
      return;
    }
    if (s.tip === "kalem") {
      const son = s.noktalar[s.noktalar.length - 1]!;
      if (Math.hypot(p.x - son[0], p.y - son[1]) < 3) return;
      s.noktalar.push([p.x, p.y]);
      const d = s.noktalar.map((n, i) => `${i === 0 ? "M" : "L"} ${n[0].toFixed(1)} ${n[1].toFixed(1)}`).join(" ");
      studioYaz({ ...cur, elements: cur.elements.map((x) => (x.id === s.id ? { ...x, d } : x)) });
    }
  }

  function pointerUp(e: ReactPointerEvent<SVGSVGElement>) {
    const s = suruklemeRef.current;
    const bas = basDocRef.current;
    suruklemeRef.current = null;
    basDocRef.current = null;
    setKilavuz({});
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* */
    }
    if (!s) return;
    const cur = studioAl();
    if (bas && (s.tip === "tasima" || s.tip === "boyut" || s.tip === "dondur") && JSON.stringify(cur) !== JSON.stringify(bas)) {
      histKaydet(bas);
    }
    if (s.tip === "marquee") {
      const p = noktaAl(e);
      setMarquee(null);
      const x1 = Math.min(s.bas.x, p.x);
      const x2 = Math.max(s.bas.x, p.x);
      const y1 = Math.min(s.bas.y, p.y);
      const y2 = Math.max(s.bas.y, p.y);
      if (x2 - x1 < 2 && y2 - y1 < 2) return;
      const ids = cur.elements
        .filter((el) => {
          const k = ogeKutu(el);
          if (!k) return false;
          return k.x < x2 && k.x + k.w > x1 && k.y < y2 && k.y + k.h > y1;
        })
        .map((el) => el.id);
      const yeni = s.ekle ? [...new Set([...seciliIdlerRef.current, ...ids])] : ids;
      secimAyarla(yeni, s.ekle ? undefined : (yeni[yeni.length - 1] ?? null));
      return;
    }
    if (s.tip === "cizim") {
      const oge = cur.elements.find((x) => x.id === s.id);
      if (!oge) return;
      if ((s.arac === "rect" || s.arac === "ellipse") && ((oge.w ?? 0) < 4 || (oge.h ?? 0) < 4)) {
        studioYaz({ ...cur, elements: cur.elements.filter((x) => x.id !== s.id) });
        secimAyarla([]);
        return;
      }
      if (s.arac === "line" && Math.hypot((oge.x2 ?? 0) - (oge.x1 ?? 0), (oge.y2 ?? 0) - (oge.y1 ?? 0)) < 4) {
        studioYaz({ ...cur, elements: cur.elements.filter((x) => x.id !== s.id) });
        secimAyarla([]);
      }
      return;
    }
    if (s.tip === "kalem" && s.noktalar.length > 1) {
      const xs = s.noktalar.map((n) => n[0]);
      const ys = s.noktalar.map((n) => n[1]);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      const w = Math.max(1, Math.max(...xs) - minX);
      const h = Math.max(1, Math.max(...ys) - minY);
      const d = s.noktalar.map((n, i) => `${i === 0 ? "M" : "L"} ${(n[0] - minX).toFixed(1)} ${(n[1] - minY).toFixed(1)}`).join(" ");
      studioYaz({ ...cur, elements: cur.elements.map((x) => (x.id === s.id ? { ...x, x: minX, y: minY, w, h, bw: w, bh: h, d } : x)) });
    }
  }

  // klavye kisayollari
  useEffect(() => {
    if (aktif === false) return;
    const dinle = (e: KeyboardEvent) => {
      const hedef = e.target as HTMLElement | null;
      if (hedef && ["INPUT", "TEXTAREA", "SELECT"].includes(hedef.tagName)) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (!mod && !e.altKey) {
        const harita: Record<string, Arac> = { v: "select", r: "rect", o: "ellipse", l: "line", t: "text", p: "pen" };
        if (harita[k]) {
          e.preventDefault();
          setArac(harita[k]!);
          return;
        }
      }
      if (mod && k === "s") {
        e.preventDefault();
        void dosyaKaydet();
        return;
      }
      if (mod && k === "z") {
        e.preventDefault();
        if (e.shiftKey) yinele();
        else geriAl();
        return;
      }
      if (mod && k === "y") {
        e.preventDefault();
        yinele();
        return;
      }
      if (mod && k === "d") {
        e.preventDefault();
        cogalt();
        return;
      }
      if (mod && k === "a" && !e.shiftKey) {
        e.preventDefault();
        const ids = studioAl().elements.filter((x) => !x.hidden).map((x) => x.id);
        secimAyarla(ids);
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (seciliIdlerRef.current.length) {
          e.preventDefault();
          secimSil();
        }
        return;
      }
      if (e.key === "Escape") {
        secimAyarla([]);
        setMarquee(null);
        setCtxMenu(null);
        setArac("select");
        return;
      }
      if (e.key.startsWith("Arrow") && seciliIdlerRef.current.length) {
        e.preventDefault();
        const adim = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -adim : e.key === "ArrowRight" ? adim : 0;
        const dy = e.key === "ArrowUp" ? -adim : e.key === "ArrowDown" ? adim : 0;
        const once = studioAl();
        const ids = seciliIdlerRef.current;
        histKaydet(once);
        studioYaz({
          ...once,
          elements: once.elements.map((el) => {
            if (!ids.includes(el.id)) return el;
            return el.type === "line"
              ? { ...el, x1: (el.x1 ?? 0) + dx, y1: (el.y1 ?? 0) + dy, x2: (el.x2 ?? 0) + dx, y2: (el.y2 ?? 0) + dy }
              : { ...el, x: (el.x ?? 0) + dx, y: (el.y ?? 0) + dy };
          }),
        });
      }
    };
    window.addEventListener("keydown", dinle);
    return () => window.removeEventListener("keydown", dinle);
  }, [geriAl, yinele, cogalt, secimSil, histKaydet, aktif]);

  async function dosyaAc() {
    const a = winApi();
    if (!a?.graphic) return;
    const r = await a.graphic.open().catch(() => null);
    if (!r) return;
    if ("hata" in r) {
      setDosyaHata(r.hata);
      return;
    }
    const kucuk = r.ad.toLowerCase();
    try {
      let d: StudioDoc | null = null;
      if (kucuk.endsWith(".svg")) d = await svgDenDoc(r.icerik, r.ad.replace(/\.svg$/i, ""));
      else if (kucuk.endsWith(".json")) d = studioNormalize(JSON.parse(r.icerik) as unknown);
      if (!d) {
        setDosyaHata(t("studio.unsupportedFile"));
        return;
      }
      histKaydet(studioAl());
      studioYaz({ ...d, name: r.ad.replace(/\.(svg|json)$/i, "") });
      studioDosyaYaz({ path: r.path, ad: r.ad });
      secimAyarla([]);
      setDosyaHata("");
    } catch (e) {
      setDosyaHata((e as Error).message);
    }
  }

  async function dosyaKaydet() {
    const a = winApi();
    if (!a?.graphic) return;
    const su = studioAl();
    const jsonMu = Boolean(dosya?.path.toLowerCase().endsWith(".json"));
    const icerik = jsonMu ? JSON.stringify(su, null, 2) : svgMetni(su);
    const onAd = `${(su.name || "tasarim").trim().replace(/[^\w.-]+/g, "-")}${jsonMu ? ".json" : ".svg"}`;
    const r = await a.graphic.save(dosya?.path, icerik, onAd);
    if (!r) return;
    if ("hata" in r) {
      setDosyaHata(r.hata);
      return;
    }
    studioDosyaYaz({ path: r.path, ad: r.ad });
    setDosyaHata("");
  }

  function svgMetni(d: StudioDoc): string {
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const sar = (e: StudioOge, cx: number, cy: number, ic: string) =>
      e.rotation ? `<g transform="rotate(${e.rotation} ${cx} ${cy})">${ic}</g>` : ic;
    const govde = d.elements
      .filter((e) => !e.hidden)
      .map((e) => {
        const op = e.opacity ?? 1;
        const sw = e.strokeWidth ?? 0;
        const dolgu = cozRenk(e.fill);
        const cizgi = cozRenk(e.stroke);
        if (e.type === "rect") {
          const cx = (e.x ?? 0) + (e.w ?? 0) / 2;
          const cy = (e.y ?? 0) + (e.h ?? 0) / 2;
          return sar(
            e,
            cx,
            cy,
            `<rect x="${e.x ?? 0}" y="${e.y ?? 0}" width="${Math.max(0, e.w ?? 0)}" height="${Math.max(0, e.h ?? 0)}" rx="${e.radius ?? 0}" fill="${dolgu}" stroke="${sw > 0 ? cizgi : "none"}" stroke-width="${sw}" opacity="${op}"/>`,
          );
        }
        if (e.type === "ellipse") {
          const cx = (e.x ?? 0) + (e.w ?? 0) / 2;
          const cy = (e.y ?? 0) + (e.h ?? 0) / 2;
          return sar(
            e,
            cx,
            cy,
            `<ellipse cx="${cx}" cy="${cy}" rx="${Math.max(0, (e.w ?? 0) / 2)}" ry="${Math.max(0, (e.h ?? 0) / 2)}" fill="${dolgu}" stroke="${sw > 0 ? cizgi : "none"}" stroke-width="${sw}" opacity="${op}"/>`,
          );
        }
        if (e.type === "line") {
          const cx = ((e.x1 ?? 0) + (e.x2 ?? 0)) / 2;
          const cy = ((e.y1 ?? 0) + (e.y2 ?? 0)) / 2;
          return sar(
            e,
            cx,
            cy,
            `<line x1="${e.x1 ?? 0}" y1="${e.y1 ?? 0}" x2="${e.x2 ?? 0}" y2="${e.y2 ?? 0}" stroke="${cozRenk(e.stroke) === "transparent" ? "#000" : cizgi}" stroke-width="${sw || 3}" stroke-linecap="round" opacity="${op}"/>`,
          );
        }
        if (e.type === "text") {
          const k = ogeKutu(e);
          const cx = k ? k.x + k.w / 2 : 0;
          const cy = k ? k.y + k.h / 2 : 0;
          return sar(
            e,
            cx,
            cy,
            `<text x="${e.x ?? 0}" y="${e.y ?? 0}" fill="${dolgu}" opacity="${op}" dominant-baseline="hanging" style="font-family:${FONT_EXPORT[e.font ?? "sans"]};font-size:${e.size ?? 32}px;font-weight:${e.weight ?? 500};white-space:pre">${esc(e.text ?? "")}</text>`,
          );
        }
        const bw = e.bw ?? e.w ?? 1;
        const bh = e.bh ?? e.h ?? 1;
        const sx = (e.w ?? bw) / Math.max(0.0001, bw);
        const sy = (e.h ?? bh) / Math.max(0.0001, bh);
        const cx = (e.x ?? 0) + (e.w ?? 0) / 2;
        const cy = (e.y ?? 0) + (e.h ?? 0) / 2;
        return sar(
          e,
          cx,
          cy,
          `<path transform="translate(${e.x ?? 0} ${e.y ?? 0}) scale(${sx} ${sy})" d="${esc(e.d ?? "")}" fill="${dolgu}" stroke="${cizgi}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}"/>`,
        );
      })
      .join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${d.width}" height="${d.height}" viewBox="0 0 ${d.width} ${d.height}">${govde}</svg>`;
  }

  function indir(veri: Blob, ad: string) {
    const url = URL.createObjectURL(veri);
    const a = document.createElement("a");
    a.href = url;
    a.download = ad;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportSvg() {
    indir(new Blob([svgMetni(doc)], { type: "image/svg+xml" }), `${(doc.name || "studio").trim().replace(/[^\w.-]+/g, "-")}.svg`);
  }

  function exportPng() {
    const svg = svgMetni(doc);
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = doc.width;
      c.height = doc.height;
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0, c.width, c.height);
        c.toBlob((b) => {
          if (b) indir(b, `${(doc.name || "studio").trim().replace(/[^\w.-]+/g, "-")}.png`);
        }, "image/png");
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  }

  const aracDugmeleri: { a: Arac; ikon: ReactNode; etiket: string; kisa: string }[] = [
    { a: "select", ikon: <MousePointer2Icon size="sm" />, etiket: t("studio.tool.select"), kisa: "V" },
    { a: "rect", ikon: <SquareIcon size="sm" />, etiket: t("studio.tool.rect"), kisa: "R" },
    { a: "ellipse", ikon: <CircleIcon size="sm" />, etiket: t("studio.tool.ellipse"), kisa: "O" },
    { a: "line", ikon: <MinusIcon size="sm" />, etiket: t("studio.tool.line"), kisa: "L" },
    { a: "text", ikon: <TypeIcon size="sm" />, etiket: t("studio.tool.text"), kisa: "T" },
    { a: "pen", ikon: <PenToolIcon size="sm" />, etiket: t("studio.tool.pen"), kisa: "P" },
  ];

  const seciliKutu = kutu;

  const aracCubugu = (
<div className="flex w-full min-w-0 items-center gap-1 overflow-x-auto">
  {aracDugmeleri.map((d) => (
    <IconButton
      key={d.a}
      label={`${d.etiket} (${d.kisa})`}
      size="sm"
      variant={arac === d.a ? "secondary" : "ghost"}
      aria-pressed={arac === d.a}
      className="size-8 shrink-0"
      onClick={() => setArac(d.a)}
    >
      {d.ikon}
    </IconButton>
  ))}
  <Separator orientation="vertical" className="mx-0.5 h-4 self-center" />
  <Input
    value={doc.name}
    onChange={(e) => studioYaz({ ...doc, name: e.target.value })}
    aria-label={t("studio.name")}
    className="h-7 w-36 shrink-0 border-transparent bg-transparent px-1.5 text-[11.5px] font-medium text-text hover:bg-surface-2 focus:border-border focus:bg-bg-2"
  />
  <IconButton label={t("studio.openFile")} size="sm" variant="ghost" className="size-8 shrink-0" onClick={() => void dosyaAc()}>
    <FolderOpenIcon size="sm" />
  </IconButton>
  <IconButton
    label={t("studio.saveFile")}
    size="sm"
    variant="ghost"
    className="size-8 shrink-0"
    onClick={() => void dosyaKaydet()}
  >
    <SaveIcon size="sm" />
  </IconButton>
  {dosyaHata && <span className="shrink-0 max-w-40 truncate text-[10px] text-red-3" title={dosyaHata}>{dosyaHata}</span>}
  <Separator orientation="vertical" className="mx-0.5 h-4 self-center" />
  <IconButton label={t("studio.undo")} size="sm" variant="ghost" disabled={!gecmisRef.current.length} onClick={geriAl}>
    <UndoIcon size="sm" />
  </IconButton>
  <IconButton label={t("studio.redo")} size="sm" variant="ghost" disabled={!ileriRef.current.length} onClick={yinele}>
    <RedoIcon size="sm" />
  </IconButton>
  <Separator orientation="vertical" className="mx-0.5 h-4 self-center" />
  {secili ? (
    <>
      <IconButton label={t("studio.duplicate")} size="sm" variant="ghost" onClick={cogalt}>
        <CopyIcon size="sm" />
      </IconButton>
      <IconButton label={t("studio.front")} size="sm" variant="ghost" onClick={() => katmanTasi(1)}>
        <ChevronUpIcon size="sm" />
      </IconButton>
      <IconButton label={t("studio.back")} size="sm" variant="ghost" onClick={() => katmanTasi(-1)}>
        <ChevronDownIcon size="sm" />
      </IconButton>
      <IconButton
        label={t("studio.delete")}
        size="sm"
        variant="ghost"
        className="hover:bg-red-1/30 hover:text-red-3"
        onClick={() => ogeSil(secili.id)}
      >
        <TrashIcon size="sm" />
      </IconButton>
      <Separator orientation="vertical" className="mx-0.5 h-4 self-center" />
    </>
  ) : null}
  <span className="flex-1" />
  <IconButton
    label={t("studio.grid")}
    size="sm"
    variant={izgaraAcik ? "secondary" : "ghost"}
    aria-pressed={izgaraAcik}
    className="size-7 shrink-0"
    onClick={() => {
      setIzgaraAcik((v) => {
        localStorage.setItem("sakai_studio_grid", v ? "0" : "1");
        return !v;
      });
    }}
  >
    <Grid3x3Icon size="sm" />
  </IconButton>
  <IconButton
    label={t("studio.snap")}
    size="sm"
    variant={snapAcik ? "secondary" : "ghost"}
    aria-pressed={snapAcik}
    className="size-7 shrink-0"
    onClick={() => {
      setSnapAcik((v) => {
        localStorage.setItem("sakai_studio_snap", v ? "0" : "1");
        return !v;
      });
    }}
  >
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 3v8a6 6 0 0 0 12 0V3h-4v8a2 2 0 0 1-4 0V3H6z" />
    </svg>
  </IconButton>
  <Separator orientation="vertical" className="mx-0.5 h-4 self-center" />
  <IconButton
    label={t("studio.layers")}
    size="sm"
    variant={katmanAcik ? "secondary" : "ghost"}
    aria-pressed={katmanAcik}
    className="size-7 shrink-0"
    onClick={() => setKatmanAcik((v) => !v)}
  >
    <PanelLeftIcon size="sm" />
  </IconButton>
  <IconButton
    label={t("studio.properties")}
    size="sm"
    variant={ozellikAcik ? "secondary" : "ghost"}
    aria-pressed={ozellikAcik}
    className="size-7 shrink-0"
    onClick={() => setOzellikAcik((v) => !v)}
  >
    <PanelRightIcon size="sm" />
  </IconButton>
  <Separator orientation="vertical" className="mx-0.5 h-4 self-center" />
  <Button variant="ghost" size="sm" className="h-6 shrink-0 gap-1 px-2 text-[11px] text-muted hover:text-text" onClick={exportSvg}>
    <DownloadIcon size="sm" />
    <span>SVG</span>
  </Button>
  <Button variant="ghost" size="sm" className="h-6 shrink-0 gap-1 px-2 text-[11px] text-muted hover:text-text" onClick={exportPng}>
    <DownloadIcon size="sm" />
    <span>PNG</span>
  </Button>
</div>
  );

  const studioSol = (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface">
      <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-border px-3">
        <LayersIcon size="xs" className="text-faint" />
        <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
          {t("studio.layers")}
        </Text>
        <Text as="span" size="2xs" font="mono" tone="faint" className="ml-auto tabular-nums">
          {doc.elements.length}
        </Text>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-1.5">
        {doc.elements.length === 0 && (
          <Text as="span" size="xs" tone="faint" className="px-2 py-2.5">
            {t("studio.empty")}
          </Text>
        )}
        {[...doc.elements].reverse().map((e) => {
          const sec = seciliIdler.includes(e.id);
          const ikon =
            e.type === "rect" ? (
              <SquareIcon size="xs" />
            ) : e.type === "ellipse" ? (
              <CircleIcon size="xs" />
            ) : e.type === "line" ? (
              <MinusIcon size="xs" />
            ) : e.type === "text" ? (
              <TypeIcon size="xs" />
            ) : (
              <PenToolIcon size="xs" />
            );
          return (
            <button
              key={e.id}
              type="button"
              className={cn(
                "flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-[12px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent",
                sec ? "bg-surface-2 text-text" : "text-muted hover:bg-surface-2 hover:text-text",
              )}
              onClick={(ev) => {
                if (ev.shiftKey) {
                  const varMi = seciliIdler.includes(e.id);
                  const yeni = varMi ? seciliIdler.filter((x) => x !== e.id) : [...seciliIdler, e.id];
                  secimAyarla(yeni, varMi ? (yeni[yeni.length - 1] ?? null) : e.id);
                } else {
                  secimAyarla([e.id]);
                }
              }}
            >
              <span className="grid size-4 shrink-0 place-items-center text-faint">{ikon}</span>
              <span className="min-w-0 flex-1 truncate">{ogeEtiket(e)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  function paletUygula(renk: string) {
    if (secili) {
      guncelleOge(secili.id, { fill: renk });
      return;
    }
    void navigator.clipboard?.writeText(renk).catch(() => {});
    setPaletKopya(renk);
    window.setTimeout(() => setPaletKopya((x) => (x === renk ? "" : x)), 1200);
  }

  const studioSag = (
  <aside className="flex h-full min-h-0 w-full flex-col gap-3 overflow-y-auto bg-surface p-3">
    <div className="flex items-center gap-1.5">
      <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
        {seciliIdler.length > 1 ? t("studio.selection") : secili ? t("studio.properties") : t("studio.canvas")}
      </Text>
      {secili && (
        <button
          type="button"
          className="ml-auto text-[10.5px] text-faint hover:text-text"
          onClick={() => secimAyarla([])}
        >
          {seciliIdler.length > 1 ? `${seciliIdler.length} ${t("studio.selected")}` : t("studio.canvas")}
        </button>
      )}
    </div>

    {seciliIdler.length > 1 ? (
      <div className="flex flex-col gap-4">
        <p className="text-[11px] leading-relaxed text-faint">{t("studio.multiHint")}</p>
        <div className="flex flex-col gap-1.5">
          <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
            {t("studio.boolean")}
          </Text>
          <div className="grid grid-cols-2 gap-1.5">
            <Button variant="outline" size="sm" onClick={() => void booleanUygula("birlestir")}>
              {t("studio.union")}
            </Button>
            <Button variant="outline" size="sm" onClick={() => void booleanUygula("cikar")}>
              {t("studio.subtract")}
            </Button>
            <Button variant="outline" size="sm" onClick={() => void booleanUygula("kesisim")}>
              {t("studio.intersect")}
            </Button>
            <Button variant="outline" size="sm" onClick={() => void booleanUygula("disla")}>
              {t("studio.exclude")}
            </Button>
          </div>
          <p className="text-[10.5px] leading-relaxed text-faint">{t("studio.subtractHint")}</p>
        </div>
        <Separator />
        <div className="grid grid-cols-2 gap-1.5">
          <Button variant="secondary" size="sm" onClick={cogalt}>
            {t("studio.duplicate")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="text-red-3 hover:bg-red-1/20 hover:text-red-3"
            onClick={secimSil}
          >
            {t("studio.delete")}
          </Button>
        </div>
      </div>
    ) : secili ? (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
            {t("studio.position")}
          </Text>
          <div className="grid grid-cols-2 gap-1.5">
            {secili.type === "line" ? (
              <>
                <SayiGirdi etiket="X1" deger={secili.x1 ?? 0} onChange={(v) => guncelleOge(secili.id, { x1: v })} />
                <SayiGirdi etiket="Y1" deger={secili.y1 ?? 0} onChange={(v) => guncelleOge(secili.id, { y1: v })} />
                <SayiGirdi etiket="X2" deger={secili.x2 ?? 0} onChange={(v) => guncelleOge(secili.id, { x2: v })} />
                <SayiGirdi etiket="Y2" deger={secili.y2 ?? 0} onChange={(v) => guncelleOge(secili.id, { y2: v })} />
              </>
            ) : (
              <>
                <SayiGirdi etiket={t("studio.x")} deger={secili.x ?? 0} onChange={(v) => guncelleOge(secili.id, { x: v })} />
                <SayiGirdi etiket={t("studio.y")} deger={secili.y ?? 0} onChange={(v) => guncelleOge(secili.id, { y: v })} />
                {(secili.type === "rect" || secili.type === "ellipse") && (
                  <>
                    <SayiGirdi etiket={t("studio.width")} deger={secili.w ?? 0} onChange={(v) => guncelleOge(secili.id, { w: Math.max(0, v) })} />
                    <SayiGirdi etiket={t("studio.height")} deger={secili.h ?? 0} onChange={(v) => guncelleOge(secili.id, { h: Math.max(0, v) })} />
                  </>
                )}
              </>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <SayiGirdi
              etiket={t("studio.rotation")}
              deger={secili.rotation ?? 0}
              onChange={(v) => guncelleOge(secili.id, { rotation: ((Math.round(v) % 360) + 360) % 360 })}
            />
          </div>
        </div>

        {secili.type === "text" && (
          <div className="flex flex-col gap-1.5">
            <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
              {t("studio.text")}
            </Text>
            <textarea
              ref={metinRef}
              rows={2}
              value={secili.text ?? ""}
              onChange={(e) => guncelleOge(secili.id, { text: e.target.value }, false)}
              className="w-full resize-y rounded-lg border border-border-strong bg-surface-2 px-2.5 py-2 text-xs leading-relaxed text-text outline-none focus:border-accent"
            />
            <div className="grid grid-cols-2 gap-1.5">
              <SayiGirdi etiket={t("studio.size")} deger={secili.size ?? 32} onChange={(v) => guncelleOge(secili.id, { size: Math.max(6, v) })} />
              <div className="flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-eyebrow text-faint">{t("studio.font")}</span>
                <Secim
                  value={secili.font ?? "sans"}
                  options={[
                    { value: "sans", label: "Sans" },
                    { value: "serif", label: "Serif" },
                    { value: "mono", label: "Mono" },
                  ]}
                  onChange={(v) => guncelleOge(secili.id, { font: v as StudioFont })}
                  title={t("studio.font")}
                  label={t("studio.font")}
                  className="w-full"
                />
              </div>
            </div>
            <SayiGirdi etiket={t("studio.weight")} deger={secili.weight ?? 500} onChange={(v) => guncelleOge(secili.id, { weight: Math.max(100, Math.min(900, v)) })} />
          </div>
        )}

        {secili.type !== "line" && (
          <RenkSecici
            etiket={t("studio.fill")}
            deger={secili.fill ?? "transparent"}
            onChange={(v) => guncelleOge(secili.id, { fill: v })}
          />
        )}

        {secili.type !== "text" && (
          <>
            <RenkSecici
              etiket={t("studio.stroke")}
              deger={secili.stroke ?? "transparent"}
              onChange={(v) => guncelleOge(secili.id, { stroke: v })}
            />
            <SayiGirdi
              etiket={t("studio.strokeWidth")}
              deger={secili.strokeWidth ?? 0}
              onChange={(v) => guncelleOge(secili.id, { strokeWidth: Math.max(0, v) })}
            />
          </>
        )}

        {secili.type === "rect" && (
          <SayiGirdi etiket={t("studio.radius")} deger={secili.radius ?? 0} onChange={(v) => guncelleOge(secili.id, { radius: Math.max(0, v) })} />
        )}

        <div className="flex flex-col gap-1.5">
          <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
            {t("studio.opacity")} · {Math.round((secili.opacity ?? 1) * 100)}%
          </Text>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round((secili.opacity ?? 1) * 100)}
            onChange={(e) => guncelleOge(secili.id, { opacity: Number(e.target.value) / 100 }, false)}
            className="w-full accent-[var(--mc-accent)]"
          />
        </div>
      </div>
    ) : (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
            {t("studio.size")}
          </Text>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ["square", 1080, 1080],
                ["poster", 1080, 1350],
                ["story", 1080, 1920],
                ["wide", 1600, 900],
              ] as const
            ).map(([ad, w, h]) => (
              <button
                key={ad}
                type="button"
                onClick={() => studioYaz({ ...doc, width: w, height: h })}
                className={`flex flex-col items-start gap-0.5 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  doc.width === w && doc.height === h
                    ? "border-border-strong bg-surface-2 text-text"
                    : "border-border bg-transparent text-muted hover:bg-surface-2 hover:text-text"
                }`}
              >
                <span className="text-[11px]">{t(`studio.preset.${ad}`)}</span>
                <span className="font-mono text-[9.5px] text-faint">
                  {w}×{h}
                </span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <SayiGirdi etiket={t("studio.width")} deger={doc.width} onChange={(v) => studioYaz({ ...doc, width: Math.max(100, Math.min(4000, v)) })} />
            <SayiGirdi etiket={t("studio.height")} deger={doc.height} onChange={(v) => studioYaz({ ...doc, height: Math.max(100, Math.min(4000, v)) })} />
          </div>
        </div>
        <RenkSecici etiket={t("studio.background")} deger={doc.background} onChange={(v) => studioYaz({ ...doc, background: v === "transparent" ? "var(--color-white-2)" : v })} />
        <Button
          variant="ghost"
          size="sm"
          className="h-7 justify-start gap-1.5 px-1.5 text-[11px] text-red-3 hover:bg-red-1/20 hover:text-red-3"
          onClick={() => {
            histKaydet(studioAl());
            studioYaz({ ...studioAl(), elements: [] });
            secimAyarla([]);
          }}
        >
          <TrashIcon size="sm" />
          <span>{t("studio.clear")}</span>
        </Button>
      </div>
    )}

    <div className="mt-1 flex flex-col gap-2 border-t border-border pt-3">
      <div className="flex items-center gap-2">
        <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
          {t("studio.palette")}
        </Text>
        <input
          type="color"
          value={paletTaban}
          onChange={(e) => setPaletTaban(e.target.value)}
          title={t("studio.palette")}
          aria-label={t("studio.palette")}
          className="ml-auto h-6 w-8 cursor-pointer rounded border border-border bg-transparent"
        />
      </div>
      <div className="grid grid-cols-8 gap-1">
        {paletTon.map((c) => (
          <button
            key={c}
            type="button"
            title={paletKopya === c ? t("studio.paletteCopied") : c}
            onClick={() => paletUygula(c)}
            className="h-6 rounded border border-border transition-transform hover:scale-110"
            style={{ background: c }}
          />
        ))}
      </div>
      <p className="text-[10px] leading-relaxed text-faint">
        {paletKopya ? `${t("studio.paletteCopied")}: ${paletKopya}` : t("studio.paletteHint")}
      </p>
    </div>
  </aside>
  );

  const toolEtiket = aracDugmeleri.find((d) => d.a === arac)?.etiket ?? "";
  const tuval = (
    <div className="relative flex min-h-0 min-w-0 flex-1">
<div
      ref={stageRef}
    className={`relative min-h-0 min-w-0 flex-1 overflow-auto bg-bg ${bosluk ? "cursor-grab" : ""}`}
    onPointerDownCapture={(e) => {
      if (e.button === 1 || (e.button === 0 && bosluk)) {
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        panRef.current = {
          x: e.clientX,
          y: e.clientY,
          l: e.currentTarget.scrollLeft,
          t: e.currentTarget.scrollTop,
        };
      }
    }}
    onPointerMove={(e) => {
      const p = panRef.current;
      if (!p) return;
      e.currentTarget.scrollLeft = p.l - (e.clientX - p.x);
      e.currentTarget.scrollTop = p.t - (e.clientY - p.y);
    }}
    onPointerUp={(e) => {
      if (!panRef.current) return;
      panRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        /* */
      }
    }}
    onPointerCancel={() => {
      panRef.current = null;
    }}
  >
    <div className="flex min-h-full w-max min-w-full items-center justify-center p-8">
        <svg
          ref={svgRef}
          width={doc.width * zoom}
          height={doc.height * zoom}
          viewBox={`0 0 ${doc.width} ${doc.height}`}
          className={cn(
            "block shrink-0 touch-none border border-border-strong select-none",
            arac === "select" ? "cursor-default" : "cursor-crosshair",
          )}
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerUp}
          onPointerCancel={pointerUp}
          onDoubleClick={(e) => {
            const elId = (e.target as Element).closest("[data-el-id]")?.getAttribute("data-el-id");
            if (!elId) return;
            const oge = doc.elements.find((x) => x.id === elId);
            if (oge?.type === "text") {
              setArac("select");
              secimAyarla([elId]);
              metinOdakla();
            }
          }}
          onContextMenu={(e) => {
            const elId = (e.target as Element).closest("[data-el-id]")?.getAttribute("data-el-id");
            if (!elId) return;
            e.preventDefault();
            e.stopPropagation();
            if (!seciliIdlerRef.current.includes(elId)) secimAyarla([elId]);
            if (ctxMenu?.id === elId) setCtxMenu(null);
            else setCtxMenu({ x: e.clientX, y: e.clientY, id: elId });
          }}
        >
          <rect width={doc.width} height={doc.height} fill={doc.background} />
          {izgaraAcik && (
            <>
              <defs>
                <pattern id="studio-izgara" width={IZGARA} height={IZGARA} patternUnits="userSpaceOnUse">
                  <circle cx={1} cy={1} r={0.9} fill="var(--color-gray-4)" opacity={0.65} />
                </pattern>
              </defs>
              <rect width={doc.width} height={doc.height} fill="url(#studio-izgara)" pointerEvents="none" />
            </>
          )}
          {doc.elements.filter((e) => !e.hidden).map((e) => (
            <OgeSvg key={e.id} e={e} />
          ))}
          {seciliKutular.map(({ id, k }) => {
            const el = doc.elements.find((e) => e.id === id);
            const rot = el?.rotation ?? 0;
            return (
              <rect
                key={id}
                x={k.x}
                y={k.y}
                width={k.w}
                height={k.h}
                fill="none"
                stroke="var(--color-blue-3)"
                strokeWidth={1.5 / zoom}
                strokeDasharray={`${6 / zoom} ${4 / zoom}`}
                pointerEvents="none"
                transform={rot ? `rotate(${rot} ${k.x + k.w / 2} ${k.y + k.h / 2})` : undefined}
              />
            );
          })}
          {seciliIdler.length === 1 &&
            secili &&
            seciliKutu &&
            seciliKutu.w > 0 &&
            seciliKutu.h > 0 &&
            (() => {
              const k = seciliKutu;
              const rot = secili.rotation ?? 0;
              const cx = k.x + k.w / 2;
              const cy = k.y + k.h / 2;
              const tut: readonly [string, number, number, string][] = [
                ["nw", k.x, k.y, "nwse-resize"],
                ["n", cx, k.y, "ns-resize"],
                ["ne", k.x + k.w, k.y, "nesw-resize"],
                ["e", k.x + k.w, cy, "ew-resize"],
                ["se", k.x + k.w, k.y + k.h, "nwse-resize"],
                ["s", cx, k.y + k.h, "ns-resize"],
                ["sw", k.x, k.y + k.h, "nesw-resize"],
                ["w", k.x, cy, "ew-resize"],
              ];
              return (
                <g transform={rot ? `rotate(${rot} ${cx} ${cy})` : undefined}>
                  {tut.map(([kol, hx, hy, cur]) => (
                    <rect
                      key={kol}
                      data-handle={kol}
                      x={hx - 4 / zoom}
                      y={hy - 4 / zoom}
                      width={8 / zoom}
                      height={8 / zoom}
                      fill="var(--color-white-6)"
                      stroke="var(--color-blue-3)"
                      strokeWidth={1.5 / zoom}
                      style={{ cursor: cur }}
                    />
                  ))}
                  <line
                    x1={cx}
                    y1={k.y}
                    x2={cx}
                    y2={k.y - 24 / zoom}
                    stroke="var(--color-blue-3)"
                    strokeWidth={1.2 / zoom}
                    pointerEvents="none"
                  />
                  <circle
                    data-handle="rotate"
                    cx={cx}
                    cy={k.y - 24 / zoom}
                    r={5 / zoom}
                    fill="var(--color-white-6)"
                    stroke="var(--color-blue-3)"
                    strokeWidth={1.5 / zoom}
                    style={{ cursor: "grab" }}
                  />
                </g>
              );
            })()}
          {kilavuz.x !== undefined && (
            <line
              x1={kilavuz.x}
              y1={0}
              x2={kilavuz.x}
              y2={doc.height}
              stroke="var(--color-blue-3)"
              strokeWidth={1 / zoom}
              strokeDasharray={`${4 / zoom} ${3 / zoom}`}
              pointerEvents="none"
            />
          )}
          {kilavuz.y !== undefined && (
            <line
              x1={0}
              y1={kilavuz.y}
              x2={doc.width}
              y2={kilavuz.y}
              stroke="var(--color-blue-3)"
              strokeWidth={1 / zoom}
              strokeDasharray={`${4 / zoom} ${3 / zoom}`}
              pointerEvents="none"
            />
          )}
          {marquee && (
            <rect
              x={Math.min(marquee.x1, marquee.x2)}
              y={Math.min(marquee.y1, marquee.y2)}
              width={Math.abs(marquee.x2 - marquee.x1)}
              height={Math.abs(marquee.y2 - marquee.y1)}
              fill="var(--color-blue-3)"
              fillOpacity={0.08}
              stroke="var(--color-blue-3)"
              strokeWidth={1 / zoom}
              strokeDasharray={`${4 / zoom} ${3 / zoom}`}
              pointerEvents="none"
            />
          )}
        </svg>
      </div>
    </div>
      <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex max-w-[min(58%,460px)] items-center gap-2 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[10.5px] text-faint">
        <span className="shrink-0 font-medium text-muted">{toolEtiket}</span>
        <span className="truncate">{t(`studio.hint.${arac}`)}</span>
      </div>
      <div className="absolute bottom-3 right-3 z-10 flex items-center gap-0.5 rounded-lg border border-border bg-surface p-0.5">
        <IconButton
          label={t("studio.zoomOut")}
          size="sm"
          variant="ghost"
          className="size-7"
          onClick={() => setZoom((z) => Math.max(0.1, Math.round((z - 0.1) * 10) / 10))}
        >
          <ZoomOutIcon size="sm" />
        </IconButton>
        <button
          type="button"
          title={t("studio.fit")}
          onClick={sigdir}
          className="h-7 min-w-11 rounded-md px-1.5 text-center font-mono text-[10.5px] tabular-nums text-muted transition-colors hover:bg-surface-2 hover:text-text"
        >
          {Math.round(zoom * 100)}%
        </button>
        <IconButton
          label={t("studio.zoomIn")}
          size="sm"
          variant="ghost"
          className="size-7"
          onClick={() => setZoom((z) => Math.min(4, Math.round((z + 0.1) * 10) / 10))}
        >
          <ZoomInIcon size="sm" />
        </IconButton>
        <IconButton label={t("studio.fit")} size="sm" variant="ghost" className="size-7" onClick={sigdir}>
          <ScanIcon size="sm" />
        </IconButton>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-bg text-text">
      {ustHedef && createPortal(aracCubugu, ustHedef)}
      {gomulu ? (
        <div className="flex min-h-0 min-w-0 flex-1">
          {katmanAcik && (
            <aside className="flex w-[248px] shrink-0 flex-col overflow-hidden border-r border-border bg-surface">
              {studioSol}
            </aside>
          )}
          {tuval}
          {ozellikAcik && (
            <aside className="flex w-[272px] shrink-0 flex-col overflow-hidden border-l border-border bg-surface">
              {studioSag}
            </aside>
          )}
        </div>
      ) : (
        <div className="flex min-h-0 min-w-0 flex-1">
          {solHedef && createPortal(studioSol, solHedef)}
          {tuval}
          {sagHedef && createPortal(studioSag, sagHedef)}
        </div>
      )}

      {ctxMenu && (
        <div
          data-studio-ctx
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setCtxMenu(null);
          }}
          className="fixed z-[90] w-44 rounded-lg border border-border bg-surface p-1 text-text"
          style={{
            left: Math.max(8, Math.min(ctxMenu.x, window.innerWidth - 190)),
            top: Math.max(8, Math.min(ctxMenu.y, window.innerHeight - 170)),
          }}
        >
          {(() => {
            const oge = doc.elements.find((x) => x.id === ctxMenu.id);
            if (!oge) return null;
            const sec = () => {
              seciliIdRef.current = ctxMenu.id;
              setSeciliId(ctxMenu.id);
            };
            const satir = "flex w-full items-center rounded-md px-2 py-1.5 text-left text-[11.5px] text-muted transition-colors hover:bg-surface-2 hover:text-text";
            return (
              <>
                {oge.type === "text" && (
                  <button
                    type="button"
                    className={satir}
                    onClick={() => {
                      sec();
                      setCtxMenu(null);
                      metinOdakla();
                    }}
                  >
                    {t("studio.editText")}
                  </button>
                )}
                <button
                  type="button"
                  className={satir}
                  onClick={() => {
                    sec();
                    setCtxMenu(null);
                    window.setTimeout(() => cogalt(), 0);
                  }}
                >
                  {t("studio.duplicate")}
                </button>
                <button
                  type="button"
                  className={satir}
                  onClick={() => {
                    sec();
                    setCtxMenu(null);
                    window.setTimeout(() => katmanTasi(1), 0);
                  }}
                >
                  {t("studio.front")}
                </button>
                <button
                  type="button"
                  className={satir}
                  onClick={() => {
                    sec();
                    setCtxMenu(null);
                    window.setTimeout(() => katmanTasi(-1), 0);
                  }}
                >
                  {t("studio.back")}
                </button>
                <div className="my-1 h-px bg-border" />
                <button
                  type="button"
                  className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-[11.5px] text-red-3 transition-colors hover:bg-red-1/20"
                  onClick={() => {
                    sec();
                    const ids = seciliIdlerRef.current;
                    const coklu = ids.length > 1 && ids.includes(ctxMenu.id);
                    setCtxMenu(null);
                    window.setTimeout(() => (coklu ? secimSil() : ogeSil(ctxMenu.id)), 0);
                  }}
                >
                  {t("studio.delete")}
                </button>
              </>
            );
          })()}
        </div>
      )}
    </div>
  );
}

function SayiGirdi(props: { etiket: string; deger: number; onChange: (v: number) => void }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] uppercase tracking-eyebrow text-faint">{props.etiket}</span>
      <Input
        type="number"
        value={Number.isFinite(props.deger) ? Math.round(props.deger * 100) / 100 : 0}
        onChange={(e) => props.onChange(Number(e.target.value) || 0)}
        className="h-7 px-2 font-mono text-[11px] tabular-nums"
      />
    </label>
  );
}

export { studioUzakUygula };
