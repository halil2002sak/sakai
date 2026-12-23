# Sakai v2

Yerel çalışma tezgahı: **Rust + Tauri 2** masaüstü kabuğu ve **React + TypeScript** arayüz.
Electron ve Bun çalışma zamanı yoktur; TypeScript yalnızca arayüz ve geliştirme araçları için kullanılır.

## Teknoloji

- **Masaüstü:** Tauri 2 + Rust (pencere, IPC, tray, dosyalar, terminal PTY, capture, kasa, gateway, gömülü tarayıcı)
- **Arayüz:** React 19 + TypeScript + Vite (kendi tasarım token'ları; harici UI kiti yok)
- **Gateway:** `crates/sakai-gateway` — OpenAI uyumlu sağlayıcılarla akışlı sohbet
- **Çekirdek:** `crates/sakai-core` — veri yolu, ayar, durum kalıcılığı, dosya servisi, capture argümanları, şifreli kasa

## Kurulum

Gereken: Windows 10/11 (WebView2), Rust toolchain, Tauri CLI 2 (`cargo tauri --version`), Bun (yalnızca frontend bağımlılıkları/derleme için).

```bash
bun install
bun run tauri:dev
```

Sadece arayüzü tarayıcıda görmek için: `bun run web:dev` (masaüstü komutları fallback ile çalışır).

## Derleme

```bash
bun run tauri:build   # installer: target/release/bundle/nsis/Sakai_<sürüm>_x64-setup.exe
```

## Veri klasörü

`~/.sakai` (override: `SAKAI_HOME`):

- `config.json` — dil, tema, kabuk, gateway portu
- `state.json` — çalışma alanları, sekmeler, split pane ağacı, pane içi uygulama sekmeleri
- `vault.json` — Argon2id + AES-256-GCM ile şifreli kasa
- `recordings/` — capture kayıtları
- `pools/providers.json`, `pools/models.json` — model sağlayıcıları (`pools/keys.json` veya ortam değişkenleri ile anahtarlar)

Geliştirmede `pools/` klasöründeki örnek sağlayıcı/model tanımları fallback olarak kullanılır.

## Modüller (v2)

- **Home:** çalışma alanı özeti ve uygulama başlatıcı
- **AI Chat:** model seçimi, akışlı yanıt
- **Terminal:** Rust PTY (`portable-pty`), çoklu kabuk, xterm
- **Dosyalar:** güvenli göreli yollar, async dosya işlemleri, düzenle/kaydet
- **Capture:** FFmpeg sidecar, ekran + kamera (22:9), kayıt / RTMP-RTMPS-SRT yayın, Twitch/Kick URL normalizasyonu
- **Tarayıcı:** WebView2 alt görünümü, gezinme, geçmiş, yer işareti, kasadan otomatik doldurma
- **Kasa:** yerel şifreli şifre/anahtar yöneticisi
- **Studio:** basit vektör tuvali (şekil, metin, taşıma, SVG dışa aktarma)
- **Kayıtlar:** uygulama olayları
- **Ayarlar:** tema (Graphite/Paper), dil (TR/EN), kabuk, veri klasörü

v2'de Chrome eklenti sistemi yoktur; şifre yöneticisi, geçmiş, yer işareti ve otomatik doldurma Sakai'ye yerleşik özelliklerdir.

## Komutlar

| Komut | İş |
|---|---|
| `bun run tauri:dev` | Tauri masaüstü geliştirme |
| `bun run tauri:build` | Masaüstü paketleme |
| `bun run web:dev` | Vite geliştirme sunucusu |
| `bun run check` | Rust testleri + TS typecheck + Vite build |

## Lisans

MIT — bkz. [LICENSE](LICENSE)
