// app/SekmeIcerigi.tsx - tum calisma alanlari ve dis sekme icerikleri (mount kalir, yalniz aktif gorunur).
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { Button } from "monocolor/react";
import { FileIcon, FolderOpenIcon, GlobeIcon, ImageIcon, PlusIcon, XIcon } from "monocolor/react";
import type { Mesaj, ModelSatir, ThreadSatir } from "../api";
import { BrowserView } from "../browser";
import type { ChatAyar } from "../chat";
import { ChatPane } from "../chat";
import type { Dil } from "../i18n";
import { LogsView } from "../logs";
import { paneGridStil, paneOzelSinif } from "../pane-grid";
import { SessionsView } from "../sessions";
import { StudioView } from "../studio";
import { ApiTab } from "../tabs/ApiTab";
import { DocsTab } from "../tabs/DocsTab";
import { EditorTab } from "../tabs/EditorTab";
import { FilesTab } from "../tabs/FilesTab";
import { GrupTab, type GrupPaneTuru } from "../tabs/GrupTab";
import { ModelsTab } from "../tabs/ModelsTab";
import { PreviewTab } from "../tabs/PreviewTab";
import { ProfileTab } from "../tabs/ProfileTab";
import { TerminalTab } from "../tabs/TerminalTab";
import type { Sekme } from "../tabs";
import type { CalismaAlani } from "../workspaces";
import type { ShellDef } from "../win";
import type { Gezinti } from "../shell/types";
import { SURUM, hostOf, type TarayiciSekme } from "./yardimci";

type TarayiciMenu = { tip: "tab" | "pane"; x: number; y: number; tabId: string; paneId?: string } | null;

