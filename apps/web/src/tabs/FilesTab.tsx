// tabs/FilesTab.tsx - Dosyalar sekmesi: klasor sec, agac, dosya/klasor olustur, yeniden adlandir, sil.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  Button,
  ChevronDownIcon,
  ChevronRightIcon,
  FileIcon,
  FolderIcon,
  FolderOpenIcon,
  FolderPlusIcon,
  PencilIcon,
  RotateCwIcon,
  PlusIcon,
  Text,
  TrashIcon,
} from "monocolor/react";
import { appsApi } from "../api";
import { Btn, Input } from "../ui";
import { winApi } from "../win";

type Oge = { ad: string; yol: string; klasor: boolean };
type Modal = { tip: "file" | "folder" | "rename"; hedef?: string; deger: string };

export function FilesTab(props: {
  gateway: string;
  t: (k: string) => string;
  onOpenFile: (path: string) => void;
  onKok: (kok: string) => void;
  yerelArac?: boolean;
  baslik?: ReactNode;
}) {
  const { t } = props;
  const [kok, setKok] = useState(() => localStorage.getItem("sakai_klasor") ?? "");
  const [liste, setListe] = useState<Record<string, Oge[]>>({});
  const [acikKlasor, setAcikKlasor] = useState<Record<string, boolean>>({});
  const [modal, setModal] = useState<Modal | null>(null);
  const [silOnay, setSilOnay] = useState<{ yol: string; klasor: boolean } | null>(null);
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

  const kokYenile = useCallback(async () => {
    const a = winApi();
    if (!a || !kok) return;
    try {
      await a.files.setRoot(kok);
      const acik = Object.keys(acikKlasor).filter((k) => acikKlasor[k]);
      const [kokListe, ...digerleri] = await Promise.all([
        a.files.list(""),
        ...acik.map(async (k) => [k, await a.files.list(k)] as const),
      ]);
      setListe({ "": kokListe, ...Object.fromEntries(digerleri) });
      setHata("");
    } catch (e) {
      setHata((e as Error).message);
    }
  }, [kok, acikKlasor]);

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

  async function modalGonder() {
    const a = winApi();
    if (!a || !modal) return;
    const deger = modal.deger.trim().replace(/\\/g, "/");
    if (!deger) return;
    try {
      if (modal.tip === "file") {
        await a.files.yeni(deger);
        setModal(null);
        await kokYenile();
        setHata("");
        props.onOpenFile(deger);
      } else if (modal.tip === "folder") {
        await a.files.mkdir(deger);
        setModal(null);
        await kokYenile();
        setHata("");
      } else if (modal.tip === "rename" && modal.hedef) {
        const yeni = await a.files.rename(modal.hedef, deger);
        window.dispatchEvent(new CustomEvent("sakai:file-renamed", { detail: { from: modal.hedef, to: yeni } }));
        setModal(null);
        setListe({});
        await kokYenile();
        setHata("");
      }
    } catch (e) {
      setHata((e as Error).message);
    }
  }

  async function sil(yol: string) {
    const a = winApi();
    if (!a) return;
    try {
      await a.files.delete(yol);
      window.dispatchEvent(new CustomEvent("sakai:file-deleted", { detail: { path: yol } }));
      setSilOnay(null);
      setListe({});
      await kokYenile();
      setHata("");
    } catch (e) {
      setHata((e as Error).message);
      setSilOnay(null);
    }
  }

  useEffect(() => {
    const a = winApi();
    if (!a || !kok) return;
    void (async () => {
      try {
        await a.files.setRoot(kok);
        if (kok) void appsApi.workspace(props.gateway, kok).catch(() => {});
        await yukle("");
      } catch (e) {
        const msg = (e as Error).message;
        if (msg.includes("klasor yok")) {
          localStorage.removeItem("sakai_klasor");
          setKok("");
          props.onKok("");
        } else {
          setHata(msg);
        }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kok, yukle]);

  useEffect(() => {
    const sec = () => void klasorSec();
    const ref = () => void kokYenile();
    const yeni = () => setModal({ tip: "file", deger: "" });
    const yeniKlasor = () => setModal({ tip: "folder", deger: "" });
    window.addEventListener("sakai:files-choose", sec);
    window.addEventListener("sakai:files-refresh", ref);
    window.addEventListener("sakai:files-new", yeni);
    window.addEventListener("sakai:files-new-folder", yeniKlasor);
    return () => {
      window.removeEventListener("sakai:files-choose", sec);
      window.removeEventListener("sakai:files-refresh", ref);
      window.removeEventListener("sakai:files-new", yeni);
      window.removeEventListener("sakai:files-new-folder", yeniKlasor);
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
              <div className="group flex h-7 items-center rounded-md pr-1 transition-colors hover:bg-surface-2">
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
                  className="flex h-7 min-w-0 flex-1 items-center gap-1.5 text-left text-[12px] text-muted transition-colors hover:text-text focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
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
                <span className="hidden shrink-0 items-center gap-0.5 group-hover:flex">
                  <button
                    type="button"
                    title={t("files.rename")}
                    onClick={(e) => {
                      e.stopPropagation();
                      setModal({ tip: "rename", hedef: o.yol, deger: o.ad });
                    }}
                    className="grid size-6 place-items-center rounded text-faint transition-colors hover:bg-bg-2 hover:text-text"
                  >
                    <PencilIcon size="xs" />
                  </button>
                  <button
                    type="button"
                    title={t("files.delete")}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSilOnay({ yol: o.yol, klasor: o.klasor });
                    }}
                    className="grid size-6 place-items-center rounded text-faint transition-colors hover:bg-red-1/30 hover:text-red-3"
                  >
                    <TrashIcon size="xs" />
                  </button>
                </span>
              </div>
              {o.klasor && acikMi && <Dal rel={o.yol} derinlik={derinlik + 1} />}
            </div>
          );
        })}
      </>
    );
  }

  const modBaslik =
    modal?.tip === "file"
      ? t("files.new")
      : modal?.tip === "folder"
        ? t("files.newFolder")
        : t("files.rename");
  const modAciklama =
    modal?.tip === "file"
      ? t("files.newAsk")
      : modal?.tip === "folder"
        ? t("files.newFolderAsk")
        : t("files.renameAsk");

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg">
      {props.yerelArac && (
        <div className="flex h-9 shrink-0 items-stretch border-b border-border bg-surface">
          {props.baslik}
          <div className="flex min-w-0 flex-1 items-center gap-1 px-2">
          <Button variant="ghost" size="sm" className="h-6 gap-1.5 px-1.5 text-[11px] font-normal text-muted" onClick={() => void klasorSec()}>
            <FolderOpenIcon size="sm" />
            <span>{t("files.choose")}</span>
          </Button>
          <span className="flex-1" />
          <button
            type="button"
            title={t("ide.refresh")}
            onClick={() => void kokYenile()}
            className="grid size-6 place-items-center rounded text-faint transition-colors hover:bg-surface-2 hover:text-text"
          >
            <RotateCwIcon size="xs" />
          </button>
          <button
            type="button"
            title={t("files.new")}
            onClick={() => setModal({ tip: "file", deger: "" })}
            className="grid size-6 place-items-center rounded text-faint transition-colors hover:bg-surface-2 hover:text-text"
          >
            <PlusIcon size="xs" />
          </button>
          <button
            type="button"
            title={t("files.newFolder")}
            onClick={() => setModal({ tip: "folder", deger: "" })}
            className="grid size-6 place-items-center rounded text-faint transition-colors hover:bg-surface-2 hover:text-text"
          >
            <FolderPlusIcon size="xs" />
          </button>
          </div>
        </div>
      )}
      {hata && (
        <div className="border-b border-red-2 bg-red-1/20 px-3 py-1.5 text-[11px] text-red-3">{hata}</div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {kok ? (
          liste[""]?.length ? (
            <Dal rel="" derinlik={0} />
          ) : (
            <div className="grid h-full place-items-center p-6 text-center">
              <Text as="p" size="xs" tone="faint">
                {t("files.empty")}
              </Text>
            </div>
          )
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

      {modal && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black-1/60 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModal(null);
          }}
        >
          <div className="flex w-full max-w-sm flex-col gap-3 rounded-xl border border-border bg-surface p-4">
            <div>
              <h3 className="text-[13px] font-semibold text-text">{modBaslik}</h3>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">{modAciklama}</p>
            </div>
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                void modalGonder();
              }}
            >
              <Input
                autoFocus
                value={modal.deger}
                spellCheck={false}
                placeholder={modal.tip === "rename" ? undefined : "notes.txt / src/yeni-klasor"}
                className="h-8 text-xs"
                onChange={(e) => setModal({ ...modal, deger: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setModal(null);
                  }
                }}
              />
              <div className="flex justify-end gap-2">
                <Btn variant="ghost" size="sm" type="button" onClick={() => setModal(null)}>
                  {t("action.cancel")}
                </Btn>
                <Btn variant="primary" size="sm" type="submit" disabled={!modal.deger.trim()}>
                  {modal.tip === "rename" ? t("files.rename") : t("files.create")}
                </Btn>
              </div>
            </form>
          </div>
        </div>
      )}

      {silOnay && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black-1/60 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSilOnay(null);
          }}
        >
          <div className="flex w-full max-w-sm flex-col gap-3 rounded-xl border border-border bg-surface p-4">
            <div>
              <h3 className="text-[13px] font-semibold text-text">
                {silOnay.klasor ? t("files.deleteFolderAsk") : t("files.deleteAsk")}
              </h3>
              <p className="mt-1 break-all font-mono text-[11px] text-muted">{silOnay.yol}</p>
            </div>
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" size="sm" onClick={() => setSilOnay(null)}>
                {t("action.cancel")}
              </Btn>
              <Btn variant="danger" size="sm" onClick={() => void sil(silOnay.yol)}>
                {t("files.delete")}
              </Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
