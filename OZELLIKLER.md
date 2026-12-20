# Sakai — Özellik Listesi

> Yerel AI çalışma tezgahı: Electron 45 + Bun gateway + React 19 + Tailwind v4 + yerel llama.cpp motoru.

## 1. Platform & genel
- **Yerel masaüstü uygulaması:** Electron 45 + Bun gateway + React 19 + Tailwind v4; yalnız Windows masaüstünde açılır (tarayıcıda "masaüstü uygulamasıdır" ekranı).
- **Tek süreç mimarisi:** Gateway `127.0.0.1:8520`, web dev `127.0.0.1:8522`, Electron `app://sakai/`; hepsi yerel, dışarıya kapalı.
- **Güvenlik:** Gateway API anahtarı zorunlu (yalnız `/health` muaf), dış kapı varsayılan kapalı, CORS yalnız uygulama origin'leri, Electron↔gateway internal token, anahtarlar `pools/keys.json` / `.env` (git dışı).
- **Sekme sistemi:** Chat, SVG Editor, Browser, Terminal, Files, Logs, Settings; sekmeler kaydedilir, kapatılır, sürüklenerek sıralanır.
- **Komut merkezi (Ctrl+K):** uygulama komutları, model seçme, dil değiştirme, SVG editör komutları.
- **Tepsi (tray):** tema duyarlı ikon, durum ikonları (idle/busy/error/offline), tıklayınca pencereyi açma; pencere kapatınca tray'e gizlenme.
- **Dil:** Türkçe + İngilizce arayüz (`i18n.ts`), ayarlardan anında geçiş.
- **Geliştirici modu:** Başlıkta **Build & Reload** (canlı build), `Dev Mode` görünümü, gateway logları.

