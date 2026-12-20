// shell/useSekmeler.ts - SEKME durumu: aç/kapat/aktif + localStorage
import { useCallback, useEffect, useState } from "react";
import { kimlik, oku, yaz } from "./storage";
import { type Sekme, type SekmeKind, sekmeGecerli } from "./types";

export function useSekmeler(ai: boolean) {
  const [sekmeler, setSekmeler] = useState<Sekme[]>(() => {
    const kayit = oku<unknown>("sakai_sekmeler", []);
    const liste = Array.isArray(kayit) ? kayit.filter(sekmeGecerli) : [];
    const aiAcik = oku<boolean>("sakai_ai", true);
    const temiz = aiAcik
      ? liste
      : liste.filter((s) => s.kind !== "chat" && s.kind !== "logs");
    if (temiz.length) return temiz;
    return [{ id: "home", kind: "chat", threadId: "" }];
  });
  const [aktifSekme, setAktifSekme] = useState(() => localStorage.getItem("sakai_aktif") ?? "chat-0");

  useEffect(() => {
    yaz("sakai_sekmeler", sekmeler);
    localStorage.setItem("sakai_aktif", aktifSekme);
  }, [sekmeler, aktifSekme]);

  useEffect(() => {
    if (!sekmeler.some((s) => s.id === aktifSekme)) setAktifSekme(sekmeler[0]!.id);
    // yalnız açılışta bir kez
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Tek örnekli sekmeler (settings/home/svg/dev…) var olanı aktive eder, yoksa açar. */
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
    if (kind === "terminal") {
      const id = `term-${kimlik()}`;
      setSekmeler((l) => [...l, { id, kind: "terminal" }]);
      setAktifSekme(id);
      return;
    }
    acTekil(kind);
  }, [ai, acTekil]);

  const sekmeKapat = useCallback((id: string) => {
    const i = sekmeler.findIndex((s) => s.id === id);
    const kalan = sekmeler.filter((s) => s.id !== id);
    if (!kalan.length) {
      const yeni: Sekme = { id: ai ? `chat-${kimlik()}` : "home", kind: "chat", threadId: "" };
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
  }, [ai, sekmeler, aktifSekme]);

  const sohbetAc = useCallback((threadId: string) => {
    if (!ai) return;
    if (!threadId) { sekmeAc("chat"); return; }
    const varOlan = sekmeler.find((s) => s.kind === "chat" && s.threadId === threadId);
    if (varOlan) { setAktifSekme(varOlan.id); return; }
    const id = `chat-${kimlik()}`;
    setSekmeler((l) => [...l, { id, kind: "chat", threadId }]);
    setAktifSekme(id);
  }, [ai, sekmeler, sekmeAc]);

  return { sekmeler, setSekmeler, aktifSekme, setAktifSekme, sekmeAc, sekmeKapat, sohbetAc };
}
