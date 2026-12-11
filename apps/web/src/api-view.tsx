// api-view.tsx - yerel gecit adresi, uclar ve ornek istek.
import { useState } from "react";
import { Check, Copy } from "./icons";

async function kopyala(metin: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(metin);
    return true;
  } catch {
    return false;
  }
}

function KopyaBtn({ metin, t }: { metin: string; t: (k: string) => string }) {
  const [oldu, setOldu] = useState(false);
  return (
    <button
      type="button"
      className="sayfa-btn"
      onClick={async () => {
        if (!(await kopyala(metin))) return;
        setOldu(true);
        setTimeout(() => setOldu(false), 1400);
      }}
    >
      {oldu ? <Check size={13} /> : <Copy size={13} />}
      <span>{oldu ? t("api.copied") : t("api.copy")}</span>
    </button>
  );
}

export function ApiView(props: { gateway: string; acik: boolean; t: (k: string) => string }) {
  const { t } = props;
  const base = `${props.gateway}/sakai/v1`;

  const uclar: [string, string, string][] = [
    ["POST", "/calls", t("api.e.calls")],
    ["GET", "/models", t("api.e.models")],
    ["GET", "/pools/<kind>", t("api.e.pools")],
    ["POST", "/tasks/<name>", t("api.e.tasks")],
    ["GET", "/threads", t("api.e.threads")],
    ["POST", "/decide", t("api.e.decide")],
  ];

  const ornek = [
    `curl ${base}/calls \\`,
    `  -H "content-type: application/json" \\`,
    `  -d '{`,
    `    "version": "v1",`,
    `    "target": "auto",`,
    `    "stream": false,`,
    `    "messages": [`,
    `      { "role": "user",`,
    `        "content": [{ "type": "text", "text": "selam" }] }`,
    `    ]'`,
  ].join("\n");

  return (
    <div className="panel-kaydir">
      <div className="sayfa-icerik">
        <header className="sayfa-bas">
          <div className="sayfa-kim">
            <h2>{t("tab.api")}</h2>
            <p>{t("api.local")}</p>
          </div>
          <div className="sayfa-eylem">
            <span className={`nokta ${props.acik ? "iyi" : "kotu"}`} />
            <span className="sayfa-durum">
              {props.acik ? t("status.connected") : t("status.offline")}
            </span>
          </div>
        </header>

        <section className="api-blok">
          <div className="api-bas">
            <span>{t("api.base")}</span>
            <KopyaBtn metin={base} t={t} />
          </div>
          <code className="api-kod">{base}</code>
        </section>

        <section className="api-blok">
          <div className="api-bas">
            <span>{t("api.endpoints")}</span>
          </div>
          <div className="api-uclar">
            {uclar.map(([yol, ad, not]) => (
              <div key={`${yol}${ad}`} className="api-uc">
                <span className={`api-yol ${yol.toLowerCase()}`}>{yol}</span>
                <code>{ad}</code>
                <span className="api-not">{not}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="api-blok">
          <div className="api-bas">
            <span>{t("api.example")}</span>
            <KopyaBtn metin={ornek} t={t} />
          </div>
          <pre className="api-kod cok">{ornek}</pre>
        </section>
      </div>
    </div>
  );
}
