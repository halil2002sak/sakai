// settings.tsx - ayar sayfasi
import { useEffect, useState } from "react";
import { DILLER, type Dil } from "./i18n";
import { Field, Segmented, Sheet, Switch } from "./ui";

export function SettingsSheet(props: {
  open: boolean;
  onClose: () => void;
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
  onModels: () => void;
  onConnections: () => void;
  onPersona: () => void;
  version: string;
  t: (k: string) => string;
}) {
  const { t } = props;
  const [adres, setAdres] = useState(props.gateway);

  useEffect(() => {
    if (props.open) setAdres(props.gateway);
  }, [props.open, props.gateway]);

  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={t("settings.title")}
      closeLabel={t("action.close")}
    >
      <div className="ayar-bolum">
        <h3>{t("settings.general")}</h3>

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

        <button type="button" className="genis-btn" onClick={props.onModels}>
          {t("settings.modelsLink")}
        </button>

        <button type="button" className="genis-btn" onClick={props.onConnections}>
          {t("settings.connectionsLink")}
        </button>

        <button type="button" className="genis-btn" onClick={props.onPersona}>
          {t("settings.personaLink")}
        </button>
      </div>

      <div className="ayar-bolum">
        <h3>{t("settings.advanced")}</h3>
        <div className="ayar-satir">
          <span>{t("settings.version")}</span>
          <span className="mono kucuk">{props.version}</span>
        </div>
        <div className="ayar-satir">
          <span>API</span>
          <span className="mono kucuk">/sakai/v1</span>
        </div>
      </div>
    </Sheet>
  );
}
