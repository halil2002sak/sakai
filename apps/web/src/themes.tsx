// themes.tsx - tema secimi, elle tema editoru ve renkten tema uretici.
import { useState } from "react";
import { Btn, Input, Switch } from "./ui";
import { temaUret, griPalet, tonPaleti, type Tema } from "./theme";

const GRUPLAR: { baslik: string; roller: string[] }[] = [
  { baslik: "theme.group.surfaces", roller: ["bg", "bg-2", "panel", "panel-2", "panel-3"] },
  { baslik: "theme.group.texts", roller: ["text", "muted", "faint"] },
  { baslik: "theme.group.lines", roller: ["line", "line-2", "scroll", "scroll-hover"] },
  { baslik: "theme.group.accent", roller: ["accent", "accent-soft"] },
  {
    baslik: "theme.group.status",
    roller: ["ok", "bad", "warn", "ok-bg", "ok-line", "bad-bg", "bad-line", "danger-bg", "danger-solid"],
  },
];

function Onizleme({ tema }: { tema: Tema }) {
  return (
    <span
      className="flex h-[62px] w-full flex-col justify-between rounded-lg border p-2"
      style={{ background: tema.colors.bg, borderColor: tema.colors.line }}
    >
      <span className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-full" style={{ background: tema.colors.accent }} />
        <span className="h-1.5 w-10 rounded-full" style={{ background: tema.colors.text }} />
        <span className="ml-auto h-1.5 w-5 rounded-full" style={{ background: tema.colors.muted }} />
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-6 flex-1 rounded-md border" style={{ background: tema.colors.panel, borderColor: tema.colors.line }} />
        <span className="h-6 w-8 rounded-md" style={{ background: tema.colors.accent }} />
      </span>
    </span>
  );
}

function Uretici({ onKaydet, t }: { onKaydet: (t: Tema) => void; t: (k: string) => string }) {
  const [taban, setTaban] = useState("#c8443c");
  const [koyu, setKoyu] = useState(true);
  const ton = tonPaleti(taban, 8);
  const gri = griPalet(8);
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
          {t("theme.generate")}
        </span>
        <input
          type="color"
          value={taban}
          onChange={(e) => setTaban(e.target.value)}
          title={t("theme.baseColor")}
          className="h-7 w-9 cursor-pointer rounded-md border border-border bg-transparent"
        />
        <label className="flex items-center gap-2 text-[11.5px] text-muted">
          <Switch checked={koyu} onChange={setKoyu} />
          {t("theme.dark")}
        </label>
        <span className="flex-1" />
        <Btn
          variant="default"
          size="sm"
          onClick={() => onKaydet(temaUret(`${t("theme.custom")} ${taban.slice(1)}`, taban, koyu))}
        >
          {t("theme.generateAction")}
        </Btn>
      </div>
      <div className="flex gap-1">
        {ton.map((c, i) => (
          <span key={i} className="h-4 flex-1 rounded-sm border border-border" style={{ background: c }} title={c} />
        ))}
        {gri.map((c, i) => (
          <span key={`g${i}`} className="h-4 flex-1 rounded-sm border border-border" style={{ background: c }} title={c} />
        ))}
      </div>
    </div>
  );
}

