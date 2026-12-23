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

## In progress / next

1. Rust core commands: async files, app data, vault (encrypted), terminal PTY.
2. Real modules: terminal, files, editor; capture; gateway/chat; browser; studio.
3. Remove legacy v1 code (apps/desktop Electron, apps/gateway Bun, packages, old tests) once v2 modules cover them.
4. Packaging + README v2.

## Known risks / notes

- Browser embedding: Tauri/WebView2 multiwebview support must be verified; fallback is separate WebView windows per browser pane/content.
- Old v1 code stays on `main` / backup branches; remove legacy files only when v2 reaches parity.
- `monocolor` was an external `file:../monocolor` dependency; v2 must own its design primitives.
