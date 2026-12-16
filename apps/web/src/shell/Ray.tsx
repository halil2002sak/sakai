// shell/Ray.tsx - VS Code tarzı sol ikon rayı (Activity Bar): bölümlere hızlı erişim
import type { ReactNode } from "react";
import { ChatIcon, FileIcon, Globe, HomeIcon, LogIcon, PenIcon, Plug, Settings as SettingsIcon, Settings2Icon, TerminalIcon, UserIcon } from "../icons";
import type { SekmeKind } from "./types";

export function Ray({ aktif, ai, onOpen, t }: { aktif: SekmeKind | undefined; ai: boolean; onOpen: (k: SekmeKind) => void; t: (k: string) => string }) {
  const all: { kind: SekmeKind; icon: ReactNode; label: string }[] = [
    { kind: "home", icon: <HomeIcon size={17} />, label: t("home.title") },
    { kind: "chat", icon: <ChatIcon size={17} />, label: t("tab.chat") },
    { kind: "svg", icon: <PenIcon size={17} />, label: t("tab.svg") },
    { kind: "browser", icon: <Globe size={17} />, label: t("tab.browser") },
    { kind: "terminal", icon: <TerminalIcon size={17} />, label: t("tab.terminal") },
    { kind: "files", icon: <FileIcon size={17} />, label: t("tab.files") },
    { kind: "sessions", icon: <ChatIcon size={17} />, label: t("tab.sessions") },
    { kind: "logs", icon: <LogIcon size={17} />, label: t("tab.logs") },
    { kind: "api", icon: <Plug size={17} />, label: t("tab.api") },
    { kind: "profile", icon: <UserIcon size={17} />, label: t("profile.title") },
    { kind: "settings", icon: <SettingsIcon size={17} />, label: t("tab.settings") },
    { kind: "dev", icon: <Settings2Icon size={17} />, label: t("tab.dev") },
  ];
  const items = all.filter((x) => ai || !(["chat", "sessions", "logs"] as string[]).includes(x.kind));
  return (
    <nav className="kabuk-ray" aria-label="Uygulamalar">
      {items.map((x) => (
        <button key={x.kind} type="button" className="kabuk-ray-btn" data-on={aktif === x.kind ? 1 : 0} title={x.label} aria-label={x.label}
          onClick={() => onOpen(x.kind)}>
          {x.icon}
        </button>
      ))}
    </nav>
  );
}
