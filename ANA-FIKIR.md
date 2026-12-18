# sakai — Ana Fikir ve Yol Haritası

Bu dosya projenin tek doğru kaynağıdır. Kafan karıştığında, bir şeyi baştan yazasın geldiğinde burayı aç ve oku.

---

## 1. Tek cümlelik ana fikir

**sakai, kendi bilgisayarında çalışan bir yapay zekâ çalışma tezgahıdır.**

- Dışarıya tek bir model adı sunar: `auto`.
- Kullanıcı model seçmez; sistem isteğin içeriğine göre modeli kendisi seçer.
- Sohbet, oturumlar, dosyalar, terminal, tarayıcı ve ayarlar tek bir masaüstü uygulamasında toplanır.
- Her şey yalnızca `127.0.0.1` üzerinde çalışır; veriler bilgisayarda kalır.

Neden bunu istiyorum: bilgisayarı seviyorum ve kendi iş akışımı tek bir düzenli pencerede toplamak istiyorum.
Asıl zevk aldığım şey **sohbet etmek**; bu araç sohbeti ve onun etrafındaki işleri (dosya, terminal, tarayıcı) kolaylaştıracak.

---

## 2. Kesin karar (baştan başlamak yok)

Bu proje üç kez yeniden yazıldı, bu yüzden artık **tek bir yol** izliyoruz:

| Sürüm | Klasör | Durum | Karar |
|---|---|---|---|
| **sakai (Bun + TypeScript + React + Electron)** | `projects/sakai` | Çalışıyor, 50 test geçiyor, typecheck temiz | **AKTİF PROJE — buradan devam** |
| moonsteer (bugün yapılan sade web arayüzü) | `projects/moonsteer` | Küçük deneme, çalışıyor | Arşiv. Üzerine gitme, bozma |
| moonsteer-v1-archive (Rust + WebView2) | `projects/moonsteer-v1-archive` | Denenmiş sürüm | Arşiv. Dokunma, geri dönme |

Kural: **Yeni klasör açmak, yeni isim bulmak, sıfırdan yazmak yasak.** İsim `sakai`, klasör `projects/sakai`.

Neden sakai: en olgun sürüm bu. Testleri var, belgeleri var, ekran görüntüleri var, gateway'i ve arayüzü ayakta.
Rust sürümünde tray/ikon sorunları çıkmıştı; Electron'da tray eklemek çok daha kolay.

---

## 3. Şu an nerede (doğrulanmış)

- Gateway: `http://127.0.0.1:8520` → çalışıyor (46 model, 2 sağlayıcı)
- Web arayüzü: `http://127.0.0.1:8522` → çalışıyor
- Testler: `bun test` → 50 geçti, 0 kaldı
- Tip kontrolü: `bunx tsc --noEmit` → temiz

Mevcut özellikler: sohbet (akış, markdown, kod blokları, görsel/video/ses), oturumlar (SQLite, arama, arşiv, sekmeler),
modeller/havuz/siklet, görev atamaları, bağlantılar, kişilik profilleri, dosya gezgini ve düzenleyici,
gerçek terminal (ConPTY), gömülü tarayıcı, temalar (Graphite, Slate, Paper, özel).
Masaüstü: çerçevesiz pencere, bilgi/onay pencereleri.

**Tray ikonu eklendi (15.12.2026):** pencere kapatılınca tepside kalır; tepsi menüsünde "sakai'yi Aç" ve "Çıkış" var; tek tık göster/gizle.
Not: Windows 11 yeni tray ikonlarını varsayılan olarak gizli simgeler (^) alanına koyar; ikonu oradan görev çubuğuna sürükleyebilir ya da Ayarlar → Kişiselleştirme → Görev çubuğu → Diğer sistem tepsisi simgeleri → sakai/Electron'dan açabilirsin.
**Önemli:** Tray ikonunun görünmemesinin asıl nedeni Electron sürümü değildi; `C:\Users\h2002s\Workspace` klasörüne **Düşük Bütünlük Düzeyi (Low Integrity)** etiketi verilmişti ve oradan çalışan Electron Windows tepsisine ikon ekleyemiyordu. Etiket `icacls` ile Orta (Medium) yapılınca düzeldi. Electron güncel sürüm (`^45.7.0`) ile çalışıyor. Workspace altında tray sorunu görülürse ilk bu etiketi kontrol et.
Ayrıca `winRef` atanmamış olduğu için bozuk olan terminal/dosya IPC bağlantısı düzeltildi.

**Kalan eksikler:** kurulum paketi/ikon, otomatik güncelleme, ajan/akış çalıştırıcı (v1.1).

---

## 4. Yol haritası — tek seferde tek küçük iş

Her adımda kural aynı: **değiştir → `bun run check` çalıştır → uygulamayı açıp gözle bak → bu dosyayı güncelle.**

