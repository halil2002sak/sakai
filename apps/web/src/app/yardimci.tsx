// app/yardimci.tsx - kabuk yardimcilari: surum, masaustu ekrani, eski tarayici verisi, sure bicimi.
import { APP_NAME } from "../brand";
import { ceviri, type Dil } from "../i18n";
import { oku } from "../shell/storage";

export const SURUM = "v1.1.10";

export const GRUP_SABLONLARI: { anahtar: string; panes: string[] }[] = [
  { anahtar: "kod", panes: ["files", "editor", "terminal"] },
  { anahtar: "arastirma", panes: ["chat", "browser"] },
  { anahtar: "sohbet", panes: ["chat", "files"] },
  { anahtar: "bos", panes: [] },
];

export function MasaustuEkrani() {
  const dil = oku<Dil>("sakai_lang", "tr");
  const t = ceviri(dil);
  return (
    <div className="masaustu-ekran">
      <div className="masaustu-kutu">
        <div className="masaustu-ad">{APP_NAME}</div>
        <p>{t("app.desktopOnly")}</p>
        <p className="masaustu-not">{t("app.desktopOnlyHint")}</p>
      </div>
    </div>
  );
}

export function dosyaListesiOku(anahtar: string): { path: string; ad: string }[] {
  try {
    const j = JSON.parse(localStorage.getItem(anahtar) || "[]") as unknown;
    if (!Array.isArray(j)) return [];
    return j
      .filter((f): f is { path: string; ad?: string } => Boolean(f) && typeof (f as { path?: unknown }).path === "string")
      .map((f) => ({ path: f.path, ad: typeof f.ad === "string" && f.ad ? f.ad : (f.path.split("/").pop() ?? f.path) }));
  } catch {
    return [];
  }
}

export type TarayiciPane = { id: string; url: string; ad: string };
export type TarayiciSekme = { id: string; panes: TarayiciPane[]; aktifPaneId: string };

export function yeniTarayiciPaneId(): string {
  return `br-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function yeniTarayiciSekmeId(): string {
  return `bt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function yeniTarayiciSekme(): TarayiciSekme {
  const pane: TarayiciPane = { id: yeniTarayiciPaneId(), url: "", ad: "" };
  return { id: yeniTarayiciSekmeId(), panes: [pane], aktifPaneId: pane.id };
}

export function tarayiciVerisiOku(): { tabs: TarayiciSekme[]; aktifId: string } {
  try {
    const ham = localStorage.getItem("sakai_tarayici_sekmeler");
    if (!ham) return { tabs: [], aktifId: "" };
    const j = JSON.parse(ham) as unknown;
    if (!Array.isArray(j)) return { tabs: [], aktifId: "" };
    const tabs: TarayiciSekme[] = [];
    const paneEsleme = new Map<string, string>();
    const kullanilanPane = new Set<string>();
    const tekilPane = (id: string) => {
      let p = id || yeniTarayiciPaneId();
      while (kullanilanPane.has(p)) p = yeniTarayiciPaneId();
      kullanilanPane.add(p);
      return p;
    };
    for (let i = 0; i < j.length; i++) {
      const x = j[i] as Record<string, unknown> | null;
      if (!x || typeof x !== "object") continue;
      if (Array.isArray(x.panes)) {
        const panes: TarayiciPane[] = [];
        for (const hamPane of x.panes) {
          const p = hamPane as Record<string, unknown> | null;
          if (!p || typeof p !== "object") continue;
          panes.push({
            id: tekilPane(typeof p.id === "string" ? p.id : ""),
            url: typeof p.url === "string" ? p.url : "",
            ad: typeof p.ad === "string" ? p.ad : "",
          });
        }
        if (!panes.length) continue;
        let tid = typeof x.id === "string" && x.id ? x.id : yeniTarayiciSekmeId();
        while (tabs.some((t) => t.id === tid)) tid = yeniTarayiciSekmeId();
        const aktifPaneId =
          typeof x.aktifPaneId === "string" && panes.some((p) => p.id === x.aktifPaneId)
            ? x.aktifPaneId
            : panes[0]!.id;
        tabs.push({ id: tid, panes, aktifPaneId });
      } else if (typeof x.url === "string" || typeof x.id === "string") {
        // Eski duz sayfa kaydi -> tek panelli sekme
        const paneId = tekilPane(typeof x.id === "string" ? x.id : "");
        const pane: TarayiciPane = {
          id: paneId,
          url: typeof x.url === "string" ? x.url : "",
          ad: typeof x.ad === "string" ? x.ad : "",
        };
        let tabId = `bt-${paneId}`;
        while (tabs.some((t) => t.id === tabId)) tabId = yeniTarayiciSekmeId();
        tabs.push({ id: tabId, panes: [pane], aktifPaneId: paneId });
        paneEsleme.set(paneId, tabId);
      }
    }
    const hamAktif = localStorage.getItem("sakai_tarayici_aktif") ?? "";
    const eslenen = paneEsleme.get(hamAktif);
    const hedef = eslenen ?? hamAktif;
    const aktifId = tabs.some((t) => t.id === hedef) ? hedef : (tabs[tabs.length - 1]?.id ?? "");
    return { tabs, aktifId };
  } catch {
    return { tabs: [], aktifId: "" };
  }
}

export function captureSureYaz(saniye: number): string {
  const s = Math.max(0, Math.floor(saniye));
  const sa = Math.floor(s / 3600);
  const dk = Math.floor((s % 3600) / 60);
  const sn = s % 60;
  const iki = (n: number) => String(n).padStart(2, "0");
  return sa > 0 ? `${sa}:${iki(dk)}:${iki(sn)}` : `${iki(dk)}:${iki(sn)}`;
}

export function hostOf(u: string): string {
  try {
    return new URL(u).host.replace(/^www\./, "");
  } catch {
    return u;
  }
}
