# sakai kelime logu

`S A K A I`, büyük harf, yüksek kontrastlı serif. Koyu zeminde beyaz, açık zeminde siyah kullanılır.

| Dosya | İçerik |
|---|---|
| `apps/web/public/logo.svg` | Kaynak dosya. `fill="currentColor"`; rengi bulunduğu metinden alır. |
| `docs/brand/wordmark-preview.png` | Koyu/açık zemin, 640 / 320 / 160 px önizleme. |

## Yapı

- Harf iskeleti Playfair Display 850'den alındı, path'e çevrildi (font bağımlılığı yok).
- Ölçüler eski `LOGO PNG.png` dosyasından alındı: harf genişlikleri ve aralıklar kapitül yüksekliğine oranlandı.
- Eski görseldeki grain (kum) ve kenar kirliliği atıldı; kenarlar düz.
- `viewBox` 3774.9 × 1039.1 (yaklaşık 3.63:1), boşluk yok.

## Kullanım

- Satır içi SVG olarak gömün; renk `color` ile verilir.
- En küçük okunur genişlik 120 px. Altında ince çizgiler kaybolur.
- Küçük yerlerde (ray, sekme) torii işareti kalır; kelime logu büyük yüzeyler içindir.

## Lisans

Playfair Display, SIL Open Font License 1.1. Path'e çevrildiği için dosyada font yoktur; yine de kaynak font notu burada tutulur.
