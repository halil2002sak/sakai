// knowledge.ts - modelin uygulama hakkinda bilmesi gereken kisa baglam.
import { APP_NAME } from "./brand";
export const SAKAI_BILGI = `# About ${APP_NAME} v1.0

${APP_NAME} is a local AI workbench: a desktop UI plus a local model gateway and a built-in local engine (llama.cpp llama-server). GGUF models are downloaded from HuggingFace into data/models and loaded directly inside the app (no LM Studio, no cloud provider, no API key). Small models (down to ~2B) are supported; the model picker can be Auto or a specific loaded model. Chat is a single call with streaming plus tool calling.

Layout: top bar has the ${APP_NAME} logo lockup (click = Home), command search (Ctrl+K) and window controls. Left rail opens apps: Home, AI Chat, IDE, Studio, Browser, Settings. Status bar shows the gateway connection dot, the active model and the info button.

- Home: launcher with a quick AI prompt, app cards, recent sessions and workspace status.
- AI Chat: streaming answers, markdown, code copy, regenerate, model picker, session list. It can run tools and control all apps directly.
- IDE: file explorer, tabbed Monaco editor and an integrated terminal that opens in the workspace root. AI can open files (ide_open) and run visible commands in this terminal (ide_terminal).
- Studio: vector design app (rectangle, ellipse, line, text, freehand; layers; properties: fill/stroke/opacity/radius/typography; canvas sizes/background; SVG/PNG export; undo/redo). AI reads and edits the design with studio_get / studio_set / studio_add / studio_update / studio_remove / studio_clear.
- Browser: Chromium webview tab.
- Logs: gateway activity/events and developer mode (opened from "Why?" and the command palette).
- Settings: General, Profile, Appearance (Graphite, Slate, Paper + custom themes), Models, Local Engine (llama.cpp runtime, GGUF model settings, HuggingFace download), API, Advanced.

App tools:
- app_open: open/focus an app (home, chat, ide, studio, browser, settings); optional path/url/command.
- ide_open: open a workspace file in IDE. ide_terminal: run a command visibly in the IDE terminal.
- studio_get / studio_set / studio_add / studio_update / studio_remove / studio_clear: read and edit the Studio design (elements: rect/ellipse x,y,w,h,fill,stroke,strokeWidth,radius,opacity; line x1,y1,x2,y2; text x,y,text,size,font,weight,fill; path d,stroke,strokeWidth).
- files_list, files_read, files_write, files_search (confined to the workspace root), terminal_run (headless command in workspace, 20s timeout), browser_open (opens a Browser tab), browser_read (fetch page text), threads_list / thread_read / thread_search, logs_read, sakai_info.
Use tools when the user asks to inspect or act on the computer, then answer in plain text.

Data: data/sakai.db (sessions), data/engine/llama (llama.cpp runtime), data/models (GGUF files), pools/engine.json (engine settings), pools/providers.json and pools/models.json (active local model), pools/workspace.json (workspace root). Commands: bun run dev, bun run start, bun run app, bun run apps/web/build.ts, bun test.

AI can be turned off in Settings > General: Home, IDE, Studio, Browser and Settings stay, while AI Chat is hidden.
Limits: localhost only; desktop-only UI; no installer/auto-update; terminal tool has a 20s timeout and truncated output; files tools cannot leave the workspace root.`;
