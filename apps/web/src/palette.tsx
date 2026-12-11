// palette.tsx - ctrl+k komut paneli
import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "./icons";

export type Komut = {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
};

export function Palette(props: {
  open: boolean;
  onClose: () => void;
  commands: Komut[];
  t: (k: string) => string;
}) {
  const { t } = props;
  const [q, setQ] = useState("");
  const [sec, setSec] = useState(0);
  const girdi = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!props.open) return;
    setQ("");
    setSec(0);
    const z = setTimeout(() => girdi.current?.focus(), 0);
    return () => clearTimeout(z);
  }, [props.open]);

  const liste = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return props.commands;
    return props.commands.filter(
      (c) => c.label.toLowerCase().includes(s) || (c.hint ?? "").toLowerCase().includes(s),
    );
  }, [props.commands, q]);

  useEffect(() => setSec(0), [q]);

  useEffect(() => {
    if (!props.open) return;
    const dinle = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        props.onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSec((i) => Math.min(i + 1, liste.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSec((i) => Math.max(i - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const c = liste[sec];
        if (c) {
          props.onClose();
          c.run();
        }
      }
    };
    window.addEventListener("keydown", dinle);
    return () => window.removeEventListener("keydown", dinle);
  }, [props.open, liste, sec, props.onClose, props]);

  if (!props.open) return null;

  return (
    <div
      className="perde palet-perde"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div className="palet" role="dialog" aria-label={t("nav.command")}>
        <div className="palet-ara">
          <Search />
          <input
            ref={girdi}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("command.hint")}
            spellCheck={false}
          />
          <kbd className="kbd">esc</kbd>
        </div>

        <div className="palet-liste">
          {liste.map((c, i) => (
            <button
              key={c.id}
              type="button"
              className={`palet-satir ${i === sec ? "secili" : ""}`}
              onMouseEnter={() => setSec(i)}
              onClick={() => {
                props.onClose();
                c.run();
              }}
            >
              <span>{c.label}</span>
              {c.hint && <em>{c.hint}</em>}
            </button>
          ))}
          {!liste.length && <div className="palet-bos">{t("command.none")}</div>}
        </div>

        <div className="palet-alt">
          <span>
            <kbd className="kbd">↑</kbd>
            <kbd className="kbd">↓</kbd>
          </span>
          <span>
            <kbd className="kbd">enter</kbd>
          </span>
        </div>
      </div>
    </div>
  );
}
