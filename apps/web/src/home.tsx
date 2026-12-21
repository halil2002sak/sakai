// home.tsx - sade ana ekran: yalnizca kullanicinin sectigi ogeler gorunur (ui-ayar.ts).
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import {
  ArrowUpIcon,
  Button,
  CodeIcon,
  GlobeIcon,
  IconButton,
  Input,
  MessageSquareIcon,
  PaletteIcon,
  Text,
} from "monocolor/react";
import { appsApi, type ThreadSatir } from "./api";
import { Wordmark } from "./icons";
import type { HomeWidgets } from "./ui-ayar";

type Uygulama = "chat" | "ide" | "studio" | "browser" | "settings";

export function HomeView(props: {
  t: (k: string) => string;
  isim: string;
  gateway: string;
  model: string;
  ai: boolean;
  acik: boolean;
  threads: ThreadSatir[];
  ui: HomeWidgets;
  onOpenApp: (k: Uygulama) => void;
  onNewChat: (taslak?: string) => void;
  onOpenSessions: () => void;
  onOpenThread: (id: string) => void;
  onOpenCustomize: () => void;
}) {
  const { t, ui } = props;
  const [istek, setIstek] = useState("");
  const [kok, setKok] = useState("");

  useEffect(() => {
    if (!ui.workspace) return;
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
  }, [props.gateway, ui.workspace]);

  const saat = new Date().getHours();
  const selamKey =
    saat < 5 ? "night" : saat < 12 ? "morning" : saat < 18 ? "afternoon" : saat < 23 ? "evening" : "night";
  const selam = `${t(`home.${selamKey}`)}${props.isim ? `, ${props.isim}` : ""}`;

  const uygulamalar: { k: Uygulama; ad: string; ikon: ReactNode }[] = [
    { k: "chat", ad: t("home.app.chat"), ikon: <MessageSquareIcon size="xs" /> },
    { k: "ide", ad: t("home.app.ide"), ikon: <CodeIcon size="xs" /> },
    { k: "studio", ad: t("home.app.studio"), ikon: <PaletteIcon size="xs" /> },
    { k: "browser", ad: t("home.app.browser"), ikon: <GlobeIcon size="xs" /> },
  ];

  function baslat() {
    const metin = istek.trim();
    props.onNewChat(metin || undefined);
    setIstek("");
  }

  const bos =
    !ui.greeting && !ui.prompt && !ui.recent && !ui.apps && !ui.status && !ui.workspace;

  return (
    <div className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-bg">
      <div className="mx-auto flex w-full max-w-[680px] flex-col gap-7 px-6 py-10">
        {ui.greeting && (
          <header className="flex items-center gap-3">
            <Wordmark width={88} />
            <span className="h-5 w-px bg-border" />
            <div className="flex min-w-0 flex-col">
              <Text as="h1" size="lg" weight="semibold" tracking="tight" leading="tight">
                {selam}
              </Text>
              <Text as="p" size="xs" tone="muted">
                {t("home.sub")}
              </Text>
            </div>
          </header>
        )}

        {(ui.prompt || ui.suggestions) && (
          <div className="flex flex-col gap-2">
            {ui.prompt && (
              <form
                className="flex h-11 items-center gap-2 rounded-xl border border-border bg-surface pl-3.5 pr-2 transition-colors focus-within:border-border-strong"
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
                  className="h-9 border-0 bg-transparent px-0 text-sm focus:border-transparent"
                />
                <IconButton
                  type="submit"
                  variant="primary"
                  size="sm"
                  label={t("home.start")}
                  disabled={!props.ai}
                  className="size-7 shrink-0 rounded-lg"
                >
                  <ArrowUpIcon size="xs" />
                </IconButton>
              </form>
            )}
            {ui.suggestions && (
              <div className="flex flex-wrap items-center gap-1 px-1">
                {[1, 2, 3].map((i) => (
                  <Button
                    key={i}
                    variant="ghost"
                    size="sm"
                    className="h-6 rounded-md px-1.5 text-[11px] font-normal text-faint hover:text-text"
                    onClick={() => props.onNewChat(t(`scenario.${i}.prompt`))}
                  >
                    {t(`scenario.${i}.ad`)}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}

        {ui.apps && (
          <section className="flex flex-col gap-1">
            <Text as="span" size="2xs" tone="faint" className="px-1">
              {t("home.apps")}
            </Text>
            <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
              {uygulamalar.map((u) => (
                <Button
                  key={u.k}
                  variant="ghost"
                  size="sm"
                  className="h-8 justify-start gap-2 rounded-lg px-2 text-xs font-normal text-muted hover:text-text"
                  onClick={() => props.onOpenApp(u.k)}
                >
                  {u.ikon}
                  <span>{u.ad}</span>
                </Button>
              ))}
            </div>
          </section>
        )}

        {ui.recent && (
          <section className="flex flex-col gap-1">
            <div className="flex items-center gap-2 px-1">
              <Text as="span" size="2xs" tone="faint" className="flex-1">
                {t("home.recent")}
              </Text>
              <Button
                variant="ghost"
                size="sm"
                className="h-5 px-1.5 text-[10.5px] font-normal text-faint hover:text-text"
                onClick={props.onOpenSessions}
              >
                {t("home.allSessions")}
              </Button>
            </div>
            <div className="flex flex-col">
              {props.threads.length === 0 && (
                <Text as="p" size="xs" tone="faint" className="px-2 py-2">
                  {t("session.empty")}
                </Text>
              )}
              {props.threads.slice(0, 5).map((o) => (
                <button
                  key={o.id}
                  type="button"
                  className="flex h-8 items-center gap-3 border-b border-border px-2 text-left text-xs text-muted transition-colors last:border-b-0 hover:text-text focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
                  onClick={() => props.onOpenThread(o.id)}
                >
                  <span className="min-w-0 flex-1 truncate">{o.title || t("session.untitled")}</span>
                  <span className="shrink-0 font-mono text-[10px] text-faint tabular-nums">
                    {o.count} {t("status.messages")} · {new Date(o.updatedAt).toLocaleDateString()}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {(ui.status || ui.workspace) && (
          <div className="flex flex-wrap gap-x-8 gap-y-3">
            {ui.status && (
              <section className="flex min-w-[180px] flex-1 flex-col gap-1.5">
                <Text as="span" size="2xs" tone="faint">{t("home.status")}</Text>
                <div className="flex items-center justify-between gap-3 text-[11px]">
                  <span className="text-faint">{t("home.model")}</span>
                  <span className="max-w-[200px] truncate font-mono text-muted">{props.model}</span>
                </div>
                <div className="flex items-center justify-between gap-3 text-[11px]">
                  <span className="text-faint">{t("info.gateway")}</span>
                  <span className="font-mono text-muted">{props.acik ? t("status.connected") : t("status.offline")}</span>
                </div>
              </section>
            )}
            {ui.workspace && (
              <section className="flex min-w-[180px] flex-1 flex-col gap-1.5">
                <Text as="span" size="2xs" tone="faint">{t("home.workspace")}</Text>
                <span className="truncate font-mono text-[10.5px] text-muted" title={kok}>
                  {kok || t("files.none")}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 gap-1.5 px-1.5 text-[11px] font-normal text-muted hover:text-text"
                    onClick={() => props.onOpenApp("ide")}
                  >
                    <CodeIcon size="xs" />
                    <span>{t("home.openIde")}</span>
                  </Button>
                </div>
              </section>
            )}
          </div>
        )}

        {bos && (
          <div className="flex flex-col items-start gap-2">
            <Text as="p" size="xs" tone="faint">
              {t("customize.hint")}
            </Text>
            <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={props.onOpenCustomize}>
              {t("cmd.customize")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
