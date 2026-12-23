// app/useEskiTarayici.ts - eski duz tarayici sekmesi modeli (URL cubugu + paneller) ve kaliciligi.
import { useEffect, useRef, useState } from "react";
import type { SekmeTuru } from "../tabs";
import { MAKS_PANE } from "../pane-grid";
import { yaz } from "../shell/storage";
import {
  tarayiciVerisiOku,
  yeniTarayiciPaneId,
  yeniTarayiciSekmeId,
  yeniTarayiciSekme,
  type TarayiciPane,
  type TarayiciSekme,
} from "./yardimci";

export function useEskiTarayici(sekmeAc: (tur: SekmeTuru) => string, browserSekmesiVar: () => boolean) {
  const [tarayiciIlk] = useState(() => tarayiciVerisiOku());
  const [tarayiciSekmeler, setTarayiciSekmeler] = useState<TarayiciSekme[]>(tarayiciIlk.tabs);
  const [aktifTarayiciId, setAktifTarayiciId] = useState(tarayiciIlk.aktifId);
  const [tarayiciMenu, setTarayiciMenu] = useState<{
    tip: "tab" | "pane";
    x: number;
    y: number;
    tabId: string;
    paneId?: string;
  } | null>(null);
  const tarayiciRef = useRef(tarayiciSekmeler);
  tarayiciRef.current = tarayiciSekmeler;
  const aktifTarayiciRef = useRef(aktifTarayiciId);
  aktifTarayiciRef.current = aktifTarayiciId;

  useEffect(() => {
    yaz("sakai_tarayici_sekmeler", tarayiciSekmeler);
    localStorage.setItem("sakai_tarayici_aktif", aktifTarayiciId);
  }, [tarayiciSekmeler, aktifTarayiciId]);

  useEffect(() => {
    if (!tarayiciSekmeler.length) {
      if (aktifTarayiciId) setAktifTarayiciId("");
      return;
    }
    if (!tarayiciSekmeler.some((f) => f.id === aktifTarayiciId)) {
      setAktifTarayiciId(tarayiciSekmeler[tarayiciSekmeler.length - 1]!.id);
    }
  }, [tarayiciSekmeler, aktifTarayiciId]);

  useEffect(() => {
    if (!tarayiciMenu) return;
    const kapat = (e: PointerEvent) => {
      const el = document.querySelector("[data-tarayici-menu]");
      if (el && e.target instanceof Node && el.contains(e.target)) return;
      setTarayiciMenu(null);
    };
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTarayiciMenu(null);
    };
    const blur = () => setTarayiciMenu(null);
    window.addEventListener("pointerdown", kapat, true);
    window.addEventListener("keydown", tus);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("pointerdown", kapat, true);
      window.removeEventListener("keydown", tus);
      window.removeEventListener("blur", blur);
    };
  }, [tarayiciMenu]);

  function tarayiciYaz(liste: TarayiciSekme[]) {
    tarayiciRef.current = liste;
    setTarayiciSekmeler(liste);
  }

  function openBrowser(url?: string) {
    const temiz = (url ?? "").trim();
    const prev = tarayiciRef.current;
    let liste = prev;
    let hedefSekme: TarayiciSekme | null = null;
    let hedefPaneId = "";

    if (temiz) {
      const aktifSekme = prev.find((t) => t.id === aktifTarayiciRef.current);
      const bosPane = aktifSekme?.panes.find((p) => p.id === aktifSekme.aktifPaneId && !p.url);
      if (aktifSekme && bosPane) {
        hedefSekme = {
          ...aktifSekme,
          panes: aktifSekme.panes.map((p) => (p.id === bosPane.id ? { ...p, url: temiz, ad: "" } : p)),
        };
        liste = prev.map((t) => (t.id === aktifSekme.id ? hedefSekme! : t));
        hedefPaneId = bosPane.id;
      } else {
        const varOlan = prev.flatMap((t) => t.panes.map((p) => ({ t, p }))).find(({ p }) => p.url === temiz);
        if (varOlan) {
          hedefPaneId = varOlan.p.id;
          if (varOlan.t.aktifPaneId !== varOlan.p.id) {
            hedefSekme = { ...varOlan.t, aktifPaneId: varOlan.p.id };
            liste = prev.map((t) => (t.id === varOlan.t.id ? hedefSekme! : t));
          } else {
            hedefSekme = varOlan.t;
          }
        }
      }
    } else if (browserSekmesiVar() && prev.length > 0) {
      sekmeAc("browser");
      return;
    }

    if (!hedefSekme) {
      const pane: TarayiciPane = { id: yeniTarayiciPaneId(), url: temiz, ad: "" };
      hedefSekme = { id: yeniTarayiciSekmeId(), panes: [pane], aktifPaneId: pane.id };
      hedefPaneId = pane.id;
      liste = [...prev, hedefSekme];
    }

    tarayiciYaz(liste);
    tarayiciRef.current = liste;
    aktifTarayiciRef.current = hedefSekme.id;
    setAktifTarayiciId(hedefSekme.id);
    sekmeAc("browser");
    if (hedefPaneId) {
      const t = tarayiciRef.current.find((x) => x.id === hedefSekme!.id);
      if (t && t.aktifPaneId !== hedefPaneId) {
        tarayiciYaz(tarayiciRef.current.map((x) => (x.id === t.id ? { ...x, aktifPaneId: hedefPaneId } : x)));
      }
    }
  }

  function tarayiciYeni() {
    const yeni = yeniTarayiciSekme();
    tarayiciYaz([...tarayiciRef.current, yeni]);
    setAktifTarayiciId(yeni.id);
    aktifTarayiciRef.current = yeni.id;
  }

  function tarayiciYeniUrl(url: string) {
    const temiz = url.trim();
    if (!/^https?:\/\//i.test(temiz)) return;
    const pane: TarayiciPane = { id: yeniTarayiciPaneId(), url: temiz, ad: "" };
    const yeni: TarayiciSekme = { id: yeniTarayiciSekmeId(), panes: [pane], aktifPaneId: pane.id };
    tarayiciYaz([...tarayiciRef.current, yeni]);
    aktifTarayiciRef.current = yeni.id;
    setAktifTarayiciId(yeni.id);
    sekmeAc("browser");
  }

  function tarayiciKapat(id: string) {
    const prev = tarayiciRef.current;
    const idx = prev.findIndex((t) => t.id === id);
    if (idx < 0) return;
    const kalan = prev.filter((t) => t.id !== id);
    tarayiciYaz(kalan);
    if (aktifTarayiciRef.current === id) {
      const yeniAktif = kalan[Math.min(idx, kalan.length - 1)]?.id ?? "";
      aktifTarayiciRef.current = yeniAktif;
      setAktifTarayiciId(yeniAktif);
    }
  }

  function tarayiciGuncelle(paneId: string, url: string, ad: string) {
    let degisti = false;
    const guncel = tarayiciRef.current;
    const yeni = guncel.map((t) => {
      const idx = t.panes.findIndex((p) => p.id === paneId);
      if (idx < 0) return t;
      const p = t.panes[idx]!;
      if (p.url === url && p.ad === ad) return t;
      degisti = true;
      return { ...t, panes: t.panes.map((x) => (x.id === paneId ? { ...x, url, ad } : x)) };
    });
    if (!degisti) return;
    tarayiciRef.current = yeni;
    setTarayiciSekmeler(yeni);
  }

  function tarayiciPaneOdakla(tabId: string, paneId: string) {
    const guncel = tarayiciRef.current;
    let yeni = guncel;
    const t = guncel.find((x) => x.id === tabId);
    if (t && t.aktifPaneId !== paneId) {
      yeni = guncel.map((x) => (x.id === tabId ? { ...x, aktifPaneId: paneId } : x));
      tarayiciRef.current = yeni;
      setTarayiciSekmeler(yeni);
    }
    if (aktifTarayiciRef.current !== tabId) {
      aktifTarayiciRef.current = tabId;
      setAktifTarayiciId(tabId);
    }
  }

  function tarayiciBol(tabId: string) {
    const guncel = tarayiciRef.current;
    const t = guncel.find((x) => x.id === tabId);
    if (!t || t.panes.length >= MAKS_PANE) return;
    const pane: TarayiciPane = { id: yeniTarayiciPaneId(), url: "", ad: "" };
    tarayiciYaz(guncel.map((x) => (x.id === tabId ? { ...x, panes: [...x.panes, pane], aktifPaneId: pane.id } : x)));
  }

  function tarayiciPaneKapat(tabId: string, paneId: string) {
    const guncel = tarayiciRef.current;
    const t = guncel.find((x) => x.id === tabId);
    if (!t) return;
    if (t.panes.length <= 1) {
      tarayiciKapat(tabId);
      return;
    }
    const idx = t.panes.findIndex((p) => p.id === paneId);
    if (idx < 0) return;
    const kalan = t.panes.filter((p) => p.id !== paneId);
    const aktifPaneId =
      t.aktifPaneId === paneId ? (kalan[Math.min(idx, kalan.length - 1)]?.id ?? kalan[0]!.id) : t.aktifPaneId;
    tarayiciYaz(guncel.map((x) => (x.id === tabId ? { ...x, panes: kalan, aktifPaneId } : x)));
  }

  function tarayiciSekmeBirlestir(kaynakId: string, hedefId: string) {
    if (kaynakId === hedefId) return;
    const liste = tarayiciRef.current;
    const kaynak = liste.find((t) => t.id === kaynakId);
    const hedef = liste.find((t) => t.id === hedefId);
    if (!kaynak || !hedef) return;
    const bos = MAKS_PANE - hedef.panes.length;
    if (bos <= 0) return;
    const tasinacak = kaynak.panes.slice(0, bos);
    const kalan = kaynak.panes.slice(bos);
    const yeniHedef: TarayiciSekme = {
      ...hedef,
      panes: [...hedef.panes, ...tasinacak],
      aktifPaneId: tasinacak[tasinacak.length - 1]?.id ?? hedef.aktifPaneId,
    };
    const yeniListe = liste
      .map((t) => {
        if (t.id === hedefId) return yeniHedef;
        if (t.id === kaynakId && kalan.length) {
          return {
            ...kaynak,
            panes: kalan,
            aktifPaneId: kalan.some((p) => p.id === kaynak.aktifPaneId) ? kaynak.aktifPaneId : kalan[0]!.id,
          };
        }
        return t;
      })
      .filter((t) => !(t.id === kaynakId && !kalan.length));
    tarayiciYaz(yeniListe);
    aktifTarayiciRef.current = hedefId;
    setAktifTarayiciId(hedefId);
  }

  function tarayiciPaneTasi(kaynakTabId: string, paneId: string, hedefTabId: string) {
    if (kaynakTabId === hedefTabId) return;
    const liste = tarayiciRef.current;
    const kaynak = liste.find((t) => t.id === kaynakTabId);
    const hedef = liste.find((t) => t.id === hedefTabId);
    if (!kaynak || !hedef || hedef.panes.length >= MAKS_PANE) return;
    const idx = kaynak.panes.findIndex((p) => p.id === paneId);
    if (idx < 0) return;
    const pane = kaynak.panes[idx]!;
    const yeniHedef: TarayiciSekme = { ...hedef, panes: [...hedef.panes, pane], aktifPaneId: pane.id };
    if (kaynak.panes.length <= 1) {
      const yeniListe = liste.filter((t) => t.id !== kaynakTabId).map((t) => (t.id === hedefTabId ? yeniHedef : t));
      tarayiciYaz(yeniListe);
    } else {
      const kalan = kaynak.panes.filter((p) => p.id !== paneId);
      const yeniKaynak: TarayiciSekme = {
        ...kaynak,
        panes: kalan,
        aktifPaneId:
          kaynak.aktifPaneId === paneId
            ? (kalan[Math.min(idx, kalan.length - 1)]?.id ?? kalan[0]!.id)
            : kaynak.aktifPaneId,
      };
      tarayiciYaz(
        liste.map((t) => (t.id === kaynakTabId ? yeniKaynak : t.id === hedefTabId ? yeniHedef : t)),
      );
    }
    aktifTarayiciRef.current = hedefTabId;
    setAktifTarayiciId(hedefTabId);
  }

  function tarayiciPaneAyir(tabId: string, paneId: string) {
    const liste = tarayiciRef.current;
    const t = liste.find((x) => x.id === tabId);
    if (!t || t.panes.length <= 1) return;
    const idx = t.panes.findIndex((p) => p.id === paneId);
    if (idx < 0) return;
    const pane = t.panes[idx]!;
    const kalan = t.panes.filter((p) => p.id !== paneId);
    const yeniTab: TarayiciSekme = { id: yeniTarayiciSekmeId(), panes: [pane], aktifPaneId: pane.id };
    const yeniKaynak: TarayiciSekme = {
      ...t,
      panes: kalan,
      aktifPaneId:
        t.aktifPaneId === paneId ? (kalan[Math.min(idx, kalan.length - 1)]?.id ?? kalan[0]!.id) : t.aktifPaneId,
    };
    const yeniListe = liste.map((x) => (x.id === tabId ? yeniKaynak : x));
    const sira = yeniListe.findIndex((x) => x.id === tabId);
    yeniListe.splice(sira + 1, 0, yeniTab);
    tarayiciYaz(yeniListe);
    aktifTarayiciRef.current = yeniTab.id;
    setAktifTarayiciId(yeniTab.id);
  }

  function tarayiciDigerPaneleriKapat(tabId: string, paneId: string) {
    const liste = tarayiciRef.current;
    const t = liste.find((x) => x.id === tabId);
    if (!t || t.panes.length <= 1) return;
    const pane = t.panes.find((p) => p.id === paneId);
    if (!pane) return;
    tarayiciYaz(liste.map((x) => (x.id === tabId ? { ...x, panes: [pane], aktifPaneId: pane.id } : x)));
  }

  function tarayiciDigerSekmeleriKapat(id: string) {
    const hedef = tarayiciRef.current.find((t) => t.id === id);
    if (!hedef) return;
    tarayiciYaz([hedef]);
    aktifTarayiciRef.current = id;
    setAktifTarayiciId(id);
  }

  return {
    tarayiciSekmeler,
    setTarayiciSekmeler,
    aktifTarayiciId,
    setAktifTarayiciId,
    tarayiciMenu,
    setTarayiciMenu,
    openBrowser,
    tarayiciYeni,
    tarayiciYeniUrl,
    tarayiciKapat,
    tarayiciGuncelle,
    tarayiciPaneOdakla,
    tarayiciBol,
    tarayiciPaneKapat,
    tarayiciSekmeBirlestir,
    tarayiciPaneTasi,
    tarayiciPaneAyir,
    tarayiciDigerPaneleriKapat,
    tarayiciDigerSekmeleriKapat,
  };
}
