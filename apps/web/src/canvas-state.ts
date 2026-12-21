// canvas-state.ts - bos pencere uzerindeki serbest paneller (pencere icinde pencere).

export type PanelKind = "chat" | "sessions" | "ide" | "studio" | "browser" | "settings" | "logs";

export type Panel = {
  id: string;
  kind: PanelKind;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  threadId?: string;
  url?: string;
};

export const UST_YUKSEKLIK = 36;
export const TEKIL_PANELLER: PanelKind[] = ["sessions", "ide", "studio", "settings", "logs"];

export const PANEL_BOYUT: Record<PanelKind, { w: number; h: number; minW: number; minH: number }> = {
  chat: { w: 500, h: 560, minW: 340, minH: 260 },
  sessions: { w: 260, h: 520, minW: 220, minH: 240 },
  ide: { w: 920, h: 620, minW: 520, minH: 360 },
  studio: { w: 920, h: 640, minW: 560, minH: 380 },
  browser: { w: 820, h: 580, minW: 420, minH: 320 },
  settings: { w: 800, h: 580, minW: 520, minH: 360 },
  logs: { w: 720, h: 520, minW: 380, minH: 300 },
};

const ANAHTAR = "sakai_canvas";

export function panolId(): string {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function okuPanolar(): Panel[] {
  try {
    const ham = localStorage.getItem(ANAHTAR);
    if (!ham) return [];
    const v = JSON.parse(ham) as unknown;
    if (!Array.isArray(v)) return [];
    return v
      .filter((p): p is Panel => Boolean(p) && typeof p === "object" && typeof (p as Panel).id === "string" && typeof (p as Panel).kind === "string")
      .map((p) => ({
        ...p,
        x: Number.isFinite(p.x) ? p.x : 40,
        y: Number.isFinite(p.y) ? p.y : 40,
        w: Number.isFinite(p.w) ? p.w : 480,
        h: Number.isFinite(p.h) ? p.h : 420,
        z: Number.isFinite(p.z) ? p.z : 1,
      }));
  } catch {
    return [];
  }
}

export function yazPanolar(panolar: Panel[]): void {
  try {
    localStorage.setItem(ANAHTAR, JSON.stringify(panolar));
  } catch {
    /* kota */
  }
}

export function sinirlaPanel(p: Panel): Panel {
  const alanW = Math.max(320, window.innerWidth);
  const alanH = Math.max(240, window.innerHeight - UST_YUKSEKLIK);
  const b = PANEL_BOYUT[p.kind];
  const w = Math.max(b.minW, Math.min(alanW, p.w));
  const h = Math.max(b.minH, Math.min(alanH, p.h));
  return {
    ...p,
    w,
    h,
    x: Math.max(0, Math.min(alanW - w, p.x)),
    y: Math.max(0, Math.min(alanH - h, p.y)),
  };
}

export function yeniPanel(kind: PanelKind, mevcut: Panel[], ek?: Partial<Panel>): Panel {
  const alanW = Math.max(360, window.innerWidth);
  const alanH = Math.max(260, window.innerHeight - UST_YUKSEKLIK);
  const b = PANEL_BOYUT[kind];
  const w = Math.min(b.w, Math.max(b.minW, alanW - 24));
  const h = Math.min(b.h, Math.max(b.minH, alanH - 24));
  const kay = (mevcut.length % 6) * 22;
  const x = Math.max(8, Math.min(alanW - w - 8, Math.round((alanW - w) / 2) + kay));
  const y = Math.max(8, Math.min(alanH - h - 8, Math.round((alanH - h) / 2) + kay));
  const z = Math.max(0, ...mevcut.map((p) => p.z)) + 1;
  return { ...ek, id: panolId(), kind, x, y, w, h, z };
}

/** Panelleri tuvale izgara olarak yerlestir. */
export function panolariDose(panolar: Panel[]): Panel[] {
  if (!panolar.length) return panolar;
  const alanW = Math.max(360, window.innerWidth);
  const alanH = Math.max(260, window.innerHeight - UST_YUKSEKLIK);
  const n = panolar.length;
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  const gap = 8;
  const cw = Math.floor((alanW - gap * (cols + 1)) / cols);
  const ch = Math.floor((alanH - gap * (rows + 1)) / rows);
  return panolar.map((p, i) => {
    const b = PANEL_BOYUT[p.kind];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cellX = gap + col * (cw + gap);
    const cellY = gap + row * (ch + gap);
    const w = Math.max(Math.min(b.minW, cw), cw);
    const h = Math.max(Math.min(b.minH, ch), ch);
    return { ...p, x: cellX, y: cellY, w, h };
  });
}
