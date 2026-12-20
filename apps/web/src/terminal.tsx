// terminal.tsx - ConPTY uzerinden gercek kabuk + xterm gorunumu
import { useEffect, useRef, useState } from "react";

import { Btn } from "./ui";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { winApi } from "./win";

function renk(ad: string, yedek: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(ad).trim();
  return v || yedek;
}

export function TerminalView(props: {
  id: string;
  shell: string;
  nesil: number;
  aktif: boolean;
  onRestart: () => void;
  t: (k: string) => string;
}) {
  const kapRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const sayacRef = useRef(0);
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
    try { fit.fit(); } catch { /* gizli panel / kucuk gecis */ }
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
  }, [props.id, props.shell, props.nesil]);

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
          <Btn onClick={props.onRestart}>
            {props.t("terminal.restart")}
          </Btn>
        </div>
      )}
    </div>
  );
}
