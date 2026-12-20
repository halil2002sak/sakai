# Çalışma Notları — sakai / SVG Editör

> Benim (asistan) kalıcı hafızam. Kullanıcı yeni şeyler söylese de önce buraya bak,
> sonra söyleneni buraya ekleyip işe devam et. Harita: `ANA-FIKIR.md`.

## 2026-12-16 — durum

**Proje:** `C:/Users/h2002s/Workspace/projects/sakai` (tek doğru proje, baştan başlama yok).
**Dev:** `bun run dev` → gateway 8520 + web 8522 (`data/desktop/dev.log`). Aç: `http://127.0.0.1:8522/`.
**Doğrulama:** `bunx tsc --noEmit` temiz, `bun test` 50/50, `bun run apps/web/build.ts` (Tailwind + bundle).

### SVG Editör (eski adı Geometri)
- Sekme: **SVG Editör** (`kind: "svg"`), `apps/web/src/geometri/GeometriView.tsx`.
- Eski `apps/web/public/geometri.html` ve `apps/web/src/geometri.tsx` silindi.
- Modüller: `types.ts`, `storage.ts`, `view.ts`, `geom.ts`, `pen.ts`, `render.ts`, `draw.ts`, `export.ts`,
  `snap.ts`, `theme.ts`, `useGeometri.ts` (durum), `interact.ts` (pointer/klavye),
  `ui/Toolbar.tsx`, `ui/SidePanel.tsx`, `ui/StatusBar.tsx` (Stage + MiniMap + durum çubuğu).
- Kentli kararlar:
  - Sayfa 1920×1080, siyah/beyaz; `x/y` sonsuz düzlemde; Dosya alanı = sonsuz editör, Sayfa alanı = aynı
    düzlemde aktif sayfa + komşuları soluk.
  - Zoom %5–%100, %5 adım; **%100 = tam sayfa**, **%5 = sayfanın %5'i**.
  - Grid: edit modunda yarı şeffaf wireframe; tasarıma/export'a girmez. 1 kutu = 1 px;
    `evenColumns` ile kenarlara tam bölünen eşit parçalar. `paintGrid` ekran px 1–2 kalınlık.
  - Edit: şekiller yarı şeffaf **wireframe** (renksiz, seçim rahat). Önizleme: gerçek renk + opaklık (%5 adım), gridsiz.
  - Kalem: Serbest/Çizgi/Kare/Daire. **Daire: tıklanan iki nokta çapın iki ucu**.
  - Araçlar: Seç (V), Kalem (P), Değnek (E, alan sil — boolean basit), Ctrl+A/Z/Y, Delete, Esc.
  - Sayfalar "şekil gibi": Dosya alanında seç (Shift), taşı, tutamaçlardan boyutlandır, ↑↓ sıra, sil, Ac, nested ekle.
  - Gridler "şekil gibi": `+ Grid ekle`; Grid Edit'te grid kutusu seç/taşı/boyutlandır; yan panelde hücre px,
    konum, boyut, renk, sıra, sil. Traşırken hücreye + kenar/merkez snap.
  - Snap (`snap.ts`): sayfa/grid kenar+merkez hedefleri + 0 çizgisi; pembe kılavuz çizgileri; tolerans 10/zoom.
    Sayfa taşımada ayrıca `gridW×gridH` hücreye kaba yapışma.
  - Dışa aktarma: SVG + PNG, aktif sayfa, grid hariç, sayfa boyutları.
  - **Tasarım dili: sakai teması** (`--bg/--panel/--line/--text/--muted/--mono`) `theme.ts` + `src/styles/app.css`.
  - Public API notu: `t` prop'u kullanılmıyor (i18n sadece sekme adı için).

### Tailwind v4 — geçiş yapıldı (otomatik + elle)
- Kurulu: `tailwindcss@4.3.5`, `@tailwindcss/cli@4.3.5` (devDeps, kök).
- Kaynak: `apps/web/src/styles/app.css` → `@import "tailwindcss"; @import "./legacy-tw.css"; @theme {...}; @layer components{...}`.
- `apps/web/src/styles/legacy-tw.css` = eski `legacy.css`'in **dönüştürülmüş** hali: 580 kuraldan basit class'lar `@apply`
  ile Tailwind utility'lerine çevrildi; pseudo (`:hover`, `:focus`), çoklu seçici, `>`/`*`, keyframes, @media ve boşluklu
  arbitrary değerler ham CSS olarak kaldı (doğru çalışıyor). Orijinal yedek: `legacy.css.bak`, eski app: `app.css.bak`.
- Dönüştürücü: `scripts/legacy_to_tailwind.py <src> <out>` (tekrar çalıştırılabilir; kaynağı legacy.css bak).
- Çıktı: `apps/web/public/style.css` (minify ~63KB). Derleyen: `apps/web/build.ts` **ve** `apps/web/dev.ts` (watch içinde de Tailwind çalışır).
- Editörün kendi stilleri (`geo-*`) `app.css` `@layer components` içinde `@apply` ile; seçili buton `data-on=1` → `--panel-3` (beyaz değil).
- Güncellemeler: `bun update` yapıldı (marked 18.4.2 vb.). Tailwind 4.3.5, React 19.3.1, lucide-react 1.90.0, Electron 45.7.0.

### Açık işler (benim sırayla yapacağım şeyler)
1. ~~Toolbar/SidePanel'de kalan inline style'ları `geo-*` sınıflarına çek~~ (yapıldı: SidePanel yeniden yazıldı).
2. ~~`dev.ts`: Tailwind derlemesi eklendi~~ (yapıldı).
3. Grid Edit'te "Grid ciz" (ek serbest çizgi) ile grid nesneleri ayrımını netleştir; gerekiyorsa grid çizgisini kaldır.
4. Değnek: gerçek boolean (polygon-clipping) alan sil/birleştir — `polygon-clipping.js` public'te duruyor, bağlanacak.
5. Palet editörü (renk ekle/sil/sırala) + hazır renkler.
6. Minimap tıklayınca gitme, sayfa listesinde nested gösterimi.
7. Legacy CSS'i Tailwind'e kademeli taşıma (büyük iş; tek oturumda tek ekran).
8. `ANA-FIKIR.md` günlüğüne işleyip commit (kullanıcı istemeden commit yok — not düş).


## Marka tek noktada (2026-12-16)
- Web gorunen ad: `apps/web/src/brand.ts` (`APP_NAME`, `APP_ID`, `APP_DESCRIPTION`, `APP_DATA_FILE`).
  `i18n.ts`, `knowledge.ts`, `persona.tsx`, `info.tsx`, `icons.tsx` (aria) ve `app.tsx` (document.title) oradan okur.
- Electron: `apps/desktop/electron/main.cjs` basinda `const BRAND = { name, appId, dbFile }`; title/tray/AppUserModelId/db oradan.
- Teknik isimler (API yolu `/sakai/v1`, `@sakai/*` paketleri, `SAKAI_*` env, `sakai_*` localStorage, `sakai.db`) kasitli olarak
  DEGISMEDI (uyumluluk). Isim degisince: APP_NAME + BRAND + index.html title yeterli; istenirse API/localStorage tasima ayri is.


## SVG Editör v2 (geometri2) — 2026-12-16
- Eski `apps/web/src/geometri/` SILINDI. Yeni: `apps/web/src/geometri2/` (tek editör, Adobe mantığı).
- Dosyalar: `model.ts` (Shape/Page/Layer/Grid/Doc + geometri), `view.ts` (zoom/evenColumns/snapVal), `snap.ts` (snapBox/snapPoint),
  `draw.ts` (tuval: sayfa kartları + aktif sayfa + grid + wireframe/önizleme + seçim + snap + minimap), `export.ts` (SVG/PNG),
  `boolean.ts` (polygon-clipping: union/difference/intersection/xor; çıktı poly), `useSvgEditor.ts` (durum kancası),
  `interact.ts` (pointer/klavye), `ui/Bar.tsx` (araç çubuğu), `ui/Panel.tsx` (Sayfalar/Katmanlar/Stil/Palet/Grid), `SvgEditor.tsx`.
