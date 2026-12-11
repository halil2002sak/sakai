// profile.tsx - kullanici panosu. simdilik yerel ozet.
import { Logo } from "./icons";

export function ProfileView(props: {
  name: string;
  persona: string;
  lang: string;
  gateway: string;
  version: string;
  sessions: number;
  messages: number;
  models: number;
  tools: number;
  agents: number;
  flows: number;
  swarms: number;
  onSettings: () => void;
  t: (k: string) => string;
}) {
  const { t } = props;
  const harf = props.name.trim() ? props.name.trim()[0]!.toUpperCase() : "";

  const kartlar = [
    { ad: t("profile.sessions"), deger: props.sessions },
    { ad: t("profile.messages"), deger: props.messages },
    { ad: t("profile.models"), deger: props.models },
    { ad: t("profile.tools"), deger: props.tools },
    { ad: t("pool.agents"), deger: props.agents },
    { ad: t("pool.flows"), deger: props.flows },
    { ad: t("pool.swarms"), deger: props.swarms },
  ];

  return (
    <div className="panel-govde profil">
      <header className="profil-ust">
        <div className="profil-foto">{harf || <Logo size={22} />}</div>
        <div className="profil-kim">
          <h2>{props.name.trim() || t("profile.unknown")}</h2>
          <p>{t("profile.local")}</p>
        </div>
      </header>

      <div className="profil-izgara">
        {kartlar.map((k) => (
          <div key={k.ad} className="profil-kart">
            <b>{k.deger}</b>
            <span>{k.ad}</span>
          </div>
        ))}
      </div>

      <div className="profil-bilgi">
        <div>
          <span>{t("persona.title")}</span>
          <span className="mono">{props.persona}</span>
        </div>
        <div>
          <span>{t("language")}</span>
          <span className="mono">{props.lang.toUpperCase()}</span>
        </div>
        <div>
          <span>{t("settings.gateway")}</span>
          <span className="mono">{props.gateway.replace(/^https?:\/\//, "")}</span>
        </div>
        <div>
          <span>DB</span>
          <span className="mono">data/sakai.db</span>
        </div>
        <div>
          <span>{t("settings.version")}</span>
          <span className="mono">{props.version}</span>
        </div>
      </div>

      <button type="button" className="genis-btn profil-ayar" onClick={props.onSettings}>
        {t("profile.settings")}
      </button>
    </div>
  );
}
