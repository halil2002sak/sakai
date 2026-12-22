// devmode.tsx - Dev Mode sekmesi: hata / uyari / olay canli paneli
import { useEffect, useState } from "react";

import { Btn, Segmented } from "./ui";
export type DevOlay = { t: number; seviye: "hata" | "uyari" | "bilgi"; kaynak: string; mesaj: string };

const GLOBAL_OLAYLAR: DevOlay[] = [];
const DINLEYENLER = new Set<() => void>();
export function devOlay(seviye: DevOlay["seviye"], kaynak: string, mesaj: string) {
  GLOBAL_OLAYLAR.push({ t: Date.now(), seviye, kaynak, mesaj: String(mesaj).slice(0, 600) });
  if (GLOBAL_OLAYLAR.length > 300) GLOBAL_OLAYLAR.shift();
  DINLEYENLER.forEach((f) => f());
}
export function devOlaylar() { return GLOBAL_OLAYLAR; }
export function devTemizle() { GLOBAL_OLAYLAR.length = 0; DINLEYENLER.forEach((f) => f()); }

// global yakalayici: pencere yuklenir yuklenmez kurulur (app.tsx import eder)
let kuruldu = false;
export function devYakala() {
  if (kuruldu || typeof window === "undefined") return;
  kuruldu = true;
  window.addEventListener("error", (e) => devOlay("hata", "js", `${e.message} @ ${e.filename || "?"}:${e.lineno || 0}`));
  window.addEventListener("unhandledrejection", (e) => devOlay("hata", "promise", (e.reason as Error)?.message ?? String(e.reason)));
  const ce = console.error.bind(console);
  console.error = (...a: unknown[]) => { devOlay("hata", "console", a.map((x) => (x instanceof Error ? x.message : typeof x === "string" ? x : JSON.stringify(x))).join(" ")); ce(...a); };
  const cw = console.warn.bind(console);
  console.warn = (...a: unknown[]) => { devOlay("uyari", "console", a.map((x) => (x instanceof Error ? x.message : typeof x === "string" ? x : JSON.stringify(x))).join(" ")); cw(...a); };
  // ag hatasi
  const of = window.fetch.bind(window);
  const sar = (async (...args: Parameters<typeof fetch>) => {
    try { return await of(...args); }
    catch (err) {
      const u = typeof args[0] === "string" ? args[0] : (args[0] as Request)?.url ?? "fetch";
      devOlay("hata", "network", `${u} → ${(err as Error).message}`);
      throw err;
    }
  }) as typeof fetch;
  window.fetch = sar;
  const os = XMLHttpRequest.prototype.open;
  void os;
}

const SEV_SINIF: Record<DevOlay["seviye"], string> = {
  hata: "text-bad",
  uyari: "text-warn",
  bilgi: "text-muted",
};

export function DevModeView(props: { t: (k: string) => string }) {
  const { t } = props;
  const [olaylar, setOlaylar] = useState<DevOlay[]>(() => [...GLOBAL_OLAYLAR]);
  const [filtre, setFiltre] = useState<"hepsi" | "hata" | "uyari" | "bilgi">("hepsi");
  const [dev, setDev] = useState(false);
  useEffect(() => {
    const yenile = () => setOlaylar([...GLOBAL_OLAYLAR]);
    DINLEYENLER.add(yenile);
    void fetch("/__dev")
      .then((r) => (r.ok ? r.json() : { dev: false }))
      .then((j) => setDev(Boolean(j?.dev)))
      .catch(() => {});
    return () => {
      DINLEYENLER.delete(yenile);
    };
  }, []);
  const g = olaylar.filter((o) => filtre === "hepsi" || o.seviye === filtre).reverse();
  const say = (s: DevOlay["seviye"]) => olaylar.filter((o) => o.seviye === s).length;
  const etiket: Record<"hepsi" | "hata" | "uyari" | "bilgi", string> = {
    hepsi: t("dev.all"),
    hata: t("dev.error"),
    uyari: t("dev.warn"),
    bilgi: t("dev.info"),
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-[0.09em] text-text">{t("dev.title")}</span>
        <span className={`flex items-center gap-1.5 text-[11px] ${dev ? "text-ok" : "text-faint"}`}>
          <span className={`size-1.5 rounded-full ${dev ? "bg-ok" : "bg-faint"}`} />
          {dev ? t("dev.statusDev") : t("dev.statusProd")}
        </span>
        <span className="flex-1" />
        <Segmented
          size="sm"
          value={filtre}
          options={(["hepsi", "hata", "uyari", "bilgi"] as const).map((k) => ({
            value: k,
            label: `${etiket[k]} (${k === "hepsi" ? olaylar.length : say(k)})`,
          }))}
          onChange={setFiltre}
        />
        <Btn variant="ghost" size="sm" onClick={devTemizle}>
          {t("dev.clear")}
        </Btn>
        <Btn variant="ghost" size="sm" onClick={() => location.reload()}>
          {t("dev.reload")}
        </Btn>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        {!g.length ? (
          <p className="px-4 py-14 text-center text-[12px] text-faint">{t("dev.empty")}</p>
        ) : (
          g.map((o, i) => (
            <div
              key={i}
              className="grid grid-cols-[64px_54px_60px_minmax(0,1fr)] items-baseline gap-2 border-b border-border px-3 py-2 text-[11px] transition-colors last:border-b-0 hover:bg-surface-2"
            >
              <span className="font-mono text-[10.5px] tabular-nums text-faint">
                {new Date(o.t).toLocaleTimeString("tr-TR")}
              </span>
              <span className={`text-[10px] font-semibold uppercase tracking-[0.08em] ${SEV_SINIF[o.seviye]}`}>
                {etiket[o.seviye]}
              </span>
              <span className="truncate text-faint">{o.kaynak}</span>
              <span className="min-w-0 whitespace-pre-wrap break-words text-muted">{o.mesaj}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
