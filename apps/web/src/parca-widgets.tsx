// parca-widgets.tsx - duzenleme tuvalindeki bilesenler (bos yerlesim alanlari, saat, not).
import { useEffect, useState } from "react";

/** Empty layout primitive: a resizable placement area with only a quiet label. */
export function YerlesimParca({ t, kind }: { t: (k: string) => string; kind: "alan" | "satir" | "sutun" | "bosluk" }) {
  return (
    <div className="flex h-full w-full items-start justify-start p-2.5">
      <span className="text-[10px] uppercase tracking-wider text-faint">{t(`part.${kind}`)}</span>
    </div>
  );
}

export function SaatParca({ dil }: { dil: "tr" | "en" }) {
  const [simdi, setSimdi] = useState(() => new Date());
  useEffect(() => {
    const z = window.setInterval(() => setSimdi(new Date()), 1000);
    return () => window.clearInterval(z);
  }, []);
  const yerel = dil === "tr" ? "tr-TR" : "en-US";
  const saat = simdi.toLocaleTimeString(yerel, { hour: "2-digit", minute: "2-digit" });
  const tarih = simdi.toLocaleDateString(yerel, { day: "numeric", month: "long", weekday: "long" });
  return (
    <div className="flex h-full w-full flex-col justify-between p-3.5">
      <span className="font-mono text-[30px] leading-none tracking-tight text-text">{saat}</span>
      <span className="text-[11px] text-faint">{tarih}</span>
    </div>
  );
}

export function NotParca({ t }: { t: (k: string) => string }) {
  const [metin, setMetin] = useState(() => {
    try {
      return localStorage.getItem("sakai_not") ?? "";
    } catch {
      return "";
    }
  });
  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex h-7 shrink-0 items-center border-b border-border px-2.5 text-[10px] uppercase tracking-wider text-faint">
        {t("part.not")}
      </div>
      <textarea
        value={metin}
        onChange={(e) => {
          setMetin(e.target.value);
          try {
            localStorage.setItem("sakai_not", e.target.value);
          } catch {
            /* kota */
          }
        }}
        placeholder={t("part.notPlaceholder")}
        className="min-h-0 flex-1 resize-none bg-transparent p-2.5 text-[12px] leading-relaxed text-text outline-none placeholder:text-faint"
      />
    </div>
  );
}
