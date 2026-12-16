// shell/storage.ts - localStorage sarmalayıcı + küçük yardımcılar
import type { Mesaj } from "../api";

export function oku<T>(anahtar: string, ilk: T): T {
  try {
    const v = localStorage.getItem(anahtar);
    return v ? (JSON.parse(v) as T) : ilk;
  } catch {
    return ilk;
  }
}

export function yaz(anahtar: string, v: unknown): void {
  try {
    localStorage.setItem(anahtar, JSON.stringify(v));
  } catch {
    /* dolu olabilir */
  }
}

export function saat(): string {
  return new Date().toLocaleTimeString();
}

export function kimlik(): string {
  return crypto.randomUUID().slice(0, 8);
}

/** Sohbet oturumu başlığı: ilk kullanıcı mesajının ilk 34 karakteri. */
export function adOf(mesajlar: Mesaj[]): string {
  for (const m of mesajlar) {
    if (m.role !== "user") continue;
    const t = m.content
      .filter((b) => b.type === "text")
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("")
      .trim();
    if (t) return t.length > 34 ? `${t.slice(0, 34)}…` : t;
  }
  return "";
}