- localStorage: `sakai_svg_editor_v2`. Tab: "SVG Editör" (`app.tsx` → `<SvgEditor />`).
- Kalem: Serbest (tıklayarak nokta), Dikdörtgen, Daire (merkez+yarıçap), Elips, Çizgi, Poligon. Hücreye yapışır.
- Taşıma/boyutlandırmada snapBox: sayfa kenar/merkez + diğer şekiller bbox kenar/merkez; pembe kılavuz çizgisi.
- Boolean: 2+ şekil seçince bar'da Birleştir/Çıkar/Kes (xor da var). Çıktı: poly (delikler atılır).
- Düzeltilen tuzak: polygon-clipping çıktısı = MultiPolygon; polygon = [outerRing, ...holes]; dış ring `poly[0]`.
- Kalan rötuş: sayfa kartı sürükleme/kenar tutamaçları, panel taşma (scroll) ince ayarı, ufak kullanılmayan import temizliği.

---

## SVG Editör v3 (geometri3) — AKTİF EDİTÖR (2026-12-17)
- `apps/web/src/geometri2/` artık **KULLANILMIYOR** (diskte duruyor; silmek için kullanıcı onayı bekliyor).
- `apps/web/src/geometri/` (v1) **SİLİNDİ**. `app.tsx` → `<CadEditor t={t} />` (`geometri3/CadEditor.tsx`).
- Dosyalar: `model.ts`, `draw.ts`, `view.ts`, `useCad.ts`, `interact.ts`, `export.ts`, `CadEditor.tsx`.
- localStorage: **`sakai_svg_cad_v3`** → Doc `{ pages, activePage, grid{on,cellW,cellH,snap,color}, zoom, color, sw }`;
  Page `{ id, name, w:1920, h:1080, x, y, bg, points, walls }`, Point `{id,x,y}`, Wall `{id,a,b,bulge?,ctrl?}`.
- **Model: sadece Nokta + Duvar** (şekil/poly/layer/seçim kutusu yok). Duvar = iki nokta arası;
  `ctrl?: Pt` = quadratic bezier kontrol noktası (serbest, dik değil); `bulge` eski kayıt uyumu (`wallCtrl` = `2*mid-(a+b)/2`).
  `wallMid` = eğim tutamağı (ctrl varsa o, yoksa duvar ortası).
- Araçlar (soldaki ray, klavye mod kısayolu YOK): **Kalem / Duvar / Silgi / Kaydır**.
  - Kalem: boş alana tık = nokta (hemen); noktayı sürükle = taşı (taslak→Onayla); duvara tık = duvar ortasına nokta;
    **köşeye (2 duvarın birleştiği nokta) çift tık = köşe yuvarlat (fillet)**, yarıçap = panel `Köşe yuvarlatma px` (vars. 48,
    en fazla kenarın yarısı); köşe noktası 2 yeni noktayla değişir + araya `ctrl` yay duvarı eklenir.
  - Duvar: nokta→nokta sürükle = **taslak duvar**; ortadaki daireyi sürükle = **ctrl (bezier kontrol noktası) serbest taşı**.
  - Silgi: nokta → nokta+bağlı duvarlar; duvar → duvar.
  - Kaydır: hand / orta tuş / Alt. Çark+Ctrl = zoom; teker = pan.
- **Taslak (pending) akışı**: `Pending[]` liste birikiyor (çoklu taslak), `Onayla`/Enter hepsini **tek undo** ile uygular, `İptal`/Esc hepsi;
  boş yere tıklamak otomatik onaylamaz. Aynı duvar iki kez taslaklanırsa günceller.
- **Tolerans**: `tolW(scale) = max(0.8, 6/scale)`; **duvar bırakma hedefi `tolW(z)*2.2` (~ekran 13 px)** — noktanın yakınına bırakmak yeter.
- Grid: `paintGrid` kenara tam bölen eşit parçalar; `gridStep`; `snapVal(v,len,g,axis,scale,12)` ekrandaki adıma snap.
  **Yapış kapalıyken her şey serbest (çapraz nokta/daire/bulge)**, açıkken hücreye oturur. `cellW/cellH` 1..256 + özel.
- Görsel: nokta yarıçapı = duvar kalınlığı (`sw/2`), hover sarı, duvar ortası tutamağı sadece Duvar aracında; edit=gerçek görünüm (soluk değil).
- **Bug fix (kritik): `.geo-bar` sabit yükseklik 34px, `flex-wrap: nowrap; overflow-x:auto`** — Onayla/İptal çıkınca bar 2 satır olup
  tuvali 30px aşağı itiyordu (ekran koordinatları kayıyor, 2. taslak eski yere basılıyordu). Sabit yükseklik bunu çözdü.
- **Kritik tuzak:** build komutu repo kökünden: `bun run apps/web/build.ts` (alt klasörden çalıştırırsan "Module not found").
- Test deseni: `probe.tmp.cjs` + playwright-core (`C:/Program Files/Google/Chrome/Application/chrome.exe`, headless, `--no-sandbox`),
  `http://127.0.0.1:8522/`, `button[title="New tab"]` → `.sekme-menu button` "SVG", localStorage `sakai_svg_cad_v3` sil.
  Tool: `.geo-rail .geo-tool` (0 Kalem, 1 Duvar, 2 Silgi, 3 Kaydır); bar: `.geo-bar`; ekran görüntüleri `data/desktop/`.

## Dev deneyimi + Tailwind + marka (durum)
- `dev.ts` artık watch/auto-rebuild YAPMIYOR (tek build sonra server). `server.ts`: `/__dev`, `POST /__build`, `setBuild(fn)`.
  Başlıkta **Build & Reload** düğmesi (sadece dev) + yeni **Dev Mode** sekmesi (`apps/web/src/devmode.tsx`: hata/uyarı listesi, filtre, temizle, yenile).
- `app.tsx` tab türleri: `svg`, `dev` dahil; `document.title = APP_NAME`; `devYakala()` mount'ta.
- Tailwind v4 + `geo-*` sınıfları (`styles/app.css`, `legacy-tw.css`), brand `brand.ts` + `BRAND` (`main.cjs`).

