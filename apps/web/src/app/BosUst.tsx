// app/BosUst.tsx - bos workbench karsilama bolumu (selam + hizli soru + senaryo onerileri).
import { ArrowUpIcon, Input, IconButton } from "monocolor/react";
import { LogoMark } from "../icons";

export function BosUst(props: {
  t: (k: string) => string;
  isim: string;
  anaSoru: string;
  onAnaSoru: (v: string) => void;
  onGonder: (metin: string) => void;
}) {
  const { t, isim, anaSoru, onAnaSoru, onGonder } = props;
  const saatSimdi = new Date().getHours();
  const anahtar =
    saatSimdi < 5 ? "night" : saatSimdi < 12 ? "morning" : saatSimdi < 18 ? "afternoon" : saatSimdi < 23 ? "evening" : "night";
  const selam = `${t(`home.${anahtar}`)}${isim ? `, ${isim}` : ""}`;
  return (
    <div className="flex w-full max-w-[480px] flex-col items-center gap-4 text-center">
      <span className="text-text">
        <LogoMark size={44} />
      </span>
      <h1 className="text-[20px] font-semibold tracking-tight text-text">{selam}</h1>
      <form
        className="flex w-full flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const m = anaSoru.trim();
          if (!m) return;
          onAnaSoru("");
          onGonder(m);
        }}
      >
        <div className="flex h-11 items-center gap-2 rounded-xl border border-border bg-surface pl-3.5 pr-2 transition-colors focus-within:border-border-strong">
          <Input
            value={anaSoru}
            onChange={(e) => onAnaSoru(e.target.value)}
            placeholder={t("home.prompt")}
            aria-label={t("home.prompt")}
            className="h-9 border-0 bg-transparent px-0 text-sm focus:border-transparent"
          />
          <IconButton
            type="submit"
            variant="primary"
            size="sm"
            label={t("home.start")}
            disabled={!anaSoru.trim()}
            className="size-7 shrink-0 rounded-lg"
          >
            <ArrowUpIcon size="xs" />
          </IconButton>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-1">
          {[1, 2, 3].map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => onGonder(t(`scenario.${i}.prompt`))}
              className="rounded-md px-2 py-1 text-[10.5px] text-faint transition-colors hover:bg-surface-2 hover:text-muted"
            >
              {t(`scenario.${i}.ad`)}
            </button>
          ))}
        </div>
      </form>
    </div>
  );
}
