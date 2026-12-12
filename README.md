# sakai

Yerel çalışan bir model geçidi ve üstünde bir çalışma tezgahı. Tek dış model adı `auto`; hangi modelin kullanılacağını sistem seçer.

Sürüm: **v1.0** (Windows, Electron).

## Ne var

- **Sohbet:** akış, markdown + kod blokları (kopyala), görsel/video/ses, “Neden?”, yeniden üret.
- **Oturumlar:** SQLite kaydı, otomatik başlık/özet, arama, 30 gün arşiv, sekmeler (sürükle-sırala, kalıcı).
- **Modeller:** havuz, siklet (auto/low/medium/high), muhakeme bütçesi, tur sayısı, modalite yardımcıları, hakem.
- **Görevler:** chat, embed, rerank, safety, pii, translate, decide için model ataması.
- **Bağlantılar:** arayüzden sağlayıcı ekleme, anahtar, test; anahtarlar `pools/keys.json` içinde.
- **Kişilik:** temel talimat + profiller; durum çubuğundan seçim.
- **Tarayıcı:** gerçek Chromium sekmesi (webview).
- **Terminal:** ConPTY; PowerShell 7, Windows PowerShell, cmd, Git Bash. Sekme başına kabuk.
- **Dosyalar:** klasör seç, ağaçta gez, dosyayı aç/düzenle/kaydet (Ctrl+S).
- **Tema:** Graphite, Slate, Paper + özel tema (23 renk).
- **Masaüstü:** çerçevesiz pencere, tray (durum rengi, göster/gizle), info ve onay pencereleri.

## Kurulum

Gereken: Windows 10/11, [Bun](https://bun.sh) 1.4+.

```bash
bun install
```

Anahtarlar iki yoldan biriyle:

1. Kökte `.env`:
   ```
   NVIDIA_API_KEY=...
   OPENCODE_API_KEY=...
   ```
2. Uygulamayı aç → Ayarlar → Connections → Add connection.

## Çalıştırma

```bash
bun run app
```

veya `sakai.bat` dosyasına çift tıkla. Gateway (8520) ve web (8522) kapalıysa kendisi açar; pencere kapanınca kapatır.

| Komut | İş |
|---|---|
| `bun run app` | masaüstü pencere |
| `bun run start` | yalnız gateway (8520) |
| `bun run web` | yalnız arayüz (8522) |
| `bun run dev` | gateway + web + canlı yenileme |
| `bun test` | 50 test |
| `bun run check` | test + tip kontrolü |

## Veri

- `data/sakai.db` — oturumlar, olaylar, profiller.
- `data/desktop/` — pencere boyutu, terminal geçmişi, günlük.
- `pools/keys.json` — arayüzden eklenen anahtarlar (git dışı).
- `.env` — sağlayıcı anahtarları (git dışı).

## Sınırlar

- Yalnız `127.0.0.1`; dışarı açılmaz, kimlik doğrulama yok.
- Kurulum paketi, uygulama ikonu ve otomatik güncelleme yok (v1.1).
- Ajan/akış/sürü tanımları var, çalıştırıcı yok (v1.1).
- Artifact/önizleme, maliyet paneli, API anahtarı yok (v1.1).
- Terminal PTY kullanır; tam ekran TUI çalışır. Dosya erişimi seçilen klasörle sınırlı.
- Bağlam yönetimi yok; mesaj listesi olduğu gibi gönderilir.

## Yapı

```
apps/gateway     HTTP/SSE kapısı, SQLite
apps/web         React arayüz
apps/desktop     Electron kabuğu
packages/        protocol, registry, pipeline, adapters, tools, tasks, pools, connect
pools/           sağlayıcı, model, görev, ajan tanımları
```

Daha ayrıntılı teknik özet: `SUMMARY.md`.
