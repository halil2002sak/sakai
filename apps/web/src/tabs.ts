// tabs.ts - Chrome benzeri sekme modeli: her sekme bir uygulama/arac ornegi.

export type SekmeTuru =
  | "home"
  | "chat"
  | "files"
  | "editor"
  | "terminal"
  | "studio"
  | "browser"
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

export const TEKIL_TURLER: SekmeTuru[] = ["home", "chat", "files", "terminal", "studio", "logs", "settings"];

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
    t === "logs" ||
    t === "settings"
  );
}

export function okuSekmeler(): { sekmeler: Sekme[]; aktifId: string } {
  const varsayilan = { sekmeler: [{ id: "chat", tur: "chat" as SekmeTuru }], aktifId: "chat" };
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
    const aktif = localStorage.getItem("sakai_aktif_sekme") ?? "";
    return { sekmeler, aktifId: sekmeler.some((s) => s.id === aktif) ? aktif : sekmeler[0]!.id };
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
