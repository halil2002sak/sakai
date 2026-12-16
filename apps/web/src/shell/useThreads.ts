// shell/useThreads.ts - sohbet thread listesi: yükleme, eski içe aktarma, silme, geri alma
import { useCallback, useEffect, useRef, useState } from "react";
import { threadApi, type ThreadSatir } from "../api";
import { oku } from "./storage";
import { adOf } from "./storage";
import type { Oturum } from "./types";
import type { Mesaj, Blok } from "../api";

export function useThreads(gateway: string, arsiv: boolean, olay: (s: string) => void) {
  const [threads, setThreads] = useState<ThreadSatir[]>([]);
  const olayRef = useRef(olay);
  olayRef.current = olay;

  const yukle = useCallback(async (iceAktar = false) => {
    try {
      const r = await threadApi.liste(gateway, arsiv);
      let liste = r.items ?? [];
      if (iceAktar && !liste.length) {
        // eski tarayici oturumlarini bir kez ice aktar
        const eski = oku<Oturum[]>("sakai_oturumlar", []);
        const eskiMesaj = oku<Mesaj[]>("sakai_history", []);
        const items: { title: string; messages: { role: string; content: Blok[] }[] }[] = [];
        for (const o of eski) if (o.mesajlar?.length) items.push({ title: o.ad, messages: o.mesajlar });
        if (!items.length && eskiMesaj.length) items.push({ title: adOf(eskiMesaj) || "Eski sohbet", messages: eskiMesaj });
        if (items.length) {
          await threadApi.iceAktar(gateway, items);
          localStorage.removeItem("sakai_oturumlar");
          localStorage.removeItem("sakai_history");
          liste = (await threadApi.liste(gateway, arsiv)).items ?? [];
          olayRef.current(`imported ${items.length} threads`);
        }
      }
      setThreads(liste);
      return liste;
    } catch (e) {
      olayRef.current(`thread list: ${(e as Error).message}`);
      return [];
    }
  }, [gateway, arsiv]);

  useEffect(() => { void yukle(false); }, [yukle]);

  /** Thread sil (arsiv modundaysa arşivler) — başarılıysa true */
  const sil = useCallback(async (id: string) => {
    try {
      await threadApi.sil(gateway, id, arsiv);
      setThreads((l) => l.filter((x) => x.id !== id));
      olayRef.current(arsiv ? "thread archived" : "thread deleted");
      return true;
    } catch (e) {
      olayRef.current(`delete error: ${(e as Error).message}`);
      return false;
    }
  }, [gateway, arsiv]);

  /** Arşivden geri al */
  const geriAl = useCallback(async (id: string) => {
    try {
      await threadApi.geriAl(gateway, id);
      setThreads((l) => l.filter((x) => x.id !== id));
      olayRef.current("thread restored");
      return true;
    } catch (e) {
      olayRef.current(`restore error: ${(e as Error).message}`);
      return false;
    }
  }, [gateway]);

  return { threads, setThreads, yukle, sil, geriAl };
}
