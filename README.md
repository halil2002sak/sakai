# Sakai

Yerel çalışan bir model geçidi ve üstünde tek pencereli, sekmeli bir çalışma tezgahı. Yerel modeller (llama.cpp) ya da istenirse bulut sağlayıcılar kullanılabilir.

Sürüm: **v1.2.0** (Windows 10/11, Electron 45, Bun).

## Özellikler

- **Çalışma alanları (workspace):** Her alanın kendi sekmeleri vardır; soldaki raydan geçiş yapılır. Ziyaret edilen alanlar mount kalır, sekmeler/paneller/tarayıcı sayfaları korunur.
- **Sekmeler:** Dış sekmeler (workbench) ve her pane içinde pane sekmeleri. Aynı türden birden fazla sekme açılabilir. Sekmeler sürüklenip sıralanır, birleştirilir; durum korunur.
- **Uygulamalar:** AI Chat, Dosyalar, Editör (Monaco), Terminal (ConPTY; PowerShell 7, Windows PowerShell, cmd, Git Bash, WSL), Tarayıcı, Studio, Capture, Önizleme, Oturumlar, Modeller, API, Profil, Kayıtlar, Dokümanlar, Ayarlar.
- **AI Chat:** akış, markdown + kod blokları, oturumlar (SQLite), araçlarla uygulamaları yönetme. Aynı turdaki birden fazla araç çağrısı eş zamanlı çalışır.
- **Gömülü tarayıcı:** Chromium tabanlı `WebContentsView`; Chrome Web Store'dan veya klasörden eklenti kurulumu, MV3/MV2 uyumluluk katmanı, eklenti popup'ları, sayfa sağ tık menüsü.
- **Capture:** 720p30 ekran kaydı / canlı yayın; solda dikey kamera + sağda ekran (22:9), kamera aynalama, mikrofon seçimi, RTMP/RTMPS/SRT (Twitch/Kick adres normalizasyonu). Kayıt ve yayın sekme değişimlerinde devam eder.
- **Dosyalar / Editör / Terminal:** klasör seçip gezinme, Monaco ile düzenleme (Ctrl+S), çoklu terminal sekmeleri.
- **Studio:** dikdörtgen, elips, çizgi, metin, serbest çizim; ızgara + yapıştırma + kılavuzlar; çoklu seçim; boolean işlemleri; SVG/PNG dışa aktarım.
- **Tema ve dil:** Graphite / Paper + özel temalar; TR + EN; tray ve çerçevesiz pencere.
- **Geliştirici modu:** Varsayılan olarak uygulama **prod modda** çalışır. Geliştirici sekmeleri, geliştirici dokümanları ve DevTools menüsü yalnızca `--dev` veya `SAKAI_DEV=1` ile açıldığında görünür.

## Kurulum (kaynaktan)

Gereken: Windows 10/11, [Bun](https://bun.sh) 1.4+.

```bash
bun install
bun run app            # prod mod
bun run app -- --dev   # geliştirici modu
```

## Kurulum paketi (Windows)

```bash
bun run pack   # derlenmiş uygulama klasörü: build/dist/win-unpacked
bun run dist   # NSIS kurulum dosyası: build/dist/sakai-<sürüm>-setup.exe
```

`pack` / `dist` önce arayüzü ve gateway'i derler (`scripts/build-runtime.ts` → `build/runtime/gateway.exe`), sonra `electron-builder` ile paketler. Kurulum paketi kod imzalı değildir (SmartScreen uyarısı çıkabilir); otomatik güncelleme yoktur.

## Veri

Her şey kullanıcı klasöründeki **`~/.sakai`** klasöründe tutulur (`C:\Users\<kullanici>\.sakai`):

- `~/.sakai/data/sakai.db` — oturumlar, olaylar, profiller
- `~/.sakai/data/models/` — indirilen GGUF modeller
- `~/.sakai/data/engine/` — llama.cpp runtime
- `~/.sakai/data/desktop/` — pencere durumu, ayarlar, günlükler, tarayıcı oturumu
- `~/.sakai/pools/` — sağlayıcı/model/anahtar/çalışma alanı ayarları (`keys.json`, `providers.json`, `models.json`, `engine.json`, `workspace.json`)
- `~/.sakai/recordings/` — Capture kayıtları (MP4)
- `~/.sakai/extensions/` — yönetilen tarayıcı eklentileri

Eski kurulumlardaki uygulama klasörü yanındaki `.sakai` ilk açılışta `~/.sakai` konumuna taşınır. `~/.sakai` klasörünü taşımak tüm veriyi taşır. Yazılamayan bir konumdaysa kullanıcı profilindeki yedek konuma düşülür (`SAKAI_HOME` ile elle de verilebilir). Varsayılan havuz dosyaları ilk açılışta otomatik oluşturulur.

## Komutlar

| Komut | İş |
|---|---|
| `bun run app` | masaüstü pencere (prod mod) |
| `bun run app -- --dev` | masaüstü pencere (geliştirici modu) |
| `bun run dev` | gateway + web + canlı yenileme |
| `bun run check` | test + tip kontrolü |
| `bun run apps/web/build.ts` | arayüz derleme |
| `bun run pack` / `bun run dist` | paketlenmiş uygulama / NSIS kurulum dosyası |
| `bun run desktop:smoke` | açılış smoke testi |

## Proje yapısı

- `apps/web/src/` — arayüz (React + Tailwind + monocolor). Kabuk `app.tsx` + `app/` modülleri (`UstBar`, `SekmeIcerigi`, `DigerPane`, `DurumCubugu`, `AyarlarGorunumu`, `BosUst`, `yardimci`, `sekme-gorunum`, `useEskiTarayici`); uygulama sekmeleri `tabs/`, kabuk parçaları `shell/`.
- `apps/desktop/electron/` — Electron ana süreç: pencere, terminal, dosyalar, capture (FFmpeg), tarayıcı görünümü, eklenti uyumluluk katmanı, CRX ayrıştırma.
- `apps/gateway/src/` — yerel HTTP/SSE geçidi, sohbet akışı, araç yürütme, motor indirme.
- `packages/` — protokol, adaptörler, kayıt/pipeline, SDK, düğümler, havuzlar.
- `test/` — birim testleri (`bun test`).

## Sınırlar

- Yalnızca `127.0.0.1`; dışarı açık değil.
- Kurulum paketi kod imzalı değil; otomatik güncelleme yok.
- Gömülü tarayıcıda rastgele Chrome eklentileri garanti edilmez; desteklenen API kapsamı `ext-polyfill.js` / `extensions-compat.cjs` ile sınırlıdır.
- Bağlam yönetimi yok; mesaj listesi olduğu gibi gönderilir.
