# sakai — Proje Kuralları

Yerel AI çalışma tezgahı: Bun + TypeScript + React 19 + Tailwind v4 + Electron 45.
Tek doğru kaynak: `ANA-FIKIR.md`. Kalıcı hafıza/günlük: `NOTES.md` (uzun; otomatik yüklenmez, gerekince oku).
İlgili klasörlerde ek kurallar vardır: `apps/web/AGENTS.md`, `apps/web/src/geometri4/AGENTS.md`,
`apps/gateway/AGENTS.md`, `apps/desktop/AGENTS.md`. (Üst klasörlerde AGENTS.md varsa onlar da geçerli.)

## Kullanıcı tercihleri (önemli)
- Kullanıcı tasarımcı-beyinli, teknik değil: "vurdumduymaz mod" = **bana gereksiz soru sorma, sadece
  gerçek karar noktasında sor**; "dur/bekle" derse dur. Uzun komutlarda kullanıcı pencereyi kendisi kapatabilir.
- Kullanıcı **gölge sevmez**: `box-shadow` / `text-shadow` / `drop-shadow` kullanma (tema tokenlarıyla düz çizgi/sınır).
- **Görsel önce**: büyük tasarım değişikliklerinde önce ekran görüntüsü/mockup göster, onay al.
- Kod adlandırması Türkçe/ASCII; kullanıcının göreceği metin **çift dilli TR + EN** (`i18n.ts`).
- Kullanıcı **prototip değil v1** istiyor: bozuk bırakma, çalışır durumda bırak.

## Mimari özet
- `apps/web` — React arayüzü (uygulamalar: Home, AI Chat, IDE [dosya gezgini + Monaco + entegre terminal], Studio [vektör tasarım], Browser, Settings; Logs "Neden?"/palet ile). Eski Files/Terminal/SVG sekmeleri IDE/Studio'ya taşınır. Üretim çıktısı `apps/web/public/app.js` + `style.css` (build.ts `naming:"[name].[ext]"`).
  AI Chat, gateway `appInbox` + `appState` üzerinden uygulamalara müdahale eder (`app_open`, `ide_open`, `ide_terminal`, `studio_*`; Studio belgesi `apps/state` anahtarı `studio`).
- `apps/gateway` — Bun HTTP (8520): sade AI katmanı (tek çağrı/akış + tool döngüsü), yerel stüdyo motoru (llama.cpp: GGUF indirme, model yükleme/boşaltma), oturumlar, API. Tek sağlayıcı `local` (llama-server, anahtarsız). Güvenlik varsayılanı sıkı.
- `apps/desktop/electron` — Electron main/preload; `app://sakai/` protokolü, IPC köprüsü, tray.
- `data/engine/llama/` — llama.cpp `llama-server.exe` (Vulkan/CPU runtime, gitignored); `data/models/` — indirilen GGUF'lar (gitignored).
- `crates/geo-core` — Rust/WASM geometri çekirdeği (şimdilik kullanılmıyor, tarihte kalmış).
- `test/` — bun test.
- Marka tek kaynağı: `apps/web/src/brand.json` → `brand.ts` + Electron main `brandOku()`.
  Logo/ikonlar `scripts/make-brand.py` ile üretilir (1:1 kare: Source Serif 4 "s" + sağ altta düğüm noktası; başlıkta kare işaret + serif "sakai" kilidi; `public/logo.svg`, `public/icon.svg`, `electron/icon.png`, `electron/tray/*.ico`, `.sakai/data/desktop/brand-preview.png`).
