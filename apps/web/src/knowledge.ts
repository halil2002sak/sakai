// knowledge.ts - modelin uygulama hakkinda bilmesi gereken kisa baglam.
import { APP_NAME } from "./brand";
export const SAKAI_BILGI = `# About ${APP_NAME} v1.0

${APP_NAME} is a local AI workbench for Windows: an Electron desktop shell, a local Bun gateway, and a built-in local engine (llama.cpp llama-server). GGUF models are downloaded from HuggingFace into .sakai/data/models and loaded in-app (no cloud provider or API key needed for local models). Optional cloud providers can be added in Settings with their own API keys.

Layout: single Chrome-like window with grouped tabs (New tab, AI Chat per conversation, Sessions, Files, Preview, Editor, Terminal, Studio, Browser, Model Manager, API, Profile, Docs, Logs, Settings). First launch shows a welcome wizard (replay from Settings). Top bar has the ${APP_NAME} mark, command search (Ctrl+K) and window controls; app toolbar sits under the tab strip. Tabs of the same kind group automatically; + opens multiple new tabs.

- AI Chat: streaming answers, markdown, code copy, regenerate, model picker, session drawer. It can call tools and control apps.
- Files: folder tree for the workspace (folder picker, open file in Editor).
- Editor: one Monaco tab per file, Ctrl+S save, unsaved-close confirmation. AI can open files (ide_open).
- Terminal: ConPTY tab per shell (PowerShell 7, Windows PowerShell, cmd, Git Bash, WSL). AI can run visible commands (ide_terminal).
- Studio: vector design (rect, ellipse, line, text, pen/path); select, 8 resize handles, rotation handle and angle field; grid (20px), snap with smart alignment guides; multi-select (Shift+click, marquee); duplicate, reorder, delete; boolean ops (unite/subtract/intersect/exclude); fill/stroke/opacity/radius/typography; canvas presets; SVG/PNG export (transparent background). AI edits designs with studio_get / studio_set / studio_add / studio_update / studio_remove / studio_clear.
- Browser: Chromium webview tab (Ctrl+L focus address).
- Logs: gateway activity/events and developer mode.
- Settings: General, Profile, Appearance (Graphite, Slate, Paper + custom themes), Models, Local Engine (llama.cpp runtime, GGUF download), API, Advanced.

App tools: app_open (home, chat, files, editor, terminal, studio, browser, logs, settings), ide_open, ide_terminal, studio_get/set/add/update/remove/clear, files_list/read/write/search (workspace root only), terminal_run (20s timeout), browser_open/browser_read, threads_list/read/search, logs_read, sakai_info.

Data: everything lives in the .sakai folder next to the app (or repo root in dev): .sakai/data/sakai.db (sessions), .sakai/data/engine/llama (runtime), .sakai/data/models (GGUF), .sakai/data/desktop (logs, prefs, window state), .sakai/pools (providers, models, keys, engine, workspace). AI can be turned off in Settings > General.

Limits: localhost only; Windows desktop only; terminal tool has a 20s timeout; files tools cannot leave the workspace root.`;
