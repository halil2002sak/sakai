import { useCallback, useEffect, useState } from "react";
import { ArrowUp, FilePlus, FolderPlus, FolderOpen, RefreshCw, Save, Trash2 } from "lucide-react";
import { bridge, type FileEntry } from "../bridge/tauri";
import { Button, IconButton } from "../design/primitives";
import { useSettings } from "../state/settings";
import type { AppProps } from "./types";

export function FilesApp(_props: AppProps) {
  const { t } = useSettings();
  const [root, setRoot] = useState("");
  const [rootInput, setRootInput] = useState("");
  const [cwd, setCwd] = useState("");
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [dirty, setDirty] = useState(false);
  const [createMode, setCreateMode] = useState<"file" | "dir" | null>(null);
  const [newName, setNewName] = useState("");
  const [info, setInfo] = useState("");

  const loadDir = useCallback(async (relative: string) => {
    setError("");
    try {
      const list = await bridge.files.list(relative);
      setCwd(relative);
      setEntries(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const current = await bridge.files.root();
        setRoot(current);
        setRootInput(current);
        await loadDir("");
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    })();
  }, [loadDir]);

  const openRoot = async () => {
    try {
      const next = await bridge.files.setRoot(rootInput);
      setRoot(next);
      setRootInput(next);
      setSelected(null);
      setContent("");
      setDirty(false);
      await loadDir("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const openFile = async (entry: FileEntry) => {
    setError("");
    setInfo("");
    try {
      const text = await bridge.files.read(entry.path);
      setSelected(entry.path);
      setContent(text);
      setDirty(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const save = async () => {
    if (!selected) return;
    try {
      await bridge.files.write(selected, content);
      setDirty(false);
      setInfo(t("files.saved"));
      window.setTimeout(() => setInfo(""), 1400);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const createEntry = async () => {
    const name = newName.trim();
    if (!name || !createMode) return;
    const relative = cwd ? `${cwd}/${name}` : name;
    try {
      if (createMode === "file") await bridge.files.createFile(relative);
      else await bridge.files.createDir(relative);
      setNewName("");
      setCreateMode(null);
      await loadDir(cwd);
      if (createMode === "file") {
        const entry = { name, path: relative, isDir: false };
        await openFile(entry);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const removeSelected = async () => {
    if (!selected) return;
    try {
      await bridge.files.remove(selected);
      setSelected(null);
      setContent("");
      setDirty(false);
      await loadDir(cwd);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const goUp = () => {
    if (!cwd) return;
    const index = cwd.lastIndexOf("/");
    void loadDir(index < 0 ? "" : cwd.slice(0, index));
  };

  return (
    <div className="files-app">
      <div className="files-toolbar">
        <input
          className="input"
          style={{ flex: 1, minWidth: 120 }}
          value={rootInput}
          title={root}
          onChange={(event) => setRootInput(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && void openRoot()}
        />
        <Button size="sm" variant="primary" onClick={() => void openRoot()}>
          {t("files.open")}
        </Button>
        <IconButton label={t("files.up")} onClick={goUp} disabled={!cwd}>
          <ArrowUp size={14} />
        </IconButton>
        <IconButton label={t("files.newFile")} onClick={() => setCreateMode("file")}>
          <FilePlus size={14} />
        </IconButton>
        <IconButton label={t("files.newFolder")} onClick={() => setCreateMode("dir")}>
          <FolderPlus size={14} />
        </IconButton>
        <IconButton label="Refresh" onClick={() => void loadDir(cwd)}>
          <RefreshCw size={14} />
        </IconButton>
      </div>

      {createMode && (
        <div className="files-toolbar" style={{ borderTop: 0 }}>
          <FolderOpen size={14} style={{ color: "var(--muted)" }} />
          <input
            className="input"
            style={{ flex: 1 }}
            autoFocus
            placeholder={t("files.namePlaceholder")}
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void createEntry();
              if (event.key === "Escape") {
                setCreateMode(null);
                setNewName("");
              }
            }}
          />
          <Button size="sm" onClick={() => void createEntry()}>
            {t("common.add")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setCreateMode(null);
              setNewName("");
            }}
          >
            {t("common.cancel")}
          </Button>
        </div>
      )}

      {error && <div className="files-banner" data-tone="bad">{error}</div>}

      <div className="files-main">
        <aside className="files-list">
          <div className="files-crumbs">/{cwd}</div>
          {entries.length === 0 ? (
            <div className="files-empty">{t("files.empty")}</div>
          ) : (
            entries.map((entry) => (
              <button
                key={entry.path}
                type="button"
                className="files-item"
                data-active={selected === entry.path ? "true" : undefined}
                onClick={() => (entry.isDir ? void loadDir(entry.path) : void openFile(entry))}
              >
                {entry.isDir ? <FolderOpen size={13} /> : <FileTextIcon />}
                <span>{entry.name}</span>
              </button>
            ))
          )}
        </aside>

        <section className="files-editor">
          {selected ? (
            <>
              <div className="files-editor__bar">
                <span className="files-editor__path">
                  {selected}
                  {dirty ? " *" : ""}
                </span>
                {info && <span style={{ color: "var(--ok)", fontSize: 10.5 }}>{info}</span>}
                <Button size="sm" variant="primary" icon={<Save size={12} />} onClick={() => void save()} disabled={!dirty}>
                  {t("files.save")}
                </Button>
                <Button size="sm" variant="ghost" icon={<Trash2 size={12} />} onClick={() => void removeSelected()}>
                  {t("files.delete")}
                </Button>
              </div>
              <textarea
                className="files-textarea"
                spellCheck={false}
                value={content}
                onChange={(event) => {
                  setContent(event.target.value);
                  setDirty(true);
                  setInfo("");
                }}
              />
            </>
          ) : (
            <div className="files-empty" style={{ flex: 1 }}>
              {t("files.selectFile")}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function FileTextIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
    </svg>
  );
}