## 2. Yerel AI motoru (LM Studio'suz)
- **llama.cpp runtime:** `llama-server.exe` Vulkan veya CPU derlemesi tek tıkla kurulur (GitHub releases'ten otomatik indirme + açma); kurulu sürüm/derleme bilgisi.
- **GGUF indirme (HuggingFace):** repo arama, repo içindeki GGUF dosyalarını boyutlarıyla listeleme, indirme (Q4_K_M otomatik seçim, parçalı GGUF desteği, `.part` + ilerleme/hız/iptal, mevcut dosyayı atlama). Varsayılan repo: `nvidia/NVIDIA-Nemotron-3.5-Bolt-E2B-2GB`.
- **Model yönetimi:** yerel GGUF listesi, yükleme/boşaltma, ayarlar: **bağlam penceresi** (2k–64k), **GPU katmanı**, **port**, **açılışta otomatik yükleme**.
- **Tek sağlayıcı:** `local` (llama-server, `:8765`, anahtarsız); OpenAI uyumlu `/v1/chat/completions`.
- **Küçük model desteği:** 2B / 1.5B / "e2b" gibi modeller `small`/`fast` etiketiyle tanınır; bağlam sınırına göre eski mesajlar kırpılır.
- **Akış & tool calling:** canlı streaming, ` thinking` bloklarını süzme, düşünce (`reasoning_content`) gizleme, araç çağrısı döngüsü (max 6 tur), tool şemaları modele otomatik verilir.

## 3. Sohbet (Chat)
- Canlı akan cevaplar (SSE), **Markdown** render (başlık, liste, kod bloğu, tablo, alıntı) + kod kopyalama.
- **Model seçici** (Auto veya belirli model), yanıt başlığında model + süre.
- **Yeniden üret**, kopyala, "Neden?" (yanıt meta/logları), hata gösterimi.
- **Oturumlar:** çoklu sohbet sekmeleri, oturum listesi/arama, arşivleme (30 gün), geri alma, kalıcı silme, otomatik başlık/özet.
- **Boş ekran:** selamlama, hızlı erişim kartları (Browser/Terminal/Files), son oturumlar, sık kullanılan siteler, örnek istemler.
- **Yazma alanı:** otomatik büyüyen textarea, Enter ile gönder, Shift+Enter yeni satır, akış sırasında tool durumu (`⚙ files_list`), "en alta in" düğmesi.
- İstek başına sistem talimatı (`SAKAI_BILGI`) + tüm geçmiş + araç şemaları gider (stateless); model yüklenmemişse hata.

## 4. LLM → Sakai uygulama araçları (12 araç)
- **Dosyalar (çalışma alanına sınırlı):** `files_list`, `files_read`, `files_write`, `files_search` (`..` kaçışı engelli, okuma 20k, yazma 300k karakter).
- **Terminal:** `terminal_run` (PowerShell/bash, 20 sn timeout, 12k çıktı sınırı, exit code + stdout/stderr).
- **Tarayıcı:** `browser_open` (Sakai Browser sekmesi açar), `browser_read` (URL başlık + metin).
- **Oturumlar:** `threads_list`, `thread_read`, `thread_search` (geçmiş sohbetler).
- **Loglar & bilgi:** `logs_read` (gateway/tool aktivite halkası), `sakai_info` (çalışma alanı, araçlar, sağlayıcı/modeller).
- Çalışma alanı kökü Files uygulamasındaki klasördür (`pools/workspace.json`); tarayıcı komutları 2 sn'de bir UI tarafından yoklanıp sekmeye dönüşür.

## 5. SVG Editör (defter + kâğıt)
- **Kitaplık & defter:** yeni defter oluşturma (ad, açıklama, kapak rengi, A4/A5, kâğıt deseni noktalı/kareli/çizgili/aksonometrik/boş, desen boyutu, yaprak sayısı), kapak/arka kapak, yay (spread) görünümü, çoklu sayfa.
- **Çizim araçları:** seçim, dikdörtgen, elips, çizgi, ok, kalem (serbest çizim), metin, boya kovası, silgi/nesne sil.
- **Şekil Oluşturucu:** birleştir / çıkar / kesiştir / dışla (4 açık mod; seçimle veya tuvale tıklayarak uygulama).
- **Düzenleme:** çoklu seçim, taşıma, **boyutlandırma + döndürme** (karşı köşe sabit), hizalama menüsü (3×2), katman sırası (öne/arkaya), kopyala/yapıştır/klonla.
- **Yardımcılar:** ızgara/nesne **snap motoru** + magenta kılavuz çizgileri, geri al/yinele (yüz başına geçmiş), otomatik kaydetme, seçim tutamaçları (DOM + react-moveable), kâğıt türü oluştururken sabit.
- WASM geometri çekirdeği (`geo_core.wasm`).

## 6. Diğer uygulamalar
- **Browser:** gerçek Chromium webview sekmesi; adres çubuğu, geri/ileri/yenile, harici tarayıcıda aç, sık kullanılan siteler geçmişi.
- **Terminal:** ConPTY tabanlı gerçek kabuk + xterm.js; PowerShell 7, Windows PowerShell, Command Prompt, Git Bash (WSL varsa); durum çubuğundan kabuk seçimi, yeniden başlatma, çıkış kodu göstergesi.
- **Files:** klasör seçme, ağaçta gezinme, dosya açma, **Monaco Editor** (VS Code editörü: sözdizimi renklendirme, ~50 dil, satır numaraları, katlama, Ctrl+S ile kaydet, değişiklik yıldızı, dil rozeti, Monaco yüklenemezse textarea yedeği), yeni dosya oluşturma.
- **Logs:** etkinlik kaydı (gateway/tool olayları), geliştirici modu sekmesi, temizle, neden?/meta detayı.
- **Settings:** General, Profile (oturum/mesaj/model sayıları), Appearance, Models, **Local Engine**, API, Advanced; View/Edit modu, uzun sayfada sağdaki nokta navigasyonu.
- **API:** base URL, API anahtarı göster/kopyala/iptal, "dışarıya aç" anahtarı, uçlar ve curl örneği, kopyala düğmeleri.
- **Profile:** isim, dil, gateway, DB, sürüm; oturum/mesaj/model sayaçları.

## 7. Tasarım sistemi (monocolor)
- **88 renk token'ı:** siyah 6, gri 8, beyaz 6 + 17 vurgu ailesi × 4 ton (koyudan açığa).
- **3 tema:** Graphite (koyu), Slate (koyu + mavi), Paper (açık) + **özel tema üretici** (baz renkten 8 ton + gri palet; renk düzenleme/silme; tema önizleme).
- **Gömülü fontlar:** Inter, JetBrains Mono, Source Serif 4 (Türkçe karakterler dahil); `text-2xs…5xl` ölçeği, `text-eyebrow`, `text-numeric`.
- **Bileşenler:** Button, IconButton, Input, Textarea, Select, Checkbox, Switch, Badge, Alert, Progress, Card ailesi, Avatar, Tabs, Segmented, Dialog, Spinner, Skeleton, Kbd, Separator, Stack/Text/Box, Heading/Prose; `varyant()` ve `asChild` esnekliği.
- **677 ikon** (lucide tabanlı, `size xs…xl`, `label`, registry + `Ikon`), Monaco tema entegrasyonu.
- **Kural:** gölge yok, hardcoded renk yok, 8/12/16 px köşe dili, token tabanlı açık/koyu tema.

## 8. Marka & veri
- **Logo:** "düğüm" monogramı (iki yay + merkez düğüm) + monoline **SAKAI**; `brand.json` tek kaynak; uygulama ikonu, tray `.ico` seti (tema/duygu duyarlı), favicon, `manifest.json`.
- **Veri:** `data/sakai.db` (SQLite: oturumlar, mesajlar, profiller), `pools/{providers,models,engine,workspace}.json`, `data/models/` (GGUF), `data/engine/` (llama.cpp), `data/desktop/` (loglar, ayarlar), localStorage tercihleri.

## 9. Şu an olmayan / bilinçli sınırlar
- Bulut sağlayıcı yok (yalnız yerel motor), LM Studio bağımlılığı yok; başka sağlayıcı ekleme arayüzü kaldırıldı.
- Tier/effort/muhakeme turları, judge/hakem, modality yardımcıları, purposes (embed/rerank/safety/pii/translate/decide), ajan/workflow/sürü, persona profilleri, görsel/ses/video ekleri yok.
- Akıllı bağlam yönetimi (özetleme/RAG/vektör hafıza) henüz yok; bağlam stateless + token bütçesine göre kırpma.
- Terminal tool'u 20 sn timeout'lu ve çıktı kısaltmalı; PTY oturum geri yükleme yok.
- Paketlenmiş kurulum dosyası / otomatik güncelleme yok (geliştirme modu).