export function SekmeIcerigi(props: {
  calismaAlanlari: CalismaAlani[];
  ziyaretEdilen: Set<string>;
  aktifCalismaId: string;
  t: (k: string) => string;
  dil: Dil;
  gateway: string;
  shells: ShellDef[];
  shell: string;
  setShell: (v: string) => void;
  ayar: ChatAyar;
  modeller: ModelSatir[];
  onYenile: () => void;
  model: string;
  modelSec: (ref: string) => void;
  olay: (line: string) => void;
  setBilgi: (v: string) => void;
  setSecilenModel: (v: string) => void;
  threadlerYukle: () => void;
  openLogs: () => void;
  openFiles: () => void;
  setWhy: Dispatch<SetStateAction<{ mesajlar: Mesaj[]; index: number } | null>>;
  kokDizin: string;
  setKokDizin: (k: string) => void;
  digerPane: (tur: GrupPaneTuru) => ReactNode;
  alanSekmeGuncelle: (alanId: string, sekmeId: string, guncelle: (s: Sekme) => Sekme) => void;
  bosUst: ReactNode;
  threads: ThreadSatir[];
  arsiv: boolean;
  setArsiv: (v: boolean) => void;
  sohbetAc: (id: string) => void;
  yeniSohbet: () => void;
  oturumSil: (id: string) => Promise<void>;
  oturumGeriAl: (id: string) => Promise<void>;
  chatTaslak: string;
  openPreview: (path: string) => void;
  onizlemeDosyalar: { path: string; ad: string }[];
  aktifOnizlemePath: string;
  openEditor: (path: string) => void;
  openStudioFile: (path: string) => Promise<void>;
  editorDosyalar: { path: string; ad: string }[];
  aktifEditorPath: string;
  setKirliDosyalar: Dispatch<SetStateAction<Record<string, boolean>>>;
  tarayiciSekmeler: TarayiciSekme[];
  aktifTarayiciId: string;
  tarayiciPaneTasi: (tabId: string, paneId: string, hedefTabId: string) => void;
  setTarayiciMenu: Dispatch<SetStateAction<TarayiciMenu>>;
  tarayiciPaneOdakla: (tabId: string, paneId: string) => void;
  tarayiciPaneKapat: (tabId: string, paneId: string) => void;
  tarayiciYeniUrl: (url: string) => void;
  tarayiciGuncelle: (paneId: string, url: string, ad: string) => void;
  gezintiEkle: (url: string, ad?: string) => void;
  openBrowser: (url?: string) => void;
  olaylar: string[];
  bilgi: string;
  why: { mesajlar: Mesaj[]; index: number } | null;
  logSekme: "etkinlik" | "gelistirici";
  setLogSekme: (s: "etkinlik" | "gelistirici") => void;
  setOlaylar: Dispatch<SetStateAction<string[]>>;
  acik: boolean;
  isim: string;
  isimAyarla: (v: string) => void;
  avatar: string;
  avatarAyarla: (v: string) => void;
  ayarlarIcerik: ReactNode;
}) {
  const {
    calismaAlanlari,
    ziyaretEdilen,
    aktifCalismaId,
    t,
    dil,
    gateway,
    shells,
    shell,
    setShell,
    ayar,
    modeller,
    onYenile,
    model,
    modelSec,
    olay,
    setBilgi,
    setSecilenModel,
    threadlerYukle,
    openLogs,
    openFiles,
    setWhy,
    kokDizin,
    setKokDizin,
    digerPane,
    alanSekmeGuncelle,
    bosUst,
    threads,
    arsiv,
    setArsiv,
    sohbetAc,
    yeniSohbet,
    oturumSil,
    oturumGeriAl,
    chatTaslak,
    openPreview,
    onizlemeDosyalar,
    aktifOnizlemePath,
    openEditor,
    openStudioFile,
    editorDosyalar,
    aktifEditorPath,
    setKirliDosyalar,
    tarayiciSekmeler,
    aktifTarayiciId,
    tarayiciPaneTasi,
    setTarayiciMenu,
    tarayiciPaneOdakla,
    tarayiciPaneKapat,
    tarayiciYeniUrl,
    tarayiciGuncelle,
    gezintiEkle,
    openBrowser,
    olaylar,
    bilgi,
    why,
    logSekme,
    setLogSekme,
    setOlaylar,
    acik,
    isim,
    isimAyarla,
    avatar,
    avatarAyarla,
    ayarlarIcerik,
  } = props;
  return (
    <>
      {calismaAlanlari
        .filter((a) => ziyaretEdilen.has(a.id))
        .map((alan) => {
          const alanAktif = alan.id === aktifCalismaId;
          return (
            <div
              key={alan.id}
              className={`min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${alanAktif ? "flex" : "hidden"}`}
            >
              {alan.sekmeler.map((s) => {
        const gorunur = alanAktif && s.id === alan.aktifId;
        const sinif = `min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${gorunur ? "flex" : "hidden"}`;
        if (s.tur === "group") {
          return (
            <div key={s.id} className={sinif}>
              <GrupTab
                tabId={s.id}
                ilkPaneler={s.panes}
                aktif={gorunur}
                paneleriKaydet={(panes) => {
                  alanSekmeGuncelle(alan.id, s.id, (mevcut) =>
                    JSON.stringify(mevcut.panes ?? []) === JSON.stringify(panes)
                      ? mevcut
                      : { ...mevcut, panes },
                  );
                }}
                t={t}
                dil={dil}
                gateway={gateway}
                shells={shells}
                shell={shell}
                onShell={(v) => {
                  setShell(v);
                  localStorage.setItem("sakai_shell", v);
                }}
                ayar={ayar}
                modeller={modeller}
                model={model}
                onModel={modelSec}
                olay={olay}
                bilgiAyarla={setBilgi}
                secilenModelAyarla={setSecilenModel}
                threadlerYukle={threadlerYukle}
                openLogs={openLogs}
                onOpenFiles={openFiles}
                whyAyarla={setWhy}
                kokDizin={kokDizin}
                onKok={(k) => setKokDizin(k)}
                digerPane={digerPane}
                ilkDuzen={s.layout}
                duzeniKaydet={(layout) => {
                  alanSekmeGuncelle(alan.id, s.id, (mevcut) => {
                    if (JSON.stringify(mevcut.layout ?? null) === JSON.stringify(layout)) return mevcut;
                    const { layout: _eski, ...kalan } = mevcut;
                    return layout ? { ...kalan, layout } : kalan;
                  });
                }}
                bosUst={bosUst}
              />
            </div>
          );
        }
        if (s.tur === "sessions") {
          return (
            <div key={s.id} className={sinif}>
              <SessionsView
                threads={threads}
                arsiv={arsiv}
                onArsiv={setArsiv}
                onOpen={sohbetAc}
                onNew={yeniSohbet}
                onDelete={(id) => void oturumSil(id)}
                onRestore={(id) => void oturumGeriAl(id)}
                t={t}
              />
            </div>
          );
        }
        if (s.tur === "chat") {
          return (
            <div key={s.id} className={sinif}>
              <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                <ChatPane
                  gateway={gateway}
                  threadId={s.threadId ?? ""}
                  taslak={alanAktif && s.id === alan.aktifId ? chatTaslak : undefined}
                  ayar={ayar}
                  t={t}
                  onThread={(id) => {
                    alanSekmeGuncelle(alan.id, s.id, (mevcut) => ({ ...mevcut, threadId: id }));
                    threadlerYukle();
                  }}
                  onThreads={threadlerYukle}
                  onPick={setSecilenModel}
                  onEvent={olay}
                  onInfo={setBilgi}
                  onWhy={(mesajlar, index) => {
                    setWhy({ mesajlar, index });
                    openLogs();
                  }}
                  onOpenLog={openLogs}
                  modeller={modeller}
                  onModel={modelSec}
                />
              </div>
            </div>
          );
        }
        if (s.tur === "files") {
          return (
            <div key={s.id} className={sinif}>
              <FilesTab
                gateway={gateway}
                t={t}
                onOpenFile={openPreview}
                onKok={(k) => {
                  setKokDizin(k);
                }}
              />
            </div>
          );
        }
        if (s.tur === "preview") {
          return (
            <div key={s.id} className={sinif}>
              {onizlemeDosyalar.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                  <ImageIcon size="lg" className="text-faint" />
                  <p className="max-w-[340px] text-[12px] leading-relaxed text-muted">{t("preview.noFiles")}</p>
                  <Button variant="primary" size="sm" className="gap-1.5" onClick={openFiles}>
                    <FolderOpenIcon size="sm" />
                    <span>{t("preview.openFiles")}</span>
                  </Button>
                </div>
              ) : (
                onizlemeDosyalar.map((f) => (
                  <div
                    key={f.path}
                    className={`min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${f.path === aktifOnizlemePath ? "flex" : "hidden"}`}
                  >
                    <PreviewTab
                      t={t}
                      path={f.path}
                      onEdit={openEditor}
                      onStudio={(p) => void openStudioFile(p)}
                    />
                  </div>
                ))
              )}
            </div>
          );
        }
        if (s.tur === "editor") {
          return (
            <div key={s.id} className={sinif}>
              {editorDosyalar.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                  <FileIcon size="lg" className="text-faint" />
                  <p className="max-w-[340px] text-[12px] leading-relaxed text-muted">{t("editor.empty")}</p>
                  <Button variant="primary" size="sm" className="gap-1.5" onClick={openFiles}>
                    <FolderOpenIcon size="sm" />
                    <span>{t("editor.openFiles")}</span>
                  </Button>
                </div>
              ) : (
                editorDosyalar.map((f) => (
                  <div
                    key={f.path}
                    className={`min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${f.path === aktifEditorPath ? "flex" : "hidden"}`}
                  >
                    <EditorTab
                      t={t}
                      path={f.path}
                      aktif={gorunur && f.path === aktifEditorPath}
                      onDirty={(p, d) =>
                        setKirliDosyalar((eski) => {
                          if (Boolean(eski[p]) === d) return eski;
                          const yeni = { ...eski };
                          if (d) yeni[p] = true;
                          else delete yeni[p];
                          return yeni;
                        })
                      }
                    />
                  </div>
                ))
              )}
            </div>
          );
        }
        if (s.tur === "terminal") {
          return (
            <div key={s.id} className={sinif}>
              <TerminalTab
                t={t}
                shell={shell}
                shells={shells}
                onShell={(v) => {
                  setShell(v);
                  localStorage.setItem("sakai_shell", v);
                }}
                aktif={gorunur}
              />
            </div>
          );
        }
        if (s.tur === "studio") {
          return (
            <div key={s.id} className={sinif}>
              <StudioView gateway={gateway} t={t} aktif={gorunur} gomulu />
            </div>
          );
        }
        if (s.tur === "browser") {
          return (
            <div key={s.id} className={sinif}>
              {tarayiciSekmeler.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                  <GlobeIcon size="lg" className="text-faint" />
                  <p className="max-w-[340px] text-[12px] leading-relaxed text-muted">{t("browser.hint")}</p>
                  <Button variant="primary" size="sm" className="gap-1.5" onClick={() => openBrowser()}>
                    <PlusIcon size="sm" />
                    <span>{t("tab.newBrowser")}</span>
                  </Button>
                </div>
              ) : (
                tarayiciSekmeler.map((tb) => {
                  const tabGorunur = gorunur && tb.id === aktifTarayiciId;
                  const say = tb.panes.length;
                  return (
                    <div
                      key={tb.id}
                      className={`min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${tb.id === aktifTarayiciId ? "flex" : "hidden"}`}
                    >
                      <div className="grid min-h-0 min-w-0 flex-1 gap-px bg-border" style={paneGridStil(say)}>
                        {tb.panes.map((pane, idx) => {
                          const odak = tb.id === aktifTarayiciId && pane.id === (tb.aktifPaneId ?? tb.panes[0]?.id);
                          const paneAd = pane.ad || (pane.url ? hostOf(pane.url) : t("tab.newBrowser"));
                          return (
                            <div
                              key={pane.id}
                              className={`flex min-h-0 min-w-0 flex-col overflow-hidden bg-bg ${paneOzelSinif(idx, say)}`}
                            >
                              {say > 1 && (
                                <div
                                  draggable
                                  onDragStart={(e) => {
                                    e.dataTransfer.setData(
                                      "text/sakai-pane",
                                      JSON.stringify({ tabId: tb.id, paneId: pane.id }),
                                    );
                                    e.dataTransfer.effectAllowed = "move";
                                  }}
                                  onDragOver={(e) => {
                                    if (e.dataTransfer.types.includes("text/sakai-pane")) e.preventDefault();
                                  }}
                                  onDrop={(e) => {
                                    const veri = e.dataTransfer.getData("text/sakai-pane");
                                    if (!veri) return;
                                    e.preventDefault();
                                    try {
                                      const d = JSON.parse(veri) as { tabId?: string; paneId?: string };
                                      if (d.tabId && d.paneId && d.tabId !== tb.id) tarayiciPaneTasi(d.tabId, d.paneId, tb.id);
                                    } catch {
                                      /* */
                                    }
                                  }}
                                  onContextMenu={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setTarayiciMenu({ tip: "pane", x: e.clientX, y: e.clientY, tabId: tb.id, paneId: pane.id });
                                  }}
                                  className={`flex h-7 shrink-0 cursor-grab items-center gap-1.5 border-b border-border px-2 active:cursor-grabbing ${
                                    odak ? "bg-surface-2 text-text" : "bg-surface text-muted"
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => tarayiciPaneOdakla(tb.id, pane.id)}
                                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[11px]"
                                    title={pane.url || paneAd}
                                  >
                                    <GlobeIcon size="xs" className="shrink-0 text-faint" />
                                    <span className="min-w-0 truncate">{paneAd}</span>
                                    {odak && <span className="size-1.5 shrink-0 rounded-full bg-accent" />}
                                  </button>
                                  <button
                                    type="button"
                                    title={t("browser.closePane")}
                                    aria-label={t("browser.closePane")}
                                    onClick={() => tarayiciPaneKapat(tb.id, pane.id)}
                                    className="grid size-5 shrink-0 place-items-center rounded text-faint transition-colors hover:bg-bg-2 hover:text-text"
                                  >
                                    <XIcon size={11} />
                                  </button>
                                </div>
                              )}
                              <BrowserView
                                id={pane.id}
                                url={pane.url}
                                aktif={tabGorunur}
                                odak={odak}
                                onOdak={() => tarayiciPaneOdakla(tb.id, pane.id)}
                                onYeniSekme={(u) => tarayiciYeniUrl(u)}
                                onUrl={(u, ad) => {
                                  tarayiciGuncelle(pane.id, u, ad ?? "");
                                  if (u) gezintiEkle(u, ad);
                                }}
                                t={t}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          );
        }
        if (s.tur === "logs") {
          return (
            <div key={s.id} className={sinif}>
              <LogsView
                olaylar={olaylar}
                bilgi={bilgi}
                why={why}
                onCloseWhy={() => setWhy(null)}
                onClear={() => setOlaylar([])}
                sekme={logSekme}
                onSekme={setLogSekme}
                t={t}
              />
            </div>
          );
        }
        if (s.tur === "models") {
          return (
            <div key={s.id} className={sinif}>
              <ModelsTab
                gateway={gateway}
                modeller={modeller}
                model={model}
                onModel={modelSec}
                onChanged={onYenile}
                t={t}
              />
            </div>
          );
        }
        if (s.tur === "api") {
          return (
            <div key={s.id} className={sinif}>
              <ApiTab gateway={gateway} acik={acik} t={t} />
            </div>
          );
        }
        if (s.tur === "profile") {
          return (
            <div key={s.id} className={sinif}>
              <ProfileTab
                name={isim}
                onName={isimAyarla}
                avatar={avatar}
                onAvatar={avatarAyarla}
                lang={dil}
                gateway={gateway}
                version={SURUM}
                sessions={threads.length}
                messages={threads.reduce((a, x) => a + x.count, 0)}
                models={modeller.length}
                t={t}
              />
            </div>
          );
        }
        if (s.tur === "docs") {
          return (
            <div key={s.id} className={sinif}>
              <DocsTab dil={dil} aktif={gorunur} />
            </div>
          );
        }
        return (
          <div key={s.id} className={sinif}>
{ayarlarIcerik}          </div>
        );
              })}
            </div>
          );
        })}
    </>
  );
}
