// tabs.ts - Chrome benzeri sekme modeli: her sekme bir uygulama/arac ornegi.
import type { Duzen } from "./workbench-duzen";

export type SekmeTuru =
  | "home"
  | "group"
  | "chat"
  | "sessions"
  | "files"
  | "editor"
  | "preview"
  | "terminal"
  | "studio"
  | "browser"
  | "models"
  | "api"
  | "profile"
  | "docs"
  | "logs"
  | "settings";

export type Sekme = {
  id: string;
  tur: SekmeTuru;
  threadId?: string;
  path?: string;
  url?: string;
  ad?: string;
  panes?: {
    id: string;
    tur: string;
    threadId?: string;
    slot?: { x: number; y: number; w: number; h: number };
    tabs?: { id: string; tur: string; threadId?: string }[];
    aktifTabId?: string;
  }[];
  layout?: Duzen;
};

export const TEKIL_TURLER: SekmeTuru[] = [
  "sessions",
  "files",
  "editor",
  "preview",
  "terminal",
  "studio",
  "browser",
  "models",
  "api",
  "profile",
  "docs",
  "logs",
  "settings",
];

/** Ayni tur sekmeleri bir arada tutmak icin sabit grup sirasi. */
export const SEKME_SIRA: Record<SekmeTuru, number> = {
  home: 0,
  chat: 1,
  group: 2,
  sessions: 3,
  files: 3,
  editor: 4,
  preview: 5,
  terminal: 6,
  studio: 7,
  browser: 8,
  models: 9,
  api: 10,
  profile: 11,
  docs: 12,
  logs: 13,
  settings: 14,
};

/** Turk bazli otomatik gruplama/siralama (kararli). */
export function sekmeleriGrupla(sekmeler: Sekme[]): Sekme[] {
  return sekmeler
    .map((s, i) => ({ s, i }))
    .sort((a, b) => SEKME_SIRA[a.s.tur] - SEKME_SIRA[b.s.tur] || a.i - b.i)
    .map((x) => x.s);
}

const ANAHTAR = "sakai_sekmeler_v1";

