// settings.tsx - sade ayarlar: genel, gorunum, gelismis. Model/API/profil ayri sekmelerde.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { DILLER, type Dil } from "./i18n";
import { Btn, Input, Secim, Segmented, Switch } from "./ui";
import { Bolum, Kart, Not, Satir, Sayfa } from "./layout";
import { winApi, type Prefs } from "./win";

export type AyarBolum = "general" | "appearance" | "advanced";

const SIRA: AyarBolum[] = ["general", "appearance", "advanced"];

export function SettingsView(props: {
  gateway: string;
  onGateway: (v: string) => void;
  lang: Dil;
  onLang: (d: Dil) => void;
  ai: boolean;
  onAi: (v: boolean) => void;
  shell: string;
  shells: { id: string; ad: string }[];
  onShell: (v: string) => void;
  version: string;
  hedef: AyarBolum | null;
  hedefAnahtar: number;
  themes: ReactNode;
  statusBar: boolean;
  onStatusBar: (v: boolean) => void;
  onReplayWelcome: () => void;
  t: (k: string) => string;
}) {
  const { t } = props;
  const [adres, setAdres] = useState(props.gateway);
  const api = winApi();
  const [prefs, setPrefs] = useState<Prefs | null>(null);

  const kapRef = useRef<HTMLDivElement | null>(null);
  const generalRef = useRef<HTMLDivElement | null>(null);
  const appearanceRef = useRef<HTMLDivElement | null>(null);
  const advancedRef = useRef<HTMLDivElement | null>(null);
  const refs: Record<AyarBolum, RefObject<HTMLDivElement | null>> = {
    general: generalRef,
    appearance: appearanceRef,
    advanced: advancedRef,
  };

  useEffect(() => setAdres(props.gateway), [props.gateway]);

  useEffect(() => {
    if (!api) return;
    let canli = true;
    api.prefs
      .get()
      .then((p) => {
        if (canli) setPrefs(p);
      })
      .catch(() => {});
    return () => {
      canli = false;
    };
  }, [api]);

  function ayarlaPrefs(degisim: Partial<Prefs>) {
    setPrefs((p) => (p ? { ...p, ...degisim } : p));
    void api?.prefs.set(degisim).then((p) => setPrefs(p));
  }

  useEffect(() => {
    if (!props.hedef) return;
    const kap = kapRef.current;
    const el = refs[props.hedef].current;
    if (!kap || !el) return;
    const ust = el.getBoundingClientRect().top - kap.getBoundingClientRect().top + kap.scrollTop - 16;
    kap.scrollTo({ top: Math.max(0, ust), behavior: "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.hedef, props.hedefAnahtar]);

  return (
    <div ref={kapRef} className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-[860px] flex-col gap-10 px-7 pb-16 pt-7">
        <div ref={generalRef}>
          <Bolum baslik={t("settings.general")} aciklama={t("settings.generalHint")}>
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <Kart baslik={t("settings.behavior")}>
                <Satir etiket={t("language")}>
                  <Segmented
                    value={props.lang}
                    options={DILLER.map((d) => ({ value: d.value, label: d.label }))}
                    onChange={props.onLang}
                    size="sm"
                  />
                </Satir>
                <Satir etiket={t("settings.ai")}>
                  <Switch checked={props.ai} onChange={props.onAi} />
                </Satir>
                <Not>{t("settings.aiHint")}</Not>
                <Satir etiket={t("status.show")}>
                  <Switch checked={props.statusBar} onChange={props.onStatusBar} />
                </Satir>
                <Not>{t("status.showHint")}</Not>
                <Satir etiket={t("settings.terminalShell")}>
                  {props.shells.length > 0 && (
                    <Secim
                      value={props.shell}
                      options={props.shells.map((sh) => ({ value: sh.id, label: sh.ad }))}
                      onChange={props.onShell}
                      title={t("settings.terminalShell")}
                      label={t("settings.terminalShell")}
                    />
                  )}
                </Satir>
                {prefs && (
                  <>
                    <Satir etiket={t("settings.login")}>
                      <Switch checked={prefs.startAtLogin} onChange={(v) => ayarlaPrefs({ startAtLogin: v })} />
                    </Satir>
                    <Not>{t("settings.loginHint")}</Not>
                  </>
                )}
              </Kart>

              <Kart baslik={t("settings.connection")}>
                <div className="flex flex-col gap-2">
                  <span className="text-[11.5px] text-muted">{t("settings.gateway")}</span>
                  <div className="flex items-center gap-2">
                    <Input
                      value={adres}
                      spellCheck={false}
                      onChange={(e) => setAdres(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") props.onGateway(adres);
                      }}
                    />
                    <Btn variant="primary" size="sm" onClick={() => props.onGateway(adres)}>
                      {t("action.save")}
                    </Btn>
                  </div>
                  <Not>{t("settings.gatewayHint")}</Not>
                </div>
                <div className="mt-4 flex flex-col gap-1.5 border-t border-border pt-3 text-[11px] text-faint">
                  <span>{t("settings.dataHint")}</span>
                  <span className="font-mono text-muted">.sakai/</span>
                </div>
              </Kart>
            </div>
          </Bolum>
        </div>

        <div ref={appearanceRef}>
          <Bolum baslik={t("theme.title")} aciklama={t("theme.subtitle")}>
            {props.themes}
          </Bolum>
        </div>

        <div ref={advancedRef}>
          <Bolum baslik={t("settings.advanced")} aciklama={t("settings.advancedHint")}>
            <div className="grid gap-3 sm:grid-cols-3">
              <Kart>
                <span className="text-[10px] uppercase tracking-[0.09em] text-faint">{t("settings.version")}</span>
                <b className="mt-1 font-mono text-[13px] font-medium text-text">{props.version}</b>
              </Kart>
              <Kart>
                <span className="text-[10px] uppercase tracking-[0.09em] text-faint">API</span>
                <b className="mt-1 font-mono text-[13px] font-medium text-text">/sakai/v1</b>
              </Kart>
              <Kart>
                <span className="text-[10px] uppercase tracking-[0.09em] text-faint">DB</span>
                <b className="mt-1 font-mono text-[13px] font-medium text-text">.sakai/data/sakai.db</b>
              </Kart>
            </div>
            <Kart baslik={t("welcome.replayTitle")}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="max-w-[520px] text-[12px] leading-relaxed text-muted">{t("welcome.replayHint")}</p>
                <Btn variant="default" size="sm" onClick={props.onReplayWelcome}>
                  {t("welcome.replay")}
                </Btn>
              </div>
            </Kart>
          </Bolum>
        </div>
      </div>
    </div>
  );
}

export { SIRA };
