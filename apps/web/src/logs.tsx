// logs.tsx - etkinlik kaydi ve "neden?" ayrintisi.
import type { ReactNode } from "react";
import { ArrowLeftIcon, HistoryIcon, TrashIcon } from "monocolor/react";
import type { Mesaj } from "./api";
import { DevModeView } from "./devmode";
import { Bolum, Sayfa } from "./layout";
import { Btn, Segmented } from "./ui";
import { gelistiriciModu } from "./win";

function NedenSatir(props: { etiket: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 border-b border-border px-4 py-3 last:border-b-0 sm:grid-cols-[150px_minmax(0,1fr)] sm:gap-4">
      <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">{props.etiket}</span>
      <div className="min-w-0 whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-muted">
        {props.children}
      </div>
    </div>
  );
}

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
    <div className="flex flex-col gap-4">
      <header className="flex items-center gap-2.5 border-b border-border pb-3">
        <button
          type="button"
          title={t("why.close")}
          aria-label={t("why.close")}
          onClick={props.onClose}
          className="grid size-7 place-items-center rounded-md border border-border bg-surface text-muted transition-colors hover:bg-surface-2 hover:text-text"
        >
          <ArrowLeftIcon size="sm" />
        </button>
        <h2 className="text-[15px] font-semibold tracking-tight text-text">{t("why.title")}</h2>
      </header>

      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        <NedenSatir etiket={t("why.message")}>{soru || "-"}</NedenSatir>

        {meta ? (
          <>
            <NedenSatir etiket={t("why.choice")}>
              <span className="font-mono text-[11.5px] text-text">{meta.model ?? "-"}</span>
            </NedenSatir>
            <NedenSatir etiket={t("why.usage")}>
              <span className="font-mono text-[11.5px]">
                {meta.usage?.input ?? 0} / {meta.usage?.output ?? 0} · {meta.ms ?? 0} ms
              </span>
            </NedenSatir>
          </>
        ) : (
          <NedenSatir etiket={t("why.choice")}>{t("why.none")}</NedenSatir>
        )}

        <NedenSatir etiket={t("why.answer")}>
          {m.content
            .filter((b) => b.type === "text")
            .map((b) => (b.type === "text" ? b.text : ""))
            .join("")}
        </NedenSatir>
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
  const devMode = gelistiriciModu();

  if (props.why) {
    return (
      <Sayfa>
        <WhyDetay mesajlar={props.why.mesajlar} index={props.why.index} onClose={props.onCloseWhy} t={t} />
      </Sayfa>
    );
  }

  const toplam = props.olaylar.length;

  return (
    <Sayfa>
      <Bolum
        baslik={t("events.title")}
        aciklama={t("home.hint.logs")}
        sag={
          <div className="flex flex-wrap items-center gap-2">
            {devMode && (
              <Segmented
                size="sm"
                value={props.sekme}
                options={[
                  { value: "etkinlik" as const, label: t("logs.tab.activity") },
                  { value: "gelistirici" as const, label: t("logs.tab.dev") },
                ]}
                onChange={props.onSekme}
              />
            )}
            {(!devMode || props.sekme === "etkinlik") && toplam > 0 && (
              <Btn variant="ghost" size="sm" onClick={props.onClear}>
                <TrashIcon size="xs" />
                <span>{t("action.clear")}</span>
              </Btn>
            )}
          </div>
        }
      >
        {devMode && props.sekme === "gelistirici" ? (
          <DevModeView t={t} />
        ) : (
          <>
            <div className="overflow-hidden rounded-xl border border-border bg-surface">
              {toplam === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 px-4 py-16 text-center">
                  <HistoryIcon size="lg" className="text-faint" />
                  <p className="text-[12px] text-faint">{t("events.empty")}</p>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2 text-[10.5px] text-faint">
                  <span>
                    {toplam} {toplam === 1 ? t("events.one") : t("events.count")}
                  </span>
                </div>
              )}
              {props.olaylar.map((o, i) => {
                const bosluk = o.indexOf(" ");
                const zaman = bosluk > 0 ? o.slice(0, bosluk) : "";
                const metin = bosluk > 0 ? o.slice(bosluk + 1) : o;
                return (
                  <div
                    key={i}
                    className="grid grid-cols-[64px_minmax(0,1fr)] items-baseline gap-3 border-b border-border px-4 py-2.5 text-[12px] transition-colors last:border-b-0 hover:bg-surface-2"
                  >
                    <span className="font-mono text-[10.5px] tabular-nums text-faint">{zaman}</span>
                    <span className="min-w-0 break-words text-muted">{metin}</span>
                  </div>
                );
              })}
            </div>

            {props.bilgi && (
              <section className="flex flex-col gap-2">
                <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">{t("info.title")}</h3>
                <div className="whitespace-pre-wrap break-words rounded-xl border border-border bg-surface p-4 font-mono text-[11px] leading-relaxed text-muted">
                  {props.bilgi}
                </div>
              </section>
            )}
          </>
        )}
      </Bolum>
    </Sayfa>
  );
}
