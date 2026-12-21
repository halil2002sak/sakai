// home.tsx - Sakai ana ekrani (monocolor): hizli AI baslangici, uygulama kartlari, son oturumlar ve durum.
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import {
  ArrowRightIcon,
  ArrowUpIcon,
  Badge,
  Button,
  Card,
  ClockIcon,
  cn,
  CodeIcon,
  GlobeIcon,
  IconButton,
  Input,
  MessageSquarePlusIcon,
  PaletteIcon,
  SettingsIcon,
  Text,
} from "monocolor/react";
import { appsApi, type ThreadSatir } from "./api";
import { Wordmark } from "./icons";

type Uygulama = "chat" | "ide" | "studio" | "browser" | "settings";

export function HomeView(props: {
  t: (k: string) => string;
  isim: string;
  gateway: string;
  model: string;
  ai: boolean;
  acik: boolean;
  threads: ThreadSatir[];
  onOpenApp: (k: Uygulama) => void;
  onNewChat: (taslak?: string) => void;
  onOpenSessions: () => void;
  onOpenThread: (id: string) => void;
}) {
  const { t } = props;
  const [istek, setIstek] = useState("");
  const [kok, setKok] = useState("");

  useEffect(() => {
    let iptal = false;
    void appsApi
      .workspaceAl(props.gateway)
      .then((r) => {
        if (!iptal && r.root) setKok(r.root);
      })
      .catch(() => {});
    return () => {
      iptal = true;
    };
  }, [props.gateway]);

  const saat = new Date().getHours();
  const selamKey =
    saat < 5 ? "night" : saat < 12 ? "morning" : saat < 18 ? "afternoon" : saat < 23 ? "evening" : "night";
  const selam = `${t(`home.${selamKey}`)}${props.isim ? `, ${props.isim}` : ""}`;

  const uygulamalar: { k: Uygulama; ad: string; aciklama: string; ikon: ReactNode }[] = [
    { k: "chat", ad: t("home.app.chat"), aciklama: t("home.app.chatDesc"), ikon: <MessageSquarePlusIcon size="md" /> },
    { k: "ide", ad: t("home.app.ide"), aciklama: t("home.app.ideDesc"), ikon: <CodeIcon size="md" /> },
    { k: "studio", ad: t("home.app.studio"), aciklama: t("home.app.studioDesc"), ikon: <PaletteIcon size="md" /> },
    { k: "browser", ad: t("home.app.browser"), aciklama: t("home.app.browserDesc"), ikon: <GlobeIcon size="md" /> },
  ];

  function baslat() {
    const metin = istek.trim();
    props.onNewChat(metin || undefined);
    setIstek("");
  }

  return (
    <div className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-bg">
      <div className="mx-auto flex w-full max-w-[1060px] flex-col gap-7 px-8 py-10">
        <header className="flex flex-col gap-3">
          <Wordmark width={132} />
          <div className="flex flex-col gap-1.5">
            <Text as="h1" font="serif" size="4xl" weight="medium" tracking="tight" leading="tight">
              {selam}
            </Text>
            <Text as="p" size="sm" tone="muted">
              {t("home.sub")}
            </Text>
          </div>
        </header>

        <Card className="p-3">
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              baslat();
            }}
          >
            <Input
              value={istek}
              onChange={(e) => setIstek(e.target.value)}
              placeholder={t("home.prompt")}
              aria-label={t("home.prompt")}
              className="h-10 border-0 bg-transparent px-2 text-sm focus:border-transparent"
            />
            <Button type="submit" variant="primary" size="md" className="h-9 shrink-0 gap-1.5 px-3" disabled={!props.ai}>
              <ArrowUpIcon size="sm" />
              <span>{t("home.start")}</span>
            </Button>
          </form>
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border px-2 pt-2.5">
            <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="mr-1 uppercase">
              {t("home.suggestions")}
            </Text>
            {[1, 2, 3].map((i) => (
              <Button
                key={i}
                variant="ghost"
                size="sm"
                className="h-6 rounded-full text-[10.5px] font-normal text-muted hover:text-text"
                onClick={() => props.onNewChat(t(`scenario.${i}.prompt`))}
              >
                {t(`scenario.${i}.ad`)}
              </Button>
            ))}
          </div>
        </Card>

        <section className="flex flex-col gap-2.5">
          <Text as="h2" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
            {t("home.apps")}
          </Text>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {uygulamalar.map((u) => (
              <button
                key={u.k}
                type="button"
                className={cn(
                  "group flex flex-col items-start gap-3 rounded-xl border border-border bg-surface p-4 text-left transition-colors hover:border-border-strong hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                )}
                onClick={() => props.onOpenApp(u.k)}
              >
                <span className="grid size-9 place-items-center rounded-lg border border-border bg-surface-2 text-muted transition-colors group-hover:text-text">
                  {u.ikon}
                </span>
                <span className="flex w-full flex-col gap-1">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-text">
                    {u.ad}
                    <ArrowRightIcon size="xs" className="ml-auto text-faint transition-colors group-hover:text-text" />
                  </span>
                  <span className="text-[11px] leading-relaxed text-muted">{u.aciklama}</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.45fr_1fr]">
          <Card className="flex flex-col p-4">
            <div className="mb-2 flex items-center gap-2">
              <ClockIcon size="sm" className="text-faint" />
              <Text as="h2" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
                {t("home.recent")}
              </Text>
              <Button variant="ghost" size="sm" className="ml-auto h-6 text-[10.5px] font-normal text-faint hover:text-text" onClick={props.onOpenSessions}>
                {t("home.allSessions")}
              </Button>
            </div>
            <div className="flex flex-col gap-0.5">
              {props.threads.length === 0 && (
                <Text as="p" size="xs" tone="faint" className="py-3">
                  {t("session.empty")}
                </Text>
              )}
              {props.threads.slice(0, 5).map((o) => (
                <button
                  key={o.id}
                  type="button"
                  className="group flex items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
                  onClick={() => props.onOpenThread(o.id)}
                >
                  <MessageSquarePlusIcon size="sm" className="shrink-0 text-faint" />
                  <span className="min-w-0 flex-1">
                    <Text as="span" size="xs" className="block truncate">
                      {o.title || t("session.untitled")}
                    </Text>
                    <Text as="span" size="2xs" font="mono" tone="faint" className="block truncate">
                      {o.count} {t("status.messages")} · {new Date(o.updatedAt).toLocaleDateString()}
                    </Text>
                  </span>
                  <ArrowRightIcon size="xs" className="shrink-0 text-faint opacity-0 transition-opacity group-hover:opacity-100" />
                </button>
              ))}
            </div>
          </Card>

          <div className="flex flex-col gap-5">
            <Card className="flex flex-col gap-3 p-4">
              <div className="flex items-center gap-2">
                <Text as="h2" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
                  {t("home.status")}
                </Text>
                <Badge tone={props.acik ? "success" : "danger"} className="ml-auto">
                  {props.acik ? t("status.connected") : t("status.offline")}
                </Badge>
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <Text as="span" size="2xs" tone="faint">{t("home.model")}</Text>
                  <Text as="span" size="2xs" font="mono" tone="muted" className="max-w-[190px] truncate" title={props.model}>
                    {props.model}
                  </Text>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <Text as="span" size="2xs" tone="faint">{t("info.gateway")}</Text>
                  <Text as="span" size="2xs" font="mono" tone="muted" className="max-w-[190px] truncate">
                    {props.gateway.replace(/^https?:\/\//, "")}
                  </Text>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <Text as="span" size="2xs" tone="faint">{t("home.ai")}</Text>
                  <Text as="span" size="2xs" tone={props.ai ? "success" : "muted"}>
                    {props.ai ? t("models.enabled") : t("status.offline")}
                  </Text>
                </div>
              </div>
            </Card>

            <Card className="flex flex-col gap-2.5 p-4">
              <Text as="h2" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
                {t("home.workspace")}
              </Text>
              <Text as="p" size="2xs" font="mono" tone="muted" className="max-w-full truncate" title={kok}>
                {kok || t("files.none")}
              </Text>
              <div className="flex items-center gap-2 pt-0.5">
                <Button variant="outline" size="sm" className="gap-1.5" onClick={() => props.onOpenApp("ide")}>
                  <CodeIcon size="sm" />
                  <span>{t("home.openIde")}</span>
                </Button>
                <IconButton label={t("tab.settings")} size="sm" variant="ghost" onClick={() => props.onOpenApp("settings")}>
                  <SettingsIcon size="sm" />
                </IconButton>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
