// shell/useAyarlar.ts - tercihler: dil, tema, model, AI açık/kapalı
import { useEffect, useMemo, useState } from "react";
import type { Dil } from "../i18n";
import { HAZIR_TEMALAR, osAcikTema, temalariOku, temaUygula, type Tema } from "../theme";
import { oku, yaz } from "./storage";

export function useAyarlar() {
  const [dil, setDil] = useState<Dil>(() => oku<Dil>("sakai_lang", "en"));
  const [ozelTemalar, setOzelTemalar] = useState<Tema[]>(() =>
    temalariOku(oku<unknown>("sakai_temalar", [])),
  );
  const [temaId, setTemaId] = useState(() => localStorage.getItem("sakai_tema") ?? (osAcikTema() ? "paper" : "graphite"));
  const [model, setModel] = useState(() => localStorage.getItem("sakai_model") ?? "auto");
  const [ai, setAi] = useState(() => oku<boolean>("sakai_ai", true));

  const temalar = useMemo(() => [...HAZIR_TEMALAR, ...ozelTemalar], [ozelTemalar]);
  const aktifTema = temalar.find((x) => x.id === temaId) ?? temalar[0]!;
  useEffect(() => { temaUygula(aktifTema); }, [aktifTema]);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const h = () => { if (!localStorage.getItem("sakai_tema")) setTemaId(mq.matches ? "paper" : "graphite"); };
    mq.addEventListener?.("change", h);
    return () => mq.removeEventListener?.("change", h);
  }, []);

  const yazTercih = <K extends string>(anahtar: string, deger: unknown) => { yaz(anahtar, deger); void (anahtar as K); };

  return {
    dil, setDil, ozelTemalar, setOzelTemalar, temaId, setTemaId, temalar, aktifTema,
    model, setModel, ai, setAi, yazTercih,
  };
}
