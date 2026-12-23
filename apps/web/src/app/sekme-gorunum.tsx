// app/sekme-gorunum.tsx - dis sekme basligi ve ikonu.
import type { ReactNode } from "react";
import {
  BookOpenIcon,
  CpuIcon,
  FileIcon,
  FolderIcon,
  GlobeIcon,
  Grid2x2Icon,
  HistoryIcon,
  ImageIcon,
  KeyIcon,
  MessageSquareIcon,
  PaletteIcon,
  SettingsIcon,
  TerminalIcon,
  UserIcon,
} from "monocolor/react";
import { grupPaneGecerliMi, paneEtiket, paneIkon } from "../tabs/GrupTab";
import type { Sekme } from "../tabs";
import type { ThreadSatir } from "../api";
import { hostOf, type TarayiciSekme } from "./yardimci";

export type SekmeGorunumCtx = {
  t: (k: string) => string;
  threads: ThreadSatir[];
  editorDosyalar: { path: string; ad: string }[];
  aktifEditorPath: string;
  onizlemeDosyalar: { path: string; ad: string }[];
  aktifOnizlemePath: string;
  tarayiciSekmeler: TarayiciSekme[];
  aktifTarayiciId: string;
};

export function sekmeBaslikHesapla(s: Sekme, ctx: SekmeGorunumCtx): string {
  const { t } = ctx;
  if (s.tur === "chat") return ctx.threads.find((x) => x.id === s.threadId)?.title || t("tab.chat");
  if (s.tur === "sessions") return t("tab.sessions");
  if (s.tur === "group") {
    const ps = s.panes ?? [];
    if (!ps.length) return t("tab.blank");
    if (ps.length === 1 && grupPaneGecerliMi(ps[0]!.tur) && ps[0]!.tur !== "empty") {
      return paneEtiket(ps[0]!.tur, t);
    }
    return t("tab.group");
  }
  if (s.tur === "files") return t("tab.files");
  if (s.tur === "editor") {
    const f = ctx.editorDosyalar.find((x) => x.path === ctx.aktifEditorPath);
    return f?.ad || t("tab.editor");
  }
  if (s.tur === "preview") {
    const f = ctx.onizlemeDosyalar.find((x) => x.path === ctx.aktifOnizlemePath);
    return f?.ad || t("tab.preview");
  }
  if (s.tur === "terminal") return t("tab.terminal");
  if (s.tur === "studio") return t("tab.studio");
  if (s.tur === "browser") {
    const tb = ctx.tarayiciSekmeler.find((x) => x.id === ctx.aktifTarayiciId);
    const p = tb?.panes.find((x) => x.id === tb.aktifPaneId) ?? tb?.panes[0];
    return p?.ad || (p?.url ? hostOf(p.url) : "") || t("tab.browser");
  }
  if (s.tur === "models") return t("tab.models");
  if (s.tur === "api") return t("tab.api");
  if (s.tur === "profile") return t("tab.profile");
  if (s.tur === "docs") return t("tab.docs");
  if (s.tur === "logs") return t("tab.logs");
  return t("tab.settings");
}

export function sekmeIkonu(s: Sekme): ReactNode {
  if (s.tur === "chat") return <MessageSquareIcon size="xs" />;
  if (s.tur === "sessions") return <MessageSquareIcon size="xs" />;
  if (s.tur === "group") {
    const ps = s.panes ?? [];
    if (ps.length === 1 && grupPaneGecerliMi(ps[0]!.tur) && ps[0]!.tur !== "empty") return paneIkon(ps[0]!.tur);
    return <Grid2x2Icon size="xs" />;
  }
  if (s.tur === "files") return <FolderIcon size="xs" />;
  if (s.tur === "editor") return <FileIcon size="xs" />;
  if (s.tur === "preview") return <ImageIcon size="xs" />;
  if (s.tur === "terminal") return <TerminalIcon size="xs" />;
  if (s.tur === "studio") return <PaletteIcon size="xs" />;
  if (s.tur === "browser") return <GlobeIcon size="xs" />;
  if (s.tur === "models") return <CpuIcon size="xs" />;
  if (s.tur === "api") return <KeyIcon size="xs" />;
  if (s.tur === "profile") return <UserIcon size="xs" />;
  if (s.tur === "docs") return <BookOpenIcon size="xs" />;
  if (s.tur === "logs") return <HistoryIcon size="xs" />;
  return <SettingsIcon size="xs" />;
}
