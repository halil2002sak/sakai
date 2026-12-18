# crates/geo-core — Rust/WASM geometri çekirdeği

`src/lib.rs` — bağımlılıksız `cdylib`: `geo_alloc`, `geo_free`, `geo_area`, `geo_point_in_ring`,
`geo_seg_intersect`. Köprü: `apps/web/src/geometri4/core/wasm.ts` (`wasmHazirla`, `wasmAlan`,
`wasmNoktaHalkada`, `wasmKesisim`; TS fallback var). Build: `apps/web/geo-wasm.ts` (cargo → `public/geo_core.wasm`).

**Durum**: Paper.js editörüne geçişten sonra kullanılmıyor (tarihte kalmış). Silmek/yeniden kullanmak
için kullanıcıya sor. Kullanıcı Rust'ı uzun vadede (moonsteer fazı) istiyordu; Tauri/Rust backend ertelendi.
