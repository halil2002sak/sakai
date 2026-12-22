// shell/komutlar.ts - komut paleti (Ctrl+K) girdileri
import type { Komut } from "../palette";
import type { AyarBolum } from "../settings";
import type { Dil } from "../i18n";
import type { PanelKind } from "../canvas-state";

export type KomutCtx = {
  t: (k: string) => string;
  dil: Dil;
  model: string;
  models: { ref: string }[];
  yeniSohbet: () => void;
  ayarAc: (bolum: AyarBolum) => void;
  openModels: () => void;
  openApi: () => void;
  openProfile: () => void;
  openDocs: () => void;
  openGroup: (anahtar: string) => void;
  panelAc: (kind: PanelKind) => void;
  setInfoAcik: (v: boolean) => void;
  setOlaylar: (f: (o: string[]) => string[]) => void;
  setModel: (ref: string) => void;
  dilSec: (d: Dil) => void;
};

export function buildCommands(c: KomutCtx): Komut[] {
  const { t } = c;
  const liste: Komut[] = [
    { id: "chat", label: t("tab.newChat"), run: c.yeniSohbet },
    { id: "group-kod", label: `${t("tab.group")}: ${t("grup.tpl.kod")}`, hint: t("grup.tpl.kodDesc"), run: () => c.openGroup("kod") },
    { id: "group-arastirma", label: `${t("tab.group")}: ${t("grup.tpl.arastirma")}`, hint: t("grup.tpl.arastirmaDesc"), run: () => c.openGroup("arastirma") },
    { id: "group-sohbet", label: `${t("tab.group")}: ${t("grup.tpl.sohbet")}`, hint: t("grup.tpl.sohbetDesc"), run: () => c.openGroup("sohbet") },
    { id: "group-bos", label: `${t("tab.group")}: ${t("grup.tpl.bos")}`, hint: t("grup.tpl.bosDesc"), run: () => c.openGroup("bos") },
    { id: "sessions", label: t("tab.sessions"), run: () => c.panelAc("sessions") },
    { id: "ide", label: t("tab.ide"), run: () => c.panelAc("ide") },
    { id: "studio", label: t("tab.studio"), run: () => c.panelAc("studio") },
    { id: "browser", label: t("tab.browser"), run: () => c.panelAc("browser") },
    { id: "logs", label: t("tab.logs"), run: () => c.panelAc("logs") },
    { id: "models", label: t("cmd.models"), hint: `${c.models.length}`, run: c.openModels },
    { id: "engine", label: t("engine.title"), run: c.openModels },
    { id: "appearance", label: t("theme.title"), run: () => c.ayarAc("appearance") },
    { id: "settings", label: t("cmd.settings"), run: () => c.ayarAc("general") },
    { id: "profile", label: t("profile.title"), run: c.openProfile },
    { id: "api", label: t("tab.api"), run: c.openApi },
    { id: "docs", label: t("tab.docs"), run: c.openDocs },
    { id: "info", label: t("info.shortcuts"), run: () => c.setInfoAcik(true) },
    { id: "clear", label: t("cmd.clearLog"), run: () => c.setOlaylar(() => []) },
    { id: "model-auto", label: `${t("cmd.model")} ${t("models.auto")}`, hint: c.model === "auto" ? "?" : "", run: () => c.setModel("auto") },
  ];
  for (const m of c.models.slice(0, 20)) {
    liste.push({ id: `model-${m.ref}`, label: `${t("cmd.model")} ${m.ref}`, hint: c.model === m.ref ? "?" : "", run: () => c.setModel(m.ref) });
  }
  liste.push({ id: "lang-en", label: `${t("cmd.lang")} English`, hint: c.dil === "en" ? "?" : "", run: () => c.dilSec("en") });
  liste.push({ id: "lang-tr", label: `${t("cmd.lang")} Türkçe`, hint: c.dil === "tr" ? "?" : "", run: () => c.dilSec("tr") });
  return liste;
}
