// devmode.tsx - Dev Mode sekmesi: hata / uyari / olay canli paneli
import { useEffect, useState } from "react";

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

const RENK: Record<DevOlay["seviye"], string> = { hata: "var(--bad)", uyari: "var(--warn)", bilgi: "var(--muted)" };

export function DevModeView() {
  const [olaylar, setOlaylar] = useState<DevOlay[]>(() => [...GLOBAL_OLAYLAR]);
  const [filtre, setFiltre] = useState<"hepsi" | "hata" | "uyari" | "bilgi">("hepsi");
  const [dev, setDev] = useState(false);
  useEffect(() => {
    const yenile = () => setOlaylar([...GLOBAL_OLAYLAR]);
    DINLEYENLER.add(yenile);
    void fetch("/__dev").then((r) => (r.ok ? r.json() : { dev: false })).then((j) => setDev(Boolean(j?.dev))).catch(() => {});
    return () => { DINLEYENLER.delete(yenile); };
  }, []);
  const g = olaylar.filter((o) => filtre === "hepsi" || o.seviye === filtre).reverse();
  const say = (s: DevOlay["seviye"]) => olaylar.filter((o) => o.seviye === s).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", background: "var(--bg)", color: "var(--text)", fontFamily: "var(--mono)", fontSize: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", borderBottom: "1px solid var(--line)", flexWrap: "wrap" }}>
        <span style={{ fontWeight: 600, letterSpacing: ".08em" }}>DEV MODE</span>
        <span style={{ color: "var(--faint)", fontSize: 11 }}>{dev ? "development sunucusu açık" : "production (dev sunucusu yok)"}</span>
        <span style={{ flex: 1 }} />
        {(["hepsi", "hata", "uyari", "bilgi"] as const).map((k) => (
          <button key={k} type="button" className="btn ghost mini" onClick={() => setFiltre(k)}
            style={filtre === k ? { background: "var(--panel-3)", color: "var(--text)", borderColor: "var(--line-2)" } : undefined}>
            {k} ({k === "hepsi" ? olaylar.length : say(k)})
          </button>
        ))}
        <button type="button" className="btn ghost mini" onClick={devTemizle}>Temizle</button>
        <button type="button" className="btn ghost mini" onClick={() => location.reload()}>Yenile</button>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "8px 12px" }}>
        {!g.length && <div style={{ color: "var(--faint)", padding: 12 }}>Kayıt yok. Hatalar ve uyarılar burada görünecek.</div>}
        {g.map((o, i) => (
          <div key={i} style={{ display: "flex", gap: 10, padding: "6px 8px", borderLeft: `2px solid ${RENK[o.seviye]}`, background: "var(--panel)", borderRadius: 4, marginBottom: 4 }}>
            <span style={{ color: "var(--faint)", fontSize: 10.5, flex: "0 0 68px" }}>{new Date(o.t).toLocaleTimeString("tr-TR")}</span>
            <span style={{ color: RENK[o.seviye], fontSize: 10.5, flex: "0 0 64px", textTransform: "uppercase" }}>{o.seviye}</span>
            <span style={{ color: "var(--muted)", fontSize: 10.5, flex: "0 0 64px" }}>{o.kaynak}</span>
            <span style={{ flex: 1, whiteSpace: "pre-wrap", wordBreak: "break-word", color: o.seviye === "bilgi" ? "var(--text)" : "var(--text)" }}>{o.mesaj}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
