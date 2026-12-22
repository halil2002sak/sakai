// tabs/PreviewTab.tsx - dosya onizleme: gorsel, video, ses, pdf ve metin; buradan duzenlemeye gecilir.
import { useEffect, useState } from "react";
import { FileIcon, ImageIcon, PaletteIcon, PencilIcon } from "monocolor/react";
import { Btn } from "../ui";
import { winApi } from "../win";

const RESIM = new Set(["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "avif", "ico"]);
const VIDEO = new Set(["mp4", "webm", "mov", "m4v", "ogv", "mkv"]);
const SES = new Set(["mp3", "wav", "ogg", "flac", "m4a", "aac", "opus"]);

function uzanti(path: string): string {
  const ad = path.split("/").pop() ?? path;
  const i = ad.lastIndexOf(".");
  return i >= 0 ? ad.slice(i + 1).toLowerCase() : "";
}

function dosyaUrl(path: string): string {
  return `sakai-file://local/${path.split("/").map(encodeURIComponent).join("/")}`;
}

export function PreviewTab(props: {
  t: (k: string) => string;
  path: string;
  onEdit: (path: string) => void;
  onStudio?: (path: string) => void;
}) {
  const { t, path } = props;
  const uz = uzanti(path);
  const tur = RESIM.has(uz) ? "image" : VIDEO.has(uz) ? "video" : SES.has(uz) ? "audio" : uz === "pdf" ? "pdf" : "text";
  const [metin, setMetin] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(tur === "text");
  const [hata, setHata] = useState("");

  useEffect(() => {
    if (tur !== "text") return;
    let iptal = false;
    setYukleniyor(true);
    setHata("");
    setMetin(null);
    const a = winApi();
    if (!a) {
      setHata(t("preview.noPreview"));
      setYukleniyor(false);
      return;
    }
    a.files
      .read(path)
      .then((m) => {
        if (!iptal) setMetin(m);
      })
      .catch((e: Error) => {
        if (!iptal) setHata(e.message || t("preview.noPreview"));
      })
      .finally(() => {
        if (!iptal) setYukleniyor(false);
      });
    return () => {
      iptal = true;
    };
  }, [path, tur, t]);

  const url = dosyaUrl(path);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg">
      <header className="flex h-11 shrink-0 items-center gap-3 border-b border-border px-4">
        <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-border bg-surface text-faint">
          {tur === "image" ? <ImageIcon size="sm" /> : <FileIcon size="sm" />}
        </span>
        <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-muted">{path}</span>
        {(uz === "svg" || uz === "json") && props.onStudio && (
          <Btn variant="default" size="sm" onClick={() => props.onStudio?.(path)}>
            <PaletteIcon size="xs" />
            <span>{t("preview.openStudio")}</span>
          </Btn>
        )}
        <Btn variant="default" size="sm" onClick={() => props.onEdit(path)}>
          <PencilIcon size="xs" />
          <span>{t("preview.edit")}</span>
        </Btn>
      </header>

      {tur === "image" && (
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-bg-2 p-6">
          <img src={url} alt={path} className="max-h-full max-w-full object-contain" draggable={false} />
        </div>
      )}

      {tur === "video" && (
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-black-1 p-6">
          <video src={url} controls className="max-h-full max-w-full rounded-lg" />
        </div>
      )}

      {tur === "audio" && (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 bg-bg p-6">
          <span className="grid size-14 place-items-center rounded-full border border-border bg-surface text-muted">
            <FileIcon size="lg" />
          </span>
          <span className="max-w-full truncate text-[12px] text-muted">{path.split("/").pop()}</span>
          <audio src={url} controls className="w-full max-w-[420px]" />
        </div>
      )}

      {tur === "pdf" && (
        <iframe src={url} title={path} className="min-h-0 flex-1 border-0 bg-bg-2" />
      )}

      {tur === "text" && (
        <div className="min-h-0 flex-1 overflow-auto">
          {yukleniyor && <p className="p-5 text-[12px] text-faint">{t("preview.loading")}</p>}
          {!yukleniyor && hata && (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
              <FileIcon size="lg" className="text-faint" />
              <p className="text-[12px] text-muted">{t("preview.noPreview")}</p>
              <p className="font-mono text-[10.5px] text-faint">{hata}</p>
            </div>
          )}
          {!yukleniyor && !hata && metin !== null && (
            <pre className="min-h-full w-full whitespace-pre-wrap break-words p-5 font-mono text-[11.5px] leading-relaxed text-muted">
              {metin || t("preview.empty")}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
