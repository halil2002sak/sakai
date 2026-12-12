# sakai — Uygulama Özeti

Bu dosya, sakai uygulamasının tek sayfalık teknik özetidir. Depoya erişimi olmayan bir okuyucunun (veya yapay zeka asistanının) soruları yanıtlayabilmesi için yazıldı.

---

## 1. Kısa özet

sakai, yerel çalışan bir **model geçidi (gateway)** ve üstünde bir **web arayüzüdür**.

- Dışarıya tek bir model adı sunar: `auto`.
- Kullanıcı model seçmez. Sistem, isteğin içeriğine ve seçilen zeka seviyesine göre modeli kendisi seçer.
- İstenirse seçimi bir hakem yapar: `bolt` modeli + `decider` olasılık servisi.
- Sağlayıcılar doğrudan çağrılır. Arada LiteLLM gibi bir katman yoktur.
- Tüm trafik yereldir: `127.0.0.1`. Dışarı açılmaz.

Temel fikir: **karar modeli ile cevap modeli ayrıdır.** Ucuz modeller karar verir, gerekirse güçlü model cevap yazar. Görsel/ses/video asıl modele hiç gitmez; yardımcı modeller metne çevirir.

---

## 2. Çalıştırma

- Windows, Bun 1.4+, TypeScript, React (harici UI framework yok).
- Masaüstü penceresi için Electron 45 (devDependency).
- Terminal için `@homebridge/node-pty-prebuilt-multiarch` (ConPTY) ve `@xterm/xterm` (web).
- Bun workspaces monorepo.
- Gateway: `http://127.0.0.1:8520`
- Web: `http://127.0.0.1:8522`

| Komut | İş |
|---|---|
| `bun run start` | gateway (8520) |
| `bun run web` | arayüz derle + sun (8522) |
| `bun run dev` | geliştirme: gateway + web + kaydet-yenile döngüsü |
| `bun run app` | Electron penceresi; servisler kapalıysa açar |
| `bun run app:edge` | eski yol: Edge/Chrome `--app` penceresi |
| `bun run desktop:smoke` | pencereyi açar, ekran görüntüsü alır, kapanır (test) |
| `sakai.bat` | `bun run app` kısayolu |
| `bun run connect` | sağlayıcılardan modelleri çeker, `pools/models.json` yazar |
| `bun test` | 50 test |
| `bun run check` | test + tip kontrolü |
| `bun run typecheck` | yalnız `tsc --noEmit` |

Sırlar:
- `.env`: `NVIDIA_API_KEY`, `OPENCODE_API_KEY`.
- `pools/keys.json`: arayüzden eklenen sağlayıcı anahtarları. Git dışı. `.env` değiştirilmez.
- `data/sakai.db`: thread ve olay kaydı (SQLite). Git dışı.

---

## 3. Mimari

```
web (React, 8522)
   │  HTTP / SSE
   ▼
gateway (Bun, 8520)  ── pools/*.json
   │
   ├── protocol   v1 tipleri
   ├── registry   havuz -> çalıştırılabilir model + seçim
   ├── pipeline   çağrı döngüsü, muhakeme turları, araçlar
   ├── adapters   openai / anthropic / google
   ├── tools      builtin / http / task
   ├── tasks      decide, pii, safety, translate, embed, rerank
   └── connect    sağlayıcı tarama
```

Paketler: `protocol`, `util`, `registry`, `adapter-openai`, `adapter-anthropic`, `adapter-google`, `pipeline`, `pools`, `sdk`, `connect`, `tools`, `tasks`.
Uygulamalar: `apps/gateway`, `apps/web`, `apps/desktop`.

---

## 4. Tel protokolü (v1)

Tek kapı: `POST /sakai/v1/calls`

```json
{
  "version": "v1",
  "target": "auto",
  "session": "uuid",
  "stream": true,
  "instructions": "sistem istemi",
  "messages": [
    { "role": "user", "content": [{ "type": "text", "text": "selam" }] }
  ],
  "tools": [],
  "reasoning": {
    "tier": "medium",
    "effort": "low",
    "perModel": { "go/gpt-6-luna": "high" },
    "rounds": "low",
    "modality": true,
    "enabled": ["go/gpt-6-luna"],
    "judge": true
  }
}
```

