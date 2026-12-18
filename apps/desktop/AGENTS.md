# apps/desktop — Electron

`electron/main.cjs` — tek süreç: pencere + tray + `app://` protokolü + IPC.
`electron/preload.cjs` — `window.sakaiWin` (`api.key()`, `gateway()`, `gwAkis()`, files/term/prefs).
Tray ikonları: `electron/tray/` (tema duyarlı ICO). `icon.png`.

## Kurallar
- `protocol.registerSchemesAsPrivileged([{scheme:"app",…}])` `app.whenReady()` **önce** çağrılır.
- `protocol.handle("app", …)`: dev'de `apps/web/public` servis + `/__dev`, `/__build`, `/__ver` → 8522
  proxy; paketliyken `resources/web`. Pencere: `win.loadURL("app://"+BRAND.slug+"/")`.
- Marka: `brandOku()` → `apps/web/src/brand.json` (name, slug, appId, dbFile); sabit isim yazma.
- IPC: `api:key` (SAKAI_POOLS || KAYNAK/pools/api-key.json), `gw:istek` (8520'ye Bearer +
  `x-sakai-internal`; SSE `gw:parca`/`gw:bitti`) → `node:http`. `winApi()` yoksa arayüz masaüstü kapısı gösterir.
- API anahtarı yalnız preload'dan gelir; renderer localStorage'da key tutmaz.

## Komutlar
- `bun run app` (kök) = `electron apps/desktop/electron/main.cjs --no-sandbox`
- CDP: `bunx electron apps/desktop/electron/main.cjs --no-sandbox --remote-debugging-port=9333`
- Smoke: `bun run desktop:smoke` → `data/desktop/smoke.txt` (`OK title="sakai" url=app://sakai/`)
- Loglar: `data/desktop/app.log`, `dev.log`. Playwright CDP probe: `browser.close()` uygulamayı kapatır!
