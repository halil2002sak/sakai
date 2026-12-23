import { useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { bridge, isTauriRuntime, type ShellInfo } from "../bridge/tauri";
import { useSettings } from "../state/settings";
import type { AppProps } from "./types";

function cssVar(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function terminalTheme() {
  return {
    background: cssVar("--bg", "#000000"),
    foreground: cssVar("--text", "#f9f9f9"),
    cursor: cssVar("--accent", "#7aa7e6"),
    selectionBackground: cssVar("--surface-3", "#2b2b2b"),
    black: "#141414",
    brightBlack: cssVar("--faint", "#737373"),
  };
}

export function TerminalApp({ workspaceId, paneTabId }: AppProps) {
  const { t, config } = useSettings();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const [shells, setShells] = useState<ShellInfo[]>([]);
  const [shell, setShell] = useState(config.shell || "pwsh");
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);
  const messageRef = useRef(t);
  messageRef.current = t;

  useEffect(() => {
    void bridge.term
      .shells()
      .then((list) => {
        setShells(list);
        setShell((current) => (list.some((item) => item.id === current) ? current : (list[0]?.id ?? "cmd")));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isTauriRuntime || !containerRef.current) return;
    const sessionId = `${workspaceId}:${paneTabId}`;
    let disposed = false;
    const unlisteners: Array<() => void> = [];
    setError("");
    setConnected(false);

    const terminal = new Terminal({
      fontFamily: cssVar("--font-mono", "Consolas, monospace"),
      fontSize: 12.5,
      lineHeight: 1.15,
      cursorBlink: true,
      theme: terminalTheme(),
      scrollback: 5000,
    });
    const fit = new FitAddon();
    terminal.loadAddon(fit);
    terminal.open(containerRef.current);
    terminalRef.current = terminal;

    const fitAndResize = () => {
      try {
        fit.fit();
        if (!disposed) void bridge.term.resize(sessionId, terminal.cols, terminal.rows).catch(() => {});
      } catch {
        /* container not visible */
      }
    };

    void (async () => {
      try {
        const dataOff = await bridge.term.onData((event) => {
          if (event.id === sessionId) terminal.write(event.data);
        });
        const exitOff = await bridge.term.onExit((event) => {
          if (event.id !== sessionId) return;
          setConnected(false);
          terminal.write(`\r\n\x1b[90m${messageRef.current("terminal.exit")}\x1b[0m\r\n`);
        });
        if (disposed) {
          dataOff();
          exitOff();
          return;
        }
        unlisteners.push(dataOff, exitOff);
        fit.fit();
        await bridge.term.create(sessionId, shell, terminal.cols, terminal.rows);
        if (disposed) return;
        setConnected(true);
        terminal.focus();
      } catch (err) {
        if (!disposed) setError(err instanceof Error ? err.message : String(err));
      }
    })();

    const inputOff = terminal.onData((data) => {
      void bridge.term.write(sessionId, data).catch(() => {});
    });
    const resizeOff = terminal.onResize(({ cols, rows }) => {
      if (!disposed) void bridge.term.resize(sessionId, cols, rows).catch(() => {});
    });

    const observer = new ResizeObserver(() => fitAndResize());
    observer.observe(containerRef.current);
    fitAndResize();

    return () => {
      disposed = true;
      observer.disconnect();
      inputOff.dispose();
      resizeOff.dispose();
      for (const off of unlisteners) off();
      terminal.dispose();
      terminalRef.current = null;
      void bridge.term.close(sessionId).catch(() => {});
    };
  }, [workspaceId, paneTabId, shell]);

  return (
    <div className="terminal-app">
      <div className="terminal-app__bar">
        <span style={{ color: "var(--faint)", fontSize: 10.5 }}>{t("terminal.shell")}</span>
        <select
          className="input"
          style={{ width: 170, height: 24, fontSize: 11 }}
          value={shell}
          onChange={(event) => setShell(event.target.value)}
        >
          {shells.length === 0 ? (
            <option value={shell}>{shell}</option>
          ) : (
            shells.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))
          )}
        </select>
        <span style={{ marginLeft: "auto", color: connected ? "var(--ok)" : "var(--faint)", fontSize: 10.5 }}>
          {connected ? "●" : "○"} {isTauriRuntime ? (connected ? t("status.ready") : t("terminal.connect")) : t("status.offline")}
        </span>
      </div>
      {isTauriRuntime ? (
        <div className="terminal-app__host" ref={containerRef} />
      ) : (
        <div className="placeholder">
          <div className="placeholder__title">{t("module.terminal.title")}</div>
          <div className="placeholder__text">{t("terminal.desktopOnly")}</div>
        </div>
      )}
      {error && <div className="files-banner" data-tone="bad">{error}</div>}
    </div>
  );
}
