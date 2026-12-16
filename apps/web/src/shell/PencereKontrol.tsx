// shell/PencereKontrol.tsx - pencere denetimleri + dev "Build & Reload" düğmesi
import { useEffect, useState } from "react";
import { Close, Minus, More, Square } from "../icons";
import { winApi } from "../win";

export function PencereKontrol({ t }: { t: (k: string) => string }) {
  const api = winApi();
  const [acik, setAcik] = useState(false);
  const [max, setMax] = useState(false);
  const [dev, setDev] = useState(false);
  const [yapiyor, setYapiyor] = useState(false);

  useEffect(() => {
    let iptal = false;
    void fetch("/__dev").then((r) => (r.ok ? r.json() : { dev: false })).then((j) => { if (!iptal) setDev(Boolean(j?.dev)); }).catch(() => {});
    return () => { iptal = true; };
  }, []);

  async function buildReload() {
    if (yapiyor) return;
    setYapiyor(true);
    try { await fetch("/__build", { method: "POST" }); } catch { /* dev yoksa */ }
    location.reload();
  }

  useEffect(() => {
    if (!api) return;
    api.isMax().then(setMax).catch(() => {});
    return api.onState(setMax);
  }, [api]);

  useEffect(() => {
    if (!acik) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAcik(false);
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [acik]);

  if (!api) return null;

  return (
    <div className={`pencere ${acik ? "acik" : ""}`}>
      {dev && (
        <>
          <button
            type="button"
            title="Değişiklikleri derle ve sayfayı yenile (dev)"
            onClick={buildReload}
            disabled={yapiyor}
            style={{ height: 24, padding: "0 8px", borderRadius: 6, border: "1px solid var(--line-2)", background: yapiyor ? "var(--panel-3)" : "var(--panel-2)", color: "var(--text)", fontSize: 10.5, fontFamily: "var(--mono)", whiteSpace: "nowrap", cursor: yapiyor ? "default" : "pointer" }}
          >
            {yapiyor ? "Derleniyor…" : "Build & Reload"}
          </button>
          <span style={{ width: 1, height: 16, background: "var(--line-2)", margin: "0 4px" }} />
        </>
      )}
      <div className="pencere-grup">
        <button
          type="button"
          title={t("window.minimize")}
          onClick={() => {
            api.minimize();
            setAcik(false);
          }}
        >
          <Minus />
        </button>
        <button
          type="button"
          title={max ? t("window.restore") : t("window.maximize")}
          onClick={() => api.toggleMax()}
        >
          <Square size={max ? 9 : 11} />
        </button>
        <button type="button" className="kapat" title={t("window.close")} onClick={() => api.close()}>
          <Close size={13} />
        </button>
      </div>
      <button
        type="button"
        className="pencere-tek"
        title={t("window.controls")}
        onClick={() => setAcik((v) => !v)}
      >
        <More />
      </button>
    </div>
  );
}
