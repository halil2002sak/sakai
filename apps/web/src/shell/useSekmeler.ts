// shell/useSekmeler.ts - SEKME durumu: ac/kapat/aktif + localStorage (Home, AI Chat, IDE, Studio, Browser, Logs, Settings)
import { useCallback, useEffect, useState } from "react";
import { kimlik, oku, yaz } from "./storage";
import { sekmeGoc, TEKIL_KINDS, type Sekme, type SekmeKind } from "./types";

function duzelt(x: unknown, ai: boolean): Sekme[] {
  const ham = Array.isArray(x) ? x : [];
  const tekiller = new Set<SekmeKind>();
  const out: Sekme[] = [];
  for (const oge of ham) {
    const s = sekmeGoc(oge);
    if (!s) continue;
    if (!ai && (s.kind === "chat" || s.kind === "logs")) continue;
    if (TEKIL_KINDS.includes(s.kind)) {
      if (tekiller.has(s.kind)) continue;
      tekiller.add(s.kind);
    }
    out.push(s);
  }
  return out;
}

export function useSekmeler(ai: boolean) {
  const [sekmeler, setSekmeler] = useState<Sekme[]>(() => {
    const liste = duzelt(oku<unknown>("sakai_sekmeler", []), oku<boolean>("sakai_ai", true));
    if (liste.length) return liste;
    return [{ id: "home", kind: "home" }];
  });
  const [aktifSekme, setAktifSekme] = useState(() => localStorage.getItem("sakai_aktif") ?? "home");

  useEffect(() => {
    yaz("sakai_sekmeler", sekmeler);
    localStorage.setItem("sakai_aktif", aktifSekme);
  }, [sekmeler, aktifSekme]);

  useEffect(() => {
    if (!sekmeler.some((s) => s.id === aktifSekme)) setAktifSekme(sekmeler[0]!.id);
    // yalniz acilista bir kez
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Tek ornekli sekmeler (home/ide/studio/settings/logs) var olani aktive eder, yoksa acar. */
  const acTekil = useCallback((kind: SekmeKind) => {
    const varOlan = sekmeler.find((s) => s.kind === kind);
    if (varOlan) {
      setAktifSekme(varOlan.id);
      return;
    }
    const yeni = { id: kind, kind } as Sekme;
    setSekmeler((l) => (l.some((s) => s.kind === kind) ? l : [...l, yeni]));
    setAktifSekme(yeni.id);
  }, [sekmeler]);

  const sekmeAc = useCallback((kind: SekmeKind, ek = "") => {
    if (!ai && (kind === "chat" || kind === "logs")) return;
    if (kind === "chat") {
      const id = `chat-${kimlik()}`;
      setSekmeler((l) => [...l, { id, kind: "chat", threadId: "", ...(ek ? { taslak: ek } : {}) }]);
      setAktifSekme(id);
      return;
    }
    if (kind === "browser") {
      const id = `br-${kimlik()}`;
      setSekmeler((l) => [...l, { id, kind: "browser", url: ek }]);
      setAktifSekme(id);
      return;
    }
    acTekil(kind);
  }, [ai, acTekil]);

  const sekmeKapat = useCallback((id: string) => {
    const i = sekmeler.findIndex((s) => s.id === id);
    const kalan = sekmeler.filter((s) => s.id !== id);
    if (!kalan.length) {
      const yeni: Sekme = { id: "home", kind: "home" };
      setSekmeler([yeni]);
      setAktifSekme(yeni.id);
      return;
    }
    setSekmeler(kalan);
    if (aktifSekme === id) {
      const sonraki = kalan[Math.min(Math.max(i, 0), kalan.length - 1)]!;
      setAktifSekme(sonraki.id);
    }
    window.setTimeout(() => {
      document.querySelector<HTMLTextAreaElement>(".panel:not(.gizli) .xterm-helper-textarea")?.focus();
    }, 80);
  }, [sekmeler, aktifSekme]);

  const sohbetAc = useCallback((threadId: string) => {
    if (!threadId) { sekmeAc("chat"); return; }
    const varOlan = sekmeler.find((s) => s.kind === "chat" && s.threadId === threadId);
    if (varOlan) { setAktifSekme(varOlan.id); return; }
    const id = `chat-${kimlik()}`;
    setSekmeler((l) => [...l, { id, kind: "chat", threadId }]);
    setAktifSekme(id);
  }, [sekmeler, sekmeAc]);

  return { sekmeler, setSekmeler, aktifSekme, setAktifSekme, sekmeAc, sekmeKapat, sohbetAc };
}
