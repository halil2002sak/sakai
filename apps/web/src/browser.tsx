// browser.tsx - gomulu tarayici: Electron'da WebContentsView (native view), tarayicida iframe yedegi.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createPortal } from "react-dom";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ExternalLinkIcon,
  FolderOpenIcon,
  GlobeIcon,
  HomeIcon,
  IconButton,
  LockIcon,
  PlusIcon,
  PuzzleIcon,
  RotateCwIcon,
  SearchIcon,
  StarIcon,
  Text,
  TrashIcon,
  XIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "monocolor/react";
import { winApi } from "./win";
import { Btn, Input } from "./ui";
import { ustKatmanVarMi } from "./overlay-layer";

type Kisayol = { url: string; ad: string };

function gez(v: string): string {
  const ham = v.trim();
  if (!ham) return "";
  if (/^https?:\/\//i.test(ham)) return ham;
  if (/^(localhost|127\.|192\.168\.|10\.)/i.test(ham)) return `http://${ham}`;
  return `https://${ham}`;
}

function goster(u: string): string {
  return u.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

export function BrowserView(props: {
  id: string;
  url: string;
  onUrl: (v: string, ad?: string) => void;
  t: (k: string) => string;
  aktif?: boolean;
  odak?: boolean;
  onOdak?: () => void;
  onYeniSekme?: (url: string) => void;
  gomulu?: boolean;
  ustHedefId?: string;
}) {
  const { t, id } = props;
  const w = winApi();
  const wc = w?.browser ?? null;
  const chromium = Boolean(wc);

  const [adres, setAdres] = useState(props.url);
  const [geri, setGeri] = useState(false);
  const [ileri, setIleri] = useState(false);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [anahtar, setAnahtar] = useState(0);
  const [gomuluHedef, setGomuluHedef] = useState<HTMLElement | null>(null);
  const [zoom, setZoom] = useState(() => {
    const v = Number(localStorage.getItem("sakai_tarayici_zoom") || "1");
    return Number.isFinite(v) && v >= 0.5 && v <= 2 ? v : 1;
  });
  const [favoriler, setFavoriler] = useState<Kisayol[]>(() => {
    try {
      const j = JSON.parse(localStorage.getItem("sakai_favoriler") || "[]");
      return Array.isArray(j) ? j : [];
    } catch {
      return [];
    }
  });
  const [gecmis, setGecmis] = useState<Kisayol[]>(() => {
    try {
      const j = JSON.parse(localStorage.getItem("sakai_tarayici_gecmis") || "[]");
      return Array.isArray(j) ? j : [];
    } catch {
      return [];
    }
  });
  const [eklentiAcik, setEklentiAcik] = useState(false);
  const [ustKatman, setUstKatman] = useState(() => ustKatmanVarMi());
  const [onizleme, setOnizleme] = useState<string | null>(null);
  useEffect(() => {
    const dinle = (e: Event) => setUstKatman(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener("sakai:ust-katman", dinle);
    return () => window.removeEventListener("sakai:ust-katman", dinle);
  }, []);
  const [eklentiler, setEklentiler] = useState<
    {
      id: string;
      name: string;
      version: string;
      description: string;
      path: string;
      icon?: string;
      popup?: string;
      optionsPage?: string;
    }[]
  >([]);
  const [eklentiHata, setEklentiHata] = useState("");
  const [eklentiMesgul, setEklentiMesgul] = useState(false);
  const [eklentiGirdi, setEklentiGirdi] = useState("");
  const [magazaMesgul, setMagazaMesgul] = useState(false);
  const [bulAcik, setBulAcik] = useState(false);
  const [bulMetin, setBulMetin] = useState("");
  const [bulSonuc, setBulSonuc] = useState<{ aktif: number; toplam: number } | null>(null);

  const girdiRef = useRef<HTMLInputElement | null>(null);
  const bulRef = useRef<HTMLInputElement | null>(null);
  const kapRef = useRef<HTMLDivElement | null>(null);
  const ilkIframe = useRef(props.url);
  const sonUrlRef = useRef("");
  const onUrlRef = useRef(props.onUrl);
  onUrlRef.current = props.onUrl;
  const onOdakRef = useRef(props.onOdak);
  onOdakRef.current = props.onOdak;
  const onYeniSekmeRef = useRef(props.onYeniSekme);
  onYeniSekmeRef.current = props.onYeniSekme;

  useEffect(() => {
    if (!props.gomulu) {
      setGomuluHedef(null);
      return;
    }
    setGomuluHedef(props.ustHedefId ? document.getElementById(props.ustHedefId) : null);
  }, [props.gomulu, props.ustHedefId]);

  useEffect(() => {
    if (!chromium) {
      if (!props.url) ilkIframe.current = "";
      else if (!ilkIframe.current) ilkIframe.current = props.url;
    }
  }, [props.url, chromium]);

  useEffect(() => {
    setAdres(props.url);
  }, [props.url]);

  // klavye kisayollari
  useEffect(() => {
    if (props.aktif === false) return;
    const dinle = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l") {
        e.preventDefault();
        girdiRef.current?.focus();
        girdiRef.current?.select();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setBulAcik(true);
        window.setTimeout(() => {
          bulRef.current?.focus();
          bulRef.current?.select();
        }, 40);
      }
    };
    window.addEventListener("keydown", dinle);
    return () => window.removeEventListener("keydown", dinle);
  }, [props.aktif]);

  function zoomAyarla(n: number) {
    const y = Math.max(0.5, Math.min(2, Math.round(n * 10) / 10));
    setZoom(y);
    localStorage.setItem("sakai_tarayici_zoom", String(y));
    if (wc) void wc.zoom(id, y);
  }

  function favoriDegistir() {
    if (!props.url) return;
    const varMi = favoriler.some((f) => f.url === props.url);
    const yeni = varMi
      ? favoriler.filter((f) => f.url !== props.url)
      : [{ url: props.url, ad: (props.url.replace(/^https?:\/\//, "").replace(/\/$/, "") || props.url).slice(0, 48) }, ...favoriler];
    setFavoriler(yeni);
    localStorage.setItem("sakai_favoriler", JSON.stringify(yeni));
  }

  function gecmiseEkle(u: string, ad?: string) {
    if (!/^https?:\/\//i.test(u)) return;
    let host = u;
    try {
      host = new URL(u).host.replace(/^www\./, "");
    } catch {
      /* */
    }
    const etiket = (ad ?? "").trim().slice(0, 48) || host;
    setGecmis((l) => {
      const yeni = [{ url: u, ad: etiket }, ...l.filter((x) => x.url !== u)].slice(0, 60);
      localStorage.setItem("sakai_tarayici_gecmis", JSON.stringify(yeni));
      return yeni;
    });
  }

  function bulCalistir(metin: string, ileri = true, ilk = true) {
    if (!wc) return;
    if (!metin.trim()) {
      void wc.stopFind(id, "clearSelection");
      setBulSonuc(null);
      return;
    }
    void wc.find(id, metin, { forward: ileri, findNext: !ilk });
  }

  async function eklentileriYenile() {
    const e = winApi()?.extensions;
    if (!e) return;
    try {
      setEklentiler(await e.list());
    } catch (err) {
      setEklentiHata((err as Error).message);
    }
  }

  async function eklentiEkle() {
    const e = winApi()?.extensions;
    if (!e) return;
    setEklentiMesgul(true);
    setEklentiHata("");
    try {
      const r = await e.add();
      setEklentiler(r.items ?? []);
      if (!r.ok && !r.canceled && r.error) setEklentiHata(`${t("browser.extFail")} ${r.error}`);
    } catch (err) {
      setEklentiHata(`${t("browser.extFail")} ${(err as Error).message}`);
    }
    setEklentiMesgul(false);
  }

  async function eklentiMagazadanKur() {
    const e = winApi()?.extensions;
    const girdi = eklentiGirdi.trim();
    if (!e || !girdi) return;
    setEklentiMesgul(true);
    setEklentiHata("");
    try {
      const r = await e.installStore(girdi);
      setEklentiler(r.items ?? []);
      if (!r.ok) setEklentiHata(`${t("browser.extFail")} ${r.error ?? ""}`.trim());
      else setEklentiGirdi("");
    } catch (err) {
      setEklentiHata(`${t("browser.extFail")} ${(err as Error).message}`);
    }
    setEklentiMesgul(false);
  }

  async function eklentiMagazaSayfasindanKur() {
    const e = winApi()?.extensions;
    if (!e || !props.url) return;
    setMagazaMesgul(true);
    setEklentiHata("");
    try {
      const r = await e.installStore(props.url);
      setEklentiler(r.items ?? []);
      setEklentiAcik(true);
      if (!r.ok) setEklentiHata(`${t("browser.extFail")} ${r.error ?? ""}`.trim());
    } catch (err) {
      setEklentiHata(`${t("browser.extFail")} ${(err as Error).message}`);
      setEklentiAcik(true);
    }
    setMagazaMesgul(false);
  }

  async function eklentiKaldir(id: string) {
    const e = winApi()?.extensions;
    if (!e) return;
    setEklentiMesgul(true);
    try {
      setEklentiler(await e.remove(id));
    } catch (err) {
      setEklentiHata((err as Error).message);
    }
    setEklentiMesgul(false);
  }

  useEffect(() => {
    void eklentileriYenile();
    const off = winApi()?.extensions?.onChanged?.((items) => setEklentiler(items ?? []));
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function eklentiAc(id: string, x: number, y: number) {
    const r = await winApi()?.extensions?.openPopup(id, x, y, props.id);
    if (r && !r.ok) {
      setEklentiHata(`${t("browser.extFail")} ${r.error ?? ""}`.trim());
      setEklentiAcik(true);
    }
  }

  // WebContentsView olaylari
  useEffect(() => {
    if (!wc) return;
    const off = wc.onEvent((ev) => {
      if (ev.id !== id) return;
      if (ev.tip === "yukleniyor") {
        setYukleniyor(Boolean(ev.yukleniyor));
        if (ev.canGoBack !== undefined) setGeri(ev.canGoBack);
        if (ev.canGoForward !== undefined) setIleri(ev.canGoForward);
      } else if (ev.tip === "gitti") {
        if (ev.url) {
          setAdres(ev.url);
          sonUrlRef.current = ev.url;
          gecmiseEkle(ev.url, ev.ad);
          onUrlRef.current(ev.url, ev.ad ?? "");
        }
        if (ev.canGoBack !== undefined) setGeri(ev.canGoBack);
        if (ev.canGoForward !== undefined) setIleri(ev.canGoForward);
      } else if (ev.tip === "baslik") {
        if (ev.url) onUrlRef.current(ev.url, ev.ad ?? "");
      } else if (ev.tip === "bulundu") {
        setBulSonuc({ aktif: ev.aktif ?? 0, toplam: ev.toplam ?? 0 });
      } else if (ev.tip === "odak") {
        onOdakRef.current?.();
      } else if (ev.tip === "yeni-sekme") {
        if (ev.url) onYeniSekmeRef.current?.(ev.url);
      }
    });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wc, id]);

  // URL degisince native view'i hazirla/navigasyonu uygula
  useEffect(() => {
    if (!wc) return;
    if (!props.url) {
      wc.visible(id, false);
      sonUrlRef.current = "";
      return;
    }
    let iptal = false;
    void (async () => {
      const bilinen = sonUrlRef.current;
      await wc.ensure(id, props.url);
      if (iptal) return;
      void wc.zoom(id, Number(localStorage.getItem("sakai_tarayici_zoom") || "1"));
      if (bilinen && bilinen !== props.url) {
        sonUrlRef.current = props.url;
        await wc.navigate(id, props.url);
      } else if (!bilinen) {
        sonUrlRef.current = props.url;
        const st = await wc.state(id).catch(() => null);
        if (!iptal && st?.url && st.url !== props.url) await wc.navigate(id, props.url);
      }
    })();
    return () => {
      iptal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wc, id, props.url]);

  // Ust katman (menu/modal) acilinca native view'i gizlemeden once sayfanin anlik goruntusunu al;
  // boylece menu arkasinda sayfa gorunur kalir, beyaz bosluk olusmaz.
  useEffect(() => {
    if (!wc) return;
    if (!ustKatman) {
      setOnizleme(null);
      return;
    }
    if (props.aktif === false || !props.url || eklentiAcik) return;
    let iptal = false;
    void wc.snapshot(id).then((veri) => {
      if (iptal) return;
      if (veri) {
        flushSync(() => setOnizleme(veri));
        wc.visible(id, false);
      } else {
        wc.visible(id, false);
      }
    });
    return () => {
      iptal = true;
    };
  }, [wc, id, ustKatman, props.aktif, props.url, eklentiAcik]);

  // native view konumu + gorunurluk (ResizeObserver ile pencere/duzen degisimlerini izler)
  useLayoutEffect(() => {
    if (!wc) return;
    const gizli = props.aktif === false || !props.url || eklentiAcik;
    if (gizli) wc.visible(id, false);
    const gonder = () => {
      if (gizli) {
        wc.visible(id, false);
        return;
      }
      // Ust katman acikken native view'i snapshot efekti snapshot sonrasi gizler.
      if (ustKatman) return;
      const el = kapRef.current;
      if (!el) {
        wc.visible(id, false);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) {
        wc.visible(id, false);
        return;
      }
      wc.bounds(id, {
        x: Math.round(r.left),
        y: Math.round(r.top),
        width: Math.round(r.width),
        height: Math.round(r.height),
      });
    };
    let raf1 = requestAnimationFrame(() => {
      gonder();
      raf1 = requestAnimationFrame(gonder);
    });
    const z = window.setTimeout(gonder, 90);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => gonder()) : null;
    if (kapRef.current && ro) ro.observe(kapRef.current);
    window.addEventListener("resize", gonder);
    window.addEventListener("sakai:layout-degisti", gonder);
    return () => {
      cancelAnimationFrame(raf1);
      window.clearTimeout(z);
      ro?.disconnect();
      window.removeEventListener("resize", gonder);
      window.removeEventListener("sakai:layout-degisti", gonder);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wc, id, props.aktif, props.url, bulAcik, eklentiAcik, ustKatman]);

  // sayfada bulma
  useEffect(() => {
    if (!bulAcik || !wc) return;
    if (!bulMetin.trim()) {
      void wc.stopFind(id, "clearSelection");
      setBulSonuc(null);
      return;
    }
    void wc.find(id, bulMetin, { forward: true, findNext: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bulAcik, bulMetin, wc, id]);

  // sekme kapaninca native view'i yok et
  useEffect(
    () => () => {
      if (wc) void wc.destroy(id);
    },
    [wc, id],
  );

  function git(ham: string) {
    const u = gez(ham);
    if (!u) return;
    setEklentiAcik(false);
    setAdres(u);
    setYukleniyor(true);
    props.onUrl(u);
    if (wc) {
      sonUrlRef.current = u;
      void wc.navigate(id, u);
    } else {
      setAnahtar((k) => k + 1);
    }
  }

  function geriGit() {
    if (wc) void wc.back(id);
  }

  function ileriGit() {
    if (wc) void wc.forward(id);
  }

  function yenile() {
    if (!props.url) return;
    setYukleniyor(true);
    if (wc) void wc.reload(id);
    else setAnahtar((k) => k + 1);
  }

  function durdur() {
    if (wc) void wc.stop(id);
    setYukleniyor(false);
  }

  function anaGit() {
    props.onUrl("", "");
    setAdres("");
    setYukleniyor(false);
    sonUrlRef.current = "";
    if (wc) wc.visible(id, false);
  }

  const guvenli = props.url.startsWith("https://");
  const favoriMi = Boolean(props.url) && favoriler.some((f) => f.url === props.url);

  const magazaSayfasi = /^https:\/\/(?:chromewebstore\.google\.com\/detail|chrome\.google\.com\/webstore\/detail)\//i.test(
    props.url,
  );

  const ustBar = (
    <form
      className="flex w-full min-w-0 items-center gap-0.5"
      onSubmit={(e) => {
        e.preventDefault();
        git(adres);
      }}
    >
      <IconButton label={t("browser.home")} size="sm" variant="ghost" className="size-6 shrink-0" onClick={anaGit}>
        <HomeIcon size="xs" />
      </IconButton>
      <IconButton
        label={t("browser.back")}
        size="sm"
        variant="ghost"
        className="size-6 shrink-0"
        disabled={!wc || !geri}
        onClick={geriGit}
      >
        <ArrowLeftIcon size="xs" />
      </IconButton>
      <IconButton
        label={t("browser.forward")}
        size="sm"
        variant="ghost"
        className="size-6 shrink-0"
        disabled={!wc || !ileri}
        onClick={ileriGit}
      >
        <ArrowRightIcon size="xs" />
      </IconButton>
      {yukleniyor ? (
        <IconButton label={t("browser.stop")} size="sm" variant="ghost" className="size-6 shrink-0" onClick={durdur}>
          <XIcon size="xs" />
        </IconButton>
      ) : (
        <IconButton
          label={t("browser.reload")}
          size="sm"
          variant="ghost"
          className="size-6 shrink-0"
          disabled={!props.url}
          onClick={yenile}
        >
          <RotateCwIcon size="xs" />
        </IconButton>
      )}

      <div className="mx-0.5 flex h-6 min-w-0 flex-1 items-center gap-1.5 rounded-md border border-transparent px-1.5 text-faint transition-colors hover:bg-surface-2 focus-within:border-border focus-within:bg-bg-2">
        {props.url && guvenli ? <LockIcon size="xs" /> : <GlobeIcon size="xs" />}
        <input
          ref={girdiRef}
          value={adres}
          spellCheck={false}
          placeholder={t("browser.address")}
          aria-label={t("browser.address")}
          className="min-w-0 flex-1 border-0 bg-transparent font-mono text-[11px] text-text outline-none placeholder:text-faint"
          onChange={(e) => setAdres(e.target.value)}
          onBlur={() => setAdres(props.url || adres)}
        />
      </div>

      <IconButton label={t("browser.zoomOut")} size="sm" variant="ghost" className="size-6 shrink-0" onClick={() => zoomAyarla(zoom - 0.1)}>
        <ZoomOutIcon size="xs" />
      </IconButton>
      <button
        type="button"
        title={t("browser.resetZoom")}
        onClick={() => zoomAyarla(1)}
        className="h-6 min-w-9 shrink-0 rounded-md px-1 font-mono text-[10px] tabular-nums text-faint transition-colors hover:bg-surface-2 hover:text-text"
      >
        {Math.round(zoom * 100)}%
      </button>
      <IconButton label={t("browser.zoomIn")} size="sm" variant="ghost" className="size-6 shrink-0" onClick={() => zoomAyarla(zoom + 0.1)}>
        <ZoomInIcon size="xs" />
      </IconButton>
      <IconButton
        label={t("browser.find")}
        size="sm"
        variant="ghost"
        className="size-6 shrink-0"
        disabled={!props.url}
        onClick={() => {
          setBulAcik(true);
          window.setTimeout(() => {
            bulRef.current?.focus();
            bulRef.current?.select();
          }, 40);
        }}
      >
        <SearchIcon size="xs" />
      </IconButton>
      <IconButton
        label={favoriMi ? t("browser.unfavorite") : t("browser.favorite")}
        size="sm"
        variant="ghost"
        className={`size-6 shrink-0 ${favoriMi ? "text-accent" : ""}`}
        disabled={!props.url}
        onClick={favoriDegistir}
      >
        <StarIcon size="xs" />
      </IconButton>
      {eklentiler.filter((e) => e.popup || e.optionsPage).map((e) => (
        <button
          key={e.id}
          type="button"
          title={e.name}
          aria-label={e.name}
          onClick={(ev) => {
            const r = ev.currentTarget.getBoundingClientRect();
            void eklentiAc(e.id, r.left, r.bottom);
          }}
          className="grid size-6 shrink-0 place-items-center overflow-hidden rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text"
        >
          {e.icon ? (
            <img src={e.icon} alt="" draggable={false} className="size-4 object-contain" />
          ) : (
            <PuzzleIcon size="xs" />
          )}
        </button>
      ))}
      {magazaSayfasi && (
        <button
          type="button"
          title={t("browser.extInstall")}
          disabled={magazaMesgul}
          onClick={() => void eklentiMagazaSayfasindanKur()}
          className="h-6 shrink-0 rounded-md border border-accent/40 bg-accent-soft px-2 text-[10.5px] font-medium text-accent transition-colors hover:border-accent disabled:pointer-events-none disabled:opacity-50"
        >
          {magazaMesgul ? t("browser.extInstalling") : t("browser.extInstall")}
        </button>
      )}
      <IconButton
        label={t("browser.extensions")}
        size="sm"
        variant="ghost"
        className={`size-6 shrink-0 ${eklentiAcik ? "text-accent" : ""}`}
        onClick={() => setEklentiAcik((v) => !v)}
      >
        <PuzzleIcon size="xs" />
      </IconButton>
      <a
        className="grid size-6 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        href={props.url || undefined}
        target="_blank"
        rel="noreferrer"
        title={t("browser.external")}
        aria-label={t("browser.external")}
        onClick={(e) => {
          if (!props.url) e.preventDefault();
        }}
      >
        <ExternalLinkIcon size="xs" />
      </a>
    </form>
  );

  const ustBarSatiri = (
    <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border bg-surface px-2">{ustBar}</div>
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-bg">
      {!props.gomulu && ustBarSatiri}
      {props.gomulu && gomuluHedef && createPortal(ustBar, gomuluHedef)}
      {props.gomulu && !gomuluHedef && ustBarSatiri}

      {yukleniyor && props.url && (
        <div className="h-0.5 shrink-0 overflow-hidden bg-surface">
          <div className="h-full w-1/3 animate-pulse rounded-full bg-accent" />
        </div>
      )}

      {bulAcik && (
        <div className="flex h-9 shrink-0 items-center justify-end gap-1 border-b border-border bg-surface px-2">
          <input
            ref={bulRef}
            value={bulMetin}
            spellCheck={false}
            placeholder={t("browser.findPlaceholder")}
            onChange={(e) => setBulMetin(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setBulAcik(false);
                bulCalistir("", true, true);
              } else if (e.key === "Enter") {
                e.preventDefault();
                bulCalistir(bulMetin, !e.shiftKey, false);
              }
            }}
            className="h-6 w-48 rounded-md border border-border bg-bg-2 px-2 text-[11.5px] text-text outline-none placeholder:text-faint focus:border-border-strong"
          />
          <span className="min-w-8 text-center font-mono text-[10px] text-faint tabular-nums">
            {bulSonuc ? `${bulSonuc.aktif}/${bulSonuc.toplam}` : "0/0"}
          </span>
          <button
            type="button"
            title={t("browser.findPrev")}
            onClick={() => bulCalistir(bulMetin, false, false)}
            className="grid size-6 place-items-center rounded text-faint hover:bg-surface-2 hover:text-text"
          >
            <ArrowLeftIcon size="xs" />
          </button>
          <button
            type="button"
            title={t("browser.findNext")}
            onClick={() => bulCalistir(bulMetin, true, false)}
            className="grid size-6 place-items-center rounded text-faint hover:bg-surface-2 hover:text-text"
          >
            <ArrowRightIcon size="xs" />
          </button>
          <button
            type="button"
            title={t("action.close")}
            onClick={() => {
              setBulAcik(false);
              bulCalistir("", true, true);
            }}
            className="grid size-6 place-items-center rounded text-faint hover:bg-surface-2 hover:text-text"
          >
            <XIcon size="xs" />
          </button>
        </div>
      )}

      {eklentiAcik ? (
        <div className="min-h-0 flex-1 overflow-y-auto bg-bg p-6">
          <div className="mx-auto flex w-full max-w-[720px] flex-col gap-4 py-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-[15px] font-semibold tracking-tight text-text">{t("browser.extensions")}</h3>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{t("browser.extensionsHint")}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Btn variant="ghost" size="sm" disabled={eklentiMesgul} onClick={() => void eklentileriYenile()}>
                  <RotateCwIcon size="xs" />
                  <span>{t("browser.extReload")}</span>
                </Btn>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3">
              <Input
                value={eklentiGirdi}
                disabled={eklentiMesgul}
                spellCheck={false}
                placeholder={t("browser.extStorePlaceholder")}
                className="min-w-[220px] flex-1"
                onChange={(e) => setEklentiGirdi(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void eklentiMagazadanKur();
                  }
                }}
              />
              <Btn
                variant="primary"
                size="sm"
                disabled={eklentiMesgul || !eklentiGirdi.trim()}
                onClick={() => void eklentiMagazadanKur()}
              >
                <PlusIcon size="xs" />
                <span>{eklentiMesgul ? t("browser.extInstalling") : t("browser.extInstall")}</span>
              </Btn>
              <Btn variant="ghost" size="sm" disabled={eklentiMesgul} onClick={() => void eklentiEkle()}>
                <FolderOpenIcon size="xs" />
                <span>{t("browser.extAdd")}</span>
              </Btn>
            </div>
            {eklentiHata && (
              <p className="rounded-lg border border-bad/30 bg-bad/10 px-3 py-2 text-[11px] leading-relaxed text-bad">
                {eklentiHata}
              </p>
            )}
            {eklentiler.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-12 text-center">
                <PuzzleIcon size="lg" className="text-faint" />
                <p className="text-[12px] text-faint">{t("browser.extEmpty")}</p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {eklentiler.map((e) => (
                  <div key={e.id} className="flex items-start gap-3 rounded-xl border border-border bg-surface p-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-bg-2 text-faint">
                      <PuzzleIcon size="sm" />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-[12px] font-medium text-text">{e.name}</span>
                        {e.version && <span className="font-mono text-[10px] text-faint">v{e.version}</span>}
                      </div>
                      {e.description && (
                        <p className="text-[11px] leading-relaxed text-muted">{e.description}</p>
                      )}
                      <p className="truncate font-mono text-[10px] text-faint" title={e.path}>
                        {e.path}
                      </p>
                    </div>
                    {(e.popup || e.optionsPage) && (
                      <button
                        type="button"
                        disabled={eklentiMesgul}
                        onClick={(ev) => {
                          const r = ev.currentTarget.getBoundingClientRect();
                          void eklentiAc(e.id, r.left, r.top);
                        }}
                        className="h-7 shrink-0 rounded-md border border-border bg-surface-2 px-2.5 text-[11px] text-text transition-colors hover:bg-surface disabled:pointer-events-none disabled:opacity-40"
                      >
                        {t("browser.extOpen")}
                      </button>
                    )}
                    <button
                      type="button"
                      title={t("browser.extRemove")}
                      aria-label={t("browser.extRemove")}
                      disabled={eklentiMesgul}
                      onClick={() => void eklentiKaldir(e.id)}
                      className="grid size-7 shrink-0 place-items-center rounded-md border border-border bg-bg-2 text-faint transition-colors hover:bg-bad/10 hover:text-bad disabled:pointer-events-none disabled:opacity-40"
                    >
                      <TrashIcon size="xs" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <p className="text-[10.5px] leading-relaxed text-faint">{t("browser.extNote")}</p>
          </div>
        </div>
      ) : props.url ? (
        chromium ? (
          <div
            ref={kapRef}
            className="min-h-0 min-w-0 flex-1 bg-bg"
            style={
              onizleme
                ? {
                    backgroundImage: `url(${onizleme})`,
                    backgroundSize: "100% 100%",
                    backgroundPosition: "center",
                    backgroundRepeat: "no-repeat",
                  }
                : undefined
            }
          />
        ) : (
          <iframe
            key={anahtar}
            className="min-h-0 w-full flex-1 border-0 bg-white-6"
            src={ilkIframe.current || props.url}
            title={goster(props.url)}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            referrerPolicy="no-referrer"
            onLoad={() => setYukleniyor(false)}
          />
        )
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          <div className="mx-auto flex w-full max-w-[680px] flex-col gap-7 py-6">
            <div className="flex flex-col items-center gap-2 text-center">
              <span className="mb-2 grid size-10 place-items-center rounded-xl border border-border bg-surface text-muted">
                <GlobeIcon size="lg" />
              </span>
              <Text as="h3" size="sm" weight="semibold">
                {t("browser.emptyTitle")}
              </Text>
              <Text as="p" size="xs" tone="faint" className="leading-relaxed">
                {t("browser.hint")}
              </Text>
            </div>

            <section className="flex flex-col gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                {t("browser.favorites")}
              </span>
              {favoriler.length === 0 ? (
                <p className="text-[11.5px] text-faint">{t("browser.noFavorites")}</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {favoriler.map((f) => (
                    <button
                      key={f.url}
                      type="button"
                      onClick={() => git(f.url)}
                      className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-left transition-colors hover:border-border-strong"
                    >
                      <StarIcon size="xs" className="shrink-0 text-accent" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12px] text-text">{f.ad}</span>
                        <span className="block truncate font-mono text-[10px] text-faint">{goster(f.url)}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                  {t("browser.history")}
                </span>
                {gecmis.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setGecmis([]);
                      localStorage.removeItem("sakai_tarayici_gecmis");
                    }}
                    className="text-[10.5px] text-faint hover:text-text"
                  >
                    {t("browser.clearHistory")}
                  </button>
                )}
              </div>
              {gecmis.length === 0 ? (
                <p className="text-[11.5px] text-faint">{t("browser.noHistory")}</p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-border bg-surface">
                  {gecmis.slice(0, 8).map((h) => (
                    <button
                      key={h.url}
                      type="button"
                      onClick={() => git(h.url)}
                      className="flex w-full items-center gap-2 border-b border-border px-3 py-2 text-left transition-colors last:border-b-0 hover:bg-surface-2"
                    >
                      <GlobeIcon size="xs" className="shrink-0 text-faint" />
                      <span className="min-w-0 flex-1 truncate text-[11.5px] text-muted">{h.ad}</span>
                      <span className="shrink-0 truncate font-mono text-[9.5px] text-faint">{goster(h.url)}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
