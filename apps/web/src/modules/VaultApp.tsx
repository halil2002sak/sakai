import { useEffect, useState } from "react";
import { Copy, Eye, EyeOff, Lock, Plus, Trash2 } from "lucide-react";
import { bridge, type VaultEntry, type VaultStatus } from "../bridge/tauri";
import { Button, IconButton, Input, Page } from "../design/primitives";
import { useSettings } from "../state/settings";
import type { AppProps } from "./types";

const EMPTY_FORM: VaultEntry = { id: "", title: "", username: "", password: "", url: "", notes: "" };

export function VaultApp(_props: AppProps) {
  const { t } = useSettings();
  const [status, setStatus] = useState<VaultStatus>({ exists: false, unlocked: false });
  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<VaultEntry | null>(null);
  const [visibleId, setVisibleId] = useState<string | null>(null);

  const refresh = async () => {
    const next = await bridge.vault.status();
    setStatus(next);
    if (next.unlocked) setEntries(await bridge.vault.entries());
  };

  useEffect(() => {
    void refresh().catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const setup = () =>
    run(async () => {
      if (password !== confirm) throw new Error(t("vault.passwordMismatch"));
      const list = await bridge.vault.setup(password);
      setEntries(list);
      setStatus({ exists: true, unlocked: true });
      setPassword("");
      setConfirm("");
    });

  const unlock = () =>
    run(async () => {
      const list = await bridge.vault.unlock(password);
      setEntries(list);
      setStatus({ exists: true, unlocked: true });
      setPassword("");
    });

  const lock = () =>
    run(async () => {
      await bridge.vault.lock();
      setEntries([]);
      setForm(null);
      setStatus({ exists: true, unlocked: false });
    });

  const saveForm = () =>
    run(async () => {
      if (!form) return;
      const title = form.title.trim();
      if (!title) throw new Error(t("vault.titleRequired"));
      const entry: VaultEntry = { ...form, id: form.id || `v-${Date.now().toString(36)}`, title };
      const next = form.id ? entries.map((item) => (item.id === entry.id ? entry : item)) : [...entries, entry];
      await bridge.vault.saveEntries(next);
      setEntries(next);
      setForm(null);
    });

  const remove = (id: string) =>
    run(async () => {
      const next = entries.filter((item) => item.id !== id);
      await bridge.vault.saveEntries(next);
      setEntries(next);
      if (form?.id === id) setForm(null);
    });

  const copy = (value: string) => {
    void navigator.clipboard?.writeText(value).catch(() => {});
  };

  if (!status.exists || !status.unlocked) {
    const creating = !status.exists;
    return (
      <Page narrow>
        <header>
          <h1 className="page__title">{t("module.vault.title")}</h1>
          <p className="page__subtitle">{t("vault.subtitle")}</p>
        </header>
        <div className="card card__pad" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text)", fontWeight: 600 }}>
            <Lock size={15} />
            {creating ? t("vault.createTitle") : t("vault.unlockTitle")}
          </div>
          <label className="capture-field">
            <span className="capture-field__label">{t("vault.masterPassword")}</span>
            <Input
              type="password"
              value={password}
              autoFocus
              onChange={(event) => setPassword(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && !creating && void unlock()}
            />
          </label>
          {creating && (
            <label className="capture-field">
              <span className="capture-field__label">{t("vault.confirmPassword")}</span>
              <Input type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
            </label>
          )}
          {error && <div className="chat-error">{error}</div>}
          <div>
            <Button
              variant="primary"
              disabled={busy || !password.trim() || (creating && !confirm.trim())}
              onClick={() => void (creating ? setup() : unlock())}
            >
              {creating ? t("vault.create") : t("vault.unlock")}
            </Button>
          </div>
          <p style={{ margin: 0, color: "var(--faint)", fontSize: 10.5, lineHeight: 1.55 }}>{t("vault.encryptionHint")}</p>
        </div>
      </Page>
    );
  }

  return (
    <Page narrow>
      <header style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1 className="page__title">{t("module.vault.title")}</h1>
          <p className="page__subtitle">{t("vault.subtitle")}</p>
        </div>
        <Button size="sm" variant="ghost" icon={<Lock size={12} />} onClick={() => void lock()}>
          {t("vault.lock")}
        </Button>
        <Button size="sm" variant="primary" icon={<Plus size={12} />} onClick={() => setForm({ ...EMPTY_FORM })}>
          {t("vault.add")}
        </Button>
      </header>

      {error && <div className="chat-error">{error}</div>}

      {form && (
        <div className="card card__pad" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ fontWeight: 600, fontSize: 12 }}>{form.id ? t("vault.edit") : t("vault.new")}</div>
          <div className="capture-grid">
            <label className="capture-field">
              <span className="capture-field__label">{t("vault.titleField")}</span>
              <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
            </label>
            <label className="capture-field">
              <span className="capture-field__label">{t("vault.username")}</span>
              <Input value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} />
            </label>
            <label className="capture-field">
              <span className="capture-field__label">{t("vault.password")}</span>
              <Input
                type="password"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
              />
            </label>
            <label className="capture-field">
              <span className="capture-field__label">URL</span>
              <Input value={form.url} onChange={(event) => setForm({ ...form, url: event.target.value })} />
            </label>
          </div>
          <label className="capture-field">
            <span className="capture-field__label">{t("vault.notes")}</span>
            <Input value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            <Button variant="primary" disabled={busy} onClick={() => void saveForm()}>
              {t("common.save")}
            </Button>
            <Button variant="ghost" onClick={() => setForm(null)}>
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      )}

      <div className="card">
        {entries.length === 0 ? (
          <div className="files-empty" style={{ padding: "28px 12px" }}>
            {t("vault.empty")}
          </div>
        ) : (
          entries.map((entry) => (
            <div key={entry.id} className="setting-row">
              <div style={{ minWidth: 0 }}>
                <div className="setting-row__label">{entry.title}</div>
                <div className="setting-row__hint">
                  {entry.username || "—"} · {entry.url || "—"}
                </div>
                {visibleId === entry.id && (
                  <div style={{ marginTop: 4, fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text)" }}>
                    {entry.password || "—"}
                  </div>
                )}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
                <IconButton label="Show" onClick={() => setVisibleId(visibleId === entry.id ? null : entry.id)}>
                  {visibleId === entry.id ? <EyeOff size={13} /> : <Eye size={13} />}
                </IconButton>
                <IconButton label="Copy password" onClick={() => copy(entry.password)}>
                  <Copy size={13} />
                </IconButton>
                <IconButton label={t("vault.edit")} onClick={() => setForm({ ...entry })}>
                  <Plus size={13} style={{ transform: "rotate(45deg)" }} />
                </IconButton>
                <IconButton label={t("files.delete")} onClick={() => void remove(entry.id)}>
                  <Trash2 size={13} />
                </IconButton>
              </div>
            </div>
          ))
        )}
      </div>
    </Page>
  );
}