İçerik blokları: `text`, `image`, `audio`, `video`, `file`, `toolCall`.
Mesaj rolleri: `user`, `assistant`, `tool` (tool mesajı `callId` ister).

Akış olayları (SSE, 5 tip):
`start` (provider/native), `text`, `tool` (start/args/end), `done` (finish/usage), `error`.

Akışsız cevap: `{ id, provider, native, content, finish, usage }`.
Hata kodu: `{ code, message }`; kodlar: bad_request, auth, not_found, unsupported, rate, timeout, upstream, internal.

OpenAI uyumlu `/v1/chat/completions` kapısı **bilerek yoktur**.

---

## 5. Havuzlar

| Dosya | İçerik | Adet |
|---|---|---|
| `pools/providers.json` | sağlayıcı: id, adapter, baseUrl, keyEnv | 2 |
| `pools/models.json` | sohbet modeli: ref, provider, native, caps, tags | 46 |
| `pools/tiers.json` | zeka grupları + modalite yardımcıları | 23 / 12 / 11 |
| `pools/tools.json` | araç tanımları | 5 |
| `pools/tasks.json` | sohbet dışı görev modelleri | 6 |
| `pools/purposes.json` | görev/amaç atamaları: chat çoklu, görevler tek model | 7 |
| `pools/agents.json` | ajan tanımları | 4 |
| `pools/workflows.json` | sıralı iş akışları | 2 |
| `pools/swarms.json` | çoklu ajan grupları | 2 |

Sağlayıcılar:
- `nvidia` → `https://integrate.api.nvidia.com/v1` (15 model, allowlist ile süzülür)
- `go` → `https://opencode.ai/inference/go/v1` (31 model, `x-opencode-session` başlığı)

Model ref biçimi: `<provider>/<native>`. Örnek: `go/gpt-6-luna`, `nvidia/nemotron-3.5-bolt-e4b`.

---

## 6. Zeka katmanı (3 kayar)

1. **Intelligence (tier):** `auto | low | medium | high`.
   `auto` (varsayılan) sistemin seçmesi. Diğerlerinde seçim yalnız o gruptan yapılır; grupta açık model yoksa istek hata verir.
   Gruplar maliyet ve güce göre: low 23, medium 12, high 11.

2. **Reasoning (effort):** `low=3000`, `medium=5000`, `high=8000` token.
   Modelin kendi muhakeme bütçesi olarak **sistem istemine** yazılır. İstek gövdesinde `reasoning.perModel[ref]` varsa o model için genel bütçeyi ezer.

3. **Passes (rounds):** `low=2`, `medium=4`, `high=6`.
   Yapay muhakeme turları. Her turda modelden cevap değil **not** üretmesi istenir. Notlar birikir. Son çağrıda notlar asistana verilir: "Bu notlarla cevap ver." Tur notu boşsa notlar eklenmez.

Üçünün birleşimi 27 farklı davranış verir (ör. orta model + düşük bütçe + 4 tur).

---

## 7. Model seçimi

Hedef `auto` ise `pick` çalışır:

1. Gerekli yetenekler (text, image, tools, stream) ve `enabled` listesi süzülür.
2. `tier` verilmişse yalnız o grup kalır; boşsa `unsupported` hatası.
3. İçerik etiketine göre tercih: kod, görsel, araç, uzun, güçlü, hızlı.
4. İlk uygun model döner.

**Amaç havuzu:** `pools/purposes.json` içinde `chat` için model atanmışsa seçim yalnız o listeden yapılır. Liste boşsa tüm açık modeller uygundur. İstek kendi `enabled` listesini yollarsa iki liste kesişir; kesişim boşsa istek `unsupported` döner. Görevler (`embed`, `rerank`, `safety`, `pii`, `translate`, `decide`) için atanan tek model `tasks.json` varsayılanının yerine geçer.

`reasoning.judge = true` ise gateway önce hakeme sorar:

- Hakem: `nvidia/nemotron-3.5-bolt-e4b` ( `SAKAI_JUDGE` ile değişir ).
- Araçlar: `decider_sor` (olasılık), `guardrail` (güvenlik), `pii_cikar` (kişisel veri).
- Final cevap **yalnızca** `cevap_ver` aracıyla verilir; düz metin kabul edilmez.
- Cevap gelmezse bir kez zorlanır.
- `cevap_ver.sonuc` karar, `guven` 0-1, `gerekce` açıklama, `model` seçilen sohbet modeli.

