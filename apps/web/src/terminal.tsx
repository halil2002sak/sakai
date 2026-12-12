// terminal.tsx - gercek kabuk (Electron) + xterm gorunumu
import { useEffect, useRef } from "react";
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

  useEffect(() => {
    const kap = kapRef.current;
    if (!kap) return;
    const api = winApi();
    if (!api) {
      kap.textContent = props.t("terminal.desktopOnly");
      return;
    }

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

    api.term.create(props.id);
    const offData = api.term.onData((id, data) => {
      if (id === props.id) term.write(data);
    });
    const offExit = api.term.onExit((id, code) => {
      if (id === props.id) term.write(`\r\n[exit ${code}]\r\n`);
    });

    // kabuk echo yapmaz (/Q): yazilan karakteri yerelde goster
    const tampon = { metin: "" };
    const yaz = term.onData((data) => {
      if (data.startsWith("\x1b")) return; // ok tuslari, kisa yol
      for (const ch of data) {
        if (ch === "\r") {
          term.write("\r\n");
          api.term.input(props.id, `${tampon.metin}\r\n`);
          tampon.metin = "";
        } else if (ch === "\x7f") {
          if (tampon.metin.length) {
            tampon.metin = tampon.metin.slice(0, -1);
            term.write("\b \b");
          }
        } else if (ch === "\x03") {
          term.write("^C\r\n");
          api.term.input(props.id, "\x03");
          tampon.metin = "";
        } else if (ch >= " ") {
          tampon.metin += ch;
          term.write(ch);
        }
      }
    });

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
      yaz.dispose();
      offData();
      offExit();
      api.term.kill(props.id);
      term.dispose();
    };
  }, [props.id]);

  useEffect(() => {
    if (!props.aktif) return;
    try {
      fitRef.current?.fit();
    } catch {
      /* kucuk gecis */
    }
    termRef.current?.focus();
  }, [props.aktif]);

  return <div className="terminal-kap" ref={kapRef} />;
}
