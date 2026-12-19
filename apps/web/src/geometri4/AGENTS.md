# geometri4 — Defter/vektör editörü (Paper.js + react-moveable)

Kaynak of truth: `Editor.tsx` (akış + JSX), `engine/` (saf mantık), `model/`, `ui/`, `state/`.
Motor: **Paper.js** (`paper@0.17.0`, MIT). Tutamaçlar: **react-moveable** (DOM katmanı).
SVG-Edit / Excalidraw / tldraw denendi, kaldırıldı; paketleri ve eski modüller temizlendi.

## Dosyalar
- `state/useDefterler.ts` — kitaplık verisi `localStorage["sakai_defterler"]`: `Defter{id,ad,renk,altYazi?,boyut?,desen?,izgara?,yapraklar[]}`; `Yaprak{id,on,arka}`; `Sayfa{id,veri,onizleme,kagit?}`. `veri` = Paper `exportJSON()` string ("" = boş), `onizleme` = küçük PNG dataURL ("" = boş). `sayfaOlcusu(boyut,izgara)` sayfa px'ini ızgara adımının katına yuvarlar.
- `model/araclar.tsx` — `Arac`, `GRUPLAR` (Seçim / Çizim / Biçimle), `BinaMod` + `BINA_MODLAR`, `PALETTE`, varsayılanlar.
- `engine/snap.ts` — `snapTopla`, `snapEksen`, `snapNokta`, `snapTasima` (bag ile; Paper'a bağımlı ama React'siz).
- `engine/secim.ts` — `topBounds`, `objeBul` (dolgusuz şekilde contains/kenar yakınlığı), `stilOzeti`.
- `engine/overlay.ts` — kağıt deseni (noktalı/kareli/çizgili/aksonometrik), kırmızı marj (cilt tarafı), snap izi/kılavuz/etiket, lastik kutu, hover çerçevesi çizen rAF döngüsü (`overlayDongu`).
- `ui/Tutamlar.tsx` — react-moveable sarmalayıcı: hedef `.geo-tutam-kutu` div'i + 4 köşe + döndürme. Seçim yokken hiç render edilmez. Önemli: `<Moveable>` hedef kutu div'inin **kardeşi** olmalı (çocuğu olursa kontrol jesti başlamaz).
- `ui/Kitaplik.tsx` — raf, yeni defter formu, sağ tık menüsü, yeniden adlandırma.
- `ui/AracCubugu.tsx` — alt çubuk: araç grupları, Şekil mod şeridi, snap/kağıt, geri/yinele, seçim işlemleri, Hizala menüsü, renk/kalınlık, temizle, Bitir.
- `core/wasm.ts` — Rust geo-core WASM köprüsü (app açılışında `wasmHazirla()`); tarayıcıda yedek TS yolları.

## Defter / yay düzeni
- Yüz sırası: `[ÖN KAPAK İÇİ, Y1.ön, Y1.arka, …, YN.arka, ARKA KAPAK İÇİ]`; yay = 2'li slot çifti.
- Kapak kapalıyken kapak dışı (ön/arka, çevir butonu); içeride yaylar oklarla; son yaydan sonra arka kapak.
- Bir yüze tıkla → düzenleme: o slot Paper tuvali + overlay + Tutamlar; diğer yüzler önizleme kartı.
- `Bitir` / yay değiştirme / kitaplığa dönüş / kapağı kapatma → `kaydetYuzSonrasi()` (veri + PNG önizleme; boş yüz → ikisi de "").
- Kayıt: `exportJSON()` string doğrudan (çift stringify yok); 800ms otomatik kayıt değişmediyse yazmaz; geçmiş (60 JSON snapshot) yüz yüklenince yüklenen halle başlar.

## Araçlar
`select|rect|ellipse|text|line|arrow|pen|eraser|bina|boya` (tuşlar V,T,R,E,L,A,P,X,B,F).
- **Seç (V)**: tık (hitTest), Shift+tık çoklu, boş alan sürükle = lastik kutu; tutamaçlar Moveable'dan (köşe: ölçekle; üst daire: 5° adım / Shift 1°; içinden sürükle: taşıma; snap motoru devrede).
- **Metin (T)**: tıklayınca textarea; Enter uygula, Esc iptal; dblclick mevcut yazıyı düzenle.
- **Dikdörtgen/Elips/Çizgi/Ok/Kalem**: sürükle çiz; Shift = kare/daire/45°.
- **Şekil Oluşturucu (B)**: 4 mod — `birlestir|cikar|kestir|disla` (gizli Alt yok, mod şeritten seçilir). Canvasa tıkla: noktayı içeren 2+ şekle uygula (`cikar`: üstteki şekli alttakilerin birleşiminden çıkar; `disla`: XOR). 2+ seçim varken aynı mod butonları seçiliye doğrudan uygular (`binaUygula`).
- **Boya kovası (F)**: noktanın içinde olduğu en üstteki şekli dolgu rengiyle doldur.
- **Nesne sil (X)**: tıklanan nesneyi siler.
- **Silgi değil**; nokta silme yok. Dışa aktarma (SVG/PNG/JSON) butonları yok; gerekirse `exportSVG`/`canvas.toBlob` ile eklenir.

## Sık yapılan hatalar (unutma)
- `paper.project.importJSON()` **yeni katmanı aktif yapar** → import öncesi `activeLayer`'ı sakla (yapıştırmada böyle düzeltildi).
- `exportJSON()` string döner; `exportJSON({asString:false})` dizi döner (kopyala).
- `new paper.Group()` projeye eklenmezse görünmez; Layer `Group`'tan türer → seçimde `!(parent instanceof paper.Layer)` kontrolü.
- Overlay ayrı `<canvas>` (.geo-paper-izgara, pointer-events:none); CSS: `.geo-paper-tuval` z2, `.geo-paper-izgara` z3.
- Açılış (yay) ölçüsü inline: `aspectRatio` + `height: min(74vh, 610px, calc((100vw - 260px) * H / 2W))` — oran A4/A5 korunur (CSS'te height/width verme).
- `Tutamlar`'da `e.target.style.transform = ""` (Moveable kutu stilini ezmesin); `yazKutu` sonunda `mvRef.current?.updateRect?.()`.
- Ensure: `bunx tsc --noEmit`, `bun test` (50 test / 7 dosya), `bun run apps/web/build.ts`.
