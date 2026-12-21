// tabs/TerminalTab.tsx - bagimsiz Terminal sekmesi (ConPTY), AI komutlarini da isler.
import { useEffect, useRef, useState } from "react";
import { ideIslendi, ideIslendiMi, ideKuyrukAl, type IdeOlay } from "../ide-bus";
import { TerminalView } from "../terminal";

export function TerminalTab(props: { t: (k: string) => string; shell: string; aktif: boolean }) {
  const [nesil, setNesil] = useState(0);
  const gonderRef = useRef<((data: string) => void) | null>(null);
  const bekleyen = useRef<string[]>([]);

  useEffect(() => {
    const isle = (o: IdeOlay) => {
      if (ideIslendiMi(o.id)) return;
      ideIslendi(o.id);
      if (o.tip === "command" && o.command) {
        const d = `${o.command}\r`;
        if (gonderRef.current) gonderRef.current(d);
        else bekleyen.current.push(d);
      }
    };
    const dinle = (e: Event) => isle((e as CustomEvent<IdeOlay>).detail);
    const yeniden = () => setNesil((n) => n + 1);
    window.addEventListener("sakai:ide-event", dinle);
    window.addEventListener("sakai:terminal-restart", yeniden);
    for (const o of ideKuyrukAl()) isle(o);
    return () => {
      window.removeEventListener("sakai:ide-event", dinle);
      window.removeEventListener("sakai:terminal-restart", yeniden);
    };
  }, []);

  const kok = localStorage.getItem("sakai_klasor") ?? "";

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg">
      <TerminalView
        id="sakai-sekme-term"
        shell={props.shell}
        nesil={nesil}
        cwd={kok || undefined}
        aktif={props.aktif}
        onReady={(gonder) => {
          gonderRef.current = gonder;
          const b = bekleyen.current.splice(0);
          for (const d of b) gonder(d);
        }}
        onRestart={() => setNesil((n) => n + 1)}
        t={props.t}
      />
    </div>
  );
}