Ayrı uç: `POST /sakai/v1/decide` → `{ model: hakem, karar, secilen }`.

---

## 8. Modalite (görme / duyma)

Asıl model medyayı **görmez**. Yardımcı model metne çevirir, sonuç son kullanıcı mesajına `[medya] ...` olarak eklenir.

| Medya | Düşük seviye | Yüksek seviye |
|---|---|---|
| görsel | `go/muse-ember-1.1-free` (ücretsiz) | `go/muse-spark-1.3-contributor` |
| video | `go/muse-ember-1.1-free` | `go/muse-spark-1.3-contributor` |
| ses | `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning` | aynı |

- Muse modelleri metin + görsel + video alır; spark ayrıca ses kataloğunda görünür ama sağlayıcı API'si sesi modele ulaştırmıyor. Bu yüzden ses omni'ye gider.
- Muse video/görsel okuması sağlayıcının **responses** API'si ile yapılır (`input_image`, `input_file` + `file_url`); `chat/completions` video kabul etmez.
- Yüksek seviyede `muse-spark` ayrıca brifi sıkıştırır.
- Okunan medya 80 kayıtlık bellekte tutulur; aynı URL ikinci kez okunmaz.
- Medya URL'sini sağlayıcı indirebilmelidir. Wikimedia/picsum engelli; w3schools/MDN çalışıyor.
- Arayüzde görsel dosyası data URL olarak gider; video/ses bağlantı ister.

---

## 9. Araçlar ve görevler

Araç türleri: `builtin`, `http`, `task`.
Araç döngüsü en fazla 4 tur. `stopTool` erken durdurur.

`pools/tools.json`:
- `time` — builtin saat.
- `decider_sor` — görev: `decide`, olasılık soruları.
- `guardrail` — görev: `safety`.
- `pii_cikar` — görev: `pii`.
- `cevap_ver` — builtin echo; hakemin final aracı.

`pools/tasks.json` (sohbet dışı modeller):
- `decide` — pplx-decider, `/decisions`, tipli olasılık.
- `pii` — gliner2, kişisel veri.
- `safety` — nemotron content-safety.
- `translate` — riva.
- `embed` — nemotron embed (`input_type` varsayılanı `passage`).
- `rerank` — nemotron rerank (`ai.api.nvidia.com`, ayrı host).

Model adı `pools/purposes.json` içinde atanmışsa o kullanılır; boşsa yukarıdaki varsayılan. Görev ucu: `POST /sakai/v1/tasks/<ad>`.

---

## 10. Bağlantı yönetimi (arayüzden sağlayıcı ekleme)

Uçlar:
- `GET /sakai/v1/providers` — güvenli liste (anahtar değeri dönmez).
- `POST /sakai/v1/providers` — ekle/düzenle.
- `POST /sakai/v1/providers/test` — kaydetmeden dene.
- `POST /sakai/v1/providers/<id>/test` — kayıtlı anahtarla dene.
- `DELETE /sakai/v1/providers/<id>` — sil.

