// shell/komutlar.ts - komut paleti (Ctrl+K) girdileri (saf liste üretimi)
import type { Level, Secim } from "../api";
import type { Komut } from "../palette";
import type { AyarBolum } from "../settings";
import type { Dil } from "../i18n";

export type KomutCtx = {
  t: (k: string) => string;
  dil: Dil;
  tier: Secim; effort: Secim; rounds: Secim; medya: boolean;
  kapali: Record<string, boolean>;
  models: { ref: string }[];
  yeniSohbet: () => void;
  ayarAc: (bolum: AyarBolum) => void;
  sekmeAc: (kind: "chat" | "settings" | "profile" | "browser" | "sessions" | "logs" | "api" | "terminal" | "files" | "svg" | "dev" | "home") => void;
  setInfoAcik: (v: boolean) => void;
  setOlaylar: (f: (o: string[]) => string[]) => void;
  secildi: (v: Secim, set: (x: Secim) => void, anahtar: string) => void;
  setTier: (v: Secim) => void;
  setEffort: (v: Secim) => void;
  setRounds: (v: Secim) => void;
  dilSec: (d: Dil) => void;
  medyaToggle: () => void;
};

/** Uygulama komutlarını (kabuk) üretir. */
export function buildCommands(c: KomutCtx): Komut[] {
  const { t } = c;
  const liste: Komut[] = [
    { id: "chat", label: t("cmd.newChat"), run: c.yeniSohbet },
    { id: "models", label: t("cmd.models"), hint: `${c.models.length}`, run: () => c.ayarAc("models") },
    { id: "purposes", label: t("purposes.title"), run: () => c.ayarAc("purposes") },
    { id: "appearance", label: t("theme.title"), run: () => c.ayarAc("appearance") },
    { id: "connections", label: t("cmd.connections"), run: () => c.ayarAc("connections") },
    { id: "settings", label: t("cmd.settings"), run: () => c.ayarAc("general") },
    { id: "persona", label: t("persona.title"), run: () => c.ayarAc("persona") },
    { id: "profile", label: t("profile.title"), run: () => c.ayarAc("account") },
    { id: "browser", label: t("tab.browser"), run: () => c.sekmeAc("browser") },
    { id: "terminal", label: t("tab.terminal"), run: () => c.sekmeAc("terminal") },
    { id: "files", label: t("tab.files"), run: () => c.sekmeAc("files") },
    { id: "sessions", label: t("session.list"), run: () => c.sekmeAc("sessions") },
    { id: "log", label: t("cmd.log"), run: () => c.sekmeAc("logs") },
    { id: "api", label: t("tab.api"), run: () => c.ayarAc("api") },
    { id: "info", label: t("info.shortcuts"), run: () => c.setInfoAcik(true) },
    { id: "clear", label: t("cmd.clearLog"), run: () => c.setOlaylar(() => []) },
  ];
  for (const lv of ["low", "medium", "high"] as Level[]) {
    liste.push({ id: `int-${lv}`, label: `${t("cmd.intel")} ${t(`level.${lv}`)}`, hint: c.tier === lv ? "●" : "", run: () => c.secildi(lv, c.setTier, "sakai_tier") });
    liste.push({ id: `eff-${lv}`, label: `${t("cmd.effort")} ${t(`effort.${lv}`)}`, hint: c.effort === lv ? "●" : "", run: () => c.secildi(lv, c.setEffort, "sakai_effort") });
    liste.push({ id: `turn-${lv}`, label: `${t("cmd.turns")} ${t(`turns.${lv}`)}`, hint: c.rounds === lv ? "●" : "", run: () => c.secildi(lv, c.setRounds, "sakai_rounds") });
  }
  liste.push({ id: "lang-en", label: `${t("cmd.lang")} English`, hint: c.dil === "en" ? "●" : "", run: () => c.dilSec("en") });
  liste.push({ id: "lang-tr", label: `${t("cmd.lang")} Türkçe`, hint: c.dil === "tr" ? "●" : "", run: () => c.dilSec("tr") });
  liste.push({ id: "mod", label: c.medya ? t("cmd.modalityOff") : t("cmd.modalityOn"), run: c.medyaToggle });
  return liste;
}
