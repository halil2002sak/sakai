// app/DurumCubugu.tsx - alt durum cubugu: calisma alani, aktif sekme, capture gostergesi, model.
// Capture sure sayaci kendi bileseninde tutulur; boylece her saniye tum uygulama yeniden cizilmez.
import { useEffect, useState } from "react";
import type { Sekme } from "../tabs";
import type { CaptureState } from "../win";
import { captureSureYaz } from "./yardimci";

function CaptureSure(props: { startedAt: number }) {
  const [simdi, setSimdi] = useState(() => Date.now());
  useEffect(() => {
    setSimdi(Date.now());
    const id = window.setInterval(() => setSimdi(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [props.startedAt]);
  return (
    <span className="font-mono tabular-nums text-muted">
      {captureSureYaz(props.startedAt ? (simdi - props.startedAt) / 1000 : 0)}
    </span>
  );
}

export function DurumCubugu(props: {
  t: (k: string) => string;
  acik: boolean;
  calismaAlaniAd: string;
  aktifSekme: Sekme;
  aktifSekmeBaslik: string;
  yakala: CaptureState | null;
  yakalaSon: { mode: "record" | "stream" | null; error?: string } | null;
  model: string;
}) {
  const { t, acik, calismaAlaniAd, aktifSekme, aktifSekmeBaslik, yakala, yakalaSon, model } = props;
  return (
    <>
      <span className="inline-flex min-w-0 shrink-0 items-center gap-1.5">
        <span className={`size-1.5 shrink-0 rounded-full ${acik ? "bg-accent" : "bg-faint"}`} />
        <span className="max-w-[160px] truncate font-medium text-muted">{calismaAlaniAd || t("workspace.defaultName")}</span>
      </span>
      <span className="h-3 w-px shrink-0 bg-border" />
      <span className="min-w-0 flex-1 truncate">{aktifSekmeBaslik}</span>
      {aktifSekme.tur === "group" && (aktifSekme.panes ?? []).length > 0 && (
        <>
          <span className="shrink-0 font-mono tabular-nums text-faint">
            {(aktifSekme.panes ?? []).length} {t("grup.panes")}
          </span>
          <span className="h-3 w-px shrink-0 bg-border" />
        </>
      )}
      {yakala?.active && (
        <>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-text">
            <span className={`size-1.5 rounded-full ${yakala.mode === "stream" ? "bg-bad" : "bg-accent"}`} />
            <span>{yakala.mode === "stream" ? t("capture.live") : t("capture.recording")}</span>
            <CaptureSure startedAt={yakala.startedAt} />
          </span>
          <span className="h-3 w-px shrink-0 bg-border" />
        </>
      )}
      {!yakala?.active && yakalaSon && (
        <>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-medium ${
              yakalaSon.error ? "border-bad/30 bg-bad/10 text-bad" : "border-border bg-surface-2 text-muted"
            }`}
            title={yakalaSon.error}
          >
            {yakalaSon.error
              ? `${t("capture.error")}: ${yakalaSon.error.split(/\r?\n/).filter(Boolean).pop() ?? yakalaSon.error}`
              : yakalaSon.mode === "stream"
                ? t("capture.stoppedStream")
                : t("capture.saved")}
          </span>
          <span className="h-3 w-px shrink-0 bg-border" />
        </>
      )}
      <span className="inline-flex shrink-0 items-center gap-1.5">
        <span className="max-w-[220px] truncate font-mono" title={model}>
          {model}
        </span>
      </span>
    </>
  );
}
