// customize.tsx - arayuz ogelerini secme paneli (sag ustte acilir).
import { Switch, Text, XIcon, IconButton } from "monocolor/react";
import type { HomeWidgets, UiAyar } from "./ui-ayar";

export function CustomizePanel(props: {
  ui: UiAyar;
  onChange: (next: UiAyar) => void;
  onClose: () => void;
  t: (k: string) => string;
}) {
  const { ui, onChange, t } = props;

  function evAc(anahtar: keyof HomeWidgets, deger: boolean) {
    onChange({ ...ui, home: { ...ui.home, [anahtar]: deger } });
  }

  const satirlar: [keyof HomeWidgets, string][] = [
    ["greeting", t("customize.greeting")],
    ["prompt", t("customize.prompt")],
    ["suggestions", t("customize.suggestions")],
    ["recent", t("customize.recent")],
    ["apps", t("customize.apps")],
    ["status", t("customize.status")],
    ["workspace", t("customize.workspace")],
  ];

  return (
    <aside
      className="fixed right-2 top-9 z-50 flex w-72 flex-col gap-3 rounded-xl border border-border bg-surface p-3"
      role="dialog"
      aria-label={t("customize.title")}
    >
      <div className="flex items-center gap-2">
        <Text as="h2" size="xs" weight="semibold" className="flex-1">
          {t("customize.title")}
        </Text>
        <IconButton label={t("action.close")} size="sm" variant="ghost" className="size-6" onClick={props.onClose}>
          <XIcon size="xs" />
        </IconButton>
      </div>
      <Text as="p" size="2xs" tone="faint" className="leading-relaxed">
        {t("customize.hint")}
      </Text>

      <div className="flex flex-col gap-1.5">
        <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
          {t("customize.layout")}
        </Text>
        <label className="flex h-7 items-center justify-between gap-2 text-xs text-text">
          <span>{t("customize.tabs")}</span>
          <Switch
            checked={ui.tabs}
            onCheckedChange={(v) => onChange({ ...ui, tabs: v })}
            aria-label={t("customize.tabs")}
          />
        </label>
      </div>

      <div className="flex flex-col gap-1.5 border-t border-border pt-2.5">
        <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
          {t("customize.home")}
        </Text>
        {satirlar.map(([k, etiket]) => (
          <label key={k} className="flex h-7 items-center justify-between gap-2 text-xs text-text">
            <span>{etiket}</span>
            <Switch
              checked={ui.home[k]}
              onCheckedChange={(v) => evAc(k, v)}
              aria-label={etiket}
            />
          </label>
        ))}
      </div>
    </aside>
  );
}
