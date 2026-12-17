// shell/types.ts - kabuk tipleri (sekmeler, oturum, gezinti)
import type { Mesaj } from "../api";

export type Oturum = { id: string; ad: string; mesajlar: Mesaj[]; guncelleme: number };

export type Sekme =
  | { id: string; kind: "chat"; threadId: string; taslak?: string }
  | { id: string; kind: "settings" }
  | { id: string; kind: "profile" }
  | { id: string; kind: "browser"; url: string }
  | { id: string; kind: "logs" }
  | { id: string; kind: "api" }
  | { id: string; kind: "terminal"; shell?: string; nesil?: number }
  | { id: string; kind: "files" }
  | { id: string; kind: "svg" }
  | { id: string; kind: "dev" };

export type SekmeKind = Sekme["kind"];

export type Gezinti = { url: string; ad: string };

export const SEKME_TURLERI: SekmeKind[] = ["chat", "settings", "profile", "browser", "logs", "api", "terminal", "files", "svg", "dev"];

// eski kayitlardaki "home" sekmeleri chat'in evine cevrilir
export function eskiSekmeDuzelt(x: unknown): Sekme | null {
  if (typeof x !== "object" || x === null) return null;
  const v = x as Record<string, unknown>;
  if (v.kind === "home" && typeof v.id === "string") return { id: "home", kind: "chat", threadId: "" };
  return null;
}

export function sekmeGecerli(x: unknown): x is Sekme {
  if (typeof x !== "object" || x === null) return false;
  const v = x as Record<string, unknown>;
  if (typeof v.id !== "string" || !v.id) return false;
  if (typeof v.kind !== "string" || !SEKME_TURLERI.includes(v.kind as SekmeKind)) return false;
  if (v.kind === "chat" && typeof v.threadId !== "string") return false;
  if (v.kind === "browser" && typeof v.url !== "string") return false;
  if (v.taslak !== undefined && typeof v.taslak !== "string") return false;
  return true;
}
