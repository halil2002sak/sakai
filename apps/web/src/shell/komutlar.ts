// shell/komutlar.ts - komut paleti (Ctrl+K) girdileri (saf liste üretimi)
import type { Komut } from "../palette";
import type { AyarBolum } from "../settings";
import type { Dil } from "../i18n";

export type KomutCtx = {
  t: (k: string) => string;
  dil: Dil;
  model: string;
  models: { ref: string }[];
  yeniSohbet: () => void;
  ayarAc: (bolum: AyarBolum) => void;
  sekmeAc: (kind: "chat" | "settings" | "browser" | "logs" | "terminal" | "files" | "svg") => void;
  setInfoAcik: (v: boolean) => void;
  setOlaylar: (f: (o: string[]) => string[]) => void;
  setModel: (ref: string) => void;
  dilSec: (d: Dil) => void;
};

/** Uygulama komutlarını (kabuk) üretir. */
export function buildCommands(c: KomutCtx): Komut[] {
  const { t } = c;
  const liste: Komut[] = [
    { id: "chat", label: t("cmd.newChat"), run: c.yeniSohbet },
    { id: "models", label: t("cmd.models"), hint: `${c.models.length}`, run: () => c.ayarAc("models") },
    { id: "appearance", label: t("theme.title"), run: () => c.ayarAc("appearance") },
    { id: "connections", label: t("cmd.connections"), run: () => c.ayarAc("connections") },
    { id: "settings", label: t("cmd.settings"), run: () => c.ayarAc("general") },
    { id: "profile", label: t("profile.title"), run: () => c.ayarAc("account") },
    { id: "browser", label: t("tab.browser"), run: () => c.sekmeAc("browser") },
    { id: "terminal", label: t("tab.terminal"), run: () => c.sekmeAc("terminal") },
    { id: "files", label: t("tab.files"), run: () => c.sekmeAc("files") },
    { id: "sessions", label: t("session.list"), run: () => c.sekmeAc("chat") },
    { id: "log", label: t("cmd.log"), run: () => c.sekmeAc("logs") },
    { id: "api", label: t("tab.api"), run: () => c.ayarAc("api") },
    { id: "info", label: t("info.shortcuts"), run: () => c.setInfoAcik(true) },
    { id: "clear", label: t("cmd.clearLog"), run: () => c.setOlaylar(() => []) },
    { id: "model-auto", label: `${t("cmd.model")} ${t("models.auto")}`, hint: c.model === "auto" ? "●" : "", run: () => c.setModel("auto") },
  ];
  for (const m of c.models.slice(0, 20)) {
    liste.push({ id: `model-${m.ref}`, label: `${t("cmd.model")} ${m.ref}`, hint: c.model === m.ref ? "●" : "", run: () => c.setModel(m.ref) });
  }
  liste.push({ id: "lang-en", label: `${t("cmd.lang")} English`, hint: c.dil === "en" ? "●" : "", run: () => c.dilSec("en") });
  liste.push({ id: "lang-tr", label: `${t("cmd.lang")} Türkçe`, hint: c.dil === "tr" ? "●" : "", run: () => c.dilSec("tr") });
  return liste;
}
