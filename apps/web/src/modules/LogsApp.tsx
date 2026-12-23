import { Trash2 } from "lucide-react";
import { Button, Page } from "../design/primitives";
import { useSettings } from "../state/settings";
import { clearLogs, useLogs } from "../state/logStore";
import type { AppProps } from "./types";

export function LogsApp(_props: AppProps) {
  const { t } = useSettings();
  const logs = useLogs();

  return (
    <Page>
      <header style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1 className="page__title">{t("module.logs.title")}</h1>
          <p className="page__subtitle">{t("module.logs.desc")}</p>
        </div>
        <Button size="sm" variant="ghost" icon={<Trash2 size={12} />} disabled={logs.length === 0} onClick={clearLogs}>
          {t("logs.clear")}
        </Button>
      </header>
      <div className="card">
        {logs.length === 0 ? (
          <div className="files-empty" style={{ padding: "28px 12px" }}>
            {t("logs.empty")}
          </div>
        ) : (
          logs.map((entry) => (
            <div
              key={entry.id}
              style={{
                display: "grid",
                gridTemplateColumns: "72px 54px minmax(0, 1fr)",
                gap: 10,
                alignItems: "baseline",
                borderBottom: "1px solid var(--border)",
                padding: "8px 12px",
                fontSize: 11,
              }}
            >
              <span style={{ color: "var(--faint)", fontFamily: "var(--font-mono)", fontSize: 10 }}>
                {new Date(entry.at).toLocaleTimeString("tr-TR")}
              </span>
              <span
                style={{
                  fontSize: 9.5,
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  color:
                    entry.level === "error" ? "var(--bad)" : entry.level === "warn" ? "var(--warn)" : "var(--muted)",
                }}
              >
                {entry.level}
              </span>
              <span style={{ color: "var(--muted)", wordBreak: "break-word" }}>{entry.message}</span>
            </div>
          ))
        )}
      </div>
    </Page>
  );
}
