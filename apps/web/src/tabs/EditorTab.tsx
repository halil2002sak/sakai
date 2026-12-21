// tabs/EditorTab.tsx - tek dosya icin Monaco editor sekmesi.
import { useCallback, useEffect, useRef, useState } from "react";
import { MonacoEditor, dilBul } from "../MonacoEditor";
import { winApi } from "../win";

export function EditorTab(props: {
  t: (k: string) => string;
  path: string;
  aktif: boolean;
  onDirty: (path: string, dirty: boolean) => void;
}) {
  const { path } = props;
  const [icerik, setIcerik] = useState("");
  const [kayitli, setKayitli] = useState("");
  const [yukleniyor, setYukleniyor] = useState(true);
  const [hata, setHata] = useState("");
  const dirtyRef = useRef(props.onDirty);
  dirtyRef.current = props.onDirty;

  useEffect(() => {
    let iptal = false;
    setYukleniyor(true);
    setHata("");
    void (async () => {
      const a = winApi();
      if (!a) {
        if (!iptal) setYukleniyor(false);
        return;
      }
      try {
        const kok = localStorage.getItem("sakai_klasor");
        if (kok) await a.files.setRoot(kok);
        const s = await a.files.read(path);
        if (iptal) return;
        setIcerik(s);
        setKayitli(s);
      } catch (e) {
        if (!iptal) setHata((e as Error).message);
      } finally {
        if (!iptal) setYukleniyor(false);
      }
    })();
    return () => {
      iptal = true;
    };
  }, [path]);

  const kirli = icerik !== kayitli;

  useEffect(() => {
    dirtyRef.current(path, kirli);
    return () => dirtyRef.current(path, false);
  }, [path, kirli]);

  const kaydet = useCallback(async () => {
    const a = winApi();
    if (!a) return;
    try {
      await a.files.write(path, icerik);
      setKayitli(icerik);
      setHata("");
    } catch (e) {
      setHata((e as Error).message);
    }
  }, [path, icerik]);

  useEffect(() => {
    const dinle = (e: Event) => {
      const d = (e as CustomEvent<string>).detail;
      if (props.aktif && d === path) void kaydet();
    };
    window.addEventListener("sakai:editor-save", dinle);
    return () => window.removeEventListener("sakai:editor-save", dinle);
  }, [props.aktif, path, kaydet]);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg">
      {hata && (
        <div className="border-b border-red-2 bg-red-1/20 px-3 py-1.5 text-[11px] text-red-3">{hata}</div>
      )}
      {yukleniyor ? (
        <div className="flex flex-1 items-center justify-center text-[12px] text-faint">…</div>
      ) : (
        <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden bg-bg">
          <MonacoEditor
            key={path}
            value={icerik}
            language={dilBul(path)}
            path={path}
            onChange={setIcerik}
            onSave={() => void kaydet()}
          />
        </div>
      )}
    </div>
  );
}