export function ThemesView(props: {
  temalar: Tema[];
  aktifId: string;
  duzenle: boolean;
  onSec: (id: string) => void;
  onKaydet: (t: Tema) => void;
  onSil: (id: string) => void;
  t: (k: string) => string;
}) {
  const { t, aktifId } = props;
  const [duzenlenen, setDuzenlenen] = useState<string | null>(null);
  const secili = duzenlenen ? props.temalar.find((x) => x.id === duzenlenen) : undefined;

  function yeniElle() {
    const kaynak = props.temalar.find((x) => x.id === aktifId) ?? props.temalar[0]!;
    const n = props.temalar.filter((x) => x.id.startsWith("t-")).length + 1;
    const tema: Tema = {
      id: `t-${Date.now().toString(36)}`,
      ad: `${t("theme.custom")} ${n}`,
      dark: kaynak.dark,
      colors: { ...kaynak.colors },
    };
    props.onKaydet(tema);
    setDuzenlenen(tema.id);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {props.temalar.map((tema) => {
          const ozel = tema.id.startsWith("t-");
          const aktif = tema.id === aktifId;
          return (
            <div
              key={tema.id}
              className={`flex flex-col gap-2 rounded-xl border bg-surface p-3 transition-colors ${
                aktif ? "border-accent" : "border-border"
              }`}
            >
              <button type="button" className="flex flex-col gap-2 text-left" onClick={() => props.onSec(tema.id)}>
                <Onizleme tema={tema} />
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-text">{tema.ad}</span>
                  <span className="shrink-0 text-[10px] uppercase tracking-[0.08em] text-faint">
                    {tema.dark ? t("theme.dark") : t("theme.light")}
                  </span>
                </span>
              </button>
              {props.duzenle && ozel && (
                <div className="flex items-center gap-1.5 border-t border-border pt-2">
                  <Btn size="sm" variant="ghost" onClick={() => setDuzenlenen(aktif && duzenlenen === tema.id ? null : tema.id)}>
                    {t("theme.edit")}
                  </Btn>
                  <Btn size="sm" variant="ghost" className="text-red-3 hover:bg-red-1/20 hover:text-red-3" onClick={() => props.onSil(tema.id)}>
                    {t("theme.delete")}
                  </Btn>
                </div>
              )}
            </div>
          );
        })}
        {props.duzenle && (
          <button
            type="button"
            onClick={yeniElle}
            className="grid min-h-[118px] place-items-center rounded-xl border border-dashed border-border text-[12px] text-muted transition-colors hover:border-border-strong hover:bg-surface hover:text-text"
          >
            + {t("theme.manual")}
          </button>
        )}
      </div>

      {secili && props.duzenle && (
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
              {t("theme.editor")}
            </span>
            <Input
              value={secili.ad}
              spellCheck={false}
              className="ml-2 max-w-[220px]"
              onChange={(e) => props.onKaydet({ ...secili, ad: e.target.value })}
            />
            <label className="flex items-center gap-2 text-[11.5px] text-muted">
              <Switch checked={secili.dark} onChange={(v) => props.onKaydet({ ...secili, dark: v })} />
              {t("theme.dark")}
            </label>
            <span className="flex-1" />
            <Btn variant="ghost" size="sm" onClick={() => setDuzenlenen(null)}>
              {t("action.close")}
            </Btn>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {GRUPLAR.map((grup) => (
              <div key={grup.baslik} className="flex flex-col gap-2">
                <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-faint">{t(grup.baslik)}</span>
                <div className="flex flex-col gap-1.5">
                  {grup.roller.map((rol) => (
                    <label key={rol} className="flex items-center gap-2">
                      <input
                        type="color"
                        value={secili.colors[rol] ?? "#000000"}
                        onChange={(e) =>
                          props.onKaydet({
                            ...secili,
                            colors: { ...secili.colors, [rol]: e.target.value },
                          })
                        }
                        className="h-7 w-9 shrink-0 cursor-pointer rounded-md border border-border bg-transparent"
                      />
                      <span className="w-[150px] shrink-0 truncate text-[11.5px] text-muted">
                        {t(`theme.color.${rol}`)}
                      </span>
                      <Input
                        size="sm"
                        value={secili.colors[rol] ?? ""}
                        spellCheck={false}
                        className="w-[92px] font-mono text-[10.5px]"
                        onChange={(e) => {
                          const v = e.target.value.trim();
                          if (/^#[0-9a-fA-F]{6}$/.test(v)) {
                            props.onKaydet({
                              ...secili,
                              colors: { ...secili.colors, [rol]: v },
                            });
                          }
                        }}
                        onBlur={(e) => {
                          const v = e.target.value.trim();
                          if (!/^#[0-9a-fA-F]{6}$/.test(v)) {
                            e.target.value = secili.colors[rol] ?? "";
                          }
                        }}
                      />
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {props.duzenle && <Uretici onKaydet={props.onKaydet} t={t} />}
    </div>
  );
}
