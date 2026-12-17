// geometri4/ui/sahne-tipler.ts - sahne renkleri + overlay tipleri (React/SVG; canvas yok)
import type { Doc, Page, Pt, Wall } from "../core/model";
import { activePage, wallEnds } from "../core/model";
import type { Camera } from "../core/view";
import { toScreen } from "../core/view";
import { gridStep } from "../core/grid";
import { findLoops, loopPoints } from "../core/loops";
import { curveAt } from "../core/model";

/** Canvas renkleri TEMA değişkenlerinden okunur (açık/koyu tema otomatik uyar). */
const css = (name: string, fallback: string) => {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  } catch { return fallback; }
};
/** Tema anlık görünümü (her render'da okunur). */
export const temaRenk = () => ({
  bg: css("--bg", "#0a0b0d"),
  pageDark: css("--panel-2", "#111216"),
  pageLight: css("--panel-3", "#f4f2ec"),
  line: css("--line", "#1e1e22"),
  text: css("--text", "#ececef"),
  muted: css("--muted", "#8b8b93"),
  faint: css("--faint", "#5f5f68"),
  accent: css("--accent", "#7fb4ff"),
  ok: css("--ok", "#6fd08c"),
  bad: css("--bad", "#ff7b72"),
  warn: css("--warn", "#ffb86b"),
});
export const COL = {
  bg: "#0a0b0d", pageDark: "#111216", pageLight: "#f4f2ec", line: "#1e1e22",
  text: "#ececef", muted: "#8b8b93", faint: "#5f5f68", sel: "#7fb4ff", warn: "#ffb86b", snap: "#ff5da2",
};

export type Overlay = {
  hoverWall?: string | null;
  selected?: Set<string>;
  snapPoint?: { x: number; y: number } | null; // yapıştığı hedef (sayfa-yerel)
  draftLine?: { x0: number; y0: number; x1: number; y1: number } | null; // sayfa-yerel (çizgi)
  draftShape?: { kind: "rect" | "circle"; x0: number; y0: number; x1: number; y1: number } | null; // sayfa-yerel (şekil)
  rubber?: { x0: number; y0: number; x1: number; y1: number } | null;   // kutu seçimi (sayfa-yerel)
  pageDraft?: { x0: number; y0: number; x1: number; y1: number } | null; // dünya — yeni sayfa
  /** seçili bölgeleri (kapalı döngüleri) vurgula — Shape Builder/seçimde net görünsün */
  selectedLoops?: string[][]; // duvar id'leri halkası
  /** duvar aracı tık-tık: ilk tık başlangıcı (sayfa-yerel) — imlece kesikli önizleme */
  wallStart?: { x: number; y: number } | null;
  /** Sayfa araci: baslik tab'i canvas'ta cizilir (metin keskin, konum/zoom canvas ile ayni) */
  pageTool?: boolean;
  cursor?: { x: number; y: number } | null; // sayfa-yerel imleç (tık-tık önizlemesi için)
};
