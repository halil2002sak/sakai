// welcome.tsx - ilk kurulum sihirbazi: dil, isim, tema ve model kurulumu.
import { useState } from "react";
import { ArrowLeftIcon, ArrowRightIcon } from "monocolor/react";
import { DILLER, type Dil } from "./i18n";
import { LogoMark } from "./icons";
import { Btn, Input, Segmented } from "./ui";
import { TEMA_RENK_SECENEKLERI, temaUret, type Tema } from "./theme";

const ADIMLAR = ["language", "theme", "model"] as const;

export function WelcomeScreen(props: {
  dil: Dil;
  onDil: (d: Dil) => void;
  isim: string;
  onIsim: (v: string) => void;
  temalar: Tema[];
  aktifTemaId: string;
  onTema: (id: string) => void;
  onTemaKaydet: (t: Tema) => void;
  onOpenModels: () => void;
  onDone: () => void;
  t: (k: string) => string;
}) {
  const { t } = props;
  const [adim, setAdim] = useState(0);
  const son = adim === ADIMLAR.length - 1;
  const aktifTema = props.temalar.find((x) => x.id === props.aktifTemaId);
  const eslesme = /^t-renk-([a-z]+)-([dl])$/.exec(props.aktifTemaId);
  const aktifRenk = eslesme?.[1] ?? "blue";

  function temaSecRenk(renkId: string, koyu: boolean) {
    const sec = TEMA_RENK_SECENEKLERI.find((x) => x.id === renkId) ?? TEMA_RENK_SECENEKLERI[0]!;
    const id = `t-renk-${sec.id}-${koyu ? "d" : "l"}`;
    if (props.temalar.some((x) => x.id === id)) {
      props.onTema(id);
      return;
    }
    const tema = temaUret(t(`theme.preset.${sec.id}`), sec.hex, koyu);
    props.onTemaKaydet({ ...tema, id });
  }

  return (
    <div className="flex h-screen w-screen items-center justify-center overflow-y-auto bg-bg p-6 text-text">
      <div className="flex w-full max-w-[760px] flex-col overflow-hidden rounded-2xl border border-border bg-surface">
        <header className="flex items-center gap-3 border-b border-border px-6 py-4 [-webkit-app-region:drag]">
          <span className="grid size-8 place-items-center rounded-lg border border-border bg-bg-2 text-text">
            <LogoMark size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold tracking-tight">{t("welcome.title")}</div>
            <div className="text-[11px] text-faint">{t("welcome.sub")}</div>
          </div>
          <div className="flex items-center gap-1.5">
            {ADIMLAR.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all ${i === adim ? "w-5 bg-accent" : "w-1.5 bg-border"}`}
              />
            ))}
          </div>
        </header>

        <div className="flex min-h-[330px] flex-col gap-5 px-6 py-6">
          {adim === 0 && (
            <>
              <div>
                <h2 className="text-[15px] font-semibold tracking-tight">{t("welcome.step.language")}</h2>
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                  {t("welcome.language")}
                </span>
                <div>
                  <Segmented
                    value={props.dil}
                    options={DILLER.map((d) => ({ value: d.value, label: d.label }))}
                    onChange={props.onDil}
                    size="sm"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                  {t("welcome.name")}
                </span>
                <Input
                  value={props.isim}
                  spellCheck={false}
                  placeholder={t("profile.unknown")}
                  onChange={(e) => props.onIsim(e.target.value)}
                />
                <span className="text-[11px] text-faint">{t("welcome.nameHint")}</span>
              </div>
              <p className="mt-auto rounded-lg border border-border bg-bg-2 px-3 py-2.5 font-mono text-[11px] text-muted">
                {t("settings.dataHint")} ~/.sakai/
              </p>
            </>
          )}

          {adim === 1 && (
            <>
              <div>
                <h2 className="text-[15px] font-semibold tracking-tight">{t("welcome.step.theme")}</h2>
                <p className="mt-1 text-[12px] text-muted">{t("welcome.themeHint")}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Segmented
                  size="sm"
                  value={aktifTema?.dark === false ? "light" : "dark"}
                  options={[
                    { value: "dark", label: t("theme.dark") },
                    { value: "light", label: t("theme.light") },
                  ]}
                  onChange={(v) => temaSecRenk(aktifRenk || "blue", v === "dark")}
                />
                <span className="text-[11px] text-faint">{t("theme.pickColor")}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {TEMA_RENK_SECENEKLERI.map((renk) => {
                  const secili = renk.id === aktifRenk;
                  return (
                    <button
                      key={renk.id}
                      type="button"
                      onClick={() => temaSecRenk(renk.id, aktifTema?.dark !== false)}
                      title={t(`theme.preset.${renk.id}`)}
                      className={`flex flex-col items-center gap-2 rounded-xl border px-2 py-2.5 transition-colors ${
                        secili ? "border-accent bg-surface-2" : "border-border bg-surface hover:border-border-strong"
                      }`}
                    >
                      <span className={`size-8 rounded-full border ${secili ? "border-accent" : "border-border"}`} style={{ background: renk.hex }} />
                      <span className={`w-full truncate text-center text-[11px] font-medium ${secili ? "text-text" : "text-muted"}`}>
                        {t(`theme.preset.${renk.id}`)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {adim === 2 && (
            <>
              <div>
                <h2 className="text-[15px] font-semibold tracking-tight">{t("welcome.step.model")}</h2>
                <p className="mt-1 text-[12px] leading-relaxed text-muted">{t("welcome.modelHint")}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-bg-2 p-4">
                  <span className="text-[12px] font-medium text-text">{t("welcome.localTitle")}</span>
                  <span className="text-[11px] leading-relaxed text-muted">{t("welcome.localDesc")}</span>
                </div>
                <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-bg-2 p-4">
                  <span className="text-[12px] font-medium text-text">{t("welcome.externalTitle")}</span>
                  <span className="text-[11px] leading-relaxed text-muted">{t("welcome.externalDesc")}</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Btn variant="primary" size="sm" onClick={() => props.onOpenModels()}>
                  {t("welcome.openModels")}
                </Btn>
                <Btn variant="ghost" size="sm" onClick={props.onDone}>
                  {t("welcome.skip")}
                </Btn>
              </div>
              <p className="mt-auto text-[11px] text-faint">{t("welcome.doneHint")}</p>
            </>
          )}
        </div>

        <footer className="flex items-center gap-2 border-t border-border px-6 py-3">
          {adim > 0 && (
            <Btn variant="ghost" size="sm" onClick={() => setAdim((a) => Math.max(0, a - 1))}>
              <ArrowLeftIcon size="xs" />
              {t("welcome.back")}
            </Btn>
          )}
          <span className="flex-1" />
          {!son && (
            <Btn variant="primary" size="sm" onClick={() => setAdim((a) => Math.min(ADIMLAR.length - 1, a + 1))}>
              {t("welcome.next")}
              <ArrowRightIcon size="xs" />
            </Btn>
          )}
          {son && (
            <Btn variant="default" size="sm" onClick={props.onDone}>
              {t("welcome.finish")}
            </Btn>
          )}
        </footer>
      </div>
    </div>
  );
}
