// api-view.tsx - yerel gecit adresi, uclar ve ornek istek.
import { useEffect, useState } from "react";

import { apiAc, apiDurum, apiRevoke, type ApiDurum } from "./api";
import { Btn, Switch } from "./ui";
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
      variant="ghost"
      size="sm"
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
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3">
        <span className={`size-2 rounded-full ${props.acik ? "bg-ok" : "bg-bad"}`} />
        <span className="text-[12px] font-medium text-text">
          {props.acik ? t("status.connected") : t("status.offline")}
        </span>
        <span className="ml-auto rounded-md border border-border bg-bg-2 px-2 py-1 font-mono text-[10px] text-faint">
          {props.gateway.replace(/^https?:\/\//, "")}
        </span>
      </div>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">{t("api.base")}</span>
          <KopyaBtn metin={base} t={t} />
        </div>
        <code className="block overflow-x-auto rounded-xl border border-border bg-surface px-4 py-3 font-mono text-[12px] text-text">
          {base}
        </code>
      </section>

      {durum ? (
        <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                {t("api.external")}
              </span>
              <p className="text-[11.5px] leading-relaxed text-muted">{t("api.externalHint")}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="text-[11px] text-muted">{durum.acik ? t("api.on") : t("api.off")}</span>
              <Switch
                checked={durum.acik}
                disabled={mesgul}
                onChange={(v) => void disKapi(v)}
                label={t("api.external")}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                {t("api.key")}
              </span>
              <div className="flex items-center gap-1">
                <Btn variant="ghost" size="sm" onClick={() => setGoster(!goster)}>
                  {goster ? t("api.hide") : t("api.show")}
                </Btn>
                <KopyaBtn metin={durum.anahtar} t={t} />
                <Btn
                  variant="ghost"
                  size="sm"
                  disabled={mesgul}
                  className="text-bad hover:bg-bad/10 hover:text-bad"
                  onClick={() => void revoke()}
                >
                  {t("api.revoke")}
                </Btn>
              </div>
            </div>
            <code className="block overflow-x-auto rounded-lg border border-border bg-bg-2 px-3 py-2.5 font-mono text-[11.5px] text-muted">
              {goster ? durum.anahtar : maskeli}
            </code>
            <p className="text-[10.5px] text-faint">{t("api.keyHint")}</p>
          </div>
        </section>
      ) : null}

      <section className="flex flex-col gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
          {t("api.endpoints")}
        </span>
        <div className="overflow-hidden rounded-xl border border-border bg-surface">
          {uclar.map(([yol, ad, not]) => (
            <div
              key={`${yol}${ad}`}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-4 py-2.5 transition-colors last:border-b-0 hover:bg-surface-2"
            >
              <span
                className={`inline-flex h-5 w-[44px] shrink-0 items-center justify-center rounded font-mono text-[9.5px] font-semibold tracking-wide ${
                  yol === "POST" ? "bg-accent-soft text-accent" : "bg-surface-2 text-muted"
                }`}
              >
                {yol}
              </span>
              <code className="font-mono text-[11.5px] text-text">{ad}</code>
              <span className="ml-auto text-[11px] text-faint">{not}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
            {t("api.example")}
          </span>
          <KopyaBtn metin={ornek} t={t} />
        </div>
        <pre className="overflow-x-auto rounded-xl border border-border bg-surface p-4 font-mono text-[11px] leading-relaxed text-muted">
          {ornek}
        </pre>
      </section>
    </div>
  );
}
