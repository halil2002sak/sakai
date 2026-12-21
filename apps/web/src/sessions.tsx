// sessions.tsx - oturum listesi tam sayfa + sohbet ici oturum cekmecesi (monocolor bilesenleri).
import { useState } from "react";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  Button,
  Card,
  cn,
  IconButton,
  Input,
  MessageSquareIcon,
  PlusIcon,
  SearchIcon,
  Text,
  TrashIcon,
} from "monocolor/react";
import type { ThreadSatir } from "./api";

export function SessionsView(props: {
  threads: ThreadSatir[];
  arsiv: boolean;
  onArsiv: (v: boolean) => void;
  onOpen: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onRestore: (id: string) => void;
  t: (k: string) => string;
}) {
  const { t, arsiv } = props;
  const [q, setQ] = useState("");
  const s = q.trim().toLowerCase();
  const liste = s
    ? props.threads.filter((o) => `${o.title} ${o.summary ?? ""}`.toLowerCase().includes(s))
    : props.threads;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-12 pt-6">
      <div className="mx-auto w-full max-w-[1000px] pt-1">
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
          <div>
            <Text as="h2" size="2xl" weight="semibold" tracking="tight">{t("session.list")}</Text>
            <Text as="p" size="xs" tone="muted" className="mt-1">
              {props.threads.length} {props.threads.length === 1 ? t("session.one") : t("session.count")}
              {arsiv ? ` · ${t("session.archive")}` : ""}
            </Text>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <SearchIcon size="xs" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("session.search")}
                spellCheck={false}
                className="h-8 w-44 pl-8 text-xs"
              />
            </div>
            <Button variant={arsiv ? "secondary" : "outline"} size="md" className="gap-1.5" onClick={() => props.onArsiv(!arsiv)} title={t("session.archive")}>
              <ArchiveIcon size="sm" />
              <span>{t("session.archive")}</span>
            </Button>
            <Button variant="primary" size="md" className="gap-1.5" onClick={props.onNew}>
              <PlusIcon size="sm" />
              <span>{t("session.new")}</span>
            </Button>
          </div>
        </header>

        {liste.length === 0 && (
          <Text as="div" size="xs" tone="faint" className="mt-5 rounded-xl border border-dashed border-border-strong px-5 py-11 text-center">
            {arsiv ? t("session.archiveEmpty") : t("session.empty")}
          </Text>
        )}

        <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(255px,1fr))] gap-3">
          {liste.map((o) => (
            <Card
              key={o.id}
              className={cn("flex flex-col gap-1.5 p-3.5 transition-colors", !arsiv && "cursor-pointer hover:border-border-strong hover:bg-surface-2", arsiv && "opacity-70")}
              onClick={() => (arsiv ? undefined : props.onOpen(o.id))}
            >
              <div className="flex items-center gap-2">
                <span className="grid size-6 place-items-center rounded-md border border-border bg-surface-2 text-muted">
                  <MessageSquareIcon size="xs" />
                </span>
                <Text as="span" size="2xs" tone="faint" className="tabular-nums">
                  {o.count} {t("status.messages")}
                </Text>
                <IconButton
                  label={arsiv ? t("session.restore") : t("session.delete")}
                  size="sm"
                  variant="ghost"
                  className={cn("ml-auto", arsiv ? "hover:text-text" : "hover:bg-red-1/30 hover:text-red-3")}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (arsiv) props.onRestore(o.id);
                    else props.onDelete(o.id);
                  }}
                >
                  {arsiv ? <ArchiveRestoreIcon size="xs" /> : <TrashIcon size="xs" />}
                </IconButton>
              </div>
              <Text as="h3" size="sm" weight="semibold" leading="snug" className="line-clamp-2">
                {o.title || t("session.untitled")}
              </Text>
              {o.summary && (
                <Text as="p" size="xs" tone="muted" className="line-clamp-2">
                  {o.summary}
                </Text>
              )}
              <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                <Text as="span" size="2xs" tone="faint">{new Date(o.updatedAt).toLocaleDateString()}</Text>
                <Text as="span" size="2xs" font="mono" tone="faint">#{o.id.slice(0, 6)}</Text>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Sohbet ici oturum cekmecesi (sol cubuk): arama + arsiv + satirlar. */
export function SessionsPanel(props: {
  threads: ThreadSatir[];
  arsiv: boolean;
  aktifId?: string;
  onArsiv: (v: boolean) => void;
  onOpen: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onRestore: (id: string) => void;
  t: (k: string) => string;
}) {
  const { t, arsiv } = props;
  const [q, setQ] = useState("");
  const s = q.trim().toLowerCase();
  const liste = s
    ? props.threads.filter((o) => `${o.title} ${o.summary ?? ""}`.toLowerCase().includes(s))
    : props.threads;

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
        <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
          {t("session.list")}
        </Text>
        <div className="flex items-center gap-0.5">
          <IconButton
            label={t("session.archive")}
            size="sm"
            variant={arsiv ? "secondary" : "ghost"}
            aria-pressed={arsiv}
            onClick={() => props.onArsiv(!arsiv)}
          >
            <ArchiveIcon size="xs" />
          </IconButton>
          <IconButton label={t("session.new")} size="sm" variant="ghost" onClick={props.onNew}>
            <PlusIcon size="xs" />
          </IconButton>
        </div>
      </div>

      <div className="relative mx-2.5 my-2.5">
        <SearchIcon size="xs" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("session.search")}
          spellCheck={false}
          className="h-8 border-border bg-bg-2 pl-8 text-[11.5px]"
        />
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1.5 pb-2">
        {liste.length === 0 && (
          <Text as="div" size="xs" tone="faint" className="px-1.5 py-3.5">
            {arsiv ? t("session.archiveEmpty") : t("session.empty")}
          </Text>
        )}
        {liste.map((o) => {
          const aktif = o.id === props.aktifId;
          return (
            <div
              key={o.id}
              className={cn(
                "group relative flex cursor-pointer items-center gap-1 rounded-md py-2 pl-2.5 pr-1.5 transition-colors",
                aktif ? "bg-surface-2" : "hover:bg-surface-2",
              )}
              onClick={() => (arsiv ? undefined : props.onOpen(o.id))}
              title={o.title || t("session.untitled")}
            >
              {aktif && <span className="absolute bottom-2 left-0 top-2 w-0.5 rounded-full bg-accent" />}
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Text as="span" size="xs" className="truncate">
                  {o.title || t("session.untitled")}
                </Text>
                <Text as="span" size="2xs" font="mono" tone="faint" className="truncate">
                  {o.count} {t("status.messages")} · {new Date(o.updatedAt).toLocaleDateString()}
                </Text>
              </div>
              <IconButton
                label={arsiv ? t("session.restore") : t("session.delete")}
                size="sm"
                variant="ghost"
                className={cn(
                  "size-6 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100",
                  aktif && "opacity-100",
                  arsiv ? "hover:text-text" : "hover:bg-red-1/30 hover:text-red-3",
                )}
                onClick={(e) => {
                  e.stopPropagation();
                  if (arsiv) props.onRestore(o.id);
                  else props.onDelete(o.id);
                }}
              >
                {arsiv ? <ArchiveRestoreIcon size="xs" /> : <TrashIcon size="xs" />}
              </IconButton>
            </div>
          );
        })}
      </div>
    </div>
  );
}