1. ~~**Otur ve kullan.**~~ Uygulamayı aç, yarım saat normal kullan, canını sıkan şeyleri bu dosyaya "Notlar" altına yaz. Kod yazma.
2. ~~**Tray ikonu ekle.**~~ Tamamlandı: `apps/desktop/electron/main.cjs` içinde Tray, kapatınca gizleme, Aç/Çıkış menüsü.
3. ~~**Tray davranışını test et.**~~ Smoke testi + normal açılış logunda `tray ready` doğrulandı.
4. **Küçük görsel düzeltmeler.** Kullanırken not aldığın 3–5 rahatsız edici şeyi tek tek düzelt.
5. **Kurulum paketi** (en son iş): `electron-builder` ile kurulum dosyası, uygulama ikonu.
6. Sırada ne varsa (ajanlar, akışlar) ancak 1–5 bittikten sonra. **Sıra atlama.**

---

## 5. Çalışma kuralları (kendime söz)

- Baştan başlamak yasak. Yeni isim yasak. Sıfır klasör yasak.
- Bir oturumda tek iş; bitmeden ikinciye geçme.
- Her değişiklikten sonra `bun run check` çalıştır.
- Sıkışınca kapsamı küçült, kodu silme.
- "Her şeyi yeniden yazayım" dürtüsü gelince bu dosyayı oku, 5 dakika ara ver.
- İlerlemeyi bu dosyanın en altındaki günlüğe tek satırla yaz.

---

## 6. Komutlar

```bash
cd projects/sakai

bun run app       # masaüstü uygulama (Electron)  — sakai.bat da aynısı
bun run web       # sadece arayüz sunucusu -> http://127.0.0.1:8522
bun run start     # sadece gateway -> http://127.0.0.1:8520
bun run dev       # geliştirme: gateway + web + canlı yenileme
bun run check     # test + tip kontrolü (her değişiklikten sonra)
```

Sırlar: `.env` içinde sağlayıcı anahtarları; arayüzden eklenenler `pools/keys.json` içinde. Bunları kimseyle paylaşma.

---

## 7. Dosya haritası (kısa)

- `apps/gateway/` — yerel sunucu (8520), model yönlendirme ve çağrı döngüsü
- `apps/web/` — React arayüz kaynakları (`src/*.tsx`) ve derleme/sunucu
- `apps/desktop/` — Electron masaüstü kabuğu (pencere, tray)
- `packages/` — protokol, havuzlar, kayıt defteri, adaptörler, pipeline, araçlar, görevler
- `pools/` — model/sağlayıcı/araç/şablon tanımları (JSON)
- `data/` — SQLite veritabanı ve günlükler
- `test/` — testler
- `docs/` — ekran görüntüleri ve belgeler
- `rewrite/` — eski Rust denemesi (arşiv; aktif geliştirmede kullanılmıyor)

---

## 8. Günlük

- 2026-12-15 — Çöp kutusundan `sakai` kurtarıldı, bağımlılıklar kuruldu, 50 test ve typecheck doğrulandı.
  Karar: aktif proje `projects/sakai`; diğer denemeler arşiv.
- 2026-12-15 — Electron ikilisi kuruldu (`node node_modules/electron/install.js`); uygulama smoke testi geçti.
  Tray ikonu eklendi, `winRef` hatası düzeltildi. 50 test + typecheck temiz.
- 2026-12-15 — Tray'in görünmeme nedeni bulundu: `Workspace` klasörünün Düşük Bütünlük Düzeyi (Low Integrity) etiketi.
  `icacls Workspace /setintegritylevel (OI)(CI)Medium` ile düzeltildi; tray ikonu artık çalışıyor.
- 2026-12-15 — Electron güncel sürüme (`^45.7.0`) alındı; 50 test + typecheck + smoke testi temiz, tray kaydı doğrulandı.
- 2026-12-15 — Tray/app ikonu tasarımdan üretildi: `scripts/make-icons.py` (adaptif kalınlaştırma, tema duyarlı tray, çoklu boyutlu ICO). Önizleme: `data/desktop/icon-preview.png`.
- 2026-12-15 — Kadın figürü logosu kaldırıldı; yerine temiz geometrik S monogramı geldi. Üretim: `scripts/make-brand.py`
  (app ikonu, tema duyarlı tray ICO'ları, favicon, başlık logosu, önizleme: `data/desktop/brand-preview.png`).
  Pi'ye piksel hassasiyetli `canvas` aracı eklendi (~/.pi/agent/extensions/canvas; JS sandbox, katman/element/px, 8 çerçeve geçmişi).
  Sıradaki iş: oturup kullanmak ve not almak.
- 2026-12-17/18 — Editör yeniden temellendirildi: **Paper.js** (MIT) — JSON native belge + SVG/PNG dışa; sekmeli belgeler, sol 2 sütunlu araç şeridi, sağ özellik paneli, paneller aç/kapa.
  **Süper Materyal** (tek araç): tık-tık zincir (duvar = kalın path, kolon = segment düğümü), sert snap (düğüm + ızgara 32) + pembe halka, esnetme (orta kare → kavis), tutma çizgisi, düğüm sürükleme, lastik kutu + Shift çoklu seçim, cımbız (silgi sürükle), Shape Builder (boolean + Ayır), T-bağlantı, kesikli önizleme, Dikdörtgen/Elips materyal, SVG içe aktar.
  Ayrıca: 7 uygulama (birleştirme), API anahtarı her zaman zorunlu + dış kapı varsayılan kapalı, IPC köprüsü, `app://` protokolü, marka `brand.json`, gölgeler kaldırıldı, tarayıcı kapısı (masaüstü ekranı), build → `app.js`.
