// shell/types.ts - kabuk tipleri (sekmeler, oturum, gezinme) + eski sekme gocu.
import type { Mesaj } from "../api";

export type Oturum = { id: string; ad: string; mesajlar: Mesaj[]; guncelleme: number };

export type Sekme =
  | { id: string; kind: "home" }
  | { id: string; kind: "chat"; threadId: string; taslak?: string }
  | { id: string; kind: "ide" }
  | { id: string; kind: "studio" }
  | { id: string; kind: "settings" }
  | { id: string; kind: "browser"; url: string }
  | { id: string; kind: "logs" };

export type SekmeKind = Sekme["kind"];

export type Gezinti = { url: string; ad: string };

export const SEKME_TURLERI: SekmeKind[] = ["home", "chat", "ide", "studio", "settings", "browser", "logs"];

export const TEKIL_KINDS: SekmeKind[] = ["home", "ide", "studio", "settings", "logs"];

/** Eski kayitlari (home chat, files/terminal, svg) yeni uygulama yapisina cevirir. */
export function sekmeGoc(x: unknown): Sekme | null {
  if (typeof x !== "object" || x === null) return null;
  const v = x as Record<string, unknown>;
  const id = typeof v.id === "string" && v.id ? v.id : "";
  const kind = typeof v.kind === "string" ? v.kind : "";
  if (kind === "home" || (kind === "chat" && id === "home" && !v.threadId)) {
    return { id: "home", kind: "home" };
  }
  if (kind === "files" || kind === "terminal") return { id: "ide", kind: "ide" };
  if (kind === "svg") return { id: "studio", kind: "studio" };
  if (kind === "ide") return { id: "ide", kind: "ide" };
  if (kind === "studio") return { id: "studio", kind: "studio" };
  if (kind === "settings") return { id: "settings", kind: "settings" };
  if (kind === "logs") return { id: "logs", kind: "logs" };
  if (kind === "browser") {
    if (!id) return null;
    return { id, kind: "browser", url: typeof v.url === "string" ? v.url : "" };
  }
  if (kind === "chat") {
    if (!id) return null;
    return {
      id,
      kind: "chat",
      threadId: typeof v.threadId === "string" ? v.threadId : "",
      ...(typeof v.taslak === "string" && v.taslak ? { taslak: v.taslak } : {}),
    };
  }
  return null;
}

export function sekmeGecerli(x: unknown): x is Sekme {
  return sekmeGoc(x) !== null;
}
