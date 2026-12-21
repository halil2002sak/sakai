// sessions.tsx - oturum listesi tam sayfa. eski sol rayin yerini alir.
import { useState } from "react";

import { Btn } from "./ui";
import { Archive, ArchiveRestore, ChatIcon, Plus, Search, Trash } from "./icons";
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
    <div className="panel-kaydir">
      <div className="sayfa-icerik">
        <header className="sayfa-bas">
          <div className="sayfa-kim">
            <h2>{t("session.list")}</h2>
            <p>
              {props.threads.length}{" "}
              {props.threads.length === 1 ? t("session.one") : t("session.count")}
              {arsiv ? ` · ${t("session.archive")}` : ""}
            </p>
          </div>
          <div className="sayfa-eylem">
            <label className="sayfa-ara">
              <Search size={13} />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("session.search")}
                spellCheck={false}
              />
            </label>
            <button
              type="button"
              className={`sayfa-btn ${arsiv ? "acik" : ""}`}
              onClick={() => props.onArsiv(!arsiv)}
              title={t("session.archive")}
            >
              <Archive size={14} />
              <span>{t("session.archive")}</span>
            </button>
            <Btn variant="primary" onClick={props.onNew}>
              <Plus size={14} />
              <span>{t("session.new")}</span>
            </Btn>
          </div>
        </header>

        {liste.length === 0 && (
          <div className="sayfa-bos">{arsiv ? t("session.archiveEmpty") : t("session.empty")}</div>
        )}

        <div className="oturum-izgara">
          {liste.map((o) => (
            <article
              key={o.id}
              className={`oturum-kart ${arsiv ? "arsivde" : ""}`}
              onClick={() => (arsiv ? undefined : props.onOpen(o.id))}
            >
              <div className="oturum-ust">
                <span className="oturum-ikon">
                  <ChatIcon size={13} />
                </span>
                <span className="oturum-sayi">
                  {o.count} {t("status.messages")}
                </span>
                <button
                  type="button"
                  className="oturum-eylem"
                  title={arsiv ? t("session.restore") : t("session.delete")}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (arsiv) props.onRestore(o.id);
                    else props.onDelete(o.id);
                  }}
                >
                  {arsiv ? <ArchiveRestore size={13} /> : <Trash size={13} />}
                </button>
              </div>
              <h3>{o.title || t("session.untitled")}</h3>
              {o.summary && <p>{o.summary}</p>}
              <div className="oturum-alt">
                <span>{new Date(o.updatedAt).toLocaleDateString()}</span>
                <span className="mono">#{o.id.slice(0, 6)}</span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Sohbet içi oturum çekmecesi (sol çubuk): arama + arşiv + satırlar. */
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
    <div className="oturum-panel">
      <div className="oturum-ust">
        <span className="oturum-baslik">{t("session.list")}</span>
        <div className="oturum-ust-eylem">
          <button
            type="button"
            className={`oturum-ikon ${arsiv ? "on" : ""}`}
            onClick={() => props.onArsiv(!arsiv)}
            title={t("session.archive")}
            aria-label={t("session.archive")}
            aria-pressed={arsiv}
          >
            <Archive size={13} />
          </button>
          <button
            type="button"
            className="oturum-ikon"
            onClick={props.onNew}
            title={t("session.new")}
            aria-label={t("session.new")}
          >
            <Plus size={13} />
          </button>
        </div>
      </div>
      <label className="oturum-ara">
        <Search size={12} />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("session.search")}
          spellCheck={false}
        />
      </label>
      <div className="oturum-panel-liste">
        {liste.length === 0 && (
          <div className="oturum-bos">{arsiv ? t("session.archiveEmpty") : t("session.empty")}</div>
        )}
        {liste.map((o) => (
          <div
            key={o.id}
            className={`oturum-panel-satir ${o.id === props.aktifId ? "aktif" : ""}`}
            onClick={() => (arsiv ? undefined : props.onOpen(o.id))}
            title={o.title || t("session.untitled")}
          >
            <div className="oturum-satir-metin">
              <span className="oturum-panel-ad">{o.title || t("session.untitled")}</span>
              <span className="oturum-panel-meta">
                {o.count} {t("status.messages")} · {new Date(o.updatedAt).toLocaleDateString()}
              </span>
            </div>
            <button
              type="button"
              className={`oturum-eylem ${arsiv ? "geri" : ""}`}
              title={arsiv ? t("session.restore") : t("session.delete")}
              aria-label={arsiv ? t("session.restore") : t("session.delete")}
              onClick={(e) => {
                e.stopPropagation();
                if (arsiv) props.onRestore(o.id);
                else props.onDelete(o.id);
              }}
            >
              {arsiv ? <ArchiveRestore size={12} /> : <Trash size={12} />}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

