// tabs.ts - Chrome benzeri sekme modeli: her sekme bir uygulama/arac ornegi.

export type SekmeTuru =
  | "home"
  | "chat"
  | "files"
  | "editor"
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
};

export const TEKIL_TURLER: SekmeTuru[] = [
  "chat",
  "files",
  "terminal",
  "studio",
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
  files: 2,
  editor: 3,
  terminal: 4,
  studio: 5,
  browser: 6,
  models: 7,
  api: 8,
  profile: 9,
  docs: 10,
  logs: 11,
  settings: 12,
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

function gecerli(t: unknown): t is SekmeTuru {
  return (
    t === "home" ||
    t === "chat" ||
    t === "files" ||
    t === "editor" ||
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
    const sekmeler: Sekme[] = [];
    for (const x of v) {
      if (!x || typeof x !== "object") continue;
      const p = x as Record<string, unknown>;
      if (typeof p.id !== "string" || !gecerli(p.tur)) continue;
      if (sekmeler.some((s) => s.id === p.id)) continue;
      const s: Sekme = { id: p.id, tur: p.tur };
      if (typeof p.threadId === "string") s.threadId = p.threadId;
      if (typeof p.path === "string") s.path = p.path;
      if (typeof p.url === "string") s.url = p.url;
      if (typeof p.ad === "string") s.ad = p.ad;
      sekmeler.push(s);
    }
    if (!sekmeler.length) return varsayilan;
    const sirali = sekmeleriGrupla(sekmeler);
    const aktif = localStorage.getItem("sakai_aktif_sekme") ?? "";
    return { sekmeler: sirali, aktifId: sirali.some((s) => s.id === aktif) ? aktif : sirali[0]!.id };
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