## v3 büyük tur (2026-12-18): seçim · kılavuz · boolean · grup · katman
- **Duvar seçimi**: `nearestWall` artık görünen quadratic bezier'e gerçek mesafe (`bezierDist` 16 örnek + rafine); tolerans ekran **8 px** (nokta/duvar/tutamak eşit). `wallClosest`/`wallAt` eklendi.
- **Yumuşak snap**: `snapVal` grid çizgisi ekranda 8 px içindeyse oturur, uzaksa serbest. `snapStep`/`gridStepFor`.
- **Hizalama kılavuzları**: `grid.guides` (panel düğmesi **Hizalama**); `snapW` önce sayfa kenar/merkez + mevcut nokta x/y hizalama hedeflerine (7 px) bakar; `draw.ts` pembe kesikli çizgi çizer (`cursorWorld`).
- **Seçim**: `selPts`/`selWalls`; **Sil / Bırak**; `Delete`/`Backspace` = `deleteSel`; **kutu seçimi** (Kalem'de boş alanda sürükle; tık = nokta); **Shift+tık** = ekle/çıkar; seçili noktayı sürükle = **çoklu taşıma** (`Pending {kind:"movemany"}`); `boxSelect` model'de.
- **Grup**: `Point/Wall.groupId`; `expandGroups` (bir elemana tık = grubun tamamı seçilir); `Grupla`/`Grup çöz`; `GroupStyle {fill, fillAlpha, hidden}` → `Page.groupStyles[gid]`; **Doldur** (kapalı döngü, `groupLoops`/`groupMP`, evenodd, `fillAlpha` 0.35); **Grup aç/kapa** (`hidden`: çizilmez + seçilemez); renk seçici `doc.fillColor`.
- **Katmanlar**: `Layer {id,name,visible,locked}`, `Page.layers[]`, `Page.activeLayer`; `Point/Wall.layer`. `migratePage` (eski kayıt) → Katman 1. Görünür değilse çizilmez/seçilmez; kilitli soluk çizilir, seçilemez (`selectablePoints/Walls`, `nearestPoint/nearestWall/boxSelect` filtreli; `isGroupHidden`). Panel: **Katmanlar** (● aktif, isim, Gör/Giz, Açık/Kilit, ×, `+ Katman`, `Seçileni bu katmana ∧`). Yeni nokta/duvar aktif katmana.
- **Boolean**: `boolean.ts` — `findLoops` (her noktada 2 duvar döngüsü), `loopRing` (bezier 10 örnek), `pageToMP`, `applyBool(union/minus/xor)` (polygon-clipping), `mpToWalls`; panel "Şekil (boolean)": başka sayfa seç → Birleştir/Çıkar/Kesiştir → bu sayfaya yaz (tek undo). Test: 300² + 200² → 6 nokta 6 duvar L.
- **UI sadeleşti**: bar'dan seçim düğmeleri kaldırıldı (sadece özet); sağ panel `ui/Panels.tsx`: **LayersPanel** + **SelectionPanel** (Grupla/Grup çöz/Grup aç/kapa/Doldur/renk/Sil/Bırak). `.geo-list` CSS eklendi.
- Test deseni aynı (`probe.tmp.cjs`, ekran görüntüleri `data/desktop/cad-*.png`). Son doğrulama: tsc temiz, test 50/50, build OK.

## SVG Editör v4 (geometri4) — GÜNCEL EDİTÖR + kabuk (2026-12-19)
- `app.tsx` → `<Editor t={t} />` (`geometri4/Editor.tsx`). `geometri2/`, `geometri3/` diskte, KULLANILMIYOR. `geometri/` silindi.
- localStorage: **`sakai_geometri4`**; zoom% = scale (100 = 1:1, 5–4000, ×1.12 adım), `fitZoom`, non-passive wheel.
- Model: `Pt, Point{id,x,y}, Wall{id,a,b,ctrl?,sw,fill?,layer}, Layer, Grid{on,snap,guides,cell,angle}, Page{id,name,x,y,w,h,bg,points,walls,layers}, Doc`.
  Tek dosya: `core/{model,view,grid,loops,doc,shapes}.ts`; `state/{useDoc,useView}.ts`; `canvas/{render,input,minimap}.ts`; `ui/{BarV2,Chrome,SidePanel,CommandPalette}.tsx`.
- Araçlar (BarV2): Seç · Kalem (Çizgi/Dikdörtgen/Daire) · **Shape Builder** · Silgi · Sayfa · Kaydır.
  - Kalem daire: köşeden köşeye kutu; merkez ortada, r = min(w,h)/2; grid snap. Önizleme **şekil** olarak (kesikli rect / daire + sınır kutusu) — `Overlay.draftShape` (render.ts).
  - Seç: kademeli tık (iç içe döngüler: küçük → büyük → tüm bileşen → bırak); **tek hareketle içe bas+sürükle = seç + taşı** (`moveDragFor`); kutu seçimi; tutamak sürükle = nokta taşı; Ctrl+A hepsi; Delete sil.
  - Taşıma: `useDoc.movePoints(ids, dx, dy, walls)` → noktalar **+ duvarların `ctrl` bezier kontrol noktaları** aynı delta; ilk hareketten önce `pushUndo` (tek undo); grid'e snap.
  - Shape Builder: tık = bölge seç/çıkar (`loopsAtPoint`+`loopWalls`, seçili olmayan en küçük); palet kapsülü (8 renk + özel + "Dolguyu kaldır") → `fillWalls(ids,color)`; **Birleştir** → `unionSelection` (`core/shapes.ts`, polygon-clipping union), renk korunur. (Ayır/detach core'da var, UI'da yok; minus/xor UI'a bağlanmadı.)
- Üst bar: `ui/BarV2.tsx` — kapsüllü tek satır, 47px, scroll yok (`.geo-bar2/.geo-pill/.geo-input-ghost/.geo-btn-ghost/.geo-pal/.geo-swatch`).
- Kabuk: sol ray (`.kabuk-ray-btn`, 44px, 12 uygulama), üst sekmeler kaldırıldı, başlıkta **CommandCenter** (`.komut-merkez`, Ctrl+K → tek palet, `window.__geoCommands` merge), chat içi `.chat-sekmeler`.
  Şablonlar: `shell/layout.tsx` (`UygulamaKabuk`, `CanvasShell/ChatShell/ExploreShell/BoardShell/ConsoleShell`). Shell dosyaları: `types,storage,useSekmeler,komutlar,useHotkeys,useThreads,useAyarlar,PencereKontrol,PersonaMenu,Ray,CommandCenter,layout,useBolum(unused)`.
- Test/probe: `probe.tmp.cjs` (playwright-core + Chrome), `http://127.0.0.1:8522/`, ray `.kabuk-ray-btn[title=/svg/i]`, `.geo-bar2 .geo-tool[aria-label="Seç|circle"]`, `.geo-status-msg`. Tüm doğrulama: `bunx tsc --noEmit` + `bun test` (50/50) + `bun run apps/web/build.ts` (repo kökünden).
- Önemli: repo değişikliklerinde **her biten parçadan sonra commit** (kullanıcı isteği); dev sunucu şu an kapalı (8522/8520 DOWN) → `bun run dev`.

## Sıradaki işler (öncelik sırası)
1. (Kullanıcı isteğine göre) SVG Editör ince ayarlar: daire/kavis için serbest çizim kolaylığı, yuvarlatma hissi.
2. Sunucuyu uygulamanın içine al (Electron tek process; gateway `fetch` → Node `http`, statik web; spawn/waitForPort kaldır) — **0%**.
3. Legacy CSS'i Tailwind'e kademeli taşıma (devam).
4. `geometri2/` sil (onay sonrası); logo değerlendirmesi açık (`Desktop/geometri.svg`).
5. `ANA-FIKIR.md` güncelle + commit (kullanıcı demeden commit YOK).
- Değişiklik sonrası her seferinde: `bunx tsc --noEmit` + `bun test` + `bun run apps/web/build.ts`.
- Yeni dosya kuralı: kısa yaz, küçük modüllere böl; refactor/güvenlik en sonda.

## 2026-12-19 son durum (geometri4 + kabuk + tema + UI kuralları) — GÜNCEL
- Aktif editör: **geometri4** (localStorage `sakai_geometri4`). geometri2/3 diskte, kullanılmıyor.
- Editor: Kolon + Duvar araçları, T/Y bağlantı (duvar gövdesinden başla → kolon doğar + duvar bölünür), Esnet aracı, Seç (döngüsel seçim üst üste, taşıma, orta/uç tutamaç), cerrahi Silgi (tık=duvar, duvar üstünde sürükle=cımbız bölüm al), Shape Builder (Birleştir/Çıkar/Kesiştir/Ayır + palet), noktalı kağıt arkaplan, yumuşak snap, özel DOM imleç (silindir, canvas cursor:none), yumuşak zoom (easeOutCubic, step ×1.06), sayfa başlığı sayfaya bağlı & ölçekli (imperatif, canvas ile aynı frame), pan serbest (kamera sayfaya zıplamaz).
- Kabuk: ray (12 uygulama), Command Center (Ctrl+K), kabuk şablonları. Tema: OS temasına otomatik (light→paper), renkten tema üretici (8 ton + 8 gri, WCAG kontrast garantili).
- UI kuralı: .ui-btn[data-variant/size], .ui-iconbtn, .ui-input (renkler tema tokenından color-mix; KATMANSIZ — legacy button{color:inherit} ezmesin diye app.css sonunda). ui.tsx: Btn, Input. Codemod: scripts/btn_codemod.py (24 buton 11 dosyada dönüştürüldü; --dry destekli).
- Codemode (Pi): settings.json defaultTools'a +codemode eklendi (global). Bundan sonra iş yükü tek araç codemode içinden tools.bash/grep/read... paralel; bağlam süzülmüş gelir.
- Test: 56 test / 8 dosya (test/split.test.ts dahil). Doğrulama: bunx tsc --noEmit + bun test + bun run apps/web/build.ts (repo kökünden).
- Kullanıcı tercihi: önce çizim mantığı; temizlik/rebranding sonra `moonsteer/` klasöründe. Kod adlandırma kararı (TR→EN) henüz verilmedi.



## 2026-12-18 SON DURUM (Paper.js editör + Süper Materyal) — GÜNCEL
- **Editör = Paper.js** (MIT, `paper@0.17.0`). SVG-Edit (`@svgedit/svgcanvas`), Excalidraw, tldraw denendi/kaldırıldı (kullanılmıyor; paketleri hâlâ kurulu).
  - `apps/web/src/geometri4/Editor.tsx` tek dosya (~700 satır): tek `paper.setup(canvas)`, sekme başına **JSON belge** (`sakai_belgeler`: `{belgeler:[{id,ad,svg}],aktifId}`, `state/useBelgeler.ts`); sekme değişimi `exportJSON()` ↔ `importJSON()` (tek live proje, hafif).
  - **Kritik**: `paper.setup` + overlay rAF efektleri deps `[B.aktif?.id]` — belge gelince yeniden (boş LS ilk açılışta editör ölü kalıyordu). `temizJson` = `exportJSON()` doğrudan (Paper serialize yapısını yanlış varsayıp belgeyi boşaltıyordu).
- **Süper Materyal**: tek araç (`süpermateryal`, tuş S) — tık-tık zincir, `data.duvar` path (kalın, `strokeScaling:false`, strokeWidth 10). Kolon = **segment noktası** (ayrı item DEĞİL); düğüm halkaları **overlay rAF** (ızgara canvas'ı). İlk noktaya tık = döngü kapanır (`closed`); Esc/araç değişimi/alt ortadaki "Bitir (Esc)" çubuğu zinciri bitirir.
  - **Snap**: önce var olan materyal düğümleri (12px ekran), yoksa ızgara 32px **sert**; pembe snap halkası (overlay). Magnet aç/kapa (sol).
  - **Esnetme**: seçili materyalin segment orta karesi → sürükle = kavis (quadratic ctrl → cubic handleOut/In 2/3); kavisliyse kare kontrol noktasında, mavi.
  - **Tutma çizgisi** (overlay, seçili materyal): duvarın 5px üstünde ince mavi paralel çizgi + uç noktaları. Düğüm sürükleme seçim gerekmez.
  - **Seçim**: tık (hitTest), Shift+tık çoklu, **lastik kutu** (boş alanda sürükle, kesikli mavi; bırak: kesişenler; Shift=ekle); seçim çerçevesi/köşe tutamak YOK. Sürükle=taşıma; Delete sil; Ctrl+Z / Shift+Z (JSON snapshot geçmişi, 60 adım).
  - **Silgi**: tık=duvar sil; duvar üzerinde sürükle = **cımbız** (splitAt iki kesim arası sil).
  - **Shape Builder**: Shift+tık 2+ seç → sağ panel **Birleştir/Çıkar/Kesiştir/Dışla** (unite/subtract/intersect/exclude) + **Ayır** (compound parçaları).
  - **T-bağlantı**: süpermateryal, var olan duvar gövdesine tık → splitAt + düğüm + zincir oradan başlar.
  - **Önizleme**: zincirde son kolondan imlece kesikli pembe çizgi.
  - **Dikdörtgen/Elips**: `data.duvar` (materyal gibi düğümlü). Metin (prompt).
  - zoom (tekerlek deltaY ölçekli `pow(1.0025,-d)` ±60, düğme 1.08, %5–8000), pan (boşluk+sürükle), sığdır (⤢), sekmeler (+, ×, çift tık ad), boş durum ("Yeni belge"/SVG aç) + yükleniyor geçişi, sol 2 sütunlu araç şeridi (SÜPER MATERYAL/ÇİZİM/ŞEKİLLER/SİL + magnet, geri/yinele), sağ özellik paneli (Dolgu/Çizgi paleti, Kalınlık, Shape Builder), paneller aç/kapa (sol toggle en solda, sağ toggle en sağda), üst şeritte SVG/JSON/PNG indir + SVG aç (importSVG).
  - **Dışa**: SVG (`exportSVG`), JSON, PNG (canvas.toBlob). Kayıt: `belgeYaz` debounce + 800ms interval.
  - Izgara: noktalı overlay canvas (rAF, 32px dünya adımı); z-index 3 (tuvalin üstünde), tuval `background: transparent` + `--bg` beyaz.
- **Kabuk/genel (aynı)**: 7 uygulama (Chat, SVG, Browser, Terminal, Files, Logs, Settings); Electron `app://sakai/`; gateway Bun 8520 — API anahtarı her zaman zorunlu, dış kapı varsayılan kapalı (`x-sakai-internal`), IPC köprüsü (`winApi.gateway`); marka `brand.json`; build çıktısı `app.js` (`naming: "[name].[ext]"`); gölgeler yok; codemode açık.
- **Temizlik notu**: geometri4 eski dosyaları (Sahne.tsx, input.ts, useDoc/useView, core/*, minimap.ts, sahne-tipler.ts, wasm.ts, crates/geo-core) kullanılmıyor → silinebilir. `geometri2/3`, `styles/legacy.css`, `*.bak` de duruyor.
- **Test**: 56/56 (8 dosya). Doğrulama: `bunx tsc --noEmit` + `bun test` + `bun run apps/web/build.ts`; Electron CDP 9333 ile görsel probe. Sunucular: `bun run dev` (8520+8522), `bunx electron main.cjs --no-sandbox --remote-debugging-port=9333`. Son commit: `190d380`.


## 2026-12-19 GÜNCEL DURUM (defter modeli + moveable + araç seti 2.0 + temizlik)
- **Defter/kitaplık**: `state/useDefterler.ts` (`sakai_defterler`): Defter{ad,renk,altYazi?,boyut(A4/A5),desen,izgara,yapraklar[]}; Yaprak{id,on,arka}; Sayfa{id,veri(Paper JSON string),onizleme(PNG dataURL),kagit?}.
  Kitaplık rafı → kapak (ön/arka dış) → yay (2'li slot çifti: [kapak içi, Y1.ön] [Y1.arka, Y2.ön] …) → yüz kartına tık = düzenle (slotta Paper tuvali) → Bitir/kaydet.
- **Editor modüllere bölündü**: `Editor.tsx` (akış+JSX) · `engine/snap.ts` · `engine/secim.ts` · `engine/overlay.ts` · `model/araclar.tsx` · `ui/Kitaplik.tsx` · `ui/AracCubugu.tsx` · `ui/Tutamlar.tsx` (react-moveable) · `state/useDefterler.ts` · `core/wasm.ts`.
- **Tutamaçlar DOM'da (react-moveable)**: hedef `.geo-tutam-kutu` div'i; `<Moveable>` hedefin KARDEŞİ olmalı (çocuksa kontrol jesti başlamaz); seçim yokken render edilmez; resize/rotate olayları Editor'de (`tutamOlayRef`) Paper'a dönüştürülür; snap + 5° adım (Shift 1°). Taşıma Paper tool'dadır.
- **Araç seti 2.0**: gruplar Seçim / Çizim (Metin, Dikdörtgen, Elips, Çizgi, Ok, Kalem) / Biçimle (Şekil Oluşturucu, Boya kovası, Nesne sil). Şekil Oluşturucu 4 açık mod: Birleştir/Çıkar/Kesiştir/Dışla (gizli Alt yok); 2+ seçimde aynı butonlar seçiliye uygular. Hizala tek düğme + 3x2 menü. Yapıştır pano doluysa her zaman görünür.
- **Bu tur düzeltilen hatalar** (`4c515f0`): yay oranı (CSS max-width kırıyordu → inline aspect-ratio+height formülü; A4 871×610, A5 878×610), kapak alt yazısı A5, geri al/yinele geçmişi yüz başına sıfırlanır + yüklenen hal ile başlar, geri/yinele sonrası seçim-tutamaç temizliği, yay değiştirirken önizleme kaydı, boş yüz önizlemesi "", yapıştırma aktif katman hatası (importJSON yeni katmanı aktif yapar → önce akt sakla), çubukta çift sil butonu, autosave değişmediyse yazmaz, stil/sıra/hizalama anında kaydet.
- **Temizlik**: geometri2/3, geometri4 ölü modülleri (canvas, core/* wasm hariç, export, eski ui/state), `public/app.css`, `public/excal.css`, `public/polygon-clipping.js`, `test/split.test.ts` (eski TS motor testi) silindi; paketler: @excalidraw/excalidraw, @svgedit/svgcanvas, tldraw, polygon-clipping, cmdk, @radix-ui/* kaldırıldı; index.html'den excal.css linki, build.ts'ten excalKopya çıktı; Editor'de kullanılmayan import/state/fonksiyonlar (zoom, svg/png/json export, ayir, sayfaAc) temizlendi.
- **Test**: 50 test / 7 dosya (286 expect) — `test/split.test.ts` gitti. Doğrulama: bunx tsc --noEmit + bun test + bun run apps/web/build.ts.
- **Pi eklentileri**: `~/.pi/agent/extensions/web-debug` (web_tara/degerlendir/tikla/surukle/tus/yaz/ekran/yenile/konsol/secim/bekle/kapat) + `gelistirme.ts` (dogrula/git_ozet/cdp_baslat/uygulama_durdur); settings.json defaultTools'a +isimler eklendi.

## 2026-12-19 SOHBET OPTIMIZASYONU (hız + tasarım)
- **Kök neden 1 (streaming yoktu — Electron)**: `api.ts` `gwAkisVer` Electron yolunda `await w.gateway(...)` tum cevap bitene kadar bekliyordu; parçalar kuyruğa doluyor ama ancak iş bitince yield ediliyordu. Artık istek başlatılır, `gw:parca` IPC'leri anında kuyruktan yield edilir (tarayıcı fetch yolu zaten akıyordu).
- **Kök neden 2 (pipeline akışı kapatıyordu)**: `runStream` `deps.tools.length` (havuzdaki araçlar) veya `rounds>0` ise `runOnce`'a düşüyordu → cevap tek parça. Artık istek `tools` istemese bile SSE akar; `rounds` varsa önce notlar (sessiz) sonra final cevap canlı akar. `adapter.parseEvent`'in `done` olayı yutulur, tek `done` kullanım toplamıyla verilir.  thinking... blokları chunk sınırında bölünse de `dusunceSuzgeci` ile ayıklanır. Araç turları (istekte tools varsa) streaming döngüsünde de desteklenir (`aracDongusu`).
- **Kök neden 3 (varsayılan gecikme)**: `rounds` varsayılanı "low" = her mesajda 2 ek muhakeme çağrısı; `bolts`(judge) varsayılanı açık = her mesajda ekstra karar modeli çağrısı. Yeni varsayılan: `rounds: auto` (=0 ek tur), `bolts: false`; `sakai_hiz_v2` bayrağıyla eski varsayılanlar bir kez taşınır (`useAyarlar.ts`). Ayarlardan geri açılabilir. i18n: `turns.auto` = "Kapalı (hızlı)"/"Off (fast)".
- **Kök neden 4 (kapalı model seçimi)**: otomatik seçim çalışmayan modeli (ör. "Model access is disabled", auth) önce deniyordu. `registry.pickSirali` (öncelik sıralı adaylar) + pipeline'da otomatik seçimde **yedek aday** deneme + auth/not_found olan modeli 10 dk atlama (`atlananModeller`). `tagOf` artık **son kullanıcı mesajına** göre (eski mesajlardaki "kod" kelimesi tüm sohbeti koda sokmuyordu).
- **UI performans**: `ChatPane`'de akış ayrı `akisDurum` state'inde, `requestAnimationFrame` ile kare başına güncellenir; eski mesajlar `memo(MesajSatir)` + `memo(Markdown)` (marked+DOMPurify `useMemo`) sayesinde yeniden çizilmez. Akış sırasında düz metin + yanıp sönen imleç (markdown parse yok), bitince bir kez Markdown. Otomatik kaydırma sadece kullanıcı alttaysa; altta değilse ↓ düğmesi. `gecen` göstergesi akış başlığında.
- **UI tasarım**: yeni çubuk (kullanıcı balonu sağda `panel-3`, model cevabı okuma kolonu 780px), model adı + süre başlığı (`mesaj-ust`), eylemler (kopyala/yeniden üret/Neden?) hover'sız sade, akış balonu + imleç, medya önizlemeleri (resim/video/ses), textarea otomatik büyüme (max 200px), boş ekran kartları, markdown aralıkları. CSS `app.css` sonunda "sohbet 2.0" bölümü.
- Test: `test/pipeline.test.ts` "tur varsa notlar + canlı akış" senaryosuna güncellendi. 50 test / 7 dosya.
- Devir: gateway `bun run start` yeniden başlatıldı (pipeline değişikliği için); web build + `/__build`.

## 2026-12-19 MODEL HAVUZU: TIER'LAR OTOMATİK + SAĞLAYICIDAN YENİLE
- **Tier'lar artık elle liste değil**: `pools/tiers.json` içindeki model listeleri (elle 23/12/11) kullanılmıyor; gateway `etiketTier(tags)`: `strong` (ve fast değil) → **high**, `fast` (ve strong değil) → **low**, diğerleri (tools/free/code-only veya fast+strong) → **medium**. `modelleriKur()` + `tierleriKur()` her kurulum/yenilemede grupları etiketlerden üretir; `havuzYaz()` tiers.json'u türetilmiş listelerle yazar (modality ayarları korunur). Sistem 1/2 karşılığı: fast = hızlı refleks, strong = derin; `code/vision/long/tools/free` etiketleri `scan.ts` tarafından isim + `/models` modalite/araç bilgisinden otomatik atanır (birkaç bilinen model için `EK` düzeltmesi).
- **Sağlayıcıdan modelleri yenile**: `POST /sakai/v1/models/refresh` (`modelleriYenile()`) tüm sağlayıcılarda `tara(p, key)` (`/models`, openai-uyumlu) çağırır, o sağlayıcının modellerini değiştirir, sıralar, tiers'ı türetir, `models.json`/`tiers.json` yazar, `modelleriKur()` ile havuzu sıcak yeniler. Ayarlar → Modeller'de **"Sağlayıcıdan yenile"** düğmesi + "etiketlerden otomatik" ipucu; yanıt `17 models updated` gibi not + hatalar gösterir. API: `havuz.yenile(gateway)`.
- **Tarama sonucu**: opencode `go` `/models` artık yalnız erişilebilir 3 modeli döndürdü (`go/deepseek-v4.1-flash`, `go/gpt-5.6-luna`, `go/gpt-6-luna`), NVIDIA 14 → toplam **17 model** (engelli modeller havuzdan düştü). Modality yardımcıları yeni havuza göre güncellendi (image low deepseek-flash / high super-vl; audio+video nano-omni; write gpt-6-luna).
- `tests/pools.test.ts` 50 test / 232 expect geçiyor (model sayısı azaldığı için expect azaldı).

## 2026-12-20 MONOCOLOR ENTEGRASYONU (tasarım sistemi)
- **Bağımlılık**: `monocolor: file:../monocolor` (projeler arası yerel paket; `bun add monocolor@file:../monocolor`). `projects/monocolor` generic tema + React bileşen + 677 ikon + gömülü font paketi.
- **CSS (`apps/web/src/styles/app.css`)**: `@import "monocolor/monocolor.css"` (88 renk token'ı: black/gray/white + 17 vurgu × 4), `fonts.css` (@font-face + Inter/JetBrains Mono/Source Serif 4 + `--text-2xs..5xl` + `text-eyebrow/text-numeric`), `prose.css` (`.mc-prose`). `@source "../../../../node_modules/monocolor/src/react"` ile monocolor bileşen utility'leri üretilir.
- **Köprü**: `:root` içinde `--mc-bg: var(--bg)` ... `--mc-accent-fg: var(--bg)`; `@theme inline` ile `--color-surface/border/accent-fg/...` monocolor semantic sınıfları runtime sakai tema değişkenlerine bağlandı. Böylece özel temalar dahil monocolor bileşenleri sakai temasıyla renklenir.
- **Palet (`theme.ts`)**: Graphite = monocolor dark (black/gray/white + blue-3 accent), Slate = monocolor dark + sky-3 accent, Paper = monocolor light (white/gray/black + blue-2 accent); durum renkleri green/red/amber tonları; `*-bg/*-line` OKLab karışımları. `TEMA_RENKLERI` ve `temaUret` (özel tema üretici) değişmedi. `test/theme.test.ts` yeni Graphite hex'lerine güncellendi.
- **UI (`ui.tsx`)**: `Btn` → monocolor `Button` (variant eşleme: default→secondary, on→secondary; sakai boyutları className ile korunur), `Input` → monocolor `Input` (`boyut` + boyut sınıfları), `Switch` → monocolor `Switch` (`onCheckedChange`, `aria-label/title`), `Segmented` → monocolor `Segmented` (`items`, title/disabled), `IconBtn` → monocolor `IconButton`, `Kbd` → monocolor `Kbd`. `Sheet`, `Field`, `Cycle` sakai'ye özel kaldı.
- **legacy-tw.css**: `:root` varsayılanları monocolor Graphite; body fontu `var(--font-sans)`; global `button/input/textarea/select` + `button:focus*` kuralları `@layer base`'e taşındı (utility'ler ezebilsin).
- **Fontlar**: `apps/web/kopya-fontlar.ts` → build.ts + dev.ts `public/fonts/*.woff2` kopyalar.
- **Monocolor tarafı**: `Segmented` (title/disabled, cn className) + `Switch` (title/aria-label) esnetmeleri (`0b7b349`).
- **Doğrulama**: `bunx tsc --noEmit` temiz, `bun test` 50/50, `bun run apps/web/build.ts` ok; Electron CDP ekran görüntüleri: `data/desktop/monocolor-1..4.png` (Paper, Graphite, Chat, SVG). Dev sunucusu yeniden başlatıldı.

## 2026-12-20 ARAYUZ 2.0 + HATA TEMİZLİĞİ (monocolor tasarım dili)
- **Hatalar**: `.geo-sekme.aktif` içindeki `box-shadow: inset` kaldırıldı (alt çizgi accent); `.cyc:hover` yazım hatası (`--panel2`/`--line2` → `--panel-2`/`--line-2`); `.perde`/`.diyalog` geçersiz `backdrop- filter` kaldırıldı; `.yaz-kutu:focus-within` artık accent çerçeve; `pools/tiers.json` modality `write` silinen `go/gpt-6-luna`'ya bakıyordu → gateway'e `modaliteDuzelt()` eklendi (refresh sonrası geçersiz modality ref'lerini uygun modele düşürür; `write` = `moonshotai/kimi-k3.1-pro`), test 50/50.
- **Temizlik**: `styles/legacy.css`, `legacy.css.bak`, `app.css.bak` silindi; kullanılmayan `.ui-btn/.ui-iconbtn/.ui-input/.btn/.girdi/.seg/.sw/.kbd` CSS blokları kaldırıldı; `logs.tsx` → `Segmented`, `palette.tsx` → `Kbd`, `connections.tsx` → `Input`/`Select`, `persona.tsx` → `Input`/`Textarea` (ui.tsx'e `Select` + `Textarea` sarmalayıcıları eklendi).
- **Renk tokenizasyonu**: app.css/legacy-tw.css'teki tüm hardcoded renkler monocolor değişkenlerine bağlandı (paper `var(--color-white-6)`, mürekkep `var(--color-black-3)`, seçim `var(--accent)`, snap `var(--color-snap)`, uyarı `var(--bad)`/`var(--ok)`, overlay'ler `color-mix(... var(--color-black-1) ...)`). Yalnız `@theme` token tanımları hex.
- **Arayüz 2.0** (`app.css` sonu): 48px başlık + 32px durum çubuğu; 52px ray (36px buton, aktif accent-soft + sol accent çizgi); komut merkezi 32px/10px köşe + Kbd görünümü; sohbet sekmeleri 26px hap; durum çubuğu `cyc` hap'ları + `durum-sec` select + `durum-kisi`; `.sayfa/.palet` 16px köşe; sayfa başlıkları 22px/650; ayar blokları 12px köşe; chat composer accent gönder butonu + focus accent. `--r-sm/md/lg` = 8/12/16px.
- **Doğrulama**: tsc temiz, `bun test` 50/50, build ok; Electron CDP ekran görüntüleri: `data/desktop/yeni-1.png` (Graphite Settings), `yeni-chat.png`, `yeni-logs.png`, `yeni-paper.png`, `yeni-palet.png`, `yeni-tema.png`, `yeni-editor.png`. Gateway + dev yeniden başlatıldı.

## 2026-12-20 MONACO EDITOR (Files uygulamasi)
- **Bağımlılık**: `monaco-editor` (AMD `min/vs` paketi). `apps/web/kopya-monaco.ts` → build.ts + dev.ts `public/monaco/vs` altına kopyalar (18 MB; `apps/web/public/monaco/` gitignore). Elektron `app://` protokolü aynı klasörden sunar.
- **Yükleme (`src/monaco.ts`)**: `/monaco/vs/loader.js` script ile yüklenir, `require.config({ paths: { vs: "/monaco/vs" } })` + `vs/editor/editor.main`; tek seferlik promise cache. TS/JS: `setCompilerOptions({ jsx: ReactJSX, module: ESNext, ... })`, anlamsal doğrulama kapalı (proje tsconfig'i yok); model URI'si dosya yolu (`.tsx` → TSX ayrıştırma). `monacoTema()` CSS değişkenlerinden (`--bg`, `--panel`, `--accent`, monocolor paleti) `sakai-dark`/`sakai-light` tema üretir; `MutationObserver` ile tema değişince güncellenir. `dilBul()` uzantı → Monaco dili (~50 uzantı).
- **Bileşen (`src/MonacoEditor.tsx`)**: `automaticLayout`, JetBrains Mono 12.5/21, satır numaraları, katlama, bracket renklendirme, minimap kapalı, `scrollbar.useShadows: false`; Ctrl+S → `onSave`; Monaco yüklenemezse aynı API'li textarea'ya düşer.
- **Files (`files.tsx`)**: textarea yerine `<MonacoEditor key={secili} value language path onChange onSave />`; dosya çubuğunda dil rozeti (`dosya-dil`) + yol (`dosya-yol`). CSS: `.monaco-kap`, `.dosya-dil`, `.dosya-yol`.
- **Düzeltmeler**: Monaco renkleri başta `#` olmadan verildiği için editör arka planı kırmızıydı → `colors` haritasına `#rrggbb`, token `foreground`'a `#`siz hex; TSX hataları (URI uzantısız) → model URI dosya yolundan; anlamsal doğrulama kapalı.
- **Doğrulama**: tsc temiz, `bun test` 50/50, build ok (+monaco ilk kopya); Electron CDP: `data/desktop/monaco-4.png` (Paper), `monaco-5.png` (Graphite). Dev yeniden başlatıldı.

## 2026-12-20 LOGO YENİLEME ("düğüm" monogramı + monoline AKAI)
- **Konsept**: S = iki yay + merkez düğüm (yerel gateway: model ↔ araç arasında bağlantı noktası). Kelime logosu monoline geometrik "AKAI"; S monogramı kelimenin S'si olur → **SAKAI**. Renkler monocolor: zemin `#0a0a0a` (black-2), çizgi `#ffffff` (white-6), düğüm `#4a91f8` (blue-3).
- **`scripts/make-brand.py`** yeniden yazıldı: S yayları (orta bağlantı yok, düğüm köprü), stroke 26, düğüm r=12; tray boyutlarına göre kalınlık/düğüm ölçekleme; uygulama ikonunda mavi düğüm, tray ikonlarında tek renk. `scripts/assets/sakai-wordmark.svg` yeni AKAI monoline yolları (stroke 15).
- **Üretilenler**: `apps/desktop/electron/icon.png` (koyu kare + beyaz S + mavi düğüm), `electron/tray/*.ico`, `apps/web/public/icon.svg` (favicon), `apps/web/public/logo.svg` (S + AKAI, currentColor; CSS mask), `data/desktop/brand-preview.png`.
- **UI**: `.kelime-logo` aspect-ratio `400/140`; başlıkta `Wordmark width={88}`; `manifest.json` / `index.html` tema rengi `#0a0a0a`, açıklama "local AI workbench".
- **Doğrulama**: `bun run apps/web/build.ts` ok; Electron yeniden başlatıldı (yeni pencere/tray ikonu), başlık logosu ekran görüntüsü: `data/desktop/logo-yeni-uygulama.png`.

## 2026-12-20 SADE AI KATMANI + LM STUDIO (küçük modeller / 2B)
- **Kaldırılanlar**: `packages/tasks`, `packages/tools`, `packages/pools/src/purposes.ts`, `pools/{tasks,agents,workflows,swarms,tools,purposes,tiers}.json`; gateway'de tiers/purposes/decide/tasks/modality/safety/judge/muhakeme turları; UI'da Purposes, Persona profilleri, status bar tier/effort/rounds/modality, ek dosya/medya ekleme, model aç/kapat + bütçe + modality kartları.
- **Protocol/Pools/Registry**: sade `ProviderDef` (`keyEnv?`), `ModelDef` (ref/provider/native/caps/tags/limits), `Pools {providers, models}`; `pick()` = yetenekleri karşılayan ilk model (models.json sırası); anahtarsız sağlayıcı destekli.
- **Pipeline (`packages/pipeline`)**: `validate → hedef (target veya ilk uygun) → tek çağrı`; `runOnce`/`runStream`; ` thinking` süzgeci; `mesajKirp(req, model)` `limits.context` ile eski mesajları atar / son mesajı kırpar (2B/1.5B 2k-4k bağlam için). Adapter'a Authorization yalnız anahtar varsa eklenir (`adapter-openai`).
- **LM Studio**: `pools/providers.json` ilk sırada `lmstudio` (`http://127.0.0.1:1234/v1`, `keyEnv: ""`, `options.lmstudio: true`). `connect/scan.ts`: `/api/v0/models` (llm/vlm; embeddings/PII/rerank elenir; `max_context_length` → `limits.context`), yedek `/v1/models`; model adından parametre (`parametreB`: `gemma-3-2b-it`=2) → `small`/`fast` etiketleri; `vision`/`image` vlm'de. Gateway `modelleriYenile` anahtarsız sağlayıcıyı tarar, sağlayıcı sırasını korur (LM Studio önce → auto yerel model seçer). `saglayiciKaydet/Test` yerel/boş anahtara izin verir.
- **UI**: `useAyarlar` sadece dil/tema/model/ai; `models.tsx` düz liste + tek model seçimi (Auto = ilk uygun) + "Sağlayıcıdan yenile"; `chat.tsx` sadece metin + composer'da model seçici; `settings.tsx` bölümleri: General, Profile, Appearance, Models, Connections, API, Advanced; status bar: bağlantı noktası + terminal shell + model pill + info. `api-view` uçları güncel; `profile.tsx` sadece oturum/mesaj/model sayar.
- **Testler**: `test/pipeline.test.ts` (tek çağrı, LM Studio anahtarsız, bağlam kırpma, akış), `test/registry.test.ts`, `test/pools.test.ts`, yeni `test/scan.test.ts` (LM Studio `/api/v0/models` + 2B + yedek `/v1/models`), `test/offline.ts`; `test/purposes.test.ts` silindi. 37 test / 7 dosya geçiyor.
- **Uçtan uca doğrulama**: 1234'te geçici LM Studio taklidiyle `POST /models/refresh` → 3 lmstudio modeli (`gemma-3-2b-it small/fast 4k ctx`, `qwen2.5-1.5b`, `qwen2.5-vl-3b`), `target:auto` → `lmstudio/gemma-3-2b-it` yanıtı, streaming çalıştı. Taklit kapatıldı, sahte lmstudio kayıtları `models.json`'dan temizlendi (17 gerçek model kaldı).

## 2026-12-20 YALNIZ LM STUDIO PROVIDER
- `pools/providers.json` → yalnız `lmstudio` (`http://127.0.0.1:1234/v1`, anahtarsız). `nvidia` ve `go` sağlayıcıları ve modelleri kaldırıldı; `pools/models.json` yalnız LM Studio taramasından gelen modeli taşır.
- `modelleriYenile`: kaldırılmış sağlayıcıların eski modellerini artık havuzdan atar (`gecerli` filtresi).
- Gateway `builtin`/silme koruması yalnız `lmstudio`; `guvenliSaglayici` `builtin: p.id === "lmstudio"`.
- `connect/scan.ts` `parametreB`: `e2b` gibi "effective 2B" adlarını da tanır (`nvidia-nemotron-3.5-bolt-e2b-2gb` → 2 → `small`, `fast`).
- **Gerçek LM Studio testi** (1234 açık, yüklü model `nvidia-nemotron-3.5-bolt-e2b-2gb`, 65k ctx): refresh → 1 model (`small`, `fast`, `limits.context: 65536`); `/calls` auto + streaming → "merhaba" yanıtı (stream ~5.4 sn, non-stream ~6.4 sn). Model `reasoning_content` ayırıyor; adapter yalnız `content` akıtıyor (düşünce gösterilmez).
- Test: 37/37 (pools testi artık yalnız lmstudio sağlayıcısını doğruluyor).

## 2026-12-20 UYGULAMA ARAÇLARI (LLM -> Sakai uygulamaları)
- **Yeni paket `@sakai/apps`** (`packages/apps/src/index.ts`): LLM tool-calling için 12 araç:
  `files_list`, `files_read`, `files_write`, `files_search` (Files çalışma alanı köküne sınırlı; `yolCoz` kaçışı engeller), `terminal_run` (PowerShell/bash, 20 sn timeout, 12k çıktı sınırı), `browser_open` (Sakai Browser sekmesi açar; gateway inbox kuyruğu), `browser_read` (URL fetch + başlık/metin çıkarma), `threads_list`/`thread_read`/`thread_search` (geçmiş oturumlar, Store), `logs_read` (gateway/tool aktivite halkası), `sakai_info` (workspace, araçlar, sağlayıcı/modeller).
- **Pipeline tool döngüsü**: `Deps.tools/runTool/maxToolRounds`; model `tools` yeteneğine sahipse `istekHazirla` araçları ekler + kısa araç notu ekler; `runOnce` ve `runStream` toolCall → `runTool` → `role:"tool"` mesajı → tekrar model (max 6 tur); `done` bir kez toplam usage ile; streaming'de tool event'leri UI'a akar; model tools yeteneği yoksa araçlar gönderilmez.
- **SDK**: `SakaiOptions.tools/runTool/maxToolRounds`.
- **Gateway**: `AppCtx` (workspaceRoot, store, appInbox, activity, info); `aracCalistir` aktivite kaydı + hata yakalama; `Sakai`'ye tools/runTool verilir. Rotalar: `GET/POST /sakai/v1/apps/workspace` (kök `pools/workspace.json`'a yazılır), `GET /sakai/v1/apps/inbox` (kuyruğu boşaltır), `GET /sakai/v1/apps/tools`. Çalışma alanı kökü varsayılan `process.cwd()`, UI'dan `sakai_klasor` ile senkronlanır (`app.tsx` + `FilesView`).
- **UI**: app.tsx 2 sn'de bir inbox'ı yoklar; `browser.open` → mevcut sekme varsa odaklar yoksa Browser sekmesi açar + olay yazar. `FilesView` gateway prop'u alır ve klasör seçiminde workspace'i gateway'e bildirir. Chat tool start/end durumunu başlıkta gösterir (`⚙ files_list`), bitince temizler. `knowledge.ts` güncel (sade AI + LM Studio + araçlar).
- **Tarama**: LM Studio `/api/v0/models` `capabilities:["tool_use"]` → `caps` içine `tools` eklenir; `models.json` yenilendi (`lmstudio/nvidia-nemotron-3.5-bolt-e2b-2gb`: text/stream/tools, small/fast, 65k ctx).
- **Testler**: yeni `test/apps.test.ts` (dosya/kaçış engeli/terminal/tarayıcı/oturumlar/loglar), `test/pipeline.test.ts` tool döngüsü (runOnce 2 çağrı + runStream tool→final + tools yeteneği yoksa gönderilmez), `test/scan.test.ts` tool_use. 48 test / 8 dosya geçiyor.
- **Gerçek LM Studio tool testi**: "files_list ile kökü listele" istemi → model `files_list` aracını çağırdı, sonuç modele döndü, cevap: "There are 32 entries in the workspace root." (~97 sn, 2B reasoning modeli yavaş ama çalışıyor).

## 2026-12-20 YEREL STÜDYO MOTORU (LM Studio'suz llama.cpp)
- **Kaynak model**: HuggingFace `nvidia/NVIDIA-Nemotron-3.5-Bolt-E2B-2GB` → `Nemotron-3.5-Bolt-E2B-Q4_K_M.gguf` (4.09 GB). LM Studio'nun yüklediği modelin aynısı; artık LM Studio gerekmiyor.
- **Runtime**: llama.cpp `b13547` Windows Vulkan derlemesi (`llama-b13547-bin-win-vulkan-x64.zip`, 31 MB) `data/engine/llama/` altında; CPU derlemesi alternatifi var. `Engine.runtimeKur()` GitHub releases API'den en güncel `llama-b*-bin-win-{vulkan|cpu}-x64.zip` bulur, indirir, `C:/Windows/System32/tar.exe` ile açar. `data/engine/runtime.json`.
- **`apps/gateway/src/engine.ts`**:
  - `Engine` sınıfı: `data/models/**/*.gguf` tarama, `pools/engine.json` ayarları (`model, ctx, gpuLayers, port, autoLoad, variant`), llama-server süreç yönetimi (`-m ... --host 127.0.0.1 --port 8765 -c 8192 -ngl 99 --jinja --no-webui --parallel 1 --alias <ad>`), `/health` bekleme, log halkası, hata/timeout yönetimi, çıkışta süreci öldürme.
  - Model yüklenince havuz tek sağlayıcı olur: `local` (`http://127.0.0.1:8765/v1`, anahtarsız, `options.local`) + tek model `local/<alias>` (`caps: text,stream,tools`, `tags: local,small,fast`, `limits.context = ctx`). Boşaltınca `local` modeli havuzdan düşer.
  - HuggingFace: `hfAra` (GGUF arama), `hfDosyalar` (repo tree), `indirBaslat` (Q4_K_M otomatik seçim, parçalı GGUF desteği, `.part` + ilerleme/hız/iptal, mevcut dosya boyutu eşleşirse atlar).
  - Gateway rotaları: `GET /sakai/v1/engine`, `POST /engine/runtime`, `POST /engine/load` (asenkron; durum yoklanır), `POST /engine/unload`, `POST /engine/config`, `GET /hf/files`, `GET /hf/search`, `POST/DELETE /hf/download`. Açılışta `engine.otomatikYukle()`.
  - `scan.ts`: LM Studio özel taraması kaldırıldı; yerel sağlayıcı `options.local` için `/props` (model_alias, n_ctx, `chat_template_caps.supports_tools`) okunur; diğer OpenAI uyumlu sağlayıcılar için `/models` yedeği korunur.
- **UI**: `engine.tsx` — Yerel Motor bölümü (Ayarlar): durum (Running/Stopped/Error + ctx/ngl/port), motor kurulumu (Vulkan/CPU, ilerleme), model & ayarlar (GGUF seçimi, context, GPU layers, port, auto-load, kaydet, yükle/boşalt), HuggingFace repo/dosya listesi + indirme ilerlemesi + arama, motor logları. Connections bölümü kaldırıldı; komut paletinde "Local Engine". Geçersiz eski model seçimi (lmstudio/...) otomatik `auto`'ya döner.
- **Performans notu**: RTX 2050 4 GB'da LM Studio modeli yüklüyken VRAM 1.8 GB kalıyordu ve Vulkan offload yavaştı; LM Studio modeli boşaltılınca (`lms unload --all`) llama.cpp Vulkan: prompt ~987 tok/s, üretim ~11.9 tok/s (llama-bench); engine 12 sn'de yükleniyor, "merhaba" cevabı ~24 sn (2B reasoning modeli). CPU-only: prompt 480 tok/s, üretim 7.5 tok/s.
- **Doğrulama**: `llama-server` üzerinden düz cevap + tool_calls (`files_list`) çalıştı; gateway üzerinden `/calls` cevap "merhaba" aldı; `/hf/files` repo dosyasını 4.09 GB listeledi, `/hf/download` mevcut dosyayı anında "bitti" işaretledi. `bun test` 48/48 (pools testi artık yalnız `local` sağlayıcısını bekliyor; scan testi `/props` + `/models` yedeğini test ediyor). Ekran görüntüsü: `data/desktop/yerel-motor-2.png`.
