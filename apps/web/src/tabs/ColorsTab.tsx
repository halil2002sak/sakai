// tabs/ColorsTab.tsx - mini uygulama: palet uretici ve belgedeki renkler.
import { useMemo, useState, useSyncExternalStore } from "react";
import { studioAl, studioDinle } from "../studio-state";
import { griPalet, tonPaleti } from "../theme";
import { Bolum, Kart, Not, Sayfa } from "../layout";

function kopyala(metin: string): void {
  void navigator.clipboard?.writeText(metin).catch(() => {});
}

export function ColorsTab(props: { t: (k: string) => string }) {
  const { t } = props;
  const doc = useSyncExternalStore(studioDinle, studioAl, studioAl);
  const [taban, setTaban] = useState("#c8443c");
  const [kopyalanan, setKopyalanan] = useState("");
  const ton = useMemo(() => tonPaleti(taban, 8), [taban]);
  const gri = useMemo(() => griPalet(8), []);

  const belgeRenkleri = useMemo(() => {
    const set = new Set<string>();
    for (const e of doc.elements) {
      for (const v of [e.fill, e.stroke]) {
        if (v && v !== "transparent" && !v.startsWith("var(")) set.add(v);
      }
    }
    return [...set];
  }, [doc]);

  function sec(renk: string) {
    kopyala(renk);
    setKopyalanan(renk);
    window.setTimeout(() => setKopyalanan((x) => (x === renk ? "" : x)), 1200);
  }

  const serit = (baslik: string, renkler: string[]) => (
    <div className="flex flex-col gap-2">
      {baslik && <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">{baslik}</span>}
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
        {renkler.map((c) => (
          <button
            key={c}
            type="button"
            title={c}
            onClick={() => sec(c)}
            className="flex flex-col gap-1.5 text-left"
          >
            <span className="h-12 w-full rounded-lg border border-border" style={{ background: c }} />
            <span className="truncate font-mono text-[9.5px] text-faint">{kopyalanan === c ? t("colors.copied") : c}</span>
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <Sayfa>
      <Bolum baslik={t("colors.title")} aciklama={t("colors.hint")}>
        <Kart baslik={t("colors.base")}>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="color"
              value={taban}
              onChange={(e) => setTaban(e.target.value)}
              className="h-8 w-12 cursor-pointer rounded-md border border-border bg-transparent"
              aria-label={t("colors.base")}
            />
            <span className="font-mono text-[12px] text-text">{taban}</span>
            <span className="flex-1" />
            <span className="text-[11px] text-faint">{t("colors.clickToCopy")}</span>
          </div>
        </Kart>

        <Kart baslik={t("colors.tone")}>{serit(t("colors.accentTones"), ton)}</Kart>
        <Kart baslik={t("colors.gray")}>{serit("", gri)}</Kart>

        <Kart baslik={t("colors.docColors")}>
          {belgeRenkleri.length === 0 ? (
            <p className="text-[11.5px] text-faint">{t("colors.noDocColors")}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {belgeRenkleri.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => sec(c)}
                  className="flex items-center gap-2 rounded-lg border border-border bg-bg-2 px-2 py-1.5 text-left transition-colors hover:border-border-strong"
                >
                  <span className="size-4 rounded border border-border" style={{ background: c }} />
                  <span className="font-mono text-[10.5px] text-muted">{kopyalanan === c ? t("colors.copied") : c}</span>
                </button>
              ))}
            </div>
          )}
          <Not>{t("colors.docColorsHint")}</Not>
        </Kart>
      </Bolum>
    </Sayfa>
  );
}
