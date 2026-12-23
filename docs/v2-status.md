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

## In progress / next

1. Browser/Vault/filter + Studio + Logs/Preview/Editor modules.
2. Remove legacy v1 code (apps/desktop Electron, apps/gateway Bun, packages, old tests) once v2 modules cover them.
3. Run Tauri app, packaging + README v2.

## Known risks / notes

- Browser embedding: Tauri/WebView2 multiwebview support must be verified; fallback is separate WebView windows per browser pane/content.
- Old v1 code stays on `main` / backup branches; remove legacy files only when v2 reaches parity.
- `monocolor` was an external `file:../monocolor` dependency; v2 must own its design primitives.
