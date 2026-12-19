# apps/web — Arayüz (React 19 + Tailwind v4)

Kabuk/uygulama kodları burada. Editör için ayrıca `src/geometri4/AGENTS.md` var.

## Yapı
- `src/app.tsx` — kabuk: 7 uygulama (ray), sekmeler, ayarlar bölümleri, `MasaustuEkrani`.
- `src/shell/` — types, storage, useSekmeler, komutlar, useHotkeys, useThreads, useAyarlar,
  PencereKontrol, PersonaMenu, Ray, CommandCenter, layout. `SekmeKind` = chat|settings|browser|logs|terminal|files|svg.
- `src/api.ts` — gateway çağrıları: `gwYap`/`gwAkisVer` (Electron IPC) ya da fetch; `yetkiBasliklari()`
  (Bearer). Key yalnız Electron preload'dan (`winApi().api.key()`), localStorage'a yazma.
- `src/i18n.ts` — tüm metinler TR + EN (yeni metin eklerken iki dili de ekle).
- `src/brand.ts` — `brand.json`'dan okur; sabit marka adı yazma.
- `src/geometri4/` — Paper.js editör (detay kendi AGENTS.md'sinde).
- Temizlendi: `geometri2/`, `geometri3/`, geometri4'ün kullanılmayan modülleri (`ui/Sahne.tsx`, `core/*` (wasm hariç),
  `canvas/`, `state/useDoc.ts`, `useView.ts`, `useBelgeler.ts`, `ui/sahne-tipler.ts`, `ui/MiniHarita.tsx`) ve
  tldraw/excalidraw/svgcanvas/polygon-clipping/cmdk/radix paketleri. geometri4 sadece Editor + engine + model + ui + state/useDefterler + core/wasm.
- `public/index.html` → `/app.js`; build çıktısı `public/app.js` (ad değişirse server/dev kırılır).

## Stil kuralları
- **Gölge yok** (`app.css` ve `legacy-tw.css`): box-shadow/text-shadow/drop-shadow yasak.
- Tema tokenları: `theme.ts` (auto açık/koyu, kural tabanlı renk üretimi). Renkleri hardcode etme.
- UI katmanı `ui.tsx` (`Btn`, `Input`, `IconBtn`) + `styles/app.css` sonundaki **katmansız** çekirdek
  sınıflar (`.ui-btn[data-variant/size]`, `.ui-iconbtn`, `.ui-input`) — legacy `button{color:inherit}`
  ezmesin diye katmansız.
- Tailwind v4; `legacy-tw.css` sadece uyumluluk.

## Komutlar
- `bun run apps/web/build.ts` (repo kökünden) → `public/app.js` + `style.css`.
- `bun run dev` → 8520 + 8522; `POST http://127.0.0.1:8522/__build` canlı build.
- tsc: `bunx tsc --noEmit` (repo kökünden).
- Tarayıcıda açılmaz (masaüstü-only kapısı); test Electron CDP 9333 ile.
