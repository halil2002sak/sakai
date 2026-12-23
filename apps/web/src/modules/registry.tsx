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
import { BrowserApp } from "./BrowserApp";
import { CaptureApp } from "./CaptureApp";
import { ChatApp } from "./ChatApp";
import { EditorApp } from "./EditorApp";
import { FilesApp } from "./FilesApp";
import { PreviewApp } from "./PreviewApp";
import { LogsApp } from "./LogsApp";
import { StudioApp } from "./StudioApp";
import { VaultApp } from "./VaultApp";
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
  { id: "browser", icon: Globe, titleKey: "module.browser.title", descriptionKey: "module.browser.desc", component: BrowserApp },
  { id: "terminal", icon: Terminal, titleKey: "module.terminal.title", descriptionKey: "module.terminal.desc", component: TerminalApp },
  { id: "files", icon: FolderOpen, titleKey: "module.files.title", descriptionKey: "module.files.desc", component: FilesApp },
  { id: "editor", icon: FileText, titleKey: "module.editor.title", descriptionKey: "module.editor.desc", component: EditorApp },
  { id: "capture", icon: Video, titleKey: "module.capture.title", descriptionKey: "module.capture.desc", component: CaptureApp },
  { id: "studio", icon: Palette, titleKey: "module.studio.title", descriptionKey: "module.studio.desc", component: StudioApp },
  { id: "vault", icon: Lock, titleKey: "module.vault.title", descriptionKey: "module.vault.desc", component: VaultApp },
  { id: "preview", icon: Eye, titleKey: "module.preview.title", descriptionKey: "module.preview.desc", component: PreviewApp },
  { id: "logs", icon: History, titleKey: "module.logs.title", descriptionKey: "module.logs.desc", component: LogsApp },
  { id: "settings", icon: Settings, titleKey: "module.settings.title", descriptionKey: "module.settings.desc", component: SettingsApp },
];

const byId = new Map(APP_MODULES.map((module) => [module.id, module]));

export function getModule(id: string): AppModuleDef | undefined {
  return byId.get(id);
}

