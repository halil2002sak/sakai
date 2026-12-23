// workspaces.ts - Discord tarzi calisma alanlari: her alanin kendi workbench sekmeleri, gruplar (klasorler) ve kalicilik.
import { gecerliSekmeTuru, okuSekmeler, yazSekmeler, yeniSekmeId, type Sekme } from "./tabs";
import type { Duzen } from "./workbench-duzen";

export type CalismaAlani = {
  id: string;
  ad: string;
  sekmeler: Sekme[];
  aktifId: string;
};

export type CalismaAlaniGrup = {
  id: string;
  ad: string;
  uyeler: string[];
};

export type CalismaDurumu = {
  alanlar: CalismaAlani[];
  gruplar: CalismaAlaniGrup[];
  aktifId: string;
};

const ANAHTAR = "sakai_calisma_alanlari_v1";

export function yeniAlanId(): string {
  return `ws-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function yeniGrupId(): string {
  return `wg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Yeni bos workbench sekmesi: pane yoksa birlesik karsilama + pane ekleme ekrani gorunur. */
export function bosWorkbench(): Sekme {
  return { id: yeniSekmeId("group"), tur: "group", panes: [] };
}

function sekmeTemizle(v: unknown): Sekme[] {
  if (!Array.isArray(v)) return [];
  const out: Sekme[] = [];
  for (const x of v) {
    if (!x || typeof x !== "object") continue;
    const p = x as Record<string, unknown>;
    if (typeof p.id !== "string" || !gecerliSekmeTuru(p.tur)) continue;
    if (p.tur === "home") continue;
    if (out.some((s) => s.id === p.id)) continue;
    const s: Sekme = { id: p.id, tur: p.tur };
    if (typeof p.threadId === "string") s.threadId = p.threadId;
    if (typeof p.path === "string") s.path = p.path;
    if (typeof p.url === "string") s.url = p.url;
    if (typeof p.ad === "string") s.ad = p.ad;
    if (p.layout && typeof p.layout === "object") s.layout = p.layout as Duzen;
    if (Array.isArray(p.panes)) {
      s.panes = p.panes
        .filter((y): y is Record<string, unknown> => Boolean(y) && typeof y === "object")
        .filter((y) => typeof y.id === "string" && typeof y.tur === "string")
        .map((y) => {
          const pane: {
            id: string;
            tur: string;
            threadId?: string;
            slot?: { x: number; y: number; w: number; h: number };
            tabs?: { id: string; tur: string; threadId?: string }[];
            aktifTabId?: string;
          } = { id: y.id as string, tur: y.tur as string };
          if (typeof y.threadId === "string" && y.threadId) pane.threadId = y.threadId;
          if (typeof y.aktifTabId === "string" && y.aktifTabId) pane.aktifTabId = y.aktifTabId;
          if (Array.isArray(y.tabs)) {
            const tabs = (y.tabs as unknown[])
              .filter((t): t is Record<string, unknown> => Boolean(t) && typeof t === "object")
              .filter((t) => typeof t.id === "string" && typeof t.tur === "string")
              .map((t) => ({
                id: t.id as string,
                tur: t.tur as string,
                ...(typeof t.threadId === "string" && t.threadId ? { threadId: t.threadId } : {}),
              }));
            if (tabs.length) pane.tabs = tabs;
          }
          const sl = y.slot as Record<string, unknown> | undefined;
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
    out.push(s);
  }
  return out;
}

function alanTemizle(x: unknown): CalismaAlani | null {
  if (!x || typeof x !== "object") return null;
  const p = x as Record<string, unknown>;
  if (typeof p.id !== "string" || !p.id) return null;
  const ad = typeof p.ad === "string" && p.ad.trim() ? p.ad.trim() : "Genel";
  let sekmeler = sekmeTemizle(p.sekmeler);
  if (!sekmeler.length) sekmeler = [bosWorkbench()];
  const aktifId =
    typeof p.aktifId === "string" && sekmeler.some((s) => s.id === p.aktifId) ? p.aktifId : sekmeler[0]!.id;
  return { id: p.id, ad, sekmeler, aktifId };
}

export function gruplariTemizle(gruplar: CalismaAlaniGrup[], alanlar: CalismaAlani[]): CalismaAlaniGrup[] {
  const gecerli = new Set(alanlar.map((a) => a.id));
  const kullanilan = new Set<string>();
  const out: CalismaAlaniGrup[] = [];
  for (const g of gruplar) {
    if (!g || typeof g.id !== "string") continue;
    const uyeler = (Array.isArray(g.uyeler) ? g.uyeler : []).filter((id) => {
      if (typeof id !== "string" || !gecerli.has(id) || kullanilan.has(id)) return false;
      kullanilan.add(id);
      return true;
    });
    if (uyeler.length < 2) {
      for (const id of uyeler) kullanilan.delete(id);
      continue;
    }
    const ad = typeof g.ad === "string" && g.ad.trim() ? g.ad.trim() : "Grup";
    out.push({ id: g.id, ad, uyeler });
  }
  return out;
}

export function yazCalismaAlanlari(durum: CalismaDurumu): void {
  try {
    const gruplar = gruplariTemizle(durum.gruplar, durum.alanlar);
    localStorage.setItem(ANAHTAR, JSON.stringify({ alanlar: durum.alanlar, gruplar, aktifId: durum.aktifId }));
    const aktif = durum.alanlar.find((a) => a.id === durum.aktifId) ?? durum.alanlar[0];
    if (aktif) yazSekmeler(aktif.sekmeler, aktif.aktifId);
  } catch {
    /* kota */
  }
}

function varsayilanAd(): string {
  try {
    const dilRaw = localStorage.getItem("sakai_lang") ?? "";
    return dilRaw.includes("en") ? "General" : "Genel";
  } catch {
    return "Genel";
  }
}

export function okuCalismaAlani(): CalismaDurumu {
  try {
    const ham = localStorage.getItem(ANAHTAR);
    if (ham) {
      const v = JSON.parse(ham) as unknown as Record<string, unknown>;
      const alanlarRaw = Array.isArray(v?.alanlar) ? v.alanlar : [];
      const alanlar: CalismaAlani[] = [];
      for (const x of alanlarRaw) {
        const a = alanTemizle(x);
        if (a && !alanlar.some((b) => b.id === a.id)) alanlar.push(a);
      }
      if (alanlar.length) {
        const gruplarRaw = Array.isArray(v?.gruplar) ? (v.gruplar as CalismaAlaniGrup[]) : [];
        const gruplar = gruplariTemizle(gruplarRaw, alanlar);
        const aktifId =
          typeof v?.aktifId === "string" && alanlar.some((a) => a.id === v.aktifId) ? v.aktifId : alanlar[0]!.id;
        return { alanlar, gruplar, aktifId };
      }
    }
  } catch {
    /* bozuk kayit: asagida varsayilana don */
  }
  const eskiHam = (() => {
    try {
      return localStorage.getItem("sakai_sekmeler_v1");
    } catch {
      return null;
    }
  })();
  let sekmeler: Sekme[];
  let aktifId: string;
  if (eskiHam) {
    const eski = okuSekmeler();
    sekmeler = eski.sekmeler.filter((x) => x.tur !== "home");
    aktifId = sekmeler.some((x) => x.id === eski.aktifId) ? eski.aktifId : (sekmeler[0]?.id ?? "");
    if (!sekmeler.length) {
      const bos = bosWorkbench();
      sekmeler = [bos];
      aktifId = bos.id;
    }
  } else {
    const bos = bosWorkbench();
    sekmeler = [bos];
    aktifId = bos.id;
  }
  const alan: CalismaAlani = {
    id: yeniAlanId(),
    ad: varsayilanAd(),
    sekmeler,
    aktifId,
  };
  const durum: CalismaDurumu = { alanlar: [alan], gruplar: [], aktifId: alan.id };
  yazCalismaAlanlari(durum);
  return durum;
}
