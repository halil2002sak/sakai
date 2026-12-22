// settings.tsx - tek ayar sayfasi: bolumler alt alta, 960 px ortali kolon.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { DILLER, type Dil } from "./i18n";
import { Btn, Field, Input, Segmented, Switch } from "./ui";
import { winApi, type Prefs } from "./win";

export type AyarBolum = "general" | "account" | "appearance" | "connections" | "models" | "engine" | "api" | "advanced";

const SIRA: AyarBolum[] = ["general", "account", "appearance", "connections", "models", "engine", "api", "advanced"];

function Bolum(props: {
  bolumRef: RefObject<HTMLElement | null>;
  baslik: string;
  aciklama: string;
  children: ReactNode;
}) {
  return (
    <section ref={props.bolumRef} className="flex flex-col gap-4">
      <header className="border-b border-border pb-3">
        <h2 className="text-[16px] font-semibold tracking-tight text-text">{props.baslik}</h2>
        <p className="mt-1 text-[12px] leading-relaxed text-muted">{props.aciklama}</p>
      </header>
      {props.children}
    </section>
  );
}

function Kart(props: { baslik: string; children: ReactNode }) {
  return (
    <div className="flex flex-col rounded-xl border border-border bg-surface p-4">
      <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">{props.baslik}</h3>
      <div className="mt-3 flex flex-col">{props.children}</div>
    </div>
  );
}

function Satir(props: { etiket: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border py-2.5 text-[12.5px] text-text last:border-b-0">
      <span className="min-w-0">{props.etiket}</span>
      <div className="flex shrink-0 items-center gap-2">{props.children}</div>
    </div>
  );
}

function Not(props: { children: ReactNode }) {
  return <p className="mt-2 text-[11px] leading-relaxed text-faint">{props.children}</p>;
}

