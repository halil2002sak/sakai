// shell/useAyarlar.ts - tercihler: tier/effort/rounds, dil, tema, medya/bolt, kapalı modeller, perModel
import { useEffect, useMemo, useState } from "react";
import type { Level, Secim, Tier } from "../api";
import type { Dil } from "../i18n";
import { HAZIR_TEMALAR, osAcikTema, temalariOku, temaUygula, type Tema } from "../theme";
import { oku, yaz } from "./storage";

export function useAyarlar() {
  const [dil, setDil] = useState<Dil>(() => oku<Dil>("sakai_lang", "en"));
  const [ozelTemalar, setOzelTemalar] = useState<Tema[]>(() =>
    temalariOku(oku<unknown>("sakai_temalar", [])),
  );
  const [temaId, setTemaId] = useState(() => localStorage.getItem("sakai_tema") ?? (osAcikTema() ? "paper" : "graphite"));
  const [tier, setTier] = useState<Tier>(() => oku<Tier>("sakai_tier", "auto"));
  const [effort, setEffort] = useState<Secim>(() => oku<Secim>("sakai_effort", "low"));
  const [rounds, setRounds] = useState<Secim>(() => oku<Secim>("sakai_rounds", "low"));
  const [medya, setMedya] = useState<boolean>(() => oku<boolean>("sakai_medya", true));
  const [boltSec, setBoltSec] = useState<boolean>(() => oku<boolean>("sakai_bolts", true));
  const [kapali, setKapali] = useState<Record<string, boolean>>(() => oku<Record<string, boolean>>("sakai_kapali", {}));
  const [perModel, setPerModel] = useState<Record<string, Level>>(() => oku<Record<string, Level>>("sakai_perModel", {}));
  const [ai, setAi] = useState(() => oku<boolean>("sakai_ai", true));

  const temalar = useMemo(() => [...HAZIR_TEMALAR, ...ozelTemalar], [ozelTemalar]);
  const aktifTema = temalar.find((x) => x.id === temaId) ?? temalar[0]!;
  useEffect(() => { temaUygula(aktifTema); }, [aktifTema]);
  // işletim sistemi teması değişince (kullanıcı elle tema seçmediyse) otomatik uy
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const h = () => { if (!localStorage.getItem("sakai_tema")) setTemaId(mq.matches ? "paper" : "graphite"); };
    mq.addEventListener?.("change", h);
    return () => mq.removeEventListener?.("change", h);
  }, []);

  // ayar değişince kalıcı yaz
  const yazTercih = <K extends string>(anahtar: string, deger: unknown) => { yaz(anahtar, deger); void (anahtar as K); };

  return {
    dil, setDil, ozelTemalar, setOzelTemalar, temaId, setTemaId, temalar, aktifTema,
    tier, setTier, effort, setEffort, rounds, setRounds,
    medya, setMedya, boltSec, setBoltSec, kapali, setKapali, perModel, setPerModel, ai, setAi,
    yazTercih,
  };
}
