# Sakai v2 — Rewrite Plan

> Working branch: `clean-rewrite`. Backup: branch `backup/v1.2.0-main`, tag `legacy-v1.2.0`.
> This file is the durable source of truth for the rewrite; update it at every milestone.

## Goals

- Rewrite the application from scratch in clean, English-only code (identifiers, comments, docs, tests).
- Runtime stack: **Tauri 2 + Rust backend + React/TypeScript frontend**.
- Remove Electron, Bun runtime (gateway), Node-only runtime dependencies and the Chrome extension compatibility layer.
- Keep the product identity and design language (monocolor tokens, dark/light themes, TR + EN UI).
- Redesign the shell and applications with cleaner state/UI logic while preserving the core workflow:
  workspaces → tabs → split panes → per-pane tabs → applications.
- Browser features become first-party Sakai modules: password vault, downloads, history, simple ad/tracker filter,
  reader mode. No Chrome Web Store / Chrome extension compatibility.

## Non-goals (v2)

- Chrome extension support (MV2/MV3), CRX install, Web Store compatibility.
- Bundling an external `monocolor` folder: v2 owns its design tokens/components inside the repo.

## Target architecture

```
Cargo.toml                 Rust workspace
crates/
  sakai-core/              paths, config, state persistence, secrets/vault, capture args, process helpers
  sakai-gateway/           axum HTTP/SSE gateway, providers, chat pipeline, tool execution
src-tauri/                 Tauri 2 desktop shell (commands, tray, windows, sidecars, permissions)
apps/web/                  React + TypeScript + Vite frontend (clean rewrite)
  src/
    app/                   shell, routing/state, workspace/tab/pane models
    modules/               built-in applications (chat, browser, terminal, editor, files, capture, studio, ...)
    design/                tokens, primitives (no shadows; monocolor-like palette)
    i18n/                  tr + en
    bridge/                typed Tauri IPC wrappers
```

## Data root

`~/.sakai` (override `SAKAI_HOME`):

- `config.json`, `state.json` — app settings and workspace/session UI state
- `vault.json` (encrypted) — passwords/secrets
- `recordings/`, `data/`, `logs/`

## Milestones

- M0: backup branch/tag, plan/status, Rust workspace + core crate skeleton, Tauri config. **(in progress)**
- M1: Vite React frontend shell, design tokens, i18n, layout (rail, top tabs, pane grid, pane tabs), state stores,
  Tauri bridge, theme.
- M2: Rust core commands (paths, config/state, file ops async, secrets vault) + integration tests.
- M3: terminal (`portable-pty`), files, editor (CodeMirror or Monaco via Vite), preview.
- M4: axum gateway embedded in Tauri, OpenAI-compatible provider pool, streaming chat, tool loop, session store.
- M5: capture (FFmpeg sidecar: screen + camera, record/stream RTMP/RTMPS/SRT, Kick/Twitch URL normalization).
- M6: browser (WebView2 integration — evaluate Tauri multiwebview; fallback separate webview window), vault autofill,
  history/downloads, ad/tracker filter.
- M7: Studio redesign, docs, logs, settings, command palette, shortcuts, workspace persistence.
- M8: packaging (Tauri bundle), smoke/e2e tests, remove legacy code and update README/version to 2.0.0.

## Rules

- Every milestone: `cargo test`, `cargo clippy` (if clean), frontend `bun run check` equivalent, commit.
- Keep UI text TR + EN.
- No secrets in repo; `.env`, `keys`, `vault.json`, `build/` ignored.
- Update `docs/v2-status.md` after each meaningful step; commit before switching context.
