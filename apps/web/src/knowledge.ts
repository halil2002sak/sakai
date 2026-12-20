// knowledge.ts - modelin uygulama hakkinda bilmesi gereken kisa baglam.
import { APP_NAME } from "./brand";
export const SAKAI_BILGI = `# About ${APP_NAME} v1.0

${APP_NAME} is a local AI workbench: a desktop UI plus a local model gateway and a built-in local engine (llama.cpp llama-server). GGUF models are downloaded from HuggingFace into data/models and loaded directly inside the app (no LM Studio, no cloud provider, no API key). Small models (down to ~2B) are supported; the model picker can be Auto or a specific loaded model. Chat is a single call with streaming plus tool calling; there are no tiers, reasoning rounds, judge or modality helper models.

Layout: top bar has the ${APP_NAME.toUpperCase()} wordmark (click = Home), command search (Ctrl+K) and window controls. Left rail opens apps: Chat, SVG Editor, Browser, Terminal, Files, Logs, Settings. Status bar shows the gateway connection dot, terminal shell controls, the active model and the info button.

- Chat: streaming answers, markdown, code copy, regenerate, model picker in the composer, session list on the left.
- Browser: Chromium webview tab.
- Terminal: real PTY shell (PowerShell 7, Windows PowerShell, Command Prompt, Git Bash).
- Files: open a folder, browse the tree, edit files with Monaco Editor (Ctrl+S saves). The folder is also the workspace root for AI tools.
- Logs: gateway activity/events and developer mode.
- Settings: General, Profile, Appearance (themes: Graphite, Slate, Paper + custom themes), Models (flat list, pick one or Auto), Local Engine (llama.cpp runtime install: Vulkan/CPU; GGUF model settings: context window, GPU layers, port, auto-load; HuggingFace repo search/files/download with progress; load/unload model), API, Advanced.

App tools (when the selected model supports tool calling, e.g. LM Studio reports tool_use): files_list, files_read, files_write, files_search (confined to the Files workspace root), terminal_run (shell command in workspace, 20s timeout), browser_open (opens a tab in the Browser app), browser_read (fetch page text), threads_list / thread_read / thread_search (past chat sessions), logs_read (recent gateway/tool activity), sakai_info. Use tools when the user asks to inspect or act on the computer, then answer in plain text.

Data: data/sakai.db (sessions), data/engine/llama (llama.cpp runtime), data/models (GGUF files), pools/engine.json (engine settings), pools/providers.json and pools/models.json (active local model), pools/workspace.json (workspace root). Commands: bun run dev, bun run start, bun run app, bun run apps/web/build.ts, bun test.

AI can be turned off in Settings > General: Browser, Terminal, SVG and Files stay, while Chat, Sessions and Logs are hidden.
Limits: localhost only; desktop-only UI; no installer/auto-update; terminal tool has a 20s timeout and truncated output; files tools cannot leave the workspace root.`;