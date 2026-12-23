# Sakai v2 — Status

## Current milestone

M1 — clean frontend shell + Tauri/core scaffold (done).

## Done

- Backup created and pushed: branch `backup/v1.2.0-main`, tag `legacy-v1.2.0`.
- Working branch: `clean-rewrite`.
- Toolchain verified: rustc/cargo 1.100.1, tauri-cli 2.12.4.
- Rust workspace: `crates/sakai-core` (paths/config/state with tests), `src-tauri` Tauri 2 shell with commands
  `app_info`, `load_config`, `save_config`, `load_state`, `save_state`. `cargo check -p sakai` passes.
- New frontend in `apps/web` (Vite 8 + React 19 + TS): clean design tokens (Graphite/Paper), TR/EN i18n,
  own primitives, command palette (Ctrl+K), workspace rail, top workbench tabs, split pane tree with drag
  dividers, per-pane app tabs, module registry (home + settings functional, other modules placeholders),
  Rust-bridge with localStorage fallback. Typecheck + Vite build pass.
- Tauri config has dev/build hooks and window permissions.

## Done (M2-M3 start)

- `sakai-core::files`: safe relative path resolution + async list/read/write/create/rename/delete (tests).
- Tauri commands: files root/list/read/write/create/rename/delete; terminal PTY manager (portable-pty, shells,
  create/write/resize/close, events `terminal:data`/`terminal:exit`).
- Frontend modules: `FilesApp` (browse/edit/save/create/delete; browser fallback demo fs), `TerminalApp`
  (xterm + fit addon, shell selector, event bridge, desktop-only notice in browser).
- `bunx tsc`, Vite build, cargo tests/check pass.

## Done (M4-M5)

- `crates/sakai-gateway`: provider pool loader (~/.sakai/pools compatible), OpenAI-compatible streaming chat,
  Tauri commands `chat_models` / `chat_stream` with `chat:event` events; `ChatApp` streaming UI + model selector.
- `sakai-core::capture`: pure FFmpeg arg builder + device parser + Twitch/Kick stream URL normalization;
  tests for layout, mirror, silent audio, SRT and URL handling.
- Tauri capture manager (`capture.rs`): sidecar spawn, stderr log tail, graceful `q` stop + timeout taskkill,
  `capture:state` events, commands `capture_state/devices/start/stop`.
- `CaptureApp`: record/live modes, device pickers, mirror, URL/key, elapsed timer, status/errors.
- `cargo test -p sakai-core -p sakai-gateway`, `cargo check -p sakai`, web tsconfig + Vite build pass.

## Done (M6-M8)

- Vault: Argon2id + AES-256-GCM encrypted local vault (`~/.sakai/vault.json`), Tauri commands, `VaultApp`.
- Studio: clean SVG canvas editor (rect/ellipse/text, drag, properties, SVG export).
- Logs: in-memory event log store + `LogsApp`.
- Browser: WebView2 child webview manager (`browser.rs`) + `BrowserApp` (address bar, history, bookmarks,
  vault autofill via `eval`); fixed main-thread deadlock by making browser commands async; external navigation verified via CDP (example.com -> example.org).
- Editor and Preview modules implemented with async file service.
- Legacy v1 removed from branch: Electron desktop, Bun gateway, packages, old tests, geo-core crate,
  old assets/docs. Repo now ~72 tracked files.
- Tauri debug binary launched via WebView2 CDP: shell, split panes, command palette, Terminal PTY,
  Files, Capture devices, Vault setup and module switching verified.
- README and package.json rewritten for v2; `bun run check` = cargo tests + cargo check + TS + Vite build.

## Next

1. Verify/fix Browser child webview external navigation (currently creates child webview but stays about:blank in debug run).
2. Add editor/preview polish, gateway tool loop + streaming markdown, capture preview.
3. Tauri packaging (`bun run tauri:build`), bundle FFmpeg sidecar/pools, release notes.
4. Push `clean-rewrite`, then merge to main when packaging is verified.

## Known risks / notes

- Browser embedding: Tauri/WebView2 multiwebview support must be verified; fallback is separate WebView windows per browser pane/content.
- Old v1 code stays on `main` / backup branches; remove legacy files only when v2 reaches parity.
- `monocolor` was an external `file:../monocolor` dependency; v2 must own its design primitives.


## Session checkpoint (rewrite core complete)

- Tüm modüller gerçek bileşenlerle kayıtlı: Home, Chat, Browser, Terminal, Files, Editor, Capture, Studio, Vault, Preview, Logs, Settings.
- Browser WebView2 child webview deadlock'u async komutlarla çözüldü; dış URL gezinmesi CDP ile doğrulandı.
- `bun run check` yeşil (Rust testleri + cargo check + TS + Vite build); `clean-rewrite` GitHub'a push edildi.
- Kalan: Tauri release paketleme + FFmpeg/pools resource bundle; tasarım cilalama turu (kullanıcıyla birlikte).


## Packaging + pre-design checklist

- `bun run tauri:build` passed; NSIS installer: `target/release/bundle/nsis/Sakai_2.0.0_x64-setup.exe` (63.5 MiB), FFmpeg + pools resources bundled.
- Browser: http/https restriction, overlay/tab visibility handling; Chat: markdown + persisted messages; Capture status indicator; workspace rename/delete.
- Still optional polish before design: capture preview, provider management UI, tool-calling loop, syntax highlighting, file rename dialog.
