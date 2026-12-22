// themes.tsx - basit tema secimi: 12 renk + acik/koyu mod.
import { Segmented } from "./ui";
import { TEMA_RENK_SECENEKLERI, temaUret, type Tema } from "./theme";

export function ThemesView(props: {
  temalar: Tema[];
  aktifId: string;
  duzenle: boolean;
  onSec: (id: string) => void;
  onKaydet: (t: Tema) => void;
  onSil: (id: string) => void;
  t: (k: string) => string;
}) {
  const { t } = props;
  const aktif = props.temalar.find((x) => x.id === props.aktifId);
  const koyu = aktif?.dark ?? true;
  const eslesme = /^t-renk-([a-z]+)-([dl])$/.exec(props.aktifId);
  const aktifRenk =
    eslesme?.[1] ?? (props.aktifId === "graphite" || props.aktifId === "paper" ? "blue" : "");

  function uygula(renkId: string, yeniKoyu: boolean) {
    const sec = TEMA_RENK_SECENEKLERI.find((x) => x.id === renkId) ?? TEMA_RENK_SECENEKLERI[0]!;
    const id = `t-renk-${sec.id}-${yeniKoyu ? "d" : "l"}`;
    if (props.temalar.some((x) => x.id === id)) {
      props.onSec(id);
      return;
    }
    const tema = temaUret(t(`theme.preset.${sec.id}`), sec.hex, yeniKoyu);
    props.onKaydet({ ...tema, id });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
          {t("theme.mode")}
        </span>
        <Segmented
          size="sm"
          value={koyu ? "dark" : "light"}
          options={[
            { value: "dark", label: t("theme.dark") },
            { value: "light", label: t("theme.light") },
          ]}
          onChange={(v) => uygula(aktifRenk || "blue", v === "dark")}
        />
        <span className="text-[11px] text-faint">{t("theme.pickColor")}</span>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {TEMA_RENK_SECENEKLERI.map((renk) => {
          const secili = renk.id === aktifRenk;
          return (
            <button
              key={renk.id}
              type="button"
              onClick={() => uygula(renk.id, koyu)}
              title={`${t(`theme.preset.${renk.id}`)} · ${renk.hex}`}
              className={`flex flex-col items-center gap-2 rounded-xl border px-2 py-2.5 transition-colors ${
                secili
                  ? "border-accent bg-surface-2"
                  : "border-border bg-surface hover:border-border-strong hover:bg-surface-2"
              }`}
            >
              <span
                className={`size-9 rounded-full border ${secili ? "border-accent" : "border-border"}`}
                style={{ background: renk.hex }}
              />
              <span className={`w-full truncate text-center text-[11px] font-medium ${secili ? "text-text" : "text-muted"}`}>
                {t(`theme.preset.${renk.id}`)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
