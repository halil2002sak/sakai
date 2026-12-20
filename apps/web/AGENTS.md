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
- `src/MonacoEditor.tsx` + `src/monaco.ts` — Files uygulamasının kod düzenleyicisi (Monaco Editor, yerel `/monaco/vs` AMD yüklemesi, sakai temalı; `kopya-monaco.ts` paketi `public/monaco/vs`'e kopyalar).
- `src/engine.tsx` — Ayarlar > Yerel Motor paneli: llama.cpp runtime kurulumu (Vulkan/CPU), GGUF model seçimi + context/GPU layers/port/auto-load, yükle/boşalt, HuggingFace repo arama/dosya listesi/indirme ilerlemesi, motor logları.
- `src/geometri4/` — Paper.js editör (detay kendi AGENTS.md'sinde).
- Temizlendi: `geometri2/`, `geometri3/`, geometri4'ün kullanılmayan modülleri (`ui/Sahne.tsx`, `core/*` (wasm hariç),
  `canvas/`, `state/useDoc.ts`, `useView.ts`, `useBelgeler.ts`, `ui/sahne-tipler.ts`, `ui/MiniHarita.tsx`) ve
  tldraw/excalidraw/svgcanvas/polygon-clipping/cmdk/radix paketleri. geometri4 sadece Editor + engine + model + ui + state/useDefterler + core/wasm.
- `public/index.html` → `/app.js`; build çıktısı `public/app.js` (ad değişirse server/dev kırılır).

## Stil kuralları
- **Tasarım sistemi `monocolor`** (`../monocolor`, `file:` bağımlılığı): renk token'ları, fontlar, ikonlar, React bileşenleri.
  - `styles/app.css`: `@import "monocolor/monocolor.css"` + `fonts.css` + `prose.css`; `@source` ile monocolor React kaynakları taranır.
  - `:root` içindeki `--mc-*` değişkenleri sakai tema değişkenlerine (`--bg`, `--panel`, `--accent`…) bağlanır;
    `@theme inline` ile `bg-surface`, `text-accent-fg` gibi monocolor semantic sınıfları runtime temaya bağlıdır.
  - `ui.tsx` (`Btn`, `Input`, `Switch`, `Segmented`, `IconBtn`, `Kbd`) monocolor bileşenlerinin ince sarmalayıcılarıdır;
    sakai API'si korunur. Yeni UI'da doğrudan `monocolor/react` kullanılabilir.
  - Hazır temalar (`theme.ts` Graphite/Slate/Paper) monocolor paletinden türetilmiştir; özel temalar (`temaUret`) çalışır.
  - Fontlar gömülüdür: `public/fonts/*.woff2` (`kopya-fontlar.ts`, build + dev'de kopyalanır).
- **Gölge yok** (`app.css` ve `legacy-tw.css`): box-shadow/text-shadow/drop-shadow yasak.
- Hardcoded renk yazma: token (`var(--panel)`, `bg-surface`, `text-muted`) kullan. `legacy-tw.css` global
  eleman kuralları `@layer base` içindedir; utility'ler (monocolor) ezebilsin diye katmansız global kural ekleme.
- Tailwind v4; `legacy-tw.css` sadece uyumluluk. Eski `.ui-btn/.ui-input/.ui-iconbtn/.btn/.girdi/.seg/.sw/.kbd` kuralları kaldırıldı; form/butonlar monocolor (`ui.tsx` sarmalayıcıları). `legacy.css`/`.bak` dosyaları silindi. `app.css` sonundaki **"ARAYUZ 2.0"** bölümü kabuk/durum çubuğu/panel/ayar/sohbet görünümünü monocolor diline hizalar.

## Komutlar
- `bun run apps/web/build.ts` (repo kökünden) → `public/app.js` + `style.css`.
- `bun run dev` → 8520 + 8522; `POST http://127.0.0.1:8522/__build` canlı build.
- tsc: `bunx tsc --noEmit` (repo kökünden).
- Tarayıcıda açılmaz (masaüstü-only kapısı); test Electron CDP 9333 ile.
