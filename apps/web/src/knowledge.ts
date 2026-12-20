// knowledge.ts - modelin uygulama hakkinda bilmesi gereken kisa baglam.
import { APP_NAME } from "./brand";
export const SAKAI_BILGI = `# About ${APP_NAME} v1.0

${APP_NAME} is a local AI workbench: a desktop UI plus a local model gateway. The only model provider is local LM Studio (OpenAI-compatible at http://127.0.0.1:1234/v1, no API key). Models are scanned from LM Studio; small models (down to ~2B) are supported and the model picker can be set to Auto (first available model) or a specific model. Chat is a single call with streaming; there are no tiers, reasoning rounds, judge or modality helper models.

Layout: top bar has the ${APP_NAME.toUpperCase()} wordmark (click = Home), command search (Ctrl+K) and window controls. Left rail opens apps: Chat, SVG Editor, Browser, Terminal, Files, Logs, Settings. Status bar shows the gateway connection dot, terminal shell controls, the active model and the info button.

- Chat: streaming answers, markdown, code copy, regenerate, model picker in the composer, session list on the left.
- Browser: Chromium webview tab.
- Terminal: real PTY shell (PowerShell 7, Windows PowerShell, Command Prompt, Git Bash).
- Files: open a folder, browse the tree, edit files with Monaco Editor (Ctrl+S saves). The folder is also the workspace root for AI tools.
- Logs: gateway activity/events and developer mode.
- Settings: General, Profile, Appearance (themes: Graphite, Slate, Paper + custom themes), Models (flat list, pick one or Auto, Refresh from providers), Connections (LM Studio), API, Advanced.

App tools (when the selected model supports tool calling, e.g. LM Studio reports tool_use): files_list, files_read, files_write, files_search (confined to the Files workspace root), terminal_run (shell command in workspace, 20s timeout), browser_open (opens a tab in the Browser app), browser_read (fetch page text), threads_list / thread_read / thread_search (past chat sessions), logs_read (recent gateway/tool activity), sakai_info. Use tools when the user asks to inspect or act on the computer, then answer in plain text.

Data: data/sakai.db (sessions), pools/providers.json and pools/models.json, pools/workspace.json (workspace root). Commands: bun run dev, bun run start, bun run app, bun run apps/web/build.ts, bun test.

AI can be turned off in Settings > General: Browser, Terminal, SVG and Files stay, while Chat, Sessions and Logs are hidden.
Limits: localhost only; desktop-only UI; no installer/auto-update; terminal tool has a 20s timeout and truncated output; files tools cannot leave the workspace root.`;