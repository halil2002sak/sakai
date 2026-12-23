import { useEffect, useState } from "react";
import { RefreshCw, Square, Video } from "lucide-react";
import { bridge, type CaptureMode, type CaptureState, type DeviceList } from "../bridge/tauri";
import { Button, Input, Page, Segmented } from "../design/primitives";
import { useSettings } from "../state/settings";
import type { AppProps } from "./types";

const EMPTY_STATE: CaptureState = {
  active: false,
  mode: null,
  startedAt: 0,
  file: "",
  error: "",
  dir: "~/.sakai/recordings",
};

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (value: number) => String(value).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}

function CaptureTimer({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [startedAt]);
  return <span style={{ fontFamily: "var(--font-mono)" }}>{formatDuration((now - startedAt) / 1000)}</span>;
}

export function CaptureApp(_props: AppProps) {
  const { t } = useSettings();
  const [mode, setMode] = useState<CaptureMode>("record");
  const [devices, setDevices] = useState<DeviceList>({ cameras: [], mics: [] });
  const [camera, setCamera] = useState("");
  const [mic, setMic] = useState("");
  const [mirror, setMirror] = useState(true);
  const [url, setUrl] = useState(() => localStorage.getItem("sakai_v2_cap_url") ?? "");
  const [key, setKey] = useState(() => localStorage.getItem("sakai_v2_cap_key") ?? "");
  const [state, setState] = useState<CaptureState>(EMPTY_STATE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadingDevices, setLoadingDevices] = useState(false);

  const loadDevices = async () => {
    setLoadingDevices(true);
    try {
      setDevices(await bridge.capture.devices());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingDevices(false);
    }
  };

  useEffect(() => {
    void bridge.capture.state().then(setState).catch(() => {});
    void loadDevices();
    let dispose: (() => void) | null = null;
    let cancelled = false;
    void bridge.capture.onState((next) => setState(next)).then((off) => {
      if (cancelled) off();
      else dispose = off;
    });
    return () => {
      cancelled = true;
      dispose?.();
    };
  }, []);

  useEffect(() => {
    localStorage.setItem("sakai_v2_cap_url", url);
  }, [url]);
  useEffect(() => {
    localStorage.setItem("sakai_v2_cap_key", key);
  }, [key]);

  const start = async () => {
    setBusy(true);
    setError("");
    try {
      const next = await bridge.capture.start({ mode, camera, mic, url: url.trim(), key: key.trim(), mirror });
      setState(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    setBusy(true);
    try {
      setState(await bridge.capture.stop());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page narrow>
      <header style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span
          style={{
            display: "grid",
            width: 36,
            height: 36,
            placeItems: "center",
            border: "1px solid var(--border)",
            borderRadius: 10,
            background: "var(--surface)",
            color: "var(--muted)",
          }}
        >
          <Video size={18} />
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1 className="page__title">{t("module.capture.title")}</h1>
          <p className="page__subtitle">{t("module.capture.desc")}</p>
        </div>
      </header>

      <div className="card card__pad" style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ color: "var(--faint)", fontSize: 10.5 }}>{t("capture.mode")}</span>
        <Segmented<CaptureMode>
          value={mode}
          options={[
            { value: "record", label: t("capture.record") },
            { value: "stream", label: t("capture.stream") },
          ]}
          onChange={setMode}
        />
        <span className="capture-status" data-active={state.active ? "true" : undefined} style={{ marginLeft: "auto" }}>
          <span className="capture-dot" />
          {state.active
            ? `${state.mode === "stream" ? t("capture.live") : t("capture.recording")} · `
            : `${t("capture.ready")} · `}
          {state.active ? <CaptureTimer startedAt={state.startedAt} /> : "00:00"}
        </span>
      </div>

      <div className="capture-grid">
        <label className="capture-field">
          <span className="capture-field__label">{t("capture.camera")}</span>
          <select className="capture-select" value={camera} onChange={(event) => setCamera(event.target.value)}>
            <option value="">{t("capture.noCamera")}</option>
            {devices.cameras.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="capture-field">
          <span className="capture-field__label">{t("capture.mic")}</span>
          <select className="capture-select" value={mic} onChange={(event) => setMic(event.target.value)}>
            <option value="">{t("capture.micOff")}</option>
            {devices.mics.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <div className="capture-field" style={{ justifyContent: "flex-end" }}>
          <label className="capture-toggle">
            <input type="checkbox" checked={mirror} onChange={(event) => setMirror(event.target.checked)} />
            {t("capture.mirror")}
          </label>
          <Button size="sm" variant="ghost" icon={<RefreshCw size={12} />} disabled={loadingDevices} onClick={() => void loadDevices()}>
            {t("capture.camera")}
          </Button>
        </div>
      </div>

      {mode === "stream" && (
        <div className="card card__pad capture-grid">
          <label className="capture-field">
            <span className="capture-field__label">{t("capture.server")}</span>
            <Input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="rtmps://.../app/" spellCheck={false} />
          </label>
          <label className="capture-field">
            <span className="capture-field__label">{t("capture.streamKey")}</span>
            <Input
              type="password"
              value={key}
              onChange={(event) => setKey(event.target.value)}
              placeholder="sk_..."
              autoComplete="off"
            />
          </label>
          <div style={{ gridColumn: "1 / -1", color: "var(--faint)", fontSize: 10.5, lineHeight: 1.5 }}>
            {t("capture.streamHint")}
          </div>
        </div>
      )}

      {(error || state.error) && (
        <div className="chat-error" style={{ padding: "10px 12px" }}>
          {error || state.error}
        </div>
      )}

      <div className="card card__pad" style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Button
          variant="primary"
          icon={state.active ? <Square size={12} /> : <Video size={12} />}
          disabled={busy || (!state.active && mode === "stream" && !url.trim())}
          onClick={() => void (state.active ? stop() : start())}
        >
          {state.active
            ? t("capture.stop")
            : mode === "stream"
              ? t("capture.startStream")
              : t("capture.startRecord")}
        </Button>
        <div style={{ minWidth: 0, flex: 1, color: "var(--faint)", fontSize: 10.5, lineHeight: 1.5 }}>
          <div>{t("capture.dir")}: {state.dir}</div>
          {state.file && <div style={{ fontFamily: "var(--font-mono)", overflow: "hidden", textOverflow: "ellipsis" }}>{state.file}</div>}
        </div>
      </div>
    </Page>
  );
}