export function SettingsView(props: {
  gateway: string;
  onGateway: (v: string) => void;
  name: string;
  onName: (v: string) => void;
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
  mod: "view" | "edit";
  onMod: (v: "view" | "edit") => void;
  account: ReactNode;
  themes: ReactNode;
  api: ReactNode;
  connections: ReactNode;
  models: ReactNode;
  engine: ReactNode;
  t: (k: string) => string;
}) {
  const { t } = props;
  const [adres, setAdres] = useState(props.gateway);
  const api = winApi();
  const [prefs, setPrefs] = useState<Prefs | null>(null);

  const kapRef = useRef<HTMLDivElement | null>(null);
  const generalRef = useRef<HTMLElement | null>(null);
  const accountRef = useRef<HTMLElement | null>(null);
  const appearanceRef = useRef<HTMLElement | null>(null);
  const connectionsRef = useRef<HTMLElement | null>(null);
  const modelsRef = useRef<HTMLElement | null>(null);
  const engineRef = useRef<HTMLElement | null>(null);
  const apiRef = useRef<HTMLElement | null>(null);
  const advancedRef = useRef<HTMLElement | null>(null);

  const refs: Record<AyarBolum, RefObject<HTMLElement | null>> = {
    general: generalRef,
    account: accountRef,
    appearance: appearanceRef,
    connections: connectionsRef,
    models: modelsRef,
    engine: engineRef,
    api: apiRef,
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
    <div className="min-h-0 flex-1 overflow-y-auto" ref={kapRef}>
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-8 px-7 pb-16 pt-6">
        <Bolum bolumRef={generalRef} baslik={t("settings.general")} aciklama={t("settings.generalHint")}>
          <div className="grid items-stretch gap-4 lg:grid-cols-2">
            <Kart baslik={t("settings.connection")}>
              <Field label={t("settings.gateway")} hint={t("settings.gatewayHint")}>
                <div className="flex items-center gap-2">
                  <Input
                    value={adres}
                    spellCheck={false}
                    disabled={props.mod === "view"}
                    onChange={(e) => setAdres(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") props.onGateway(adres);
                    }}
                  />
                  {props.mod === "edit" && (
                    <Btn variant="primary" onClick={() => props.onGateway(adres)}>
                      {t("action.save")}
                    </Btn>
                  )}
                </div>
              </Field>
              <Field label={t("settings.name")} hint={t("settings.nameHint")}>
                <Input
                  value={props.name}
                  spellCheck={false}
                  placeholder="Halil"
                  disabled={props.mod === "view"}
                  onChange={(e) => props.onName(e.target.value)}
                />
              </Field>
            </Kart>

            <Kart baslik={t("settings.behavior")}>
              <Satir etiket={t("language")}>
                <Segmented
                  value={props.lang}
                  options={DILLER.map((d) => ({ value: d.value, label: d.label }))}
                  onChange={props.onLang}
                  size="sm"
                  disabled={props.mod === "view"}
                />
              </Satir>
              <Satir etiket={t("settings.terminalShell")}>
                {props.shells.length > 0 && (
                  <select
                    className="h-7 rounded-lg border border-border bg-bg-2 px-2 text-[11.5px] text-text outline-none disabled:opacity-50"
                    value={props.shell}
                    disabled={props.mod === "view"}
                    onChange={(e) => props.onShell(e.target.value)}
                  >
                    {props.shells.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.ad}
                      </option>
                    ))}
                  </select>
                )}
              </Satir>
              <Satir etiket={t("settings.ai")}>
                <Switch checked={props.ai} onChange={props.onAi} disabled={props.mod === "view"} />
              </Satir>
              <Not>{t("settings.aiHint")}</Not>
              {prefs && (
                <>
                  <Satir etiket={t("settings.login")}>
                    <Switch
                      checked={prefs.startAtLogin}
                      onChange={(v) => ayarlaPrefs({ startAtLogin: v })}
                      disabled={props.mod === "view"}
                    />
                  </Satir>
                  <Not>{t("settings.loginHint")}</Not>
                </>
              )}
              <Not>{t("settings.behaviorHint")}</Not>
            </Kart>
          </div>
        </Bolum>

        <Bolum bolumRef={accountRef} baslik={t("profile.title")} aciklama={t("settings.accountHint")}>
          {props.account}
        </Bolum>

        <Bolum bolumRef={appearanceRef} baslik={t("theme.title")} aciklama={t("theme.subtitle")}>
          {props.themes}
        </Bolum>

        <Bolum bolumRef={connectionsRef} baslik={t("connections.title")} aciklama={t("connections.hint")}>
          {props.connections}
        </Bolum>

        <Bolum bolumRef={modelsRef} baslik={t("models.title")} aciklama={t("models.hint")}>
          {props.models}
        </Bolum>

        <Bolum bolumRef={engineRef} baslik={t("engine.title")} aciklama={t("engine.subtitle")}>
          {props.engine}
        </Bolum>

        <Bolum bolumRef={apiRef} baslik={t("tab.api")} aciklama={t("api.local")}>
          {props.api}
        </Bolum>

        <Bolum bolumRef={advancedRef} baslik={t("settings.advanced")} aciklama={t("settings.advancedHint")}>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1 rounded-xl border border-border bg-surface p-4">
              <span className="text-[10px] uppercase tracking-[0.09em] text-faint">{t("settings.version")}</span>
              <b className="font-mono text-[12px] font-medium text-text">{props.version}</b>
            </div>
            <div className="flex flex-col gap-1 rounded-xl border border-border bg-surface p-4">
              <span className="text-[10px] uppercase tracking-[0.09em] text-faint">API</span>
              <b className="font-mono text-[12px] font-medium text-text">/sakai/v1</b>
            </div>
            <div className="flex flex-col gap-1 rounded-xl border border-border bg-surface p-4">
              <span className="text-[10px] uppercase tracking-[0.09em] text-faint">DB</span>
              <b className="font-mono text-[12px] font-medium text-text">data/sakai.db</b>
            </div>
          </div>
        </Bolum>
      </div>
    </div>
  );
}

export { SIRA };
