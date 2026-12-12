// home.tsx - workstation panosu: hizli eylemler, son oturumlar, son siteler
import type { ReactNode } from "react";
import type { ThreadSatir } from "./api";
import { ChatIcon, FolderIcon, Globe, TerminalIcon } from "./icons";

type Eylem = "chat" | "browser" | "terminal" | "files";

export function HomeView(props: {
  ai: boolean;
  threads: ThreadSatir[];
  gezinti: { url: string; ad: string }[];
  onOpen: (k: Eylem) => void;
  onOpenSite: (url: string) => void;
  onOpenThread: (id: string) => void;
  t: (k: string) => string;
}) {
  const { t } = props;
  const eylemler: { k: Eylem; ad: string; ikon: ReactNode; ai?: boolean }[] = [
    { k: "chat", ad: t("tab.chat"), ikon: <ChatIcon size={16} />, ai: true },
    { k: "browser", ad: t("tab.browser"), ikon: <Globe size={16} /> },
    { k: "terminal", ad: t("tab.terminal"), ikon: <TerminalIcon size={16} /> },
    { k: "files", ad: t("tab.files"), ikon: <FolderIcon size={16} /> },
  ];
  const gorunen = eylemler.filter((e) => props.ai || !e.ai);

  return (
    <div className="panel-kaydir">
      <div className="ev-sayfa">
        <header className="ev-bas2">
          <h1>{t("home.title")}</h1>
          <p>{t("home.sub")}</p>
        </header>

        <div className="ev-hizli" data-adet={gorunen.length}>
          {gorunen.map((e) => (
            <button key={e.k} type="button" onClick={() => props.onOpen(e.k)}>
              {e.ikon}
              <span>{e.ad}</span>
            </button>
          ))}
        </div>

        {props.ai && props.threads.length > 0 && (
          <section className="ev-bolum">
            <h2>{t("home.recent")}</h2>
            <div className="ev-oturumlar">
              {props.threads.slice(0, 3).map((o) => (
                <button key={o.id} type="button" onClick={() => props.onOpenThread(o.id)}>
                  <span>{o.title || t("session.untitled")}</span>
                  <small>
                    {o.count} {t("status.messages")} · {new Date(o.updatedAt).toLocaleDateString()}
                  </small>
                </button>
              ))}
            </div>
          </section>
        )}

        {props.gezinti.length > 0 && (
          <section className="ev-bolum">
            <h2>{t("home.sites")}</h2>
            <div className="ev-siteler">
              {props.gezinti.map((g) => (
                <button
                  key={g.url}
                  type="button"
                  className="ev-site"
                  title={g.url}
                  onClick={() => props.onOpenSite(g.url)}
                >
                  <Globe size={11} />
                  <span>{g.ad}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
