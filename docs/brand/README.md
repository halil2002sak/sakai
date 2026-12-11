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

- Arayüzde `Wordmark` bileşeniyle gömülür; rengi `color` ile verilir.
- 72 px'te okunur; 40 px altında ince çizgiler kaybolur.
- Logo yalnızca sol ray başlığında. Simge (torii) yalnızca profil avatarında kalır.

## Arayüzde

`Wordmark` bileşeni (`apps/web/src/icons.tsx`) dosyayı CSS maskesiyle çizer; path kopyası yoktur.

```tsx
<Wordmark width={84} />
```

```css
.kelime-logo {
  aspect-ratio: 3774.9 / 1039.1;
  background-color: currentColor;
  mask: url("/logo.svg") center / contain no-repeat;
}
```

| Yer | Genişlik | Not |
|---|---|---|
| Sol ray (açık) | 72 px | Tek logo; yanında simge yok. |
| Sol ray (dar) | — | Yalnızca panel açma düğmesi. |


## Lisans

Playfair Display, SIL Open Font License 1.1. Path'e çevrildiği için dosyada font yoktur; yine de kaynak font notu burada tutulur.
