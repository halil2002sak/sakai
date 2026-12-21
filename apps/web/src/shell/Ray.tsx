// shell/Ray.tsx - sol aktivite cubugu (VS Code tarzi): Home, AI Chat, IDE, Studio, Browser, Settings
import type { ReactNode } from "react";
import {
  cn,
  CodeIcon,
  GlobeIcon,
  HomeIcon,
  MessageSquareIcon,
  PaletteIcon,
  SettingsIcon,
} from "monocolor/react";
import type { SekmeKind } from "./types";

export function Ray({ aktif, ai, onOpen, t }: {
  aktif: SekmeKind | undefined;
  ai: boolean;
  onOpen: (k: SekmeKind) => void;
  t: (k: string) => string;
}) {
  const all: { kind: SekmeKind; icon: ReactNode; label: string }[] = [
    { kind: "home", icon: <HomeIcon size="md" />, label: t("tab.home") },
    { kind: "chat", icon: <MessageSquareIcon size="md" />, label: t("tab.chat") },
    { kind: "ide", icon: <CodeIcon size="md" />, label: t("tab.ide") },
    { kind: "studio", icon: <PaletteIcon size="md" />, label: t("tab.studio") },
    { kind: "browser", icon: <GlobeIcon size="md" />, label: t("tab.browser") },
    { kind: "settings", icon: <SettingsIcon size="md" />, label: t("tab.settings") },
  ];
  const items = all.filter((x) => ai || x.kind !== "chat");

  return (
    <nav
      className="col-start-1 row-span-2 row-start-2 flex flex-col items-center gap-0.5 border-r border-border bg-surface py-1.5 [-webkit-app-region:no-drag]"
      aria-label="Uygulamalar"
    >
      {items.map((x) => {
        const secili = aktif === x.kind;
        return (
          <button
            key={x.kind}
            type="button"
            className={cn(
              "relative grid size-9 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              secili && "text-text hover:bg-surface-2 hover:text-text",
            )}
            data-on={secili ? 1 : 0}
            title={x.label}
            aria-label={x.label}
            onClick={() => onOpen(x.kind)}
          >
            {secili && <span className="absolute -left-1.5 bottom-2 top-2 w-0.5 rounded-full bg-accent" />}
            {x.icon}
          </button>
        );
      })}
    </nav>
  );
}
