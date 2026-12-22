// shell/PencereKontrol.tsx - tek dugmeden saga dogru acilan pencere denetimleri (sag ust).
import { useEffect, useRef, useState } from "react";
import { MinusIcon, MoreHorizontalIcon, SquareIcon, XIcon } from "monocolor/react";
import { winApi } from "../win";

export function PencereKontrol({ t }: { t: (k: string) => string }) {
  const api = winApi();
  const [max, setMax] = useState(false);
  const [acik, setAcik] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!api) return;
    api.isMax().then(setMax).catch(() => {});
    return api.onState(setMax);
  }, [api]);

  useEffect(() => {
    if (!acik) return;
    const kapat = (e: PointerEvent) => {
      if (ref.current && e.target instanceof Node && ref.current.contains(e.target)) return;
      setAcik(false);
    };
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAcik(false);
    };
    window.addEventListener("pointerdown", kapat, true);
    window.addEventListener("keydown", tus);
    return () => {
      window.removeEventListener("pointerdown", kapat, true);
      window.removeEventListener("keydown", tus);
    };
  }, [acik]);

  if (!api) return null;

  const dugme = "grid h-6 w-7 place-items-center rounded-md text-muted transition-colors";

  return (
    <div
      ref={ref}
      data-pencere-kontrol
      className={`flex h-7 shrink-0 items-center justify-end overflow-hidden rounded-lg border transition-all duration-200 ease-out [-webkit-app-region:no-drag] ${
        acik ? "w-[102px] border-border bg-surface" : "w-8 border-transparent hover:border-border hover:bg-surface-2"
      }`}
    >
      {acik ? (
        <div className="flex h-full items-center gap-0.5 px-1">
          <button
            type="button"
            title={t("window.minimize")}
            aria-label={t("window.minimize")}
            onClick={() => {
              setAcik(false);
              api.minimize();
            }}
            className={`${dugme} hover:bg-surface-2 hover:text-text`}
          >
            <MinusIcon size="sm" />
          </button>
          <button
            type="button"
            title={max ? t("window.restore") : t("window.maximize")}
            aria-label={max ? t("window.restore") : t("window.maximize")}
            onClick={() => {
              setAcik(false);
              api.toggleMax();
            }}
            className={`${dugme} hover:bg-surface-2 hover:text-text`}
          >
            <SquareIcon size={max ? 8 : 10} />
          </button>
          <button
            type="button"
            title={t("window.close")}
            aria-label={t("window.close")}
            onClick={() => api.close()}
            className={`${dugme} hover:bg-danger-solid hover:text-white-6`}
          >
            <XIcon size="sm" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          title={t("window.controls")}
          aria-label={t("window.controls")}
          aria-expanded={acik}
          onClick={() => setAcik(true)}
          className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <MoreHorizontalIcon size="sm" />
        </button>
      )}
    </div>
  );
}
