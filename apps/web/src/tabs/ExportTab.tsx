// tabs/ExportTab.tsx - mini uygulama: Studio belgesi dosya islemleri ve disa aktarma.
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  studioAl,
  studioDinle,
  studioDosyaAl,
  studioDosyaYaz,
  studioNormalize,
  studioYaz,
  type StudioDoc,
  type StudioDosya,
} from "../studio-state";
import { svgDenDoc } from "../studio-svg";
import { studioDosyaAdi, studioIndir, studioPngBlob, studioSvgMetni } from "../studio-export";
import { Bolum, Kart, Not, Sayfa } from "../layout";
import { Btn } from "../ui";
import { winApi } from "../win";

export function ExportTab(props: { t: (k: string) => string }) {
  const { t } = props;
  const doc = useSyncExternalStore(studioDinle, studioAl, studioAl);
  const [dosya, setDosya] = useState<StudioDosya | null>(() => studioDosyaAl());
  const [bilgi, setBilgi] = useState("");
  const [hata, setHata] = useState("");
  const [mesgul, setMesgul] = useState("");

  useEffect(() => {
    const yenile = () => setDosya(studioDosyaAl());
    window.addEventListener("sakai:studio-dosya", yenile);
    return () => window.removeEventListener("sakai:studio-dosya", yenile);
  }, []);

  async function dosyaAc() {
    const a = winApi();
    if (!a?.graphic) return;
    setMesgul("open");
    setHata("");
    setBilgi("");
    const r = await a.graphic.open().catch(() => null);
    if (!r) {
      setMesgul("");
      return;
    }
    if ("hata" in r) {
      setHata(r.hata);
      setMesgul("");
      return;
    }
    const kucuk = r.ad.toLowerCase();
    try {
      let d: StudioDoc | null = null;
      if (kucuk.endsWith(".svg")) d = await svgDenDoc(r.icerik, r.ad.replace(/\.svg$/i, ""));
      else if (kucuk.endsWith(".json")) d = studioNormalize(JSON.parse(r.icerik) as unknown);
      if (!d) {
        setHata(t("studio.unsupportedFile"));
        setMesgul("");
        return;
      }
      studioYaz({ ...d, name: r.ad.replace(/\.(svg|json)$/i, "") });
      studioDosyaYaz({ path: r.path, ad: r.ad });
      setDosya({ path: r.path, ad: r.ad });
      setBilgi(`${t("export.opened")}: ${r.ad}`);
    } catch (e) {
      setHata((e as Error).message);
    }
    setMesgul("");
  }

  async function dosyaKaydet() {
    const a = winApi();
    if (!a?.graphic) return;
    setMesgul("save");
    setHata("");
    setBilgi("");
    const su = studioAl();
    const jsonMu = Boolean(dosya?.path.toLowerCase().endsWith(".json"));
    const icerik = jsonMu ? JSON.stringify(su, null, 2) : studioSvgMetni(su);
    const onAd = studioDosyaAdi(su, jsonMu ? "json" : "svg");
    const r = await a.graphic.save(dosya?.path, icerik, onAd).catch(() => null);
    if (!r) {
      setMesgul("");
      return;
    }
    if ("hata" in r) {
      setHata(r.hata);
    } else {
      studioDosyaYaz({ path: r.path, ad: r.ad });
      setDosya({ path: r.path, ad: r.ad });
      setBilgi(`${t("export.saved")}: ${r.ad}`);
    }
    setMesgul("");
  }

  function svgIndir() {
    const su = studioAl();
    studioIndir(new Blob([studioSvgMetni(su)], { type: "image/svg+xml" }), studioDosyaAdi(su, "svg"));
    setBilgi(t("export.downloadedSvg"));
    setHata("");
  }

  async function pngIndir() {
    setMesgul("png");
    setHata("");
    setBilgi("");
    const su = studioAl();
    const blob = await studioPngBlob(su);
    if (blob) {
      studioIndir(blob, studioDosyaAdi(su, "png"));
      setBilgi(t("export.downloadedPng"));
    } else {
      setHata(t("export.pngFailed"));
    }
    setMesgul("");
  }

  return (
    <Sayfa>
      <Bolum baslik={t("export.title")} aciklama={t("export.hint")}>
        <Kart baslik={t("export.summary")}>
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-[10px] uppercase tracking-[0.09em] text-faint">{t("studio.canvas")}</span>
              <span className="font-mono text-[12px] text-text">
                {doc.width} × {doc.height}
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-[10px] uppercase tracking-[0.09em] text-faint">{t("studio.layers")}</span>
              <span className="font-mono text-[12px] text-text">{doc.elements.length}</span>
            </div>
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-[10px] uppercase tracking-[0.09em] text-faint">{t("export.file")}</span>
              <span className="truncate font-mono text-[11px] text-muted" title={dosya?.path}>
                {dosya?.path || t("export.noFile")}
              </span>
            </div>
          </div>
        </Kart>

        <div className="grid gap-4 sm:grid-cols-2">
          <Kart baslik={t("export.file")}>
            <div className="flex flex-col gap-3">
              <p className="text-[11.5px] leading-relaxed text-muted">{t("export.fileHint")}</p>
              <div className="flex flex-wrap gap-2">
                <Btn variant="default" size="sm" disabled={Boolean(mesgul)} onClick={() => void dosyaAc()}>
                  {mesgul === "open" ? t("export.working") : t("studio.openFile")}
                </Btn>
                <Btn variant="primary" size="sm" disabled={Boolean(mesgul)} onClick={() => void dosyaKaydet()}>
                  {mesgul === "save" ? t("export.working") : t("studio.saveFile")}
                </Btn>
              </div>
              <Not>{t("export.fileNote")}</Not>
            </div>
          </Kart>

          <Kart baslik={t("export.download")}>
            <div className="flex flex-col gap-3">
              <p className="text-[11.5px] leading-relaxed text-muted">{t("export.downloadHint")}</p>
              <div className="flex flex-wrap gap-2">
                <Btn variant="default" size="sm" onClick={svgIndir}>
                  {t("export.downloadSvg")}
                </Btn>
                <Btn variant="default" size="sm" disabled={Boolean(mesgul)} onClick={() => void pngIndir()}>
                  {mesgul === "png" ? t("export.working") : t("export.downloadPng")}
                </Btn>
              </div>
              <Not>{t("export.transparent")}</Not>
            </div>
          </Kart>
        </div>

        {bilgi && <p className="text-[11.5px] text-muted">{bilgi}</p>}
        {hata && <p className="text-[11.5px] text-red-3">{hata}</p>}
      </Bolum>
    </Sayfa>
  );
}
