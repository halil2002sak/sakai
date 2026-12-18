# geometri4 — SVG Editör (Paper.js)

Tek dosya: `Editor.tsx` (~700 satır). Motor: **Paper.js** (`paper@0.17.0`, MIT).
SVG-Edit / Excalidraw / tldraw denendi, kaldırıldı (paketleri kurulu ama kullanılmıyor).

## Temel
- `paper.setup(canvas)` tek canlı proje; belgeler `useBelgeler` ile `localStorage["sakai_belgeler"]`
  (`{belgeler:[{id,ad,svg}],aktifId}`). Sekme değişimi: `exportJSON()` ↔ `importJSON()`.
- **KRİTİK**: `paper.setup` ve overlay rAF efektlerinin deps'i `[B.aktif?.id]` — belge gelince yeniden
  başlamalı (boş LS ile ilk açılışta editör ölü kalıyordu). `temizJson = () => paper.project.exportJSON()`.
- Overlay canvas (`.geo-paper-izgara`): noktalı ızgara (32px dünya), düğüm halkaları, tutma çizgisi,
  snap halkası, lastik kutu, önizleme çizgisi — hepsi rAF ile (`ciz`).
- Ölçek: `BOYUT = 1024`; açılışta sığdır; zoom tekerleği `pow(1.0025, -deltaY)` (düğme ×1.08, %5–8000).
- Kayıt: `belgeYaz` debounce + 800ms interval.

## Araçlar (Arac = select|süpermateryal|rect|ellipse|text|eraser)
Sol 2 sütunlu şerit: SÜPER MATERYAL (S) | ÇİZİM (Metin T) | ŞEKİLLER (Dikdörtgen R, Elips E) | SİL (Silgi X) + magnet, geri/yinele.
- **Süper Materyal**: tek araç, tık-tık zincir → `data.duvar` path (strokeWidth 10, strokeScaling:false,
  round). Kolon = **segment noktası** (ayrı item yok). İlk noktaya tık = döngü kapanır; Esc / araç değişimi /
  "Bitir (Esc)" çubuğu bitirir. Önizleme: son kolondan imlece **kesikli pembe** çizgi.
- **Snap**: önce var olan materyal düğümleri (12px ekran), yoksa ızgara 32px sert; pembe halka geri bildirimi.
- **Seçim** (`select`): tık (hitTest), Shift+tık çoklu, boş alanda sürükle = **lastik kutu** (kesikli mavi),
  sürükle = taşıma; **seçim çerçevesi yok** (sadece düğüm halkaları). Ctrl+Z/Shift+Z (JSON snapshot geçmişi, 60).
- **Esnetme**: seçili materyalin segment orta karesi sürüklenince quadratic→cubic kavis (handleOut/In 2/3);
  kavisliyse kare kontrol noktasında mavi.
- **Düğüm sürükleme**: seçim gerekmez; `tutamDrag` object (item/segId).
- **Silgi**: tık = duvar sil; duvar üzerinde sürükle = **cımbız** (splitAt iki kesim arası sil).
- **Shape Builder**: Shift+tık 2+ seç → sağ panel Birleştir/Çıkar/Kesiştir/Dışla (unite/subtract/intersect/exclude)
  + **Ayır** (compound → alt path'ler).
- **T-bağlantı**: süpermateryal, var olan duvar gövdesine tık → splitAt + düğüm + zincir oradan başlar.
- **Dikdörtgen/Elips** → `data.duvar` (materyal gibi düğümlü). **Metin**: prompt ile PathText.
- Dışa: SVG (`exportSVG`), JSON, PNG (`canvas.toBlob`); içe: SVG dosyası (`importSVG`) — üst şeritte ikonlar.
- Üst şerit: paneller aç/kapa (sol toggle en solda, sağ toggle en sağda), SVG/JSON/PNG indir, SVG aç,
  sekmeler (+, ×, çift tık ad).

## Kurallar
- Kolon ayrı nesne olarak eklenmez; her manipülasyon segment/düğüm/boolean/split üzerinden.
- `new paper.Group(items)` mevcut item'ları kalıcı olarak gruplar — bounding için kullanma (bounds birleştir).
- `splitAt(offset)` mutasyon: ikinci parçayı döner. Paper `Tool`'da `onMouseWheel` yok (wheel ayrı listener).
- `exportJSON()` çıktısı `[[className, data], …]` iç içe dizi (köprü `{layers:[…]}` değil).
- Eski/kullanılmayan dosyalar: `core/*` (model/wasm hariç), `canvas/input.ts`, `state/useDoc.ts`,
  `state/useView.ts`, `ui/Sahne.tsx`, `ui/MiniHarita.tsx`, `ui/sahne-tipler.ts` — silinebilir.
- Arayüz CSS: `styles/app.css` (.geo-paper-tuval z-index 2, .geo-paper-izgara z-index 3 pointer-events:none,
  .geo-svgtuval background #fff, .geo-svg-tools 72px 2 sütun, .geo-svgpanel 248px, .geo-zoom-float, .geo-zincir-bar).