- **Tasarım sistemi: `monocolor`** (`file:../monocolor` bağımlılığı) — renk token'ları (88), fontlar
  (Inter / JetBrains Mono / Source Serif 4), ikonlar (677) ve React bileşenleri. `app.css` monocolor
  token'larını + `fonts.css` + `prose.css`'i içe alır, `@source` ile `monocolor/src/react` taranır;
  `ui.tsx` primitifleri (`Btn`, `Input`, `Switch`, `Segmented`, `IconBtn`, `Kbd`) monocolor sarmalayıcısıdır.
  Sakai tema değişkenleri (`--bg`, `--panel`, `--accent`...) `--mc-*` anlamsal değişkenlerine bağlanır;
  hazır temalar (`theme.ts`: Graphite/Slate/Paper) monocolor paletinden türetilir, özel temalar çalışmaya devam eder.
  Font dosyaları build/dev sırasında `public/fonts/`'a kopyalanır (`apps/web/kopya-fontlar.ts`).
  Yeni UI parçası yazarken önce `monocolor/react` bileşenlerini kullan; gölge yok, hardcoded renk yok.
- **Monaco Editor**: Files uygulamasının dosya düzenleyicisi Monaco (`monaco-editor` bağımlılığı, yerel AMD paketi
  `public/monaco/vs`; `apps/web/kopya-monaco.ts` build/dev'de kopyalar, gitignore'da). `src/monaco.ts` yükleyici +
  sakai temalı Monaco teması (`sakai-dark`/`sakai-light`, `--bg`/`--panel`/`--accent`… değişkenlerinden); `src/MonacoEditor.tsx`
  React sarmalayıcısı (Ctrl+S kaydet, dil seçimi, hata olursa textarea'ya düşer).

## Komutlar (repo kökünden)
- `bun run dev` — gateway 8520 + web 8522 (log: `data/desktop/dev.log`)
- `bun run app` — Electron (`--no-sandbox`, log: `data/desktop/app.log`); CDP için
  `bunx electron apps/desktop/electron/main.cjs --no-sandbox --remote-debugging-port=9333`
- `bun run apps/web/build.ts` — `public/app.js (+ style.css) (+ geo_core.wasm)`
- `bun run desktop:smoke` — açılış smoke testi (`data/desktop/smoke.txt`)
- Doğrulama: `bunx tsc --noEmit` + `bun test` (**48 test / 8 dosya**) + `bun run apps/web/build.ts`

## Güvenlik kararları (bozma)
- Gateway API anahtarı **her zaman zorunlu** (localhost dahil; yalnız `/health` muaf).
- "Dışarıya aç" varsayılan **kapalı**; açılınca yalnız `x-sakai-internal` jetonuyla (Electron main).
- CORS kısıtlı (`app://sakai`, `http://127.0.0.1:8522`, `null`); wildcard yok.
- Uygulama masaüstü-only: tarayıcıda `MasaustuEkrani` ("Bu bir masaüstü uygulamasıdır.").
- `pools/api-key.json`, `pools/internal-token.json`, `pools/keys.json` gitignored — sır yazma.

## Çalışma akışı
- Değişiklik → `bunx tsc --noEmit` + `bun test` + `bun run apps/web/build.ts` → git commit (mesaj TR, özet).
- Görsel doğrulama: Electron CDP (9333) + `connectOverCDP` ile probe; `browser.close()` Electron'u kapatır!
- Kullanıcı uygulamayı kendi kapatırsa/hata görürse once `data/desktop/*.log` bak.

## Şu an (son durum)
- Editör = **defter/kitaplık modeli** + Paper.js (vektör) + react-moveable (tutamaçlar DOM'da).
  Ayrıntı: `NOTES.md` son bölüm + `apps/web/src/geometri4/AGENTS.md`.
- Araç seti yenilendi: Seçim / Çizim / Biçimle grupları; Şekil Oluşturucu 4 açık mod (Birleştir/Çıkar/Kesiştir/Dışla);
  Hizala menüsü; Yapıştır pano doluysa her zaman. Eski geometri2/3 + kullanılmayan modüller + paketler temizlendi.
- 12 uygulama 7'ye birleştirildi; Electron `app://sakai/`; gateway IPC köprüsü; marka `brand.json`.
- Sırada: Electron paketleme, logo, moonsteer fazı; editörde isteğe bağlı (düğüm düzenleme, katman paneli, dışa aktarma).
- Son commit'ler: `244ddd5` (araç seti), `4c515f0` (hata düzeltmeleri), `7ee2184` (moveable).
