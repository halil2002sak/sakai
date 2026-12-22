// tabs/TerminalTab.tsx - bagimsiz Terminal sekmesi (ConPTY): kendi ic sekmeleri (oturumlar) ile.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { PaneKabuk } from "./pane-kabuk";
import { createPortal } from "react-dom";
import { PlusIcon, TerminalIcon, XIcon } from "monocolor/react";
import { ideIslendi, ideIslendiMi, ideKuyrukAl, type IdeOlay } from "../ide-bus";
import { TerminalView } from "../terminal";
import { Secim } from "../ui";
import {
  terminalAbone,
  terminalDurumAl,
  terminalDurumYaz,
  yeniTermOturumId,
  type TermOturum,
} from "../terminal-sessions";

export function TerminalTab(props: {
  t: (k: string) => string;
  shell: string;
  shells: { id: string; ad: string }[];
  onShell: (v: string) => void;
  aktif: boolean;
  gomulu?: boolean;
  baslik?: ReactNode;
  kapat?: ReactNode;
  paneKey?: string;
}) {
  const storeKey = props.paneKey ?? "legacy-terminal";
  const durum = useSyncExternalStore(
    terminalAbone,
    () => terminalDurumAl(storeKey, props.shell),
    () => terminalDurumAl(storeKey, props.shell),
  );
  const { oturumlar, aktifId } = durum;
  const setOturumlar = (f: (l: TermOturum[]) => TermOturum[]) => {
    const guncel = terminalDurumAl(storeKey, props.shell);
    terminalDurumYaz(storeKey, { ...guncel, oturumlar: f(guncel.oturumlar) });
  };
  const setAktifId = (id: string) => {
    const guncel = terminalDurumAl(storeKey, props.shell);
    terminalDurumYaz(storeKey, { ...guncel, aktifId: id });
  };
  const [ustHedef, setUstHedef] = useState<HTMLElement | null>(null);
  const gonderlerRef = useRef<Map<string, (data: string) => void>>(new Map());
  const bekleyen = useRef<string[]>([]);
  const aktifIdRef = useRef(aktifId);
  aktifIdRef.current = aktifId;

  const kabukAdi = (id: string) => props.shells.find((s) => s.id === id)?.ad ?? props.t("tab.terminal");

  useEffect(() => {
    if (props.gomulu) {
      setUstHedef(null);
      return;
    }
    const goster = props.aktif !== false;
    setUstHedef(goster ? document.getElementById("sakai-terminal-ust") : null);
  }, [props.aktif, props.gomulu]);

  useEffect(() => {
    const dinle = (e: Event) => {
      const d = (e as CustomEvent<{ paneKey?: string; command?: string }>).detail;
      if (!d?.command) return;
      if ((props.paneKey ?? "legacy-terminal") !== d.paneKey) return;
      const veri = `${d.command}\r`;
      const gonder = gonderlerRef.current.get(aktifIdRef.current) ?? gonderlerRef.current.values().next().value;
      if (gonder) gonder(veri);
      else bekleyen.current.push(veri);
    };
    window.addEventListener("sakai:term-komut", dinle);
    return () => window.removeEventListener("sakai:term-komut", dinle);
  }, [props.paneKey]);

  useEffect(() => {
    const isle = (o: IdeOlay) => {
      if (ideIslendiMi(o.id)) return;
      ideIslendi(o.id);
      if (o.tip === "command" && o.command) {
        const d = `${o.command}\r`;
        const gonder = gonderlerRef.current.get(aktifIdRef.current) ?? gonderlerRef.current.values().next().value;
        if (gonder) gonder(d);
        else bekleyen.current.push(d);
      }
    };
    const dinle = (e: Event) => isle((e as CustomEvent<IdeOlay>).detail);
    const yeniden = () => {
      const hedef = aktifIdRef.current;
      setOturumlar((l) => l.map((x) => (x.id === hedef ? { ...x, nesil: x.nesil + 1 } : x)));
    };
    window.addEventListener("sakai:ide-event", dinle);
    window.addEventListener("sakai:terminal-restart", yeniden);
    for (const o of ideKuyrukAl()) isle(o);
    return () => {
      window.removeEventListener("sakai:ide-event", dinle);
      window.removeEventListener("sakai:terminal-restart", yeniden);
    };
  }, []);

  function yeniAc() {
    const yeni: TermOturum = { id: yeniTermOturumId(), shell: props.shell, nesil: 0 };
    setOturumlar((l) => [...l, yeni]);
    setAktifId(yeni.id);
  }

  function kapat(id: string) {
    const guncel = terminalDurumAl(storeKey, props.shell);
    let oturumlarYeni: TermOturum[];
    let aktifYeni = guncel.aktifId;
    if (guncel.oturumlar.length <= 1) {
      const yeni: TermOturum = { id: yeniTermOturumId(), shell: props.shell, nesil: 0 };
      oturumlarYeni = [yeni];
      aktifYeni = yeni.id;
    } else {
      const idx = guncel.oturumlar.findIndex((x) => x.id === id);
      oturumlarYeni = guncel.oturumlar.filter((x) => x.id !== id);
      if (id === aktifIdRef.current) {
        const yeniAktif = oturumlarYeni[Math.min(idx, oturumlarYeni.length - 1)] ?? oturumlarYeni[0]!;
        aktifYeni = yeniAktif.id;
      }
    }
    gonderlerRef.current.delete(id);
    terminalDurumYaz(storeKey, { oturumlar: oturumlarYeni, aktifId: aktifYeni });
  }

  const etiketler = useMemo(() => {
    const sayim: Record<string, number> = {};
    const toplam: Record<string, number> = {};
    for (const o of oturumlar) toplam[o.shell] = (toplam[o.shell] ?? 0) + 1;
    return oturumlar.map((o) => {
      sayim[o.shell] = (sayim[o.shell] ?? 0) + 1;
      const ad = kabukAdi(o.shell);
      return (toplam[o.shell] ?? 0) > 1 ? `${ad} ${sayim[o.shell]}` : ad;
    });
  }, [oturumlar, props.shells, props.t]);

  const kok = localStorage.getItem("sakai_klasor") ?? "";

  const cubuk = (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <TerminalIcon size="xs" className="mr-1 shrink-0 text-faint" />
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        {oturumlar.map((o, i) => {
          const secili = o.id === aktifId;
          return (
            <div
              key={o.id}
              draggable={Boolean(props.paneKey)}
              onDragStart={(e) => {
                if (!props.paneKey) return;
                e.dataTransfer.setData("text/sakai-term-tab", JSON.stringify({ paneKey: props.paneKey, id: o.id }));
                e.dataTransfer.effectAllowed = "move";
              }}
              className={`group flex h-7 shrink-0 items-center gap-1 rounded-md border px-2 text-[11.5px] transition-colors ${
                secili
                  ? "border-border bg-bg-2 text-text"
                  : "border-transparent text-muted hover:bg-surface-2 hover:text-text"
              }`}
            >
              <button
                type="button"
                onClick={() => setAktifId(o.id)}
                className="min-w-0 max-w-[160px] truncate text-left"
                title={etiketler[i]}
              >
                {etiketler[i]}
              </button>
              <button
                type="button"
                title={props.t("terminal.close")}
                aria-label={props.t("terminal.close")}
                onClick={() => kapat(o.id)}
                className={`grid size-4 shrink-0 place-items-center rounded transition-colors hover:bg-surface-2 hover:text-text ${
                  secili ? "opacity-70" : "opacity-0 group-hover:opacity-70"
                }`}
              >
                <XIcon size={10} />
              </button>
            </div>
          );
        })}
        <button
          type="button"
          title={props.t("terminal.new")}
          aria-label={props.t("terminal.new")}
          onClick={yeniAc}
          className="grid size-7 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text"
        >
          <PlusIcon size="sm" />
        </button>
      </div>
      {props.shells.length > 0 && (
        <Secim
          value={props.shell}
          options={props.shells.map((sh) => ({ value: sh.id, label: sh.ad }))}
          onChange={props.onShell}
          title={props.t("terminal.shell")}
          label={props.t("terminal.shell")}
          className="shrink-0 text-muted"
        />
      )}
    </div>
  );

  if (props.gomulu) {
    return (
      <PaneKabuk
        baslik={props.baslik}
        arac={cubuk}
        kapat={props.kapat}
        icerik={
          <>
          {oturumlar.map((o) => (
            <div
              key={o.id}
              className={`min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${o.id === aktifId ? "flex" : "hidden"}`}
            >
              <TerminalView
                id={`sakai-term-${o.id}`}
                shell={o.shell}
                nesil={o.nesil}
                cwd={kok || undefined}
                aktif={props.aktif && o.id === aktifId}
                onReady={(gonder) => {
                  gonderlerRef.current.set(o.id, gonder);
                  if (o.id === aktifIdRef.current) {
                    const b = bekleyen.current.splice(0);
                    for (const d of b) gonder(d);
                  }
                }}
                onRestart={() =>
                  setOturumlar((l) => l.map((x) => (x.id === o.id ? { ...x, nesil: x.nesil + 1 } : x)))
                }
                t={props.t}
              />
            </div>
          ))}
          </>
        }
      />
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg">
      {ustHedef && createPortal(cubuk, ustHedef)}
      {oturumlar.map((o) => (
        <div
          key={o.id}
          className={`min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${o.id === aktifId ? "flex" : "hidden"}`}
        >
          <TerminalView
            id={`sakai-term-${o.id}`}
            shell={o.shell}
            nesil={o.nesil}
            cwd={kok || undefined}
            aktif={props.aktif && o.id === aktifId}
            onReady={(gonder) => {
              gonderlerRef.current.set(o.id, gonder);
              if (o.id === aktifIdRef.current) {
                const b = bekleyen.current.splice(0);
                for (const d of b) gonder(d);
              }
            }}
            onRestart={() =>
              setOturumlar((l) => l.map((x) => (x.id === o.id ? { ...x, nesil: x.nesil + 1 } : x)))
            }
            t={props.t}
          />
        </div>
      ))}
    </div>
  );
}
