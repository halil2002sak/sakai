// files.tsx - klasor sec, agacta gez, dosyayi ac/duzenle/kaydet
import { useEffect, useState } from "react";
import { FileIcon, FolderIcon, FolderOpenIcon, Plus, SaveIcon } from "./icons";
import { MonacoEditor, dilBul } from "./MonacoEditor";
import { Btn, IconBtn } from "./ui";
import { winApi } from "./win";
import { appsApi } from "./api";

type Oge = { ad: string; yol: string; klasor: boolean };

export function FilesView({ t, gateway }: { t: (k: string) => string; gateway: string }) {
  const api = winApi();
  const [kok, setKok] = useState(() => localStorage.getItem("sakai_klasor") ?? "");
  const [liste, setListe] = useState<Record<string, Oge[]>>({});
  const [acik, setAcik] = useState<Record<string, boolean>>({});
  const [secili, setSecili] = useState("");
  const [icerik, setIcerik] = useState("");
  const [kayitli, setKayitli] = useState("");
  const [hata, setHata] = useState("");

  const kirli = secili !== "" && icerik !== kayitli;

  async function yukle(rel: string) {
    if (!api) return;
    try {
      const l = await api.files.list(rel);
      setListe((m) => ({ ...m, [rel]: l }));
      setHata("");
    } catch (e) {
      setHata((e as Error).message);
    }
  }

  useEffect(() => {
    if (!api || !kok) return;
    api.files
      .setRoot(kok)
      .then(() => {
        void appsApi.workspace(gateway, kok).catch(() => {});
        return yukle("");
      })
      .catch(() => {
        setKok("");
        localStorage.removeItem("sakai_klasor");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function klasorSec() {
    if (!api) return;
    try {
      const p = await api.files.choose();
      if (!p) return;
      localStorage.setItem("sakai_klasor", p);
      setKok(p);
      setListe({});
      setAcik({});
      setSecili("");
      setIcerik("");
      setKayitli("");
      await api.files.setRoot(p);
      void appsApi.workspace(gateway, p).catch(() => {});
      await yukle("");
    } catch (e) {
      setHata((e as Error).message);
    }
  }

  async function dosyaAc(o: Oge) {
    if (!api || o.klasor) return;
    try {
      const v = await api.files.read(o.yol);
      setSecili(o.yol);
      setIcerik(v);
      setKayitli(v);
      setHata("");
    } catch (e) {
      setHata((e as Error).message);
    }
  }

  async function kaydet() {
    if (!api || !secili) return;
    try {
      await api.files.write(secili, icerik);
      setKayitli(icerik);
      setHata("");
    } catch (e) {
      setHata((e as Error).message);
    }
  }

  async function yeniDosya() {
    if (!api) return;
    const oneri = secili ? `${secili.slice(0, secili.lastIndexOf("/") + 1)}yeni.txt` : "yeni.txt";
    const ad = window.prompt(t("files.newAsk"), oneri);
    if (!ad?.trim()) return;
    try {
      const yol = ad.trim().replace(/\\/g, "/");
      await api.files.yeni(yol);
      await yukle(yol.includes("/") ? yol.slice(0, yol.lastIndexOf("/")) : "");
      await dosyaAc({ ad: yol.slice(yol.lastIndexOf("/") + 1), yol, klasor: false });
    } catch (e) {
      setHata((e as Error).message);
    }
  }

  function Dal({ rel, derinlik }: { rel: string; derinlik: number }) {
    const ogeler = liste[rel] ?? [];
    return (
      <>
        {ogeler.map((o) => (
          <div key={o.yol}>
            <button
              type="button"
              className={`dosya-satir ${secili === o.yol ? "secili" : ""}`}
              style={{ paddingLeft: 8 + derinlik * 12 }}
              title={o.yol}
              onClick={() => {
                if (o.klasor) {
                  const yeni = !acik[o.yol];
                  setAcik((a) => ({ ...a, [o.yol]: yeni }));
                  if (yeni && !liste[o.yol]) void yukle(o.yol);
                } else {
                  void dosyaAc(o);
                }
              }}
            >
              {o.klasor ? (
                acik[o.yol] ? (
                  <FolderOpenIcon size={13} />
                ) : (
                  <FolderIcon size={13} />
                )
              ) : (
                <FileIcon size={13} />
              )}
              <span>{o.ad}</span>
            </button>
            {o.klasor && acik[o.yol] && <Dal rel={o.yol} derinlik={derinlik + 1} />}
          </div>
        ))}
      </>
    );
  }

  if (!api) {
    return <div className="dosya-bos">{t("files.desktopOnly")}</div>;
  }

  return (
    <div className="dosya">
      <aside className="dosya-yan">
        <div className="dosya-ust">
          <FolderOpenIcon size={14} />
          <span className="dosya-kok" title={kok}>
            {kok ? kok.split(/[\\/]/).filter(Boolean).pop() : t("files.none")}
          </span>
          <IconBtn title={t("files.choose")} onClick={() => void klasorSec()}>
            <FolderOpenIcon size={14} />
          </IconBtn>
        </div>
        <div className="dosya-agac">
          {kok ? (
            <Dal rel="" derinlik={0} />
          ) : (
            <div className="dosya-bos">
              <FolderOpenIcon size={26} />
              <p>{t("files.chooseHint")}</p>
              <Btn variant="primary" onClick={() => void klasorSec()}>
                {t("files.choose")}
              </Btn>
            </div>
          )}
        </div>
      </aside>

      <section className="dosya-govde">
        {secili ? (
          <>
            <div className="dosya-bar">
              <span className="mono dosya-yol" title={secili}>
                {secili}
                {kirli ? " *" : ""}
              </span>
              <span className="dosya-dil">{dilBul(secili)}</span>
              <div className="dosya-eylem">
                <IconBtn title={t("files.new")} onClick={() => void yeniDosya()}>
                  <Plus size={14} />
                </IconBtn>
                <IconBtn title={t("files.save")} onClick={() => void kaydet()} disabled={!kirli}>
                  <SaveIcon size={14} />
                </IconBtn>
              </div>
            </div>
            <MonacoEditor
              key={secili}
              value={icerik}
              language={dilBul(secili)}
              path={secili}
              onChange={setIcerik}
              onSave={() => void kaydet()}
            />
          </>
        ) : (
          <div className="dosya-bos">
            {kok ? (
              <>
                <FileIcon size={24} />
                <p>{t("files.pick")}</p>
              </>
            ) : (
              <>
                <FolderOpenIcon size={26} />
                <p>{t("files.chooseHint")}</p>
              </>
            )}
          </div>
        )}
        {hata && <div className="dosya-hata">{hata}</div>}
      </section>
    </div>
  );
}
