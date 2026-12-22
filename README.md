# sakai

Yerel çalışan bir model geçidi ve üstünde tek pencereli, sekmeli bir çalışma tezgahı. Yerel modeller (llama.cpp) ya da istenirse bulut sağlayıcıları kullanılabilir.

Sürüm: **v1.0** (Windows 10/11, Electron).

## Ne var

- **Sekmeler:** AI Chat, Dosyalar, Editör (Monaco, her dosya ayrı sekme), Terminal (ConPTY), Studio, Tarayıcı (Chromium webview), Kayıtlar, Ayarlar, Yeni sekme. Sekmeler sürüklenip sıralanır, orta tık/sağ tık ile kapatılır, açıkken durumları korunur.
- **AI Chat:** akış, markdown + kod blokları, oturumlar (SQLite), araçlarla uygulamaları yönetme (dosya, terminal, Studio, tarayıcı).
- **Yerel motor:** llama.cpp runtime ve GGUF modelleri uygulama içinden indirilip yüklenebilir (HuggingFace).
- **Bağlantılar:** Ayarlar üzerinden sağlayıcı ekleme, anahtar ve model yönetimi.
- **Studio:** dikdörtgen, elips, çizgi, metin, serbest çizim; 8 tutamaç ve döndürme; ızgara + yapıştırma + akıllı kılavuzlar; çoklu seçim; boolean işlemleri; SVG/PNG dışa aktarım (şeffaf).
- **Dosyalar / Editör / Terminal:** klasör seçip ağaçta gezinme, Monaco ile düzenleme (Ctrl+S), PowerShell 7 / Windows PowerShell / cmd / Git Bash / WSL sekmeleri.
- **Tema:** Graphite, Slate, Paper + özel tema. Çift dil TR + EN. Tray, çerçevesiz pencere.

## Kurulum (kaynaktan)

Gereken: Windows 10/11, [Bun](https://bun.sh) 1.4+.

```bash
bun install
bun run app
```

## Kurulum paketi (Windows)

```bash
bun run pack   # derlenmiş uygulama klasörü: build/dist/win-unpacked
bun run dist   # NSIS kurulum dosyası: build/dist/sakai-1.0.0-setup.exe
```

`pack` / `dist` önce arayüzü ve gateway'i derler (`scripts/build-runtime.ts` → `build/runtime/gateway.exe`), sonra `electron-builder` ile paketler.

## Veri

Her şey kullanıcı klasöründeki **`~/.sakai`** klasöründe tutulur (`C:\Users\<kullanici>\.sakai`):

- `~/.sakai/data/sakai.db` — oturumlar, olaylar, profiller
- `~/.sakai/data/models/` — indirilen GGUF modeller
- `~/.sakai/data/engine/` — llama.cpp runtime
- `~/.sakai/data/desktop/` — pencere durumu, ayarlar, günlükler, tarayıcı oturumu
- `~/.sakai/pools/` — sağlayıcı/model/anahtar/çalışma alanı ayarları (`keys.json`, `providers.json`, `models.json`, `engine.json`, `workspace.json`)

Eski kurulumlardaki uygulama klasörü yanındaki `.sakai` ilk açılışta `~/.sakai` konumuna taşınır. `~/.sakai` klasörünü taşımak tüm veriyi taşır. Yazılamayan bir konumdaysa kullanıcı profilindeki yedek konuma düşülür (`SAKAI_HOME` ile elle de verilebilir). Varsayılan havuz dosyaları ilk açılışta otomatik oluşturulur.

## Komutlar

| Komut | İş |
|---|---|
| `bun run app` | masaüstü pencere (geliştirme) |
| `bun run dev` | gateway + web + canlı yenileme |
| `bun run check` | test + tip kontrolü |
| `bun run apps/web/build.ts` | arayüz derleme |
| `bun run pack` / `bun run dist` | paketlenmiş uygulama / NSIS kurulum dosyası |
| `bun run desktop:smoke` | açılış smoke testi |

## Sınırlar (v1)

- Yalnız `127.0.0.1`; dışarı açık değil.
- Kurulum paketi kod imzalı değil (SmartScreen uyarısı çıkabilir); otomatik güncelleme yok.
- Tarayıcı sekmesi kamera/mikrofon/konum gibi izinleri vermez.
- Bağlam yönetimi yok; mesaj listesi olduğu gibi gönderilir.
