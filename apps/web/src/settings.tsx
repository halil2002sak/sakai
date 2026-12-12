// settings.tsx - tek ayar sayfasi: tum bolumler alt alta, sagda nokta seridi
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { DILLER, type Dil } from "./i18n";
import { Field, Segmented, Switch } from "./ui";
import { winApi, type Prefs } from "./win";

export type AyarBolum =
  | "general"
  | "account"
  | "appearance"
  | "models"
  | "purposes"
  | "connections"
  | "persona"
  | "api"
  | "advanced";

const SIRA: AyarBolum[] = [
  "general",
  "account",
  "appearance",
  "models",
  "purposes",
  "connections",
  "persona",
  "api",
  "advanced",
];
const UST = 64;

export function SettingsView(props: {
  gateway: string;
  onGateway: (v: string) => void;
  name: string;
  onName: (v: string) => void;
  lang: Dil;
  onLang: (d: Dil) => void;
  modality: boolean;
  onModality: (v: boolean) => void;
  judge: boolean;
  onJudge: (v: boolean) => void;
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
  models: ReactNode;
  purposes: ReactNode;
  connections: ReactNode;
  persona: ReactNode;
  t: (k: string) => string;
}) {
  const { t } = props;
  const [adres, setAdres] = useState(props.gateway);
  const [aktif, setAktif] = useState<AyarBolum>("general");
  const api = winApi();
  const [prefs, setPrefs] = useState<Prefs | null>(null);

  const kapRef = useRef<HTMLDivElement | null>(null);
  const generalRef = useRef<HTMLElement | null>(null);
  const accountRef = useRef<HTMLElement | null>(null);
  const appearanceRef = useRef<HTMLElement | null>(null);
  const modelsRef = useRef<HTMLElement | null>(null);
  const purposesRef = useRef<HTMLElement | null>(null);
  const connectionsRef = useRef<HTMLElement | null>(null);
  const personaRef = useRef<HTMLElement | null>(null);
  const apiRef = useRef<HTMLElement | null>(null);
  const advancedRef = useRef<HTMLElement | null>(null);

  const refs: Record<AyarBolum, RefObject<HTMLElement | null>> = {
    general: generalRef,
    account: accountRef,
    appearance: appearanceRef,
    models: modelsRef,
    purposes: purposesRef,
    connections: connectionsRef,
    persona: personaRef,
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
    const kap = kapRef.current;
    if (!kap) return;

    const bak = () => {
      const ust = kap.getBoundingClientRect().top;
      let son: AyarBolum = "general";
      for (const b of SIRA) {
        const el = refs[b].current;
        if (el && el.getBoundingClientRect().top - ust <= 90) son = b;
      }
      if (kap.scrollTop + kap.clientHeight >= kap.scrollHeight - 6) {
        son = SIRA[SIRA.length - 1]!;
      }
      setAktif(son);
    };

    kap.addEventListener("scroll", bak, { passive: true });
    bak();
    return () => kap.removeEventListener("scroll", bak);
  }, []);

  useEffect(() => {
    if (!props.hedef) return;
    const kap = kapRef.current;
    const el = refs[props.hedef].current;
    if (!kap || !el) return;
    if (props.hedef === "general") {
      kap.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const ust = el.getBoundingClientRect().top - kap.getBoundingClientRect().top + kap.scrollTop - UST;
    kap.scrollTo({ top: Math.max(0, ust), behavior: "smooth" });
  }, [props.hedef, props.hedefAnahtar]);

  function atla(b: AyarBolum) {
    const kap = kapRef.current;
    const el = refs[b].current;
    if (!kap || !el) return;
    if (b === "general") {
      kap.scrollTo({ top: 0, behavior: "smooth" });
      setAktif(b);
      return;
    }
    const ust = el.getBoundingClientRect().top - kap.getBoundingClientRect().top + kap.scrollTop - UST;
    kap.scrollTo({ top: Math.max(0, ust), behavior: "smooth" });
    setAktif(b);
  }

  const etiket: Record<AyarBolum, string> = {
    general: t("settings.general"),
    account: t("profile.title"),
    appearance: t("theme.title"),
    models: t("models.title"),
    purposes: t("purposes.title"),
    connections: t("connections.title"),
    persona: t("persona.title"),
    api: t("tab.api"),
    advanced: t("settings.advanced"),
  };

  return (
    <div className="ayar-sayfa">
      <div className="ayar-icerik" ref={kapRef}>
        <div className="ayar-kolon">
          <div className="ayar-ustbar">
          <span className="ayar-ustbar-ad">{t("settings.title")}</span>
          <Segmented
            size="sm"
            value={props.mod}
            options={[
              { value: "view" as const, label: t("settings.view") },
              { value: "edit" as const, label: t("settings.edit") },
            ]}
            onChange={props.onMod}
          />
        </div>

        <section className="ayar-blok" ref={generalRef}>
          <header className="ayar-bas">
            <h2>{t("settings.general")}</h2>
            <p>{t("settings.generalHint")}</p>
          </header>

          <div className="ayar-cift">
            <div className="ayar-bolum">
              <h3>{t("settings.connection")}</h3>

              <Field label={t("settings.gateway")} hint={t("settings.gatewayHint")}>
                <div className="satir-grup">
                  <input
                    className="girdi"
                    value={adres}
                    spellCheck={false}
                    disabled={props.mod === "view"}
                    onChange={(e) => setAdres(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") props.onGateway(adres);
                    }}
                  />
                  {props.mod === "edit" && (
                    <button
                      type="button"
                      className="btn primary"
                      onClick={() => props.onGateway(adres)}
                    >
                      {t("action.save")}
                    </button>
                  )}
                </div>
              </Field>

              <Field label={t("settings.name")} hint={t("settings.nameHint")}>
                <input
                  className="girdi"
                  value={props.name}
                  spellCheck={false}
                  placeholder="Halil"
                  disabled={props.mod === "view"}
                  onChange={(e) => props.onName(e.target.value)}
                />
              </Field>
            </div>

            <div className="ayar-bolum">
              <h3>{t("settings.behavior")}</h3>

              <div className="ayar-satir">
                <span>{t("language")}</span>
                <Segmented
                  value={props.lang}
                  options={DILLER.map((d) => ({ value: d.value, label: d.label }))}
                  onChange={props.onLang}
                  size="sm"
                  disabled={props.mod === "view"}
                />
              </div>

              <div className="ayar-satir">
                <span>{t("modality")}</span>
                <Switch
                  checked={props.modality}
                  onChange={props.onModality}
                  disabled={props.mod === "view"}
                />
              </div>

              <div className="ayar-satir">
                <span>{t("settings.terminalShell")}</span>
                {props.shells.length > 0 && (
                  <select
                    className="ayar-sec"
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
              </div>

              <div className="ayar-satir">
                <span>{t("settings.ai")}</span>
                <Switch checked={props.ai} onChange={props.onAi} disabled={props.mod === "view"} />
              </div>
              <p className="ayar-not">{t("settings.aiHint")}</p>

              {prefs && (
                <>
                  <div className="ayar-satir">
                    <span>{t("settings.tray")}</span>
                    <Switch
                      checked={prefs.closeToTray}
                      onChange={(v) => ayarlaPrefs({ closeToTray: v })}
                      disabled={props.mod === "view"}
                    />
                  </div>
                  <p className="ayar-not">{t("settings.trayHint")}</p>

                  <div className="ayar-satir">
                    <span>{t("settings.login")}</span>
                    <Switch
                      checked={prefs.startAtLogin}
                      onChange={(v) => ayarlaPrefs({ startAtLogin: v })}
                      disabled={props.mod === "view"}
                    />
                  </div>
                  <p className="ayar-not">{t("settings.loginHint")}</p>
                </>
              )}

              <div className="ayar-satir">
                <span>{t("judge")}</span>
                <Switch
                  checked={props.judge}
                  onChange={props.onJudge}
                  disabled={props.mod === "view"}
                />
              </div>

              <p className="ayar-not">{t("settings.behaviorHint")}</p>
            </div>
          </div>
        </section>

        <section className="ayar-blok" ref={accountRef}>
          <header className="ayar-bas">
            <h2>{t("profile.title")}</h2>
            <p>{t("settings.accountHint")}</p>
          </header>
          {props.account}
        </section>

        <section className="ayar-blok" ref={appearanceRef}>
          <header className="ayar-bas">
            <h2>{t("theme.title")}</h2>
            <p>{t("theme.subtitle")}</p>
          </header>
          {props.themes}
        </section>

        <section className="ayar-blok" ref={modelsRef}>
          <header className="ayar-bas">
            <h2>{t("models.title")}</h2>
            <p>{t("models.hint")}</p>
          </header>
          {props.models}
        </section>

        <section className="ayar-blok" ref={purposesRef}>
          <header className="ayar-bas">
            <h2>{t("purposes.title")}</h2>
            <p>{t("purposes.subtitle")}</p>
          </header>
          {props.purposes}
        </section>

        <section className="ayar-blok" ref={connectionsRef}>
          {props.connections}
        </section>

        <section className="ayar-blok" ref={personaRef}>
          {props.persona}
        </section>

        <section className="ayar-blok" ref={apiRef}>
          <header className="ayar-bas">
            <h2>{t("tab.api")}</h2>
            <p>{t("api.local")}</p>
          </header>
          {props.api}
        </section>

        <section className="ayar-blok" ref={advancedRef}>
          <header className="ayar-bas">
            <h2>{t("settings.advanced")}</h2>
            <p>{t("settings.advancedHint")}</p>
          </header>
          <div className="ayar-istat">
            <div>
              <span>{t("settings.version")}</span>
              <b>{props.version}</b>
            </div>
            <div>
              <span>API</span>
              <b>/sakai/v1</b>
            </div>
            <div>
              <span>DB</span>
              <b>data/sakai.db</b>
            </div>
          </div>
        </section>
        </div>
      </div>

      <nav className="ayar-nokta" aria-label={t("settings.sections")}>
        {SIRA.map((b) => (
          <button
            key={b}
            type="button"
            className={aktif === b ? "on" : ""}
            title={etiket[b]}
            aria-label={etiket[b]}
            onClick={() => atla(b)}
          />
        ))}
      </nav>
    </div>
  );
}
