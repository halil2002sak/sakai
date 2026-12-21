// shell/PencereKontrol.tsx - pencere denetimleri + dev "Build & Reload" dugmesi (monocolor bilesenleri)
import { useEffect, useState } from "react";
import { Button, cn, IconButton, MinusIcon, MoreHorizontalIcon, SquareIcon, XIcon } from "monocolor/react";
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
    <div className="relative flex items-center gap-0.5 [-webkit-app-region:no-drag]">
      {dev && (
        <>
          <Button
            variant="outline"
            size="sm"
            className="h-6 px-2 font-mono text-[10px]"
            title="Değişiklikleri derle ve sayfayı yenile (dev)"
            onClick={buildReload}
            disabled={yapiyor}
          >
            {yapiyor ? "Derleniyor" : "Build & Reload"}
          </Button>
          <span className="mx-1 h-4 w-px bg-border-strong" />
        </>
      )}
      <div
        className={cn(
          "flex items-center gap-0.5 overflow-hidden transition-all",
          acik ? "max-w-24 opacity-100" : "max-w-0 opacity-0",
        )}
      >
        <IconButton
          label={t("window.minimize")}
          size="sm"
          variant="ghost"
          className="size-6 rounded-md"
          onClick={() => {
            api.minimize();
            setAcik(false);
          }}
        >
          <MinusIcon size="sm" />
        </IconButton>
        <IconButton
          label={max ? t("window.restore") : t("window.maximize")}
          size="sm"
          variant="ghost"
          className="size-6 rounded-md"
          onClick={() => api.toggleMax()}
        >
          <SquareIcon size={max ? 9 : 11} />
        </IconButton>
        <IconButton
          label={t("window.close")}
          size="sm"
          variant="ghost"
          className="size-6 rounded-md hover:bg-danger-solid hover:text-white-6"
          onClick={() => api.close()}
        >
          <XIcon size="sm" />
        </IconButton>
      </div>
      <IconButton
        label={t("window.controls")}
        size="sm"
        variant={acik ? "secondary" : "ghost"}
        className="size-7 rounded-md"
        onClick={() => setAcik((v) => !v)}
      >
        <MoreHorizontalIcon size="sm" />
      </IconButton>
    </div>
  );
}
