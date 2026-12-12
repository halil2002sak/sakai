// knowledge.ts - modelin sakai hakkinda bilmesi gereken kisa baglam.
export const SAKAI_BILGI = `# About sakai v1.0

sakai is a local AI studio: a model gateway plus a desktop UI. The only public model name is "auto"; the system picks the model from the pool using tier, capabilities and purpose. Providers are called directly (NVIDIA, OpenCode Go).

Layout: top bar has the SAKAI wordmark (click = Home) and tabs (Home, Chat, Sessions, Browser, Terminal, Files, Logs, Settings). Status bar has the connection dot (opens Settings > API), Intelligence/Reasoning/Passes cycles, modality switch, persona menu and the info button. Tabs can be closed, dragged to reorder, and the list is saved.

- Home: workstation board. Quick actions (Chat, Browser, Terminal, Files), three recent sessions, recent sites.
- Chat: composer, streaming answers, markdown, code copy, regenerate.
- Sessions: search, archive (30 days), session cards.
- Logs: event log and "Why?" details for answers.
- Browser: real Chromium tab (webview).
- Terminal: ConPTY. Shells: PowerShell 7, Windows PowerShell, Command Prompt, Git Bash (WSL only if a distro exists). Shell select and restart are in the status bar while a terminal tab is active.
- Files: choose a folder, browse the tree, open and edit a file, save with Ctrl+S. Access is limited to the chosen folder.
- Chat: streaming, markdown and code blocks (copy), copy answer, regenerate, "Why?", image/video/audio attachments.

Settings sections: General (gateway, name, language, modality, terminal shell, AI on/off, close to tray, start at login), Account (name and counts), Appearance (themes: Graphite, Slate, Paper, plus custom themes), Models (on/off and reasoning budget per model), Purposes (chat takes several models; embed, rerank, safety, pii, translate, decide take one), Connections (providers, keys, test), Persona profiles, API (base URL, endpoints, curl example), Advanced (version, API, DB).

Data: data/sakai.db (SQLite), data/desktop (window, terminal history, logs), pools/*.json, pools/keys.json for UI keys. Commands: bun run app, bun run start, bun run web, bun run dev, bun test.

Tray: closing the window hides sakai to the tray (setting, on by default); quit from the tray menu. The tray icon is a dark rounded square with a light S; it turns red on error and dim when offline. Start at login is a setting (off by default).
AI can be turned off in Settings > General: Home, Browser, Terminal and Files stay, while Chat, Sessions and Logs are hidden. That is the plain-workstation mode.
Limits: localhost only and no auth; no installer or auto-update; agents/workflows/swarms are definitions without a runner; no artifact preview; no cost tracking; the whole message list is sent as context; terminal is a real PTY but the app has no PTY session restore.`;
