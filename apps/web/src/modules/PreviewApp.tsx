import { useState } from "react";
import { Eye } from "lucide-react";
import { bridge } from "../bridge/tauri";
import { Button, Input } from "../design/primitives";
import { useSettings } from "../state/settings";
import type { AppProps } from "./types";

export function PreviewApp(_props: AppProps) {
  const { t } = useSettings();
  const [path, setPath] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [opened, setOpened] = useState("");

  const open = async () => {
    const target = path.trim();
    if (!target) return;
    setError("");
    try {
      const content = await bridge.files.read(target);
      setText(content);
      setOpened(target);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setOpened("");
    }
  };

  return (
    <div className="files-app">
      <div className="files-toolbar">
        <Eye size={14} style={{ color: "var(--muted)", flexShrink: 0 }} />
        <Input
          value={path}
          placeholder="README.md"
          spellCheck={false}
          onChange={(event) => setPath(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && void open()}
        />
        <Button size="sm" variant="primary" onClick={() => void open()}>
          {t("files.open")}
        </Button>
      </div>
      {error && <div className="files-banner" data-tone="bad">{error}</div>}
      {opened ? (
        <div className="scroll" style={{ background: "var(--bg-2)" }}>
          <div className="page page__narrow">
            <div className="section-label">{opened}</div>
            <pre
              style={{
                margin: 0,
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                fontFamily: "var(--font-mono)",
                fontSize: 11.5,
                lineHeight: 1.6,
                color: "var(--muted)",
              }}
            >
              {text}
            </pre>
          </div>
        </div>
      ) : (
        <div className="files-empty" style={{ flex: 1 }}>
          {t("preview.hint")}
        </div>
      )}
    </div>
  );
}
