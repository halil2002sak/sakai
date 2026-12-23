import { useEffect, useRef, useState } from "react";
import DOMPurify from "dompurify";
import { marked } from "marked";
import { RefreshCw, SendHorizontal } from "lucide-react";
import { bridge, type ChatModel } from "../bridge/tauri";
import { Button, IconButton } from "../design/primitives";
import { useSettings } from "../state/settings";
import { newId, shellStore } from "../state/shellStore";
import type { AppProps } from "./types";

type Message = { role: "user" | "assistant"; text: string };

const MODEL_KEY = "sakai_v2_model";

export function ChatApp(props: AppProps) {
  const { t } = useSettings();
  const persisted = Array.isArray(props.tab.payload.messages)
    ? (props.tab.payload.messages as Message[]).filter(
        (item) => item && (item.role === "user" || item.role === "assistant") && typeof item.text === "string",
      )
    : [];
  const [models, setModels] = useState<ChatModel[]>([]);
  const [modelRef, setModelRef] = useState(() => localStorage.getItem(MODEL_KEY) ?? "");
  const [messages, setMessages] = useState<Message[]>(persisted);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const activeRequest = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const loadModels = async () => {
    try {
      const list = await bridge.chat.models();
      setModels(list);
      setModelRef((current) => {
        if (list.some((model) => model.ref === current)) return current;
        const stored = localStorage.getItem(MODEL_KEY) ?? "";
        if (list.some((model) => model.ref === stored)) return stored;
        return list[0]?.ref ?? "";
      });
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    void loadModels();
    let dispose: (() => void) | null = null;
    let cancelled = false;
    void bridge.chat.onEvent((event) => {
      if (event.requestId !== activeRequest.current) return;
      if (event.kind === "delta" && event.text) {
        setMessages((previous) => {
          const next = [...previous];
          for (let index = next.length - 1; index >= 0; index--) {
            if (next[index]!.role === "assistant") {
              next[index] = { ...next[index]!, text: next[index]!.text + event.text };
              break;
            }
          }
          return next;
        });
      } else if (event.kind === "done") {
        activeRequest.current = null;
        setBusy(false);
      } else if (event.kind === "error") {
        activeRequest.current = null;
        setBusy(false);
        setError(event.error ?? t("chat.error"));
      }
    }).then((off) => {
      if (cancelled) off();
      else dispose = off;
    });
    return () => {
      cancelled = true;
      dispose?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (busy) return;
    if (messages.length === 0) return;
    shellStore.updateTabPayload(props.workspaceId, props.tabId, props.paneId, props.paneTabId, {
      ...props.tab.payload,
      messages,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);

  useEffect(() => {
    const node = listRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, busy]);

  const changeModel = (value: string) => {
    setModelRef(value);
    localStorage.setItem(MODEL_KEY, value);
  };

  const send = async () => {
    const text = input.trim();
    if (!text || busy || !modelRef) return;
    const userMessage: Message = { role: "user", text };
    const payload = [...messages, userMessage];
    setInput("");
    setError("");
    setBusy(true);
    setMessages([...payload, { role: "assistant", text: "" }]);
    const requestId = newId("chat");
    activeRequest.current = requestId;
    try {
      await bridge.chat.stream(requestId, modelRef, payload);
    } catch (err) {
      activeRequest.current = null;
      setBusy(false);
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="chat-app">
      <div className="chat-topbar">
        <span style={{ color: "var(--faint)", fontSize: 10.5 }}>{t("chat.model")}</span>
        <select
          className="input"
          style={{ width: 260, height: 24, fontSize: 11 }}
          value={modelRef}
          onChange={(event) => changeModel(event.target.value)}
          disabled={busy}
        >
          {models.length === 0 ? (
            <option value="">{t("chat.noModels")}</option>
          ) : (
            models.map((model) => (
              <option key={model.ref} value={model.ref}>
                {model.ref}
              </option>
            ))
          )}
        </select>
        <IconButton label="Refresh" onClick={() => void loadModels()} disabled={busy}>
          <RefreshCw size={13} />
        </IconButton>
        <span style={{ marginLeft: "auto", color: "var(--faint)", fontSize: 10.5 }}>
          {busy ? t("chat.thinking") : ""}
        </span>
      </div>

      <div className="chat-messages" ref={listRef}>
        {messages.length === 0 ? (
          <div className="chat-empty">
            <div className="chat-empty__title">
              {models.length === 0 ? t("chat.noModels") : t("chat.emptyTitle")}
            </div>
            <div className="chat-empty__text">
              {models.length === 0 ? t("chat.noModelsHint") : t("chat.emptyText")}
            </div>
          </div>
        ) : (
          <div className="chat-messages__inner">
            {messages.map((message, index) => (
              <div key={index} className="chat-msg" data-role={message.role}>
                <span className="chat-msg__label">
                  {message.role === "user" ? t("chat.you") : t("chat.assistant")}
                </span>
                {message.role === "assistant" ? (
                  message.text ? (
                    <div
                      className="chat-msg__bubble chat-markdown"
                      dangerouslySetInnerHTML={{
                        __html: DOMPurify.sanitize(String(marked.parse(message.text, { async: false }))),
                      }}
                    />
                  ) : (
                    <div className="chat-msg__bubble">{busy ? "…" : ""}</div>
                  )
                ) : (
                  <div className="chat-msg__bubble">{message.text}</div>
                )}
              </div>
            ))}
            {error && <div className="chat-error">{error}</div>}
          </div>
        )}
      </div>

      <div className="chat-composer">
        <div className="chat-composer__inner">
          <textarea
            className="chat-composer__input"
            value={input}
            rows={2}
            placeholder={t("chat.placeholder")}
            disabled={busy}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
          />
          <Button
            variant="primary"
            size="sm"
            icon={<SendHorizontal size={12} />}
            disabled={busy || !input.trim() || !modelRef}
            onClick={() => void send()}
          >
            {t("chat.send")}
          </Button>
        </div>
      </div>
    </div>
  );
}
