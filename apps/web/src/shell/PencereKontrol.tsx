// shell/PencereKontrol.tsx - tek dugmeden saga dogru acilan pencere denetimleri (sag ust).
import { useEffect, useRef, useState } from "react";
import { IconButton, MinusIcon, MoreHorizontalIcon, SquareIcon, XIcon } from "monocolor/react";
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

  return (
    <div
      ref={ref}
      data-pencere-kontrol
      className={`flex h-8 shrink-0 items-center justify-end overflow-hidden rounded-lg border transition-[width] duration-200 ease-out [-webkit-app-region:no-drag] ${
        acik ? "w-[100px] border-border bg-surface" : "w-8 border-transparent hover:bg-surface-2"
      }`}
    >
      {acik ? (
        <div className="flex items-center gap-0.5 px-0.5">
          <IconButton
            label={t("window.minimize")}
            size="sm"
            variant="ghost"
            className="size-7 rounded-md"
            onClick={() => {
              setAcik(false);
              api.minimize();
            }}
          >
            <MinusIcon size="sm" />
          </IconButton>
          <IconButton
            label={max ? t("window.restore") : t("window.maximize")}
            size="sm"
            variant="ghost"
            className="size-7 rounded-md"
            onClick={() => {
              setAcik(false);
              api.toggleMax();
            }}
          >
            <SquareIcon size={max ? 9 : 11} />
          </IconButton>
          <IconButton
            label={t("window.close")}
            size="sm"
            variant="ghost"
            className="size-7 rounded-md hover:bg-danger-solid hover:text-white-6"
            onClick={() => api.close()}
          >
            <XIcon size="sm" />
          </IconButton>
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