export function yeniSekmeId(tur: SekmeTuru): string {
  return `${tur}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function gecerliSekmeTuru(t: unknown): t is SekmeTuru {
  return (
    t === "home" ||
    t === "group" ||
    t === "chat" ||
    t === "sessions" ||
    t === "files" ||
    t === "editor" ||
    t === "preview" ||
    t === "terminal" ||
    t === "studio" ||
    t === "browser" ||
    t === "models" ||
    t === "api" ||
    t === "profile" ||
    t === "docs" ||
    t === "logs" ||
    t === "settings"
  );
}

export function okuSekmeler(): { sekmeler: Sekme[]; aktifId: string } {
  const homeId = yeniSekmeId("home");
  const varsayilan = {
    sekmeler: [
      { id: homeId, tur: "home" as SekmeTuru },
      { id: "chat", tur: "chat" as SekmeTuru },
    ],
    aktifId: homeId,
  };
  try {
    const ham = localStorage.getItem(ANAHTAR);
    if (!ham) return varsayilan;
    const v = JSON.parse(ham) as unknown;
    if (!Array.isArray(v)) return varsayilan;
    const aktifHam = localStorage.getItem("sakai_aktif_sekme") ?? "";
    const sekmeler: Sekme[] = [];
    const eskiEditor: { path: string; ad?: string }[] = [];
    const eskiOnizleme: { path: string; ad?: string }[] = [];
    const eskiTarayici: { id: string; url: string; ad: string }[] = [];
    const eslesme = new Map<string, string>();
    let editorVar = false;
    let onizlemeVar = false;
    let tarayiciVar = false;
    let eskiEditorAktif = "";
    let eskiOnizlemeAktif = "";
    let eskiTarayiciAktif = "";
    for (const x of v) {
      if (!x || typeof x !== "object") continue;
      const p = x as Record<string, unknown>;
      if (typeof p.id !== "string" || !gecerliSekmeTuru(p.tur)) continue;
      if (sekmeler.some((s) => s.id === p.id)) continue;
      const s: Sekme = { id: p.id, tur: p.tur };
      if (typeof p.threadId === "string") s.threadId = p.threadId;
      if (typeof p.path === "string") s.path = p.path;
      if (typeof p.url === "string") s.url = p.url;
      if (typeof p.ad === "string") s.ad = p.ad;
      if (p.layout && typeof p.layout === "object") s.layout = p.layout as Duzen;
      if (Array.isArray(p.panes)) {
        s.panes = p.panes
          .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object")
          .filter((x) => typeof x.id === "string" && typeof x.tur === "string")
          .map((x) => {
            const pane: {
              id: string;
              tur: string;
              threadId?: string;
              slot?: { x: number; y: number; w: number; h: number };
              tabs?: { id: string; tur: string; threadId?: string }[];
              aktifTabId?: string;
            } = { id: x.id as string, tur: x.tur as string };
            if (typeof x.threadId === "string" && x.threadId) pane.threadId = x.threadId;
            if (typeof x.aktifTabId === "string" && x.aktifTabId) pane.aktifTabId = x.aktifTabId;
            if (Array.isArray(x.tabs)) {
              pane.tabs = (x.tabs as unknown[])
                .filter((t): t is Record<string, unknown> => Boolean(t) && typeof t === "object")
                .filter((t) => typeof t.id === "string" && typeof t.tur === "string")
                .map((t) => ({
                  id: t.id as string,
                  tur: t.tur as string,
                  ...(typeof t.threadId === "string" && t.threadId ? { threadId: t.threadId } : {}),
                }));
            }
            const sl = x.slot as Record<string, unknown> | undefined;
            if (
              sl &&
              typeof sl === "object" &&
              typeof sl.x === "number" &&
              typeof sl.y === "number" &&
              typeof sl.w === "number" &&
              typeof sl.h === "number"
            ) {
              pane.slot = { x: sl.x, y: sl.y, w: sl.w, h: sl.h };
            }
            return pane;
          });
      }

      // Eski surumde her dosya ayri dis sekmeydi; ic sekmelere tek dis sekmeye tasi.
      if (s.tur === "editor") {
        if (!editorVar) {
          sekmeler.push({ id: "editor", tur: "editor" });
          editorVar = true;
        }
        eslesme.set(s.id, "editor");
        if (s.path) {
          eskiEditor.push({ path: s.path, ad: s.ad });
          if (s.id === aktifHam) eskiEditorAktif = s.path;
        }
        continue;
      }
      if (s.tur === "preview") {
        if (!onizlemeVar) {
          sekmeler.push({ id: "preview", tur: "preview" });
          onizlemeVar = true;
        }
        eslesme.set(s.id, "preview");
        if (s.path) {
          eskiOnizleme.push({ path: s.path, ad: s.ad });
          if (s.id === aktifHam) eskiOnizlemeAktif = s.path;
        }
        continue;
      }
      if (s.tur === "browser" && s.id !== "browser") {
        if (!tarayiciVar) {
          sekmeler.push({ id: "browser", tur: "browser" });
          tarayiciVar = true;
        }
        eslesme.set(s.id, "browser");
        eskiTarayici.push({ id: s.id, url: s.url ?? "", ad: s.ad ?? "" });
        if (s.id === aktifHam) eskiTarayiciAktif = s.id;
        continue;
      }
      sekmeler.push(s);
    }
    if (!sekmeler.length) return varsayilan;

    function tasi(anahtar: string, aktifAnahtar: string, eklenen: { path: string; ad?: string }[], aktifPath: string) {
      if (!eklenen.length) return;
      try {
        const mevcutRaw = localStorage.getItem(anahtar);
        const mevcut = mevcutRaw ? (JSON.parse(mevcutRaw) as unknown) : [];
        const liste: { path: string; ad: string }[] = Array.isArray(mevcut)
          ? mevcut
              .filter((f): f is { path: string; ad?: string } => Boolean(f) && typeof (f as { path?: unknown }).path === "string")
              .map((f) => ({ path: f.path, ad: typeof f.ad === "string" && f.ad ? f.ad : (f.path.split("/").pop() ?? f.path) }))
          : [];
        for (const f of eklenen) {
          if (f.path && !liste.some((x) => x.path === f.path)) {
            liste.push({ path: f.path, ad: f.ad || f.path.split("/").pop() || f.path });
          }
        }
        localStorage.setItem(anahtar, JSON.stringify(liste));
        if (aktifPath) localStorage.setItem(aktifAnahtar, aktifPath);
      } catch {
        /* kota */
      }
    }
    tasi("sakai_editor_dosyalar", "sakai_editor_aktif", eskiEditor, eskiEditorAktif);
    tasi("sakai_onizleme_dosyalar", "sakai_onizleme_aktif", eskiOnizleme, eskiOnizlemeAktif);
    if (eskiTarayici.length) {
      try {
        const mevcutRaw = localStorage.getItem("sakai_tarayici_sekmeler");
        const mevcut = mevcutRaw ? (JSON.parse(mevcutRaw) as unknown) : [];
        const liste: { id: string; url: string; ad: string }[] = Array.isArray(mevcut)
          ? mevcut
              .filter((f): f is { id?: string; url?: string; ad?: string } => Boolean(f) && typeof f === "object")
              .map((f, i) => ({ id: typeof f.id === "string" && f.id ? f.id : `br-${i}`, url: f.url ?? "", ad: f.ad ?? "" }))
          : [];
        for (const f of eskiTarayici) {
          if (!liste.some((x) => x.id === f.id)) liste.push(f);
        }
        localStorage.setItem("sakai_tarayici_sekmeler", JSON.stringify(liste));
        if (eskiTarayiciAktif) localStorage.setItem("sakai_tarayici_aktif", eskiTarayiciAktif);
      } catch {
        /* kota */
      }
    }

    const sirali = sekmeleriGrupla(sekmeler);
    const eslenen = eslesme.get(aktifHam);
    const aktif = sirali.some((s) => s.id === (eslenen ?? aktifHam)) ? (eslenen ?? aktifHam) : sirali[0]!.id;
    return { sekmeler: sirali, aktifId: aktif };
  } catch {
    return varsayilan;
  }
}

export function yazSekmeler(sekmeler: Sekme[], aktifId: string): void {
  try {
    localStorage.setItem(ANAHTAR, JSON.stringify(sekmeler));
    localStorage.setItem("sakai_aktif_sekme", aktifId);
  } catch {
    /* kota */
  }
}

export function okuAktifSekme(): string {
  try {
    return localStorage.getItem("sakai_aktif_sekme") ?? "";
  } catch {
    return "";
  }
}
