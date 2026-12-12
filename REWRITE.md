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
- Kalan: /sakai/v1/calls (SSE akis), /decide, /tasks; sonra GUI parca parca.
- Derleyici: stable-x86_64-pc-windows-gnu (varsayilan yapildi, hello-world dogrulandi).
- Eski surum kokte calisir halde durur; Rust surumu hazir olunca gecilecek.
