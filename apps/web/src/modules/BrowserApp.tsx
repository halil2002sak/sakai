import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Globe, Lock, RotateCw, Star } from "lucide-react";
import { bridge, isTauriRuntime, type VaultEntry } from "../bridge/tauri";
import { IconButton } from "../design/primitives";
import { useOverlayOpen } from "../state/overlay";
import { useSettings } from "../state/settings";
import type { AppProps } from "./types";

const URL_KEY = "sakai_v2_browser_url";
const HISTORY_KEY = "sakai_v2_browser_history";
const BOOKMARKS_KEY = "sakai_v2_browser_bookmarks";

function readList(key: string): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "[]") as unknown;
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function writeList(key: string, value: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function hostOf(raw: string): string {
  try {
    return new URL(raw).host.replace(/^www\./, "");
  } catch {
    return raw;
  }
}

function fillScript(entry: VaultEntry): string {
  const username = JSON.stringify(entry.username);
  const password = JSON.stringify(entry.password);
  return `(() => {
    const user = ${username};
    const pass = ${password};
    const inputs = Array.from(document.querySelectorAll('input'));
    const userInput = inputs.find((input) => input.type === 'email' || /user|email|login|account/i.test((input.name || '') + (input.id || '') + (input.placeholder || '') + (input.autocomplete || '')));
    const passInput = inputs.find((input) => input.type === 'password');
    const setValue = (input, value) => {
      if (!input || !value) return;
      input.focus();
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };
    setValue(userInput, user);
    setValue(passInput, pass);
  })()`;
}

export function BrowserApp({ workspaceId, paneTabId, active }: AppProps) {
  const { t } = useSettings();
  const overlayOpen = useOverlayOpen();
  const sessionId = useMemo(() => `vb-${workspaceId}-${paneTabId}`, [workspaceId, paneTabId]);
  const initialUrl = useMemo(() => localStorage.getItem(URL_KEY) || "https://example.com", []);
  const [input, setInput] = useState(initialUrl);
  const [currentUrl, setCurrentUrl] = useState(initialUrl);
  const [history, setHistory] = useState<string[]>(() => readList(HISTORY_KEY));
  const [bookmarks, setBookmarks] = useState<string[]>(() => readList(BOOKMARKS_KEY));
  const [vaultEntries, setVaultEntries] = useState<VaultEntry[]>([]);
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [error, setError] = useState("");
  const stageRef = useRef<HTMLDivElement | null>(null);
  const createdRef = useRef(false);

  const pushHistory = useCallback((url: string) => {
    if (!url) return;
    setHistory((previous) => {
      const next = [url, ...previous.filter((item) => item !== url)].slice(0, 20);
      writeList(HISTORY_KEY, next);
      return next;
    });
    localStorage.setItem(URL_KEY, url);
  }, []);

  // Create the native WebView2 child and keep its bounds in sync with the stage container.
  useEffect(() => {
    if (!isTauriRuntime) return;
    const stage = stageRef.current;
    if (!stage) return;
    let disposed = false;
    let unlisten: (() => void) | null = null;
    let observer: ResizeObserver | null = null;

    const syncBounds = () => {
      if (disposed) return;
      const rect = stage.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) {
        void bridge.browser.visible(sessionId, false).catch(() => {});
        return;
      }
      void bridge.browser
        .setBounds(sessionId, rect.left, rect.top, rect.width, rect.height)
        .then(() => bridge.browser.visible(sessionId, true))
        .catch(() => {});
    };

    void (async () => {
      try {
        const rect = stage.getBoundingClientRect();
        await bridge.browser.create(
          sessionId,
          initialUrl,
          rect.left,
          rect.top,
          Math.max(1, rect.width),
          Math.max(1, rect.height),
        );
        if (disposed) {
          await bridge.browser.close(sessionId);
          return;
        }
        createdRef.current = true;
        const off = await bridge.browser.onEvent((event) => {
          if (event.id !== sessionId) return;
          setCurrentUrl(event.url);
          setInput(event.url);
          setError("");
          pushHistory(event.url);
        });
        if (disposed) off();
        else unlisten = off;
        syncBounds();
      } catch (err) {
        if (!disposed) setError(err instanceof Error ? err.message : String(err));
      }
    })();

    observer = new ResizeObserver(() => syncBounds());
    observer.observe(stage);
    window.addEventListener("resize", syncBounds);
    const timer = window.setTimeout(syncBounds, 60);

    return () => {
      disposed = true;
      window.clearTimeout(timer);
      window.removeEventListener("resize", syncBounds);
      observer?.disconnect();
      unlisten?.();
      if (createdRef.current) {
        createdRef.current = false;
        void bridge.browser.close(sessionId).catch(() => {});
      }
    };
  }, [sessionId, initialUrl, pushHistory]);

  // Hide the native child webview when the pane tab is inactive or a DOM overlay is open.
  useEffect(() => {
    if (!isTauriRuntime) return;
    const stage = stageRef.current;
    if (!stage) return;
    let cancelled = false;
    const update = () => {
      if (cancelled) return;
      if (!active || overlayOpen) {
        void bridge.browser.visible(sessionId, false).catch(() => {});
        return;
      }
      const rect = stage.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) {
        void bridge.browser.visible(sessionId, false).catch(() => {});
        return;
      }
      void bridge.browser
        .setBounds(sessionId, rect.left, rect.top, rect.width, rect.height)
        .then(() => bridge.browser.visible(sessionId, true))
        .catch(() => {});
    };
    const frame = requestAnimationFrame(update);
    const observer = new ResizeObserver(update);
    observer.observe(stage);
    window.addEventListener("resize", update);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [active, overlayOpen, sessionId]);

  // Refresh vault state so matching credentials can be offered as autofill.
  useEffect(() => {
    void (async () => {
      try {
        const status = await bridge.vault.status();
        setVaultUnlocked(status.unlocked);
        if (status.unlocked) setVaultEntries(await bridge.vault.entries());
      } catch {
        /* vault unavailable */
      }
    })();
  }, [currentUrl]);

  const matchingEntries = useMemo(() => {
    const host = hostOf(currentUrl);
    if (!host) return [];
    return vaultEntries.filter((entry) => {
      if (!entry.url) return false;
      const entryHost = hostOf(normalizeUrl(entry.url));
      return entryHost === host || host.endsWith(`.${entryHost}`);
    });
  }, [currentUrl, vaultEntries]);

  const go = (raw: string) => {
    const target = normalizeUrl(raw);
    if (!target) return;
    setError("");
    setInput(target);
    setCurrentUrl(target);
    pushHistory(target);
    if (isTauriRuntime) {
      void bridge.browser.navigate(sessionId, target).catch((err) => setError(String(err)));
    }
  };

  const back = () => {
    if (isTauriRuntime) void bridge.browser.eval(sessionId, "history.back()").catch(() => {});
  };
  const forward = () => {
    if (isTauriRuntime) void bridge.browser.eval(sessionId, "history.forward()").catch(() => {});
  };
  const reload = () => {
    if (isTauriRuntime) void bridge.browser.eval(sessionId, "location.reload()").catch(() => {});
    else setCurrentUrl((value) => `${value}`);
  };

  const toggleBookmark = () => {
    setBookmarks((previous) => {
      const next = previous.includes(currentUrl)
        ? previous.filter((item) => item !== currentUrl)
        : [...previous, currentUrl];
      writeList(BOOKMARKS_KEY, next);
      return next;
    });
  };

  const fill = (entry: VaultEntry) => {
    if (isTauriRuntime) void bridge.browser.eval(sessionId, fillScript(entry)).catch(() => {});
  };

  const bookmarked = bookmarks.includes(currentUrl);

  return (
    <div className="browser-app">
      <div className="browser-toolbar">
        <IconButton label={t("browser.back")} onClick={back}>
          <ArrowLeft size={14} />
        </IconButton>
        <IconButton label={t("browser.forward")} onClick={forward}>
          <ArrowRight size={14} />
        </IconButton>
        <IconButton label={t("browser.reload")} onClick={reload}>
          <RotateCw size={13} />
        </IconButton>
        <div className="browser-address-wrap">
          {currentUrl.startsWith("https://") ? <Lock size={11} style={{ color: "var(--faint)", flexShrink: 0 }} /> : <Globe size={12} style={{ color: "var(--faint)", flexShrink: 0 }} />}
          <input
            className="browser-address"
            value={input}
            spellCheck={false}
            aria-label={t("browser.address")}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && go(input)}
          />
        </div>
        <IconButton label={t("browser.bookmark")} active={bookmarked} onClick={toggleBookmark}>
          <Star size={13} />
        </IconButton>
      </div>

      <div className="browser-subbar">
        {vaultUnlocked && matchingEntries.length > 0 ? (
          matchingEntries.map((entry) => (
            <button key={entry.id} type="button" className="browser-chip" onClick={() => fill(entry)} title={t("browser.vaultFill")}>
              <Lock size={10} />
              {t("browser.vaultFill")}: {entry.title}
            </button>
          ))
        ) : (
          <span style={{ flexShrink: 0 }}>{vaultUnlocked ? t("browser.history") : t("browser.vaultLocked")}</span>
        )}
        <span style={{ flex: 1 }} />
        {history.slice(0, 6).map((item) => (
          <button
            key={item}
            type="button"
            className="browser-chip"
            title={item}
            onClick={() => go(item)}
          >
            {hostOf(item)}
          </button>
        ))}
      </div>

      {error && <div className="chat-error" style={{ margin: 8 }}>{error}</div>}

      <div className="browser-stage" ref={stageRef}>
        {!isTauriRuntime && (
          <iframe title="Sakai browser preview" src={currentUrl} sandbox="allow-scripts allow-same-origin allow-forms allow-popups" />
        )}
      </div>
    </div>
  );
}
