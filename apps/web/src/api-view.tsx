// api-view.tsx - yerel gecit adresi, uclar ve ornek istek.
import { useEffect, useState } from "react";

import { apiAc, apiDurum, apiRevoke, type ApiDurum } from "./api";
import { Btn } from "./ui";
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
    <Btn
 
 onClick={async () => {
        if (!(await kopyala(metin))) return;
        setOldu(true);
        setTimeout(() => setOldu(false), 1400);
      }}
    >
      {oldu ? <Check size={13} /> : <Copy size={13} />}
      <span>{oldu ? t("api.copied") : t("api.copy")}</span>
    </Btn>
  );
}

export function ApiView(props: { gateway: string; acik: boolean; t: (k: string) => string }) {
  const { t } = props;
  const base = `${props.gateway}/sakai/v1`;
  const [durum, setDurum] = useState<ApiDurum | null>(null);
  const [mesgul, setMesgul] = useState(false);
  const [goster, setGoster] = useState(false);

  useEffect(() => {
    let iptal = false;
    if (!props.acik) {
      setDurum(null);
      return;
    }
    void apiDurum(props.gateway)
      .then((d) => {
        if (!iptal) setDurum(d);
      })
      .catch(() => {
        if (!iptal) setDurum(null);
      });
    return () => {
      iptal = true;
    };
  }, [props.gateway, props.acik]);

  async function disKapi(acik: boolean) {
    setMesgul(true);
    try {
      const d = await apiAc(props.gateway, acik);
      setDurum(d);
    } catch {
      /* olmadi */
    } finally {
      setMesgul(false);
    }
  }

  async function revoke() {
    setMesgul(true);
    try {
      const d = await apiRevoke(props.gateway);
      setDurum(d);
      setGoster(false);
    } catch {
      /* olmadi */
    } finally {
      setMesgul(false);
    }
  }

  const maskeli = durum ? durum.anahtar.replace(/.(?=.{4})/g, "•") : "";

  const uclar: [string, string, string][] = [
    ["POST", "/calls", t("api.e.calls")],
    ["GET", "/models", t("api.e.models")],
    ["GET", "/pools/<kind>", t("api.e.pools")],
    ["POST", "/models/refresh", t("api.e.refresh")],
    ["GET", "/threads", t("api.e.threads")],
  ];

  const ornek = [
    `curl ${base}/calls \\`,
    `  -H "content-type: application/json" \\`,
    `  -H "authorization: Bearer YOUR_API_KEY" \\`,
    `  -d '{`,
    `    "head": { "version": "v1" },`,
    `    "body": {`,
    `      "config": { "provider": "auto", "model": "auto" },`,
    `      "contexts": [`,
    `        { "type": "text", "text": "Open notlar.txt and summarize it briefly." }`,
    `      ],`,
    `      "tasks": {`,
    `        "route": {`,
    `          "kind": "choice",`,
    `          "instruction": "Which app should handle this request?",`,
    `          "options": [`,
    `            { "id": "files", "description": "Open, list or edit files" },`,
    `            { "id": "chat", "description": "General conversation" }`,
    `          ],`,
    `          "default": "chat"`,
    `        },`,
    `        "summary": {`,
    `          "kind": "text",`,
    `          "instruction": "Summarize the user's request in one short sentence."`,
    `        }`,
    `      }`,
    `    }`,
    `  }'`,
  ].join("\n");

  return (
    <div className="api-gomulu">
      <div className="api-ust">
        <span className={`nokta ${props.acik ? "iyi" : "kotu"}`} />
        <span className="sayfa-durum">
          {props.acik ? t("status.connected") : t("status.offline")}
        </span>
      </div>

      <section className="api-blok">
        <div className="api-bas">
          <span>{t("api.base")}</span>
          <KopyaBtn metin={base} t={t} />
        </div>
        <code className="api-kod">{base}</code>
      </section>

      {durum ? (
        <section className="api-blok">
          <div className="api-bas">
            <span>{t("api.external")}</span>
            <Btn
              variant={durum.acik ? "primary" : "ghost"}
              size="sm"
              disabled={mesgul}
              onClick={() => void disKapi(!durum.acik)}
            >
              {durum.acik ? t("api.on") : t("api.off")}
            </Btn>
          </div>
          <p className="api-not">{t("api.externalHint")}</p>
          <div className="api-bas">
            <span>{t("api.key")}</span>
            <span className="api-knod">
              <Btn
                variant="ghost"
                size="sm"
                onClick={() => setGoster(!goster)}
              >
                {goster ? t("api.hide") : t("api.show")}
              </Btn>
              <KopyaBtn metin={durum.anahtar} t={t} />
              <Btn
                variant="danger"
                size="sm"
                disabled={mesgul}
                onClick={() => void revoke()}
              >
                {t("api.revoke")}
              </Btn>
            </span>
          </div>
          <code className="api-kod">{goster ? durum.anahtar : maskeli}</code>
          <p className="api-not">{t("api.keyHint")}</p>
        </section>
      ) : null}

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
  );
}
