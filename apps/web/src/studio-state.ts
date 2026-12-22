// studio-state.ts - Studio belgesi: tek kaynak (localStorage + dinleyiciler + AI uzaktan uygulama).

export type StudioFont = "sans" | "serif" | "mono";

export type StudioOge = {
  id: string;
  type: "rect" | "ellipse" | "line" | "text" | "path";
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  text?: string;
  size?: number;
  font?: StudioFont;
  weight?: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  radius?: number;
  opacity?: number;
  d?: string;
  name?: string;
  hidden?: boolean;
  rotation?: number;
  /** path: orijinal d boyutlari (olcekleme icin) */
  bw?: number;
  bh?: number;
};

export type StudioDoc = {
  name: string;
  width: number;
  height: number;
  background: string;
  elements: StudioOge[];
};

const ANAHTAR = "sakai_studio_doc";

export const STUDIO_PALET = [
  "var(--color-black-2)",
  "var(--color-black-6)",
  "var(--color-gray-2)",
  "var(--color-gray-4)",
  "var(--color-gray-6)",
  "var(--color-white-2)",
  "var(--color-white-6)",
  "var(--color-blue-3)",
  "var(--color-red-3)",
  "var(--color-green-3)",
  "var(--color-amber-3)",
  "var(--color-violet-3)",
  "transparent",
];

function varsayilanDoc(): StudioDoc {
  return {
    name: "Sakai brand card",
    width: 1200,
    height: 800,
    background: "var(--color-white-2)",
    elements: [
      { id: "el-1", type: "rect", x: 70, y: 70, w: 1060, h: 660, fill: "var(--color-black-2)", radius: 32, strokeWidth: 0, opacity: 1 },
      { id: "el-2", type: "ellipse", x: 890, y: 150, w: 150, h: 150, fill: "var(--color-blue-3)", strokeWidth: 0, opacity: 1 },
      { id: "el-3", type: "text", x: 140, y: 360, text: "sakai", size: 220, font: "serif", weight: 650, fill: "var(--color-white-3)", opacity: 1 },
      { id: "el-4", type: "text", x: 148, y: 630, text: "local AI workbench", size: 36, font: "sans", weight: 500, fill: "var(--color-gray-5)", opacity: 1 },
    ],
  };
}

function renkDuzelt(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const k = v.trim().toLowerCase();
  const harita: Record<string, string> = {
    red: "var(--color-red-3)",
    blue: "var(--color-blue-3)",
    green: "var(--color-green-3)",
    amber: "var(--color-amber-3)",
    yellow: "var(--color-amber-3)",
    violet: "var(--color-violet-3)",
    purple: "var(--color-violet-3)",
    black: "var(--color-black-2)",
    white: "var(--color-white-6)",
    gray: "var(--color-gray-4)",
    grey: "var(--color-gray-4)",
    transparent: "transparent",
    none: "transparent",
  };
  return harita[k] ?? v;
}

export function studioNormalize(raw: unknown): StudioDoc {
  const d = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const vars = varsayilanDoc();
  const ogeler = Array.isArray(d.elements) ? d.elements : [];
  return {
    name: typeof d.name === "string" && d.name.trim() ? d.name : vars.name,
    width: Math.max(100, Math.min(4000, typeof d.width === "number" ? d.width : vars.width)),
    height: Math.max(100, Math.min(4000, typeof d.height === "number" ? d.height : vars.height)),
    background: typeof d.background === "string" ? renkDuzelt(d.background) ?? vars.background : vars.background,
    elements: ogeler
      .filter((e): e is Record<string, unknown> => Boolean(e) && typeof e === "object")
      .map((e, i) => {
        const tip = typeof e.type === "string" && ["rect", "ellipse", "line", "text", "path"].includes(e.type)
          ? (e.type as StudioOge["type"])
          : "rect";
        const oge: StudioOge = {
          ...(e as unknown as StudioOge),
          id: typeof e.id === "string" && e.id ? e.id : `el-remote-${i}`,
          type: tip,
        };
        if (oge.w === undefined && typeof e.width === "number") oge.w = e.width;
        if (oge.h === undefined && typeof e.height === "number") oge.h = e.height;
        if (oge.size === undefined && typeof e.fontSize === "number") oge.size = e.fontSize;
        if (oge.w === undefined && (tip === "rect" || tip === "ellipse")) oge.w = 120;
        if (oge.h === undefined && (tip === "rect" || tip === "ellipse")) oge.h = 120;
        if (oge.x === undefined && tip !== "line") oge.x = 0;
        if (oge.y === undefined && tip !== "line") oge.y = 0;
        if (oge.fill !== undefined) oge.fill = renkDuzelt(oge.fill) ?? oge.fill;
        if (oge.stroke !== undefined) oge.stroke = renkDuzelt(oge.stroke) ?? oge.stroke;
        return oge;
      }),
  };
}

function baslangic(): StudioDoc {
  try {
    const ham = localStorage.getItem(ANAHTAR);
    if (ham) return studioNormalize(JSON.parse(ham));
  } catch {
    /* bozuk kayit */
  }
  return varsayilanDoc();
}

let doc: StudioDoc = baslangic();
const dinleyiciler = new Set<() => void>();

export function studioAl(): StudioDoc {
  return doc;
}

export function studioDinle(fn: () => void): () => void {
  dinleyiciler.add(fn);
  return () => {
    dinleyiciler.delete(fn);
  };
}

export function studioYaz(next: StudioDoc | ((d: StudioDoc) => StudioDoc)): StudioDoc {
  doc = typeof next === "function" ? next(doc) : next;
  try {
    localStorage.setItem(ANAHTAR, JSON.stringify(doc));
  } catch {
    /* kota */
  }
  dinleyiciler.forEach((fn) => fn());
  return doc;
}

/** AI / inbox'tan gelen belgeyi uygula. */
export function studioUzakUygula(raw: unknown): StudioDoc {
  return studioYaz(studioNormalize(raw));
}

export function studioYeniId(onek = "el"): string {
  return `${onek}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export type StudioDosya = { path: string; ad: string };

const DOSYA_ANAHTAR = "sakai_studio_file";

export function studioDosyaAl(): StudioDosya | null {
  try {
    const ham = localStorage.getItem(DOSYA_ANAHTAR);
    if (!ham) return null;
    const j = JSON.parse(ham) as Partial<StudioDosya>;
    if (typeof j.path === "string" && typeof j.ad === "string") return { path: j.path, ad: j.ad };
  } catch {
    /* */
  }
  return null;
}

export function studioDosyaYaz(d: StudioDosya | null): void {
  try {
    if (d) localStorage.setItem(DOSYA_ANAHTAR, JSON.stringify(d));
    else localStorage.removeItem(DOSYA_ANAHTAR);
  } catch {
    /* */
  }
  window.dispatchEvent(new Event("sakai:studio-dosya"));
}
