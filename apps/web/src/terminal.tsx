// terminal.tsx - ConPTY uzerinden gercek kabuk + xterm gorunumu
import { useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { winApi } from "./win";

function renk(ad: string, yedek: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(ad).trim();
  return v || yedek;
}

export function TerminalView(props: { id: string; aktif: boolean; t: (k: string) => string }) {
  const kapRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const [nesil, setNesil] = useState(0);
  const [cikti, setCikti] = useState<number | null>(null);

  useEffect(() => {
    const kap = kapRef.current;
    if (!kap) return;
    const api = winApi();
    if (!api) {
      kap.textContent = props.t("terminal.desktopOnly");
      return;
    }

    setCikti(null);
    const term = new Terminal({
      fontFamily: 'Cascadia Code, Consolas, "Courier New", monospace',
      fontSize: 12.5,
      lineHeight: 1.2,
      cursorBlink: true,
      scrollback: 5000,
      theme: {
        background: renk("--bg", "#050505"),
        foreground: renk("--text", "#ececef"),
        cursor: renk("--text", "#ececef"),
        selectionBackground: renk("--accent-soft", "#2a2a33"),
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(kap);
    fit.fit();
    termRef.current = term;
    fitRef.current = fit;

    api.term.create(props.id, term.cols, term.rows);
    const offData = api.term.onData((id, data) => {
      if (id === props.id) term.write(data);
    });
    const offExit = api.term.onExit((id, code) => {
      if (id !== props.id) return;
      term.write(`\r\n${code >= 0 ? `[exit ${code}]` : "[closed]"}\r\n`);
      setCikti(code);
    });
    const yaz = term.onData((data) => api.term.input(props.id, data));
    const boyut = term.onResize(({ cols, rows }) => api.term.resize(props.id, cols, rows));

    const ro = new ResizeObserver(() => {
      try {
        fit.fit();
      } catch {
        /* kucuk gecis */
      }
    });
    ro.observe(kap);
    term.focus();

    return () => {
      ro.disconnect();
      boyut.dispose();
      yaz.dispose();
      offData();
      offExit();
      api.term.kill(props.id);
      term.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.id, nesil]);

  useEffect(() => {
    if (!props.aktif) return;
    try {
      fitRef.current?.fit();
    } catch {
      /* kucuk gecis */
    }
    termRef.current?.focus();
  }, [props.aktif]);

  return (
    <div className="terminal-govde">
      <div className="terminal-kap" ref={kapRef} />
      {cikti !== null && (
        <div className="terminal-alt">
          <span>{props.t("terminal.exited")}</span>
          <button type="button" className="sayfa-btn" onClick={() => setNesil((n) => n + 1)}>
            {props.t("terminal.restart")}
          </button>
        </div>
      )}
    </div>
  );
}
