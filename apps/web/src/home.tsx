// home.tsx - Sakai ana ekrani (workbench stilinde yogun ve sade): hizli AI baslangici, uygulamalar, oturumlar, durum.
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import {
  ArrowRightIcon,
  ArrowUpIcon,
  Badge,
  Button,
  Card,
  CodeIcon,
  GlobeIcon,
  Input,
  MessageSquareIcon,
  PaletteIcon,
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
    { k: "chat", ad: t("home.app.chat"), aciklama: t("home.app.chatDesc"), ikon: <MessageSquareIcon size="sm" /> },
    { k: "ide", ad: t("home.app.ide"), aciklama: t("home.app.ideDesc"), ikon: <CodeIcon size="sm" /> },
    { k: "studio", ad: t("home.app.studio"), aciklama: t("home.app.studioDesc"), ikon: <PaletteIcon size="sm" /> },
    { k: "browser", ad: t("home.app.browser"), aciklama: t("home.app.browserDesc"), ikon: <GlobeIcon size="sm" /> },
  ];

  function baslat() {
    const metin = istek.trim();
    props.onNewChat(metin || undefined);
    setIstek("");
  }

  return (
    <div className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-bg">
      <div className="mx-auto flex w-full max-w-[980px] flex-col gap-5 px-6 py-6">
        <header className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <Wordmark width={104} />
            <span className="h-5 w-px bg-border" />
            <div className="flex min-w-0 flex-col">
              <Text as="h1" size="lg" weight="semibold" tracking="tight" leading="tight">
                {selam}
              </Text>
              <Text as="p" size="xs" tone="muted">
                {t("home.sub")}
              </Text>
            </div>
          </div>
        </header>

        <Card className="p-2">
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
              className="h-8 border-0 bg-transparent px-2 text-sm focus:border-transparent"
            />
            <Button type="submit" variant="primary" size="sm" className="h-7 shrink-0 gap-1.5 px-2.5" disabled={!props.ai}>
              <ArrowUpIcon size="xs" />
              <span>{t("home.start")}</span>
            </Button>
          </form>
          <div className="flex flex-wrap items-center gap-1 border-t border-border px-2 pt-2">
            <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="mr-1 uppercase">
              {t("home.suggestions")}
            </Text>
            {[1, 2, 3].map((i) => (
              <Button
                key={i}
                variant="ghost"
                size="sm"
                className="h-6 rounded-md px-2 text-[10.5px] font-normal text-muted hover:text-text"
                onClick={() => props.onNewChat(t(`scenario.${i}.prompt`))}
              >
                {t(`scenario.${i}.ad`)}
              </Button>
            ))}
          </div>
        </Card>

        <section className="flex flex-col gap-2">
          <Text as="h2" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
            {t("home.apps")}
          </Text>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {uygulamalar.map((u) => (
              <button
                key={u.k}
                type="button"
                className="group flex items-center gap-2.5 rounded-lg border border-border bg-surface p-2.5 text-left transition-colors hover:border-border-strong hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                onClick={() => props.onOpenApp(u.k)}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-md border border-border bg-surface-2 text-muted transition-colors group-hover:text-text">
                  {u.ikon}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-1 text-xs font-medium text-text">
                    {u.ad}
                    <ArrowRightIcon size="xs" className="ml-auto shrink-0 text-faint opacity-0 transition-opacity group-hover:opacity-100" />
                  </span>
                  <span className="truncate text-[10.5px] text-muted">{u.aciklama}</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.5fr_1fr]">
          <Card className="flex flex-col overflow-hidden">
            <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border px-3">
              <MessageSquareIcon size="xs" className="text-faint" />
              <Text as="h2" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
                {t("home.recent")}
              </Text>
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto h-6 px-1.5 text-[10.5px] font-normal text-faint hover:text-text"
                onClick={props.onOpenSessions}
              >
                {t("home.allSessions")}
              </Button>
            </div>
            <div className="flex flex-col">
              {props.threads.length === 0 && (
                <Text as="p" size="xs" tone="faint" className="px-3 py-3">
                  {t("session.empty")}
                </Text>
              )}
              {props.threads.slice(0, 6).map((o) => (
                <button
                  key={o.id}
                  type="button"
                  className="group flex h-9 items-center gap-2.5 border-b border-border px-3 text-left transition-colors last:border-b-0 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
                  onClick={() => props.onOpenThread(o.id)}
                >
                  <Text as="span" size="xs" className="min-w-0 flex-1 truncate">
                    {o.title || t("session.untitled")}
                  </Text>
                  <Text as="span" size="2xs" font="mono" tone="faint" className="shrink-0 tabular-nums">
                    {o.count} {t("status.messages")} · {new Date(o.updatedAt).toLocaleDateString()}
                  </Text>
                  <ArrowRightIcon size="xs" className="shrink-0 text-faint opacity-0 transition-opacity group-hover:opacity-100" />
                </button>
              ))}
            </div>
          </Card>

          <div className="flex flex-col gap-4">
            <Card className="flex flex-col gap-2.5 p-3">
              <div className="flex items-center gap-2">
                <Text as="h2" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
                  {t("home.status")}
                </Text>
                <Badge tone={props.acik ? "success" : "danger"} className="ml-auto">
                  {props.acik ? t("status.connected") : t("status.offline")}
                </Badge>
              </div>
              <div className="flex flex-col gap-1.5">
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
              </div>
            </Card>

            <Card className="flex flex-col gap-2.5 p-3">
              <div className="flex items-center gap-2">
                <Text as="h2" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
                  {t("home.workspace")}
                </Text>
              </div>
              <Text as="p" size="2xs" font="mono" tone="muted" className="max-w-full truncate" title={kok}>
                {kok || t("files.none")}
              </Text>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" className="h-6 gap-1.5 px-2 text-[10.5px]" onClick={() => props.onOpenApp("ide")}>
                  <CodeIcon size="xs" />
                  <span>{t("home.openIde")}</span>
                </Button>
                <Button variant="ghost" size="sm" className="h-6 px-2 text-[10.5px] font-normal text-faint hover:text-text" onClick={() => props.onOpenApp("settings")}>
                  {t("tab.settings")}
                </Button>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
