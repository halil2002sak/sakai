// shell/PersonaMenu.tsx - durum çubuğu persona (profil) seçici menü
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "../icons";
import type { Profil } from "../persona";

export function PersonaMenu(props: {
  profiller: Profil[];
  aktifId: string;
  onSec: (id: string) => void;
  onEdit: () => void;
  t: (k: string) => string;
}) {
  const [acik, setAcik] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!acik) return;
    const kapat = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAcik(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAcik(false);
    };
    window.addEventListener("mousedown", kapat);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("mousedown", kapat);
      window.removeEventListener("keydown", esc);
    };
  }, [acik]);

  const aktif = props.profiller.find((p) => p.id === props.aktifId) ?? props.profiller[0];

  return (
    <div className="durum-menu-kap" ref={ref}>
      <button
        type="button"
        className="durum-kisi"
        title={props.t("persona.pick")}
        aria-expanded={acik}
        onClick={() => setAcik((v) => !v)}
      >
        <span className="durum-kisi-ad">{aktif?.ad ?? "Default"}</span>
        <ChevronDown size={12} />
      </button>
      {acik && (
        <div className="durum-menu">
          <span className="durum-menu-bas">{props.t("persona.pick")}</span>
          {props.profiller.map((p) => (
            <button
              key={p.id}
              type="button"
              className={p.id === props.aktifId ? "secili" : ""}
              onClick={() => {
                props.onSec(p.id);
                setAcik(false);
              }}
            >
              <span>{p.ad}</span>
              {p.id === props.aktifId && <Check size={12} />}
            </button>
          ))}
          <div className="durum-menu-ayrac" />
          <button
            type="button"
            onClick={() => {
              setAcik(false);
              props.onEdit();
            }}
          >
            <span>{props.t("persona.manage")}</span>
          </button>
        </div>
      )}
    </div>
  );
}
