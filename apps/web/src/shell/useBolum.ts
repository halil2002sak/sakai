// shell/useBolum.ts - "bölüm" modeli: her bölüm bir uygulama (ray'dan geçilir); chat içi thread yönetimi
import { useCallback, useEffect, useState } from "react";
import { kimlik, oku, yaz } from "./storage";
import type { SekmeKind } from "./types";

const BOLUMLER: SekmeKind[] = ["home", "chat", "svg", "terminal", "files", "sessions", "logs", "api", "dev", "settings", "profile", "browser"];
const GECERLI = new Set<string>(BOLUMLER);

export function useBolum(ai: boolean) {
  const [bolum, setBolum] = useState<SekmeKind>(() => {
    const k = localStorage.getItem("sakai_bolum") ?? "home";
    if (!GECERLI.has(k)) return "home";
    if (!ai && (k === "chat" || k === "sessions" || k === "logs")) return "home";
    return k as SekmeKind;
  });
  // chat uygulamasının içindeki açık sohbet (thread) listesi + aktif olan
  const [chatler, setChatler] = useState<{ id: string; threadId: string }[]>(() => {
    const k = oku<{ id: string; threadId: string }[]>("sakai_chatler", []);
    return Array.isArray(k) ? k.filter((x) => x && typeof x.id === "string" && typeof x.threadId === "string") : [];
  });
  const [aktifChat, setAktifChat] = useState<string>(() => localStorage.getItem("sakai_chat") ?? "");

  useEffect(() => { localStorage.setItem("sakai_bolum", bolum); }, [bolum]);
  useEffect(() => { yaz("sakai_chatler", chatler); localStorage.setItem("sakai_chat", aktifChat); }, [chatler, aktifChat]);
  useEffect(() => {
    if (!chatler.length) return;
    if (!chatler.some((c) => c.id === aktifChat)) setAktifChat(chatler[0]!.id);
  }, [chatler, aktifChat]);

  /** bölüm değiştir (koşullu görünürlük) */
  const ac = useCallback((k: SekmeKind, ek?: string) => {
    if (!ai && (k === "chat" || k === "sessions" || k === "logs")) return;
    setBolum(k);
    if (k === "chat" && ek !== undefined) sohbetAc(ek); // ek = threadId
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ai]);

  /** chat bölümünde bir thread aç (boş = yeni sohbet; var olan açıksa aktive et) */
  const sohbetAc = useCallback((threadId: string) => {
    if (!ai) return;
    setBolum("chat");
    if (!threadId) {
      const id = `c-${kimlik()}`;
      setChatler((l) => [...l, { id, threadId: "" }]);
      setAktifChat(id);
      return;
    }
    setChatler((l) => {
      const varOlan = l.find((c) => c.threadId === threadId);
      if (varOlan) { setAktifChat(varOlan.id); return l; }
      const id = `c-${kimlik()}`;
      setAktifChat(id);
      return [...l, { id, threadId }];
    });
  }, [ai]);

  const yeniSohbet = useCallback(() => {
    // boş sohbet varsa onu aktive et
    const bos = chatler.find((c) => !c.threadId);
    if (bos) { setBolum("chat"); setAktifChat(bos.id); return; }
    sohbetAc("");
  }, [chatler, sohbetAc]);

  const chatKapat = useCallback((id: string) => {
    setChatler((l) => {
      const kalan = l.filter((c) => c.id !== id);
      if (!kalan.length) { const yeni = { id: `c-${kimlik()}`, threadId: "" }; setAktifChat(yeni.id); return [yeni]; }
      if (aktifChat === id) setAktifChat(kalan[kalan.length - 1]!.id);
      return kalan;
    });
  }, [aktifChat]);

  const chatThread = useCallback((id: string, threadId: string) => {
    setChatler((l) => l.map((c) => (c.id === id ? { ...c, threadId } : c)));
  }, []);

  /** aktif sohbetin threadId'si (chat bölümünde) */
  const aktifThreadId = chatler.find((c) => c.id === aktifChat)?.threadId ?? "";

  return { bolum, ac, chatler, aktifChat, setAktifChat, sohbetAc, yeniSohbet, chatKapat, chatThread, aktifThreadId };
}
