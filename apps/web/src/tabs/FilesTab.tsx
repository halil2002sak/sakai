// tabs/FilesTab.tsx - bagimsiz Dosyalar sekmesi: klasor sec, agac, yeni dosya.
import { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  ChevronDownIcon,
  ChevronRightIcon,
  FileIcon,
  FolderIcon,
  FolderOpenIcon,
  Input,
  Text,
} from "monocolor/react";
import { appsApi } from "../api";
import { winApi } from "../win";

type Oge = { ad: string; yol: string; klasor: boolean };

export function FilesTab(props: {
  gateway: string;
  t: (k: string) => string;
  onOpenFile: (path: string) => void;
  onKok: (kok: string) => void;
}) {
  const { t } = props;
  const [kok, setKok] = useState(() => localStorage.getItem("sakai_klasor") ?? "");
  const [liste, setListe] = useState<Record<string, Oge[]>>({});
  const [acikKlasor, setAcikKlasor] = useState<Record<string, boolean>>({});
  const [yeniAd, setYeniAd] = useState<string | null>(null);
  const [hata, setHata] = useState("");

  const yukle = useCallback(async (rel: string) => {
    const a = winApi();
    if (!a) return;
    try {
      const l = await a.files.list(rel);
      setListe((m) => ({ ...m, [rel]: l }));
      setHata("");
    } catch (e) {
      setHata((e as Error).message);
    }
  }, []);

  const yenile = useCallback(async () => {
    const a = winApi();
    if (!a || !kok) return;
    try {
      const anahtarlar = Object.keys(liste);
      const isler = (anahtarlar.length ? anahtarlar : [""]).map(async (k) => [k, await a.files.list(k)] as const);
      const sonuc = await Promise.all(isler);
      setListe((m) => ({ ...m, ...Object.fromEntries(sonuc) }));
      setHata("");
    } catch (e) {
      setHata((e as Error).message);
    }
  }, [kok, liste]);

  async function klasorSec() {
    const a = winApi();
    if (!a) return;
    try {
      const p = await a.files.choose();
      if (!p) return;
      const tam = await a.files.setRoot(p);
      localStorage.setItem("sakai_klasor", tam);
      setKok(tam);
      setListe({});
      setAcikKlasor({});
      props.onKok(tam);
      void appsApi.workspace(props.gateway, tam).catch(() => {});
      await yukle("");
    } catch (e) {
      setHata((e as Error).message);
    }
  }

  async function yeniOlustur(ad: string) {
    const a = winApi();
    const yol = ad.trim().replace(/\\/g, "/");
    if (!a || !yol) return;
    setYeniAd(null);
    try {
      await a.files.yeni(yol);
      await yenile();
      setHata("");
      props.onOpenFile(yol);
    } catch (e) {
      setHata((e as Error).message);
    }
  }

  useEffect(() => {
    const a = winApi();
    if (!a || !kok) return;
    void (async () => {
      try {
        await a.files.setRoot(kok);
        await yukle("");
      } catch (e) {
        setHata((e as Error).message);
      }
    })();
  }, [kok, yukle]);

  useEffect(() => {
    const sec = () => void klasorSec();
    const ref = () => void yenile();
    const yeni = () => setYeniAd("");
    window.addEventListener("sakai:files-choose", sec);
    window.addEventListener("sakai:files-refresh", ref);
    window.addEventListener("sakai:files-new", yeni);
    return () => {
      window.removeEventListener("sakai:files-choose", sec);
      window.removeEventListener("sakai:files-refresh", ref);
      window.removeEventListener("sakai:files-new", yeni);
    };
  });

  function Dal({ rel, derinlik }: { rel: string; derinlik: number }) {
    const ogeler = liste[rel] ?? [];
    return (
      <>
        {ogeler.map((o) => {
          const acikMi = Boolean(acikKlasor[o.yol]);
          return (
            <div key={o.yol}>
              <button
                type="button"
                title={o.yol}
                onClick={() => {
                  if (o.klasor) {
                    const yeni = !acikMi;
                    setAcikKlasor((a) => ({ ...a, [o.yol]: yeni }));
                    if (yeni && !liste[o.yol]) void yukle(o.yol);
                  } else {
                    props.onOpenFile(o.yol);
                  }
                }}
                className="flex h-7 w-full items-center gap-1.5 rounded-md pr-2 text-left text-[12px] text-muted transition-colors hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
                style={{ paddingLeft: 8 + derinlik * 14 }}
              >
                {o.klasor ? (
                  acikMi ? (
                    <>
                      <ChevronDownIcon size="xs" className="shrink-0 text-faint" />
                      <FolderOpenIcon size="sm" className="shrink-0 text-faint" />
                    </>
                  ) : (
                    <>
                      <ChevronRightIcon size="xs" className="shrink-0 text-faint" />
                      <FolderIcon size="sm" className="shrink-0 text-faint" />
                    </>
                  )
                ) : (
                  <>
                    <span className="w-3 shrink-0" />
                    <FileIcon size="sm" className="shrink-0 text-faint" />
                  </>
                )}
                <span className="min-w-0 truncate">{o.ad}</span>
              </button>
              {o.klasor && acikMi && <Dal rel={o.yol} derinlik={derinlik + 1} />}
            </div>
          );
        })}
      </>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg">
      {hata && (
        <div className="border-b border-red-2 bg-red-1/20 px-3 py-1.5 text-[11px] text-red-3">{hata}</div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {kok ? (
          <Dal rel="" derinlik={0} />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <FolderOpenIcon size="lg" className="text-faint" />
            <Text as="p" size="xs" tone="muted" className="leading-relaxed">
              {t("files.chooseHint")}
            </Text>
            <Button variant="primary" size="sm" className="gap-1.5" onClick={() => void klasorSec()}>
              <FolderOpenIcon size="sm" />
              <span>{t("files.choose")}</span>
            </Button>
          </div>
        )}
      </div>

      {yeniAd !== null && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black-1/60 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setYeniAd(null);
          }}
        >
          <Card className="w-full max-w-sm p-4">
            <Text as="h3" size="sm" weight="semibold">
              {t("files.new")}
            </Text>
            <Text as="p" size="xs" tone="muted" className="mt-1">
              {t("files.newAsk")}
            </Text>
            <form
              className="mt-3 flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (yeniAd) void yeniOlustur(yeniAd);
              }}
            >
              <Input
                autoFocus
                value={yeniAd}
                spellCheck={false}
                className="h-8 text-xs"
                onChange={(e) => setYeniAd(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setYeniAd(null);
                  }
                }}
              />
              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" type="button" onClick={() => setYeniAd(null)}>
                  {t("action.cancel")}
                </Button>
                <Button variant="primary" size="sm" type="submit">
                  {t("action.save")}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
