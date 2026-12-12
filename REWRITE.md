# sakai Rust yeniden yazimi

Durum: Faz 1 iskeleti calisiyor (12.12.2026).

- `sakai-broken/` kopyasi alindi.
- GNU toolchain + WinLibs MinGW kuruldu, varsayilan GNU yapildi.
- Gateway derlendi ve test edildi: health/models/tiers/providers/threads/pools 200, thread olustur+oku calisiyor.
- App (iced) derlendi, pencere aciliyor (Home+Chat spike).

- `sakai-broken/`: mevcut TS/Electron surumunun kopyasi (yalniz okuma icindir, git'e girmez).
- `rewrite/`: yeni Rust calisma alani (cargo workspace).
  - `gateway/`: axum + rusqlite + serde. Faz 1 iskeleti yazildi:
    health, models(auto), pools, tiers, purposes(oku), providers(guvenli),
    threads + profiles (SQLite, ayni sema).
  - `app/`: iced GUI spike (Home+Chat iskeleti).
- Faz 1b: `/sakai/v1/calls` (SSE + tek seferlik), `/decide`, `/tasks`, saglayici ekle/sil/test,
  amaclar/profiller/import yazildi. Gercek model cevabi test edildi (go/claude-haiku-5-5, "Merhaba!").
  .env yukleme eklendi (anahtarlar). Eksik: anthropic/google adaptorleri, medya modalite yardimcilari.
- Faz 2 (ilk parca): GUI Home (sohbet listesi/yeni) + Chat (gonderme, cevap) calisir durumda.
- Faz 3: tum ekranlar yazildi (Home, Chat, Sessions, Logs, Files, Terminal, Browser, Settings).
  Arayuz v2: sol menu + sekme seridi + durum cubugu; koyu gri palet.
- Kalan: gorsel ince ayar, tarayici icin gomulu cozum (WebView2), MSI paketleme.
- Derleyici: stable-x86_64-pc-windows-gnu (varsayilan yapildi, hello-world dogrulandi).
- Eski surum kokte calisir halde durur; Rust surumu hazir olunca gecilecek.


## v1 (yeni tek uygulama) - 12.12.2026

`rewrite/sakai`: Rust pencere + WebView2, arayuz exe icine gomulu (include_dir), `sakai://` ozel protokolu.
Localhost/port yok. Yerel backend: SQLite, havuzlar, anahtarlar, model cagrisi (yedek modelli).

Calisan ekranlar: Home, Chat, Sessions, Files, Terminal, Settings, Browser (ayri WebView2 penceresi).
Paket: `rewrite/sakai/dist/` (sakai.exe 13 MB + WebView2Loader.dll + pools) ve `rewrite/sakai/sakai-1.0-win64.zip`.

Eksikler: streaming (harf harf), tepsi + mini sohbet, temalar, paketli kurulum.

## Kalanlar (v1 son durum)

- Tray ikonu + mini sohbet: `tray-icon` paketi bu projede gdk-sys cakismasi nedeniyle cozulmuyor;
  Win32 Shell_NotifyIcon ile elle yazilacak.
- Gercek token akisi: simdilik UI tarafinda yazma efekti; SSE ile sunucudan akitma sonraki adim.

## Tasarim tasindi (12.12.2026)

Eski Bun/React surumunun son kabuk tasarimi (apps/web) saf HTML/CSS/JS ile yeniden yazildi:
wordmark baslik + eklenmis sekmeler + tek dugmeli pencere kontrolleri, ortali sohbet/ev ekrani,
kartli oturumlar, agacli dosyalar, tema kartlari/editoru, nokta-rayli ayarlar, durum cubugu.
Derlenmis dosyalar kullanilmadi; ikonlar ve ekranlar rewrite/sakai/ui altinda el yazisi.
