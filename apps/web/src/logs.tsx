// logs.tsx - etkinlik kaydi ve "neden?" ayrintisi.
import type { ReactNode } from "react";
import { Button } from "monocolor/react";
import type { Mesaj } from "./api";
import { DevModeView } from "./devmode";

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
      <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
        <h2 className="text-[15px] font-semibold tracking-tight text-text">{t("why.title")}</h2>
        <Button variant="outline" size="sm" onClick={props.onClose}>
          {t("why.close")}
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        <NedenSatir etiket={t("why.message")}>{soru || "—"}</NedenSatir>

        {meta ? (
          <>
            <NedenSatir etiket={t("why.choice")}>
              <span className="font-mono text-[11.5px] text-text">{meta.model ?? "—"}</span>
            </NedenSatir>
            <NedenSatir etiket={t("why.usage")}>
              <span className="font-mono text-[11.5px]">
                {meta.usage?.input ?? 0} → {meta.usage?.output ?? 0} · {meta.ms ?? 0} ms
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

  if (props.why) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[960px] px-6 py-5">
          <WhyDetay mesajlar={props.why.mesajlar} index={props.why.index} onClose={props.onCloseWhy} t={t} />
        </div>
      </div>
    );
  }

  if (props.sekme === "gelistirici") {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[960px] px-6 py-5">
          <DevModeView />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-5 px-6 py-5">
        <div className="overflow-hidden rounded-xl border border-border bg-surface">
          {props.olaylar.length === 0 ? (
            <p className="px-4 py-14 text-center text-[12px] text-faint">{t("events.empty")}</p>
          ) : (
            props.olaylar.map((o, i) => {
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
            })
          )}
        </div>

        {props.bilgi && (
          <section className="flex flex-col gap-2">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">{t("info.title")}</h3>
            <div className="whitespace-pre-wrap break-words rounded-xl border border-border bg-surface p-4 font-mono text-[11px] leading-relaxed text-muted">
              {props.bilgi}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
