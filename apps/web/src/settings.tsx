// settings.tsx - tek ayar sekmesi: sol alt bolumler, sag icerik
import { useEffect, useState, type ReactNode } from "react";
import { DILLER, type Dil } from "./i18n";
import { Field, Segmented, Switch } from "./ui";

export type AyarBolum = "general" | "models" | "connections" | "persona" | "advanced";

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
  version: string;
  section: AyarBolum;
  onSection: (b: AyarBolum) => void;
  models: ReactNode;
  connections: ReactNode;
  persona: ReactNode;
  t: (k: string) => string;
}) {
  const { t } = props;
  const [adres, setAdres] = useState(props.gateway);

  useEffect(() => setAdres(props.gateway), [props.gateway]);

  const bolumler: { id: AyarBolum; label: string }[] = [
    { id: "general", label: t("settings.general") },
    { id: "models", label: t("models.title") },
    { id: "connections", label: t("connections.title") },
    { id: "persona", label: t("persona.title") },
    { id: "advanced", label: t("settings.advanced") },
  ];

  return (
    <div className="ayar-sayfa">
      <nav className="ayar-yan">
        {bolumler.map((b) => (
          <button
            key={b.id}
            type="button"
            className={props.section === b.id ? "on" : ""}
            onClick={() => props.onSection(b.id)}
          >
            {b.label}
          </button>
        ))}
      </nav>

      <div className="ayar-icerik">
        {props.section === "general" && (
          <>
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
                      onChange={(e) => setAdres(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") props.onGateway(adres);
                      }}
                    />
                    <button type="button" onClick={() => props.onGateway(adres)}>
                      {t("action.save")}
                    </button>
                  </div>
                </Field>

                <Field label={t("settings.name")} hint={t("settings.nameHint")}>
                  <input
                    className="girdi"
                    value={props.name}
                    spellCheck={false}
                    placeholder="Halil"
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
                  />
                </div>

                <div className="ayar-satir">
                  <span>{t("modality")}</span>
                  <Switch checked={props.modality} onChange={props.onModality} />
                </div>

                <div className="ayar-satir">
                  <span>{t("judge")}</span>
                  <Switch checked={props.judge} onChange={props.onJudge} />
                </div>

                <p className="ayar-not">{t("settings.behaviorHint")}</p>
              </div>
            </div>
          </>
        )}

        {props.section === "models" && (
          <>
            <header className="panel-bas">
              <h2>{t("models.title")}</h2>
              <p>{t("models.hint")}</p>
            </header>
            {props.models}
          </>
        )}
        {props.section === "connections" && props.connections}
        {props.section === "persona" && props.persona}

        {props.section === "advanced" && (
          <div className="ayar-bolum">
            <header className="ayar-bas">
              <h2>{t("settings.advanced")}</h2>
              <p>{t("settings.advancedHint")}</p>
            </header>
            <div className="ayar-satir">
              <span>{t("settings.version")}</span>
              <span className="mono kucuk">{props.version}</span>
            </div>
            <div className="ayar-satir">
              <span>API</span>
              <span className="mono kucuk">/sakai/v1</span>
            </div>
            <div className="ayar-satir">
              <span>DB</span>
              <span className="mono kucuk">data/sakai.db</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
