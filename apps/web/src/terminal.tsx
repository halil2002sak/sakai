// terminal.tsx - ConPTY uzerinden gercek kabuk + xterm gorunumu
import { useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { RotateCw } from "./icons";
import { winApi, type ShellDef } from "./win";

function renk(ad: string, yedek: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(ad).trim();
  return v || yedek;
}

export function TerminalView(props: {
  id: string;
  shell: string;
  shells: ShellDef[];
  aktif: boolean;
  onShell: (id: string) => void;
  t: (k: string) => string;
}) {
  const kapRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const sayacRef = useRef(0);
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

    sayacRef.current += 1;
    const oturum = `${props.id}#${sayacRef.current}`;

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

    api.term.create(oturum, term.cols, term.rows, props.shell);
    const offData = api.term.onData((id, data) => {
      if (id === oturum) term.write(data);
    });
    const offExit = api.term.onExit((id, code) => {
      if (id !== oturum) return;
      term.write(`\r\n${code >= 0 ? `[exit ${code}]` : "[closed]"}\r\n`);
      setCikti(code);
    });
    const yaz = term.onData((data) => api.term.input(oturum, data));
    const boyut = term.onResize(({ cols, rows }) => api.term.resize(oturum, cols, rows));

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
      api.term.kill(oturum);
      term.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.id, props.shell, nesil]);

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
      {props.shells.length > 0 && (
        <div className="terminal-ust">
          <select
            className="terminal-sec"
            value={props.shell}
            onChange={(e) => props.onShell(e.target.value)}
            title={props.t("terminal.shell")}
          >
            {props.shells.map((s) => (
              <option key={s.id} value={s.id}>
                {s.ad}
              </option>
            ))}
          </select>
          <button
            type="button"
            title={props.t("terminal.restart")}
            onClick={() => setNesil((n) => n + 1)}
          >
            <RotateCw size={13} />
          </button>
        </div>
      )}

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
