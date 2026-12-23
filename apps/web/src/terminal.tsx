import { useEffect, useRef, useState } from "react";
import { Button } from "monocolor/react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { winApi } from "./win";

let termSayac = 0;

function renk(ad: string, yedek: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(ad).trim();
  return v || yedek;
}

export function TerminalView(props: {
  id: string;
  shell: string;
  nesil: number;
  aktif: boolean;
  cwd?: string;
  onReady?: (gonder: (data: string) => void) => void;
  onRestart: () => void;
  t: (k: string) => string;
}) {
  const kapRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const [cikti, setCikti] = useState<number | null>(null);

  useEffect(() => {
    const kap = kapRef.current;
    if (!kap) return;
    const api = winApi();
    if (!api) {
      kap.textContent = props.t("terminal.desktopOnly");
      return;
    }

    termSayac += 1;
    const oturum = `${props.id}#${termSayac}`;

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

    api.term.create(oturum, term.cols, term.rows, props.shell, props.cwd);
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

    const disKomut = (e: Event) => {
      const det = (e as CustomEvent<{ id?: string; data?: string }>).detail;
      if (det?.id === props.id && typeof det.data === "string") {
        api.term.input(oturum, det.data);
        term.focus();
      }
    };
    window.addEventListener("sakai:terminal-input", disKomut);
    props.onReady?.((data: string) => {
      api.term.input(oturum, data);
      term.focus();
    });

    const ro = new ResizeObserver(() => {
      try { fit.fit(); } catch { /* kucuk gecis */ }
    });
    ro.observe(kap);
    term.focus();

    return () => {
      ro.disconnect();
      window.removeEventListener("sakai:terminal-input", disKomut);
      boyut.dispose();
      yaz.dispose();
      offData();
      offExit();
      api.term.kill(oturum);
      term.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.id, props.shell, props.nesil, props.cwd]);

  useEffect(() => {
    if (!props.aktif) return;
    try { fitRef.current?.fit(); } catch { /* kucuk gecis */ }
    termRef.current?.focus();
  }, [props.aktif, props.shell]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={kapRef}
        className="min-h-0 flex-1 overflow-hidden bg-bg [&_.xterm]:h-full [&_.xterm]:pb-2 [&_.xterm]:pl-3 [&_.xterm]:pr-3 [&_.xterm]:pt-2.5"
      />
      {cikti !== null && (
        <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2.5 rounded-lg border border-border-strong bg-surface-2 px-3 py-2 text-[11.5px] text-muted">
          <span>{props.t("terminal.exited")}</span>
          <Button variant="outline" size="sm" onClick={props.onRestart}>
            {props.t("terminal.restart")}
          </Button>
        </div>
      )}
    </div>
  );
}
