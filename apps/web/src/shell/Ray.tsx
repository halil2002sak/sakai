// shell/Ray.tsx - sade sol aktivite cubugu: Home, AI Chat, IDE, Studio, Browser, Settings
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

export function Ray({ aktif, ai, onOpen, t, tabs = true }: {
  aktif: SekmeKind | undefined;
  ai: boolean;
  onOpen: (k: SekmeKind) => void;
  t: (k: string) => string;
  tabs?: boolean;
}) {
  const all: { kind: SekmeKind; icon: ReactNode; label: string }[] = [
    { kind: "home", icon: <HomeIcon size="sm" />, label: t("tab.home") },
    { kind: "chat", icon: <MessageSquareIcon size="sm" />, label: t("tab.chat") },
    { kind: "ide", icon: <CodeIcon size="sm" />, label: t("tab.ide") },
    { kind: "studio", icon: <PaletteIcon size="sm" />, label: t("tab.studio") },
    { kind: "browser", icon: <GlobeIcon size="sm" />, label: t("tab.browser") },
    { kind: "settings", icon: <SettingsIcon size="sm" />, label: t("tab.settings") },
  ];
  const items = all.filter((x) => ai || x.kind !== "chat");

  return (
    <nav
      className={cn(
        "col-start-1 row-start-2 flex flex-col items-center gap-0.5 border-r border-border bg-bg py-1.5 [-webkit-app-region:no-drag]",
        tabs ? "row-span-2" : "row-span-1",
      )}
      aria-label="Uygulamalar"
    >
      {items.map((x) => {
        const secili = aktif === x.kind;
        return (
          <button
            key={x.kind}
            type="button"
            className={cn(
              "relative grid size-8 place-items-center rounded-md text-muted transition-colors hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              secili && "text-text",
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
