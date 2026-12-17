// logs.tsx - etkinlik kaydi ve "neden?" ayrintisi. eski sag panelin yerini alir.
import type { Mesaj } from "./api";

import { Btn } from "./ui";
import { Trash } from "./icons";
import { DevModeView } from "./devmode";

function WhyDetay(props: {
  mesajlar: Mesaj[];
  index: number;
  onClose: () => void;
  t: (k: string) => string;
}) {
  const { t, index } = props;
  const m = props.mesajlar[index];
  if (!m) return null;

  const meta = m.meta;
  let soru = "";
  for (let i = index - 1; i >= 0; i--) {
    const x = props.mesajlar[i];
    if (x?.role === "user") {
      soru = x.content
        .filter((b) => b.type === "text")
        .map((b) => (b.type === "text" ? b.text : ""))
        .join("");
      break;
    }
  }

  return (
    <div className="why-kutu">
      <div className="why-ust">
        <h3>{t("why.title")}</h3>
        <Btn onClick={props.onClose}>
          {t("why.close")}
        </Btn>
      </div>

      <div className="why">
        <div className="why-satir">
          <b>{t("why.message")}</b>
          <span>{soru || "—"}</span>
        </div>

        {meta ? (
          <>
            <div className="why-satir">
              <b>{t("why.choice")}</b>
              <span className="mono">{meta.model ?? "—"}</span>
            </div>
            <div className="why-satir">
              <b>{t("why.settings")}</b>
              <span className="mono">
                {[meta.tier, meta.effort, meta.passes].filter(Boolean).join(" · ") || "—"}
              </span>
            </div>
            <div className="why-satir">
              <b>{t("why.pick")}</b>
              <span>{meta.judge ? t("why.judge") : t("why.auto")}</span>
            </div>
            <div className="why-satir">
              <b>{t("why.tools")}</b>
              <span>{meta.tools?.length ? meta.tools.join(", ") : "—"}</span>
            </div>
            <div className="why-satir">
              <b>{t("why.usage")}</b>
              <span className="mono">
                {meta.usage?.input ?? 0} → {meta.usage?.output ?? 0} · {meta.ms ?? 0} ms
              </span>
            </div>
          </>
        ) : (
          <div className="why-satir soluk">{t("why.none")}</div>
        )}

        <div className="why-satir">
          <b>{t("why.answer")}</b>
          <span>
            {m.content
              .filter((b) => b.type === "text")
              .map((b) => (b.type === "text" ? b.text : ""))
              .join("")}
          </span>
        </div>
      </div>
    </div>
  );
}

export function LogsView(props: {
  olaylar: string[];
  bilgi: string;
  why: { mesajlar: Mesaj[]; index: number } | null;
  onCloseWhy: () => void;
  onClear: () => void;
  sekme: "etkinlik" | "gelistirici";
  onSekme: (s: "etkinlik" | "gelistirici") => void;
  t: (k: string) => string;
}) {
  const { t } = props;

  if (props.why) {
    return (
      <div className="panel-kaydir">
        <div className="sayfa-icerik">
          <WhyDetay
            mesajlar={props.why.mesajlar}
            index={props.why.index}
            onClose={props.onCloseWhy}
            t={t}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="panel-kaydir">
      <div className="sayfa-icerik">
        <header className="sayfa-bas">
          <div className="sayfa-kim">
            <h2>{t("events.title")}</h2>
            <p>
              {props.olaylar.length}{" "}
              {props.olaylar.length === 1 ? t("events.one") : t("events.count")}
            </p>
          </div>
          <div className="sayfa-eylem">
            <span className="seg">
              <Btn variant={props.sekme === "etkinlik" ? "primary" : "ghost"} size="sm" onClick={() => props.onSekme("etkinlik")}>
                {t("logs.tab.activity")}
              </Btn>
              <Btn variant={props.sekme === "gelistirici" ? "primary" : "ghost"} size="sm" onClick={() => props.onSekme("gelistirici")}>
                {t("logs.tab.dev")}
              </Btn>
            </span>
            {props.sekme === "etkinlik" && (
              <Btn onClick={props.onClear}>
                <Trash size={13} />
                <span>{t("action.clear")}</span>
              </Btn>
            )}
          </div>
        </header>

        {props.sekme === "gelistirici" ? (
          <DevModeView />
        ) : (
          <>
            <div className="olay-liste">
              {props.olaylar.length === 0 && <div className="sayfa-bos">{t("events.empty")}</div>}
              {props.olaylar.map((o, i) => (
                <div key={i} className="olay-satir">
                  {o}
                </div>
              ))}
            </div>

            {props.bilgi && (
              <>
                <h3 className="sayfa-alt-bas">{t("info.title")}</h3>
                <div className="olay-bilgi">{props.bilgi}</div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
