import {
  Eye,
  FileText,
  FolderOpen,
  Globe,
  History,
  House,
  Lock,
  MessageSquare,
  Palette,
  Settings,
  Terminal,
  Video,
} from "lucide-react";
import { CaptureApp } from "./CaptureApp";
import { ChatApp } from "./ChatApp";
import { FilesApp } from "./FilesApp";
import { HomeApp } from "./HomeApp";
import { TerminalApp } from "./TerminalApp";
import { PlaceholderApp } from "./PlaceholderApp";
import { SettingsApp } from "./SettingsApp";
import type { AppModuleDef, AppProps } from "./types";

function make(id: string, icon: AppModuleDef["icon"], titleKey: string, descriptionKey: string): AppModuleDef {
  const module: AppModuleDef = {
    id,
    icon,
    titleKey,
    descriptionKey,
    component: (props: AppProps) => <PlaceholderApp {...props} module={module} />,
  };
  return module;
}

export const APP_MODULES: AppModuleDef[] = [
  { id: "home", icon: House, titleKey: "module.home.title", descriptionKey: "module.home.desc", component: HomeApp },
  { id: "chat", icon: MessageSquare, titleKey: "module.chat.title", descriptionKey: "module.chat.desc", component: ChatApp },
  make("browser", Globe, "module.browser.title", "module.browser.desc"),
  { id: "terminal", icon: Terminal, titleKey: "module.terminal.title", descriptionKey: "module.terminal.desc", component: TerminalApp },
  { id: "files", icon: FolderOpen, titleKey: "module.files.title", descriptionKey: "module.files.desc", component: FilesApp },
  make("editor", FileText, "module.editor.title", "module.editor.desc"),
  { id: "capture", icon: Video, titleKey: "module.capture.title", descriptionKey: "module.capture.desc", component: CaptureApp },
  make("studio", Palette, "module.studio.title", "module.studio.desc"),
  make("vault", Lock, "module.vault.title", "module.vault.desc"),
  make("preview", Eye, "module.preview.title", "module.preview.desc"),
  make("logs", History, "module.logs.title", "module.logs.desc"),
  { id: "settings", icon: Settings, titleKey: "module.settings.title", descriptionKey: "module.settings.desc", component: SettingsApp },
];

const byId = new Map(APP_MODULES.map((module) => [module.id, module]));

export function getModule(id: string): AppModuleDef | undefined {
  return byId.get(id);
}