Davranış:
- Gövde: `{ id, adapter, baseUrl, key? }`.
- Anahtar `pools/keys.json` içine yazılır; `process.env` içine alınır. Arayüzde gösterilmez.
- Kayıttan sonra sağlayıcının `/models` ucu taranır.
- Modeller `models.json` içine yazılır, sikletlere dağıtılır (`strong→high`, `fast→low`, diğer→medium`).
- Gateway yeniden başlatılmadan devreye girer.
- `nvidia` ve `go` yerleşiktir; silinemez (400). Modelleri panelden kapatılabilir.
- `/models` sunmayan sağlayıcı kaydedilir ama model gelmez; `scanError` döner.

---

## 11. Web arayüzü

Tek pencere uygulama, sekmeli. İngilizce varsayılan, Türkçe çeviri var (`apps/web/src/i18n.ts`, `sakai_lang`).

Yerleşim:
- Pencere: çerçevesiz. Kendi başlık çubuğu. Sağ üstte tek düğme; tıklayınca küçült / büyüt / kapat çıkar.
- Başlık çubuğu: solda `SAKAI` kelime logu, sonra sekmeler. `+` menüsü: sohbet, oturumlar, tarayıcı, terminal, etkinlik, ayarlar. Aktif sekme içerikle birleşir. Sekmeler sürüklenerek sıralanır. Sol ray yok.
- Oturumlar sekmesi: tam sayfa liste; arama, arşiv aç/kapat, yeni sohbet. Kartlarda başlık, kısa açıklama, mesaj sayısı, tarih ve kısa kimlik. Silinen oturum arşive gider (30 gün), tek tıkla geri alınır.
- Etkinlik sekmesi: olay kaydı + bilgi; “Neden?” bu sekmeyi açar ve cevabın tarifini gösterir.
- API (Ayarlar içinde): yerel taban adresi, kopyalama, uçlar ve örnek `curl`. Durum çubuğundaki renkli nokta Ayarlar → API bölümünü açar.
- Orta: boş oturumda ana sayfa (saate göre selamlama, büyük yazma kutusu, altında widget’lar). Eski öneri düğmeleri kaldırıldı.
- Widget’lar: son siteler (tarayıcıda gezilen en fazla 8 adres, küçük kartlar; sayfa başlığı gösterilir, aynı alan adı tek kayıt) + üç örnek senaryo. Senaryoya tıklayınca komut metni yazma kutusuna gelir.
- Alt durum çubuğu: solda bağlantı noktası (yeşil/kırmızı, tıklayınca API), ortada zeka/muhakeme/tur düğmeleri + modalite switch, sağda kişilik menüsü ve info düğmesi. Sürüm ve model adı buradan kaldırıldı.
- Tarayıcı sekmesi: masaüstünde gerçek Chromium görünümü (`<webview>`); tarayıcıda açılınca iframe yedeği. Geri / ileri / yenile, adres çubuğu (kilit simgesi), dışta aç. Her sekme kendi geçmişini tutar; sekme değişince sayfa korunur. `Ctrl+L` adres çubuğuna odaklanır. Google gibi gömülmeyi engelleyen siteler masaüstünde açılır. Gezilen adresler “son siteler” widget’ına yazılır.
- Terminal sekmesi: ConPTY (`node-pty`) + xterm.js. Kabuklar: PowerShell 7, Windows PowerShell, Command Prompt, Git Bash (WSL yalnız dağıtım kuruluysa). Varsayılan kabuk Ayarlar → General → “Terminal shell”; her terminal sekmesinde üstteki listeden anında değiştirilebilir. Gerçek istem ve çalışma dizini, `clear`, ok tuşu geçmişi, pencere boyutuna göre yeniden akış. TUI ve uzun süren komutlar sekme değişse de arka planda çalışır; sekme kapanınca süreç ölür. Geçmiş `data/desktop/pshistory.txt` içinde (PowerShell).

Durum çubuğu:
- solda bağlantı noktası: yeşil bağlı, kırmızı kapalı. Tıklayınca Ayarlar → API. Yazı yok.
- Intelligence (`auto/low/medium/high`), Reasoning (`3k/5k/8k`), Passes (`2/4/6`): tek tıkla dönen butonlar
- modalite switch
- sağda kişilik menüsü (yukarı açılır; varsayılan + özel profiller, “Edit personas”) ve info düğmesi

Bilgi penceresi: kelime logu, sürüm, geçit, DB yolu, kısayollar. Sürüm yalnız burada.
Onay: silme gibi işlemlerde `window.confirm` yok; ekranı karartan uygulama içi diyalog var.

Yazma kutusu:
- tek `+` düğmesi: görsel, video, ses
- gönder
- her cevabın altında **Neden?** (model, ayarlar, araçlar, süre) — Etkinlik sekmesinde açılır

Ctrl+K komut paleti (21 komut): yeni sohbet, modeller, bağlantılar, ayarlar, kişilik, profil, tarayıcı, kayıt, zeka/muhakeme/tur seviyeleri, dil, modalite, olay temizleme.

Ayarlar sekmesi: tek sayfa. Bölümler alt alta: General, Account, Appearance, Models, Purposes, Connections, Persona profiles, API, Advanced. Üstte yapışkan çubuk: View / Edit. Görünüm modunda alanlar pasif, düzenleme kontrolleri gizli. Düzenleme modunda formlar, anahtarlar ve toplu model araçları açılır. Sağ kenarda ince nokta şeridi: tıklayınca bölüme kayar, kaydırınca aktif nokta değişir. Komutlar (Open models vb.) doğru bölüme kaydırır.

Tema yöneticisi (Appearance): üç hazır tema — Graphite (siyah), Slate (soğuk gri), Paper (açık). Kart tıklanınca renkler anında değişir. Düzenleme modunda “New theme” aktif temayı kopyalar; ad, koyu/açık ve 23 renk düzenlenebilir. Özel temalar `sakai_temalar`, seçim `sakai_tema` içinde. Tema yalnız CSS değişkenlerini değiştirir, yerleşim aynı kalır. Silme onay ister.

Model paneli: General yerine Models bölümünde. Tüm modeller tek sayfada; siklet grupları; modalite yardımcıları; her model için aç/kapa ve bütçe (`Default / 3k / 5k / 8k`, `sakai_perModel`). Düzenleme modunda seçim kutuları ve toplu araç çubuğu: hepsini seç, aç/kapat, toplu bütçe.

Görevler bölümü: `chat` için model seçimi (arama + onay kutuları, boş = tümü), `embed`, `rerank`, `safety`, `pii`, `translate`, `decide` için tek model açılır listesi. Değişiklik anında kaydedilir; diğer amaçlar korunur. Uçlar: `GET/POST /sakai/v1/purposes`.

Bağlantılar ve kişilik profilleri: aynı sekmenin bölümleri. Bağlantı ekleme formu yalnız düzenleme modunda; mevcut sağlayıcı düzenlenebilir (kimlik sabit). Overlay (sheet) kullanılmıyor.

Persona: temel talimatlar sabit. Profiller temelden miras alır, üstüne kendi metnini ekler. SQLite’ta saklanır.

Profil: artık ayrı sekme değil, Ayarlar → Account bölümü. İsim, oturum/mesaj/model/araç/ajan/akış/sürü sayıları, aktif persona, dil, geçit, DB ve sürüm var.
Havuz sayıları (araç, ajan, akış, sürü) artık profilde; sol ray kaldırıldı.

Diğer:
- Gönder düğmesi boş kutuda pasiftir.
- İçerik ekleme tek `+` düğmesiyle açılır (görsel/video/ses), açıkken `×` olur.
- Yazma kutusunun yanında ipucu metni yok.
- Palet siyah-gri. 12 ana renk × 4 varyant CSS değişkeni olarak tanımlı (`--h-*`, `--accent-1..4`).
- Bekleme göstergesi: `Thinking Ns`.
- `Ctrl+K` komut paleti, `Ctrl+,` ayarlar, `Ctrl+T` yeni sohbet, `Ctrl+W` sekme kapat, `Ctrl+Shift+S` oturumlar, `Ctrl+Shift+E` etkinlik, `Ctrl+Shift+A` API.
- Açık sekmeler ve olay kaydı kalıcı (`sakai_sekmeler`, `sakai_aktif`, `sakai_olaylar`); açılışta geri yüklenir.
- Başlık çubuğu sürüklenebilir; çift tık büyütür.
- PWA manifest + SVG ikon. Kelime logu başlık çubuğunda; torii yalnız profil avatarında.
- Masaüstü: `apps/desktop/electron/main.cjs` Electron kabuğu. Gateway/web kapalıysa kendisi açar, pencere kapanınca kapatır. Pencere boyutu `data/desktop/window.json` içinde. Kabuk `--no-sandbox` ile çalışır (bu Windows sürümünde sandbox çöküyor).
- Son siteler widget’ı sayfa başlığını gösterir.
- Terminal sekmesi (ConPTY + çoklu kabuk) çalışıyor; varsayılan ve sekme başına kabuk seçimi var.
- Tray: durum rengi taşıyan torii ikonu (`apps/desktop/electron/tray/`): boşta gri, çalışırken beyaz, hatada kırmızı, bağlantı yoksa koyu. Menüde Göster/Gizle, New chat, durum, Reload, Quit. İkon tıklaması pencereyi gizler/gösterir.

---

## 12. Test ve kalite

`bun test` → 7 dosya, 50 test:
- `test/protocol.test.ts` — sözleşme doğrulama.
- `test/registry.test.ts` — siklet (auto dahil), yetenek, açık/kapalı seçim.
- `test/pipeline.test.ts` — turlar, bütçe, modele özel bütçe, düşünce etiketi temizliği, durdurucu araç, akış.
- `test/pools.test.ts` — havuz bağlantıları: siklet ref, ajan araç/model, akış adımı, sürü üyesi, görev bağlantısı.
- `test/purposes.test.ts` — chat sınırlama, görev modeli çözümü, doğrulama, kısmi güncelleme.
- `test/theme.test.ts` — hazır temalar, renk doğrulama, bozuk kayıt ayıklama.
- `test/store.test.ts` — arşiv, geri alma, 30 gün temizleme, otomatik başlık/özet.

`bun run check` = test + `tsc --noEmit`.

Ek scriptler: `test/offline.ts` (sahte fetch), `test/server-check.ts`.

---

## 13. Bilinen sınırlar

- `agents`, `workflows`, `swarms` şimdilik yalnız tanım; çalıştırıcı yok.
- Thread'ler ve olaylar sunucuda, `data/sakai.db` (SQLite). Eski tarayıcı oturumları ilk açılışta bir kez içe aktarılır. Silinen oturum arşive gider; 30 gün sonra temizlenir.
- Oturum başlığı ve kısa açıklaması otomatik üretilir; kullanıcı yeniden adlandırmaz. Başlık ilk 3 mesajda konuya göre güncellenebilir, sonra sabitlenir. Açıklama ilk cevaptan alınır.
- Bağlam kurma, özetleme ve retrieval henüz yok; istek mesaj listesini olduğu gibi gönderir.
- Fork, artifact görünümü ve geçmiş arama henüz yok. Otomatik artifact sekmesi yok. “Neden?” yalnız son cevabın tarifini gösterir.
- Terminal, editör ve dosya yöneticisi sekmesi: terminal var; editör ve dosya yöneticisi yok.
- Terminal PTY (ConPTY) kullanır; gerçek istem, renk, geçmiş ve tam ekran uygulamalar çalışır. Git Bash yoksa listede görünmez; WSL yalnız dağıtım kuruluysa.
- Tema yöneticisi var: üç hazır tema + özel tema (23 renk). Yerleşim değişmez.
- Amaç havuzunda seçilen görev modeli, ilgili görev API'sini desteklemek zorunda; uygulama bunu doğrulamaz, hata sağlayıcıdan gelir.
- Persona profilleri SQLite (`profiles`) tablosunda; aktif profil kimliği tarayıcıda.
- Profil panosu temel: sayımlar ve yerel bilgiler var; kullanıcı verisi için ayrı tablo yok.
- Tarayıcı sekmesi masaüstünde Chromium `webview` kullanır; tarayıcıda (Edge/Chrome) iframe yedeğine düşer, orada gömme engeli olabilir.
- Masaüstü Electron kabuğu; kurulum paketi (installer) ve uygulama ikonu henüz yok.
- Electron `--no-sandbox` ile açılıyor. Tarayıcı sekmesi keyfi site yüklediği için bu bir güvenlik ödünü.
- Maliyet takibi yok (token sayısı var, fiyat yok).
- Kimlik doğrulama yok; yalnız localhost.
- Ses, muse modellerine sağlayıcı API'si üzerinden ulaşmıyor; omni kullanılıyor.
- Video/ses için dosya yükleme yok; yalnız URL. Görsel için data URL var.
- Muhakeme turları sürerken ara metin akmaz; sonuç tek parça gelir.
- `judge` açıkken mesaj başına ~5 saniye ek gecikme olur.
- Anthropic/google adaptörleri kodda var; canlı havuzda yalnız openai adaptörü kullanılıyor.

---

## 14. Dosya haritası (öne çıkanlar)

```
package.json                 komutlar
pools/                       providers, models, tiers, tools, tasks, agents, workflows, swarms
packages/protocol/src/       v1 tipleri (SakaiRequest, Reasoning, havuz tipleri)
packages/registry/src/       pick, candidates, resolve
packages/pipeline/src/       runOnce, runStream, turlar, bütçe, araç döngüsü
packages/tasks/src/          decide/pii/safety/translate/embed/rerank
packages/tools/src/          builtin/http araç çalıştırma
packages/connect/src/scan.ts sağlayıcı tarama (modalities okuma)
packages/connect/src/cli.ts  bun run connect
apps/gateway/src/index.ts    uçlar, seçim, modalite, bağlantı yönetimi
apps/gateway/src/store.ts    SQLite: threads, events, profiles
apps/web/src/app.tsx         kabuk, sekmeler, durum çubuğu, kişilik menüsü
apps/web/src/sessions.tsx    oturum listesi (tam sayfa, arama, arşiv)
apps/web/src/logs.tsx        etkinlik kaydı + “Neden?” detayı
apps/web/src/api-view.tsx    API bölümü (adres, uçlar, örnek)
apps/web/src/terminal.tsx    terminal sekmesi (ConPTY + xterm)
apps/web/public/xterm.css    xterm temel stilleri (vendor)
apps/web/src/info.tsx        hakkında penceresi + onay diyalogu
apps/web/dev.ts              geliştirme döngüsü (izle + yenile)
apps/web/src/chat.tsx        sohbet paneli (sekme başına bir kopya)
apps/web/src/win.ts          pencere köprüsü tipleri
apps/web/src/profile.tsx     profil panosu
apps/web/src/models.tsx      model paneli
apps/web/src/purposes.tsx    görev/amaç havuzu paneli
apps/web/src/themes.tsx      tema kartları + renk düzenleyici
apps/web/src/theme.ts        tema tanımları, doğrulama, uygulama
apps/web/src/connections.tsx bağlantı paneli
apps/web/src/persona.tsx     kişilik profilleri
apps/web/src/browser.tsx     tarayıcı sekmesi (iframe)
apps/web/src/palette.tsx     Ctrl+K
apps/web/src/settings.tsx    ayarlar sekmesi
apps/web/src/ui.tsx          seg/switch/cycle/sheet parçaları
apps/web/src/i18n.ts         en/tr
apps/web/public/style.css    tema değişkenleri, siyah-gri palet
apps/web/public/logo.svg     SAKAI kelime logu (path, currentColor)
docs/brand/                  kelime logu notu + önizleme
apps/web/public/kavramlar.html kavram haritası (wireframe)
apps/desktop/electron/main.cjs  Electron kabuğu (servis + çerçevesiz pencere + tray)
apps/desktop/electron/preload.cjs  pencere düğmeleri ve tray köprüsü
apps/desktop/electron/tray/  durum renkli tray PNG'leri
apps/desktop/launch.ts       eski pencere başlatıcı (Edge/Chrome --app)
test/*.test.ts               testler
```

---

## 15. Durum

- Gateway ve web çalışır durumda (8520 / 8522).
- 46 sohbet modeli, 6 görev modeli.
- 50 test geçiyor, `tsc --noEmit` temiz.
- Thread kaydı (SQLite), “Neden?” paneli, persona profilleri (SQLite `profiles`).
- Oturum arşivi (30 gün) ve otomatik başlık/açıklama.
- Ana sayfa, sekmeler (Sohbet/Oturumlar/Etkinlik/Tarayıcı/Ayarlar), tema, kelime logu. Sekmeler sürüklenerek sıralanır.
- Sol ray kaldırıldı; oturumlar ve olaylar tam sayfa sekmesi. Durum çubuğu yalnız durum + seçim taşır.
- Masaüstü Electron kabuğu; servisleri kendisi açar, pencere kapanınca kapatır. Tray durum renkleriyle çalışır.
- Paylaşım ekran görüntüleri: `docs/screenshots/` (7 PNG, 1600×900) — ray düzeninden önce çekildi.
- Kelime logu `SAKAI`: `apps/web/public/logo.svg`, maskeyle çizilir; başlık çubuğunda (58 px).
- Pencere çerçevesiz; pencere düğmeleri tek düğmede. Sekmeler çoklu sohbet destekler.
- Ayarlar tek sekmede; modeller, görevler, bağlantılar, kişilik aynı yerin bölümleri.
- Tema yöneticisi: Graphite, Slate, Paper + özel tema; renkler CSS değişkeni.
- Ayarlarda View/Edit modu: formlar ve model seçimi yalnız düzenlemede; modellerde toplu aç/kapat ve bütçe.
- Tarayıcı gerçek Chromium (`webview`); Google gibi siteler açılıyor.
- `bun run dev`: gateway + web + kaydet-yenile döngüsü.
- Account bölümü: kişi, 7 sayım, persona, dil, geçit, DB, sürüm. API bölümü ayarlarda.
- Son kod commit: `6876304`; bu düzenleme ayrı commit.
- Çalışma alanı temiz.
