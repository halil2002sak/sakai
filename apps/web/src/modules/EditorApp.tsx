import { useState } from "react";
import { FileText, FolderOpen, Save } from "lucide-react";
import { bridge } from "../bridge/tauri";
import { Button, Input } from "../design/primitives";
import { useSettings } from "../state/settings";
import { shellStore } from "../state/shellStore";
import type { AppProps } from "./types";

export function EditorApp({ workspaceId, tabId, paneId, paneTabId, tab }: AppProps) {
  const { t } = useSettings();
  const [path, setPath] = useState(() => String(tab.payload.path ?? ""));
  const [content, setContent] = useState("");
  const [dirty, setDirty] = useState(false);
  const [opened, setOpened] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const rememberPath = (next: string) => {
    setPath(next);
    shellStore.updateTabPayload(workspaceId, tabId, paneId, paneTabId, { ...tab.payload, path: next });
  };

  const open = async () => {
    const target = path.trim();
    if (!target) return;
    setError("");
    setInfo("");
    try {
      const text = await bridge.files.read(target);
      setContent(text);
      setDirty(false);
      setOpened(target);
      rememberPath(target);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const save = async () => {
    if (!opened) return;
    try {
      await bridge.files.write(opened, content);
      setDirty(false);
      setInfo(t("files.saved"));
      window.setTimeout(() => setInfo(""), 1400);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="files-app">
      <div className="files-toolbar">
        <FileText size={14} style={{ color: "var(--muted)", flexShrink: 0 }} />
        <Input
          value={path}
          placeholder="src/main.ts"
          spellCheck={false}
          onChange={(event) => setPath(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && void open()}
        />
        <Button size="sm" icon={<FolderOpen size={12} />} onClick={() => void open()}>
          {t("files.open")}
        </Button>
        <Button size="sm" variant="primary" icon={<Save size={12} />} disabled={!opened || !dirty} onClick={() => void save()}>
          {t("files.save")}
        </Button>
        {info && <span style={{ color: "var(--ok)", fontSize: 10.5 }}>{info}</span>}
      </div>
      {error && <div className="files-banner" data-tone="bad">{error}</div>}
      {opened ? (
        <>
          <div className="files-editor__bar">
            <span className="files-editor__path">
              {opened}
              {dirty ? " *" : ""}
            </span>
          </div>
          <textarea
            className="files-textarea"
            spellCheck={false}
            value={content}
            onChange={(event) => {
              setContent(event.target.value);
              setDirty(true);
            }}
            onKeyDown={(event) => {
              if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
                event.preventDefault();
                if (dirty) void save();
              }
            }}
          />
        </>
      ) : (
        <div className="files-empty" style={{ flex: 1 }}>
          {t("editor.hint")}
        </div>
      )}
    </div>
  );
}
