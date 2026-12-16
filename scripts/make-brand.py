#!/usr/bin/env python3
"""sakai marka üreticisi — geometrik S monogramı.

Tek kaynak geometri: 256x256 tasarım uzayında kalın yuvarlatılmış S.
Üretilenler:
  - apps/desktop/electron/icon.png (256, koyu yuvarlak kare + beyaz S)
  - apps/desktop/electron/tray/*.ico (16..256 çoklu boyut, tema duyarlı)
  - apps/web/public/icon.svg (favicon/manifest)
  - apps/web/public/logo.svg (S ikonu + "sakai" kelime logosu)
  - data/desktop/brand-preview.png (önizleme sayfası)

Kullanım: python scripts/make-brand.py
"""

from __future__ import annotations

import io
import math
import re
import struct
from pathlib import Path

from PIL import Image, ImageDraw

KOK = Path(__file__).resolve().parent.parent
ELECTRON = KOK / "apps" / "desktop" / "electron"
TRAY = ELECTRON / "tray"
PUBLIC = KOK / "apps" / "web" / "public"
WORDMARK = KOK / "scripts" / "assets" / "sakai-wordmark.svg"
ONIZLEME = KOK / "data" / "desktop" / "brand-preview.png"

# --- geometri (256 tasarım uzayı) ---
R = 46.0
TOP = (128.0, 92.0)      # üst yay merkezi
BOTTOM = (128.0, 164.0)  # alt yay merkezi
SW_BASE = 40.0           # 256 boyutundaki çizgi kalınlığı

BEYAZ = (255, 255, 255)
KOYU = (28, 28, 28)
ZEMIN = (11, 12, 15)  # #0b0c0f
KOSE_ORANI = 56 / 256

TRAY_BOYUTLARI = [16, 20, 24, 32, 48, 64, 128, 256]
# Küçük boyutta okunurluk için hafifçe kalınlaşan çizgi
KALINLIK = {16: 3.6, 20: 4.4, 24: 5.2, 32: 6.0, 48: 8.2, 64: 10.4, 128: 20.4, 256: 40.0}


def sw_for(size: int) -> float:
    return KALINLIK.get(size, SW_BASE * size / 256.0)


def nokta(merkez: tuple[float, float], aci_derece: float) -> tuple[float, float]:
    t = math.radians(aci_derece)
    return (merkez[0] + R * math.cos(t), merkez[1] + R * math.sin(t))


def s_poligon(size: int) -> list[tuple[float, float]]:
    """S'nin orta çizgisini yoğun nokta dizisi olarak döndürür (256 uzayından ölçekli)."""
    olcek = size / 256.0
    pts: list[tuple[float, float]] = []
    adim = 240  # 0.75° aralık -> damgalama için yeterince sık
    # üst yay: -45 -> -225 (saat yönünün tersi, 180°) [matematiksel açı]
    for i in range(adim + 1):
        a = -45 + (i / adim) * (-180)
        pts.append(nokta(TOP, a))
    # orta bağlantı (üst sol-alt -> alt sağ-üst) ayrıca noktalanır
    p1 = nokta(TOP, 135)
    p2 = nokta(BOTTOM, -45)
    for i in range(1, 24):
        t = i / 24
        pts.append((p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t))
    # alt yay: -45 -> 135 (saat yönü, 180°)
    for i in range(adim + 1):
        a = -45 + (i / adim) * 180
        pts.append(nokta(BOTTOM, a))
    return [(x * olcek, y * olcek) for x, y in pts]


def s_ciz(tuval: Image.Image, size: int, renk: tuple[int, int, int], ss: int = 8) -> None:
    """Verilen RGBA tuvalin (size*ss) üzerine S'yi yoğun damgalarla (dikişsiz) çizer."""
    pts = s_poligon(size)
    kalinlik = max(1.0, sw_for(size) * ss)
    yaricap = kalinlik / 2.0
    ciz = ImageDraw.Draw(tuval)
    dolgu = (*renk, 255)
    for x, y in pts:
        ux, uy = x * ss, y * ss
        ciz.ellipse([ux - yaricap, uy - yaricap, ux + yaricap, uy + yaricap], fill=dolgu)


def ikon_uret(size: int, renk: tuple[int, int, int], *, zemin: tuple[int, int, int] | None = None) -> Image.Image:
    ss = 8
    buyuk = size * ss
    tuval = Image.new("RGBA", (buyuk, buyuk), (0, 0, 0, 0))
    if zemin is not None:
        ciz = ImageDraw.Draw(tuval)
        r = KOSE_ORANI * buyuk
        ciz.rounded_rectangle([0, 0, buyuk - 1, buyuk - 1], radius=r, fill=(*zemin, 255))
    s_ciz(tuval, size, renk, ss)
    return tuval.resize((size, size), Image.LANCZOS)


def ico_yaz(yol: Path, kareler: list[Image.Image]) -> None:
    parcalar: list[bytes] = []
    for kare in kareler:
        buf = io.BytesIO()
        kare.save(buf, "PNG")
        parcalar.append(buf.getvalue())
    bas = struct.pack("<HHH", 0, 1, len(parcalar))
    dizin = b""
    veri = b""
    ofset = 6 + 16 * len(parcalar)
    for kare, png in zip(kareler, parcalar):
        w = 0 if kare.width >= 256 else kare.width
        h = 0 if kare.height >= 256 else kare.height
        dizin += struct.pack("<BBBBHHII", w, h, 0, 0, 1, 32, len(png), ofset)
        ofset += len(png)
        veri += png
    yol.write_bytes(bas + dizin + veri)


def svg_uret() -> None:
    # 256 tasarım uzayında S yolu (stroke tabanlı)
    d = (
        "M 160.5 59.5 A 46 46 0 0 0 95.5 124.5 "
        "L 160.5 131.5 A 46 46 0 0 1 95.5 196.5"
    )
    icon = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
  <rect width="256" height="256" rx="56" fill="#0b0c0f"/>
  <path d="{d}" fill="none" stroke="#ffffff" stroke-width="40" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
"""
    (PUBLIC / "icon.svg").write_text(icon, encoding="utf-8")

    # logo.svg: S ikonu + mevcut "sakai" kelime logosu (tema rengine uyumlu currentColor)
    wordmark_kaynak = WORDMARK.read_text(encoding="utf-8")
    icerik = re.search(r"<svg[^>]*>(.*)</svg>", wordmark_kaynak, re.S)
    wordmark_icerik = icerik.group(1).strip() if icerik else ""
    wordmark_icerik = re.sub(r"<title>.*?</title>", "", wordmark_icerik, flags=re.S).strip()

    ikon_boyut = 1039.1
    bosluk = 240.0
    wm_genislik = 3774.9
    toplam = ikon_boyut + bosluk + wm_genislik
    olcek = ikon_boyut / 256.0

    logo = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {toplam:.1f} 1039.1" fill="currentColor" role="img" aria-label="sakai">
  <title>sakai</title>
  <g transform="scale({olcek:.6f})">
    <path d="{d}" fill="none" stroke="currentColor" stroke-width="40" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
  <g transform="translate({ikon_boyut + bosluk:.1f} 1019.4)">
    {wordmark_icerik}
  </g>
</svg>
"""
    (PUBLIC / "logo.svg").write_text(logo, encoding="utf-8")


def onizleme_uret(acik_tema: list[Image.Image], koyu_tema: list[Image.Image]) -> None:
    sayfa = Image.new("RGBA", (1160, 400), (30, 30, 30, 255))
    for satir, (kareler, bg) in enumerate(
        [(acik_tema, (243, 243, 243, 255)), (koyu_tema, (18, 19, 23, 255))]
    ):
        x = 20
        for boyut, ikon in list(zip(TRAY_BOYUTLARI, kareler))[:7]:
            goster = 96 if boyut < 96 else boyut
            z = Image.new("RGBA", (boyut, boyut), bg)
            birlestir = Image.alpha_composite(z, ikon)
            if boyut < goster:
                birlestir = birlestir.resize((goster, goster), Image.NEAREST)
            sayfa.alpha_composite(birlestir, (x, 16 + satir * 190))
            x += birlestir.width + 18
    sayfa.convert("RGB").save(ONIZLEME)


def main() -> None:
    TRAY.mkdir(parents=True, exist_ok=True)
    (KOK / "data" / "desktop").mkdir(parents=True, exist_ok=True)

    # 1) Uygulama ikonu (pencere / görev çubuğu)
    ikon_uret(256, BEYAZ, zemin=ZEMIN).save(ELECTRON / "icon.png")

    # 256 tabanlı yüksek kaliteli ana ikon (tray büyük boyutları için)
    acik_tema = [ikon_uret(b, KOYU) for b in TRAY_BOYUTLARI]   # açık görev çubuğu -> koyu S
    koyu_tema = [ikon_uret(b, BEYAZ) for b in TRAY_BOYUTLARI]  # koyu görev çubuğu -> beyaz S
    ico_yaz(TRAY / "tray-light.ico", acik_tema)
    ico_yaz(TRAY / "tray-dark.ico", koyu_tema)

    durum_renkleri = {
        "tray-idle.ico": BEYAZ,
        "tray-busy.ico": (215, 215, 215),
        "tray-error.ico": (255, 110, 110),
        "tray-offline.ico": (150, 150, 150),
    }
    for ad, renk in durum_renkleri.items():
        ico_yaz(TRAY / ad, [ikon_uret(b, renk) for b in TRAY_BOYUTLARI])

    # 2) SVG favicon + başlık logosu
    svg_uret()

    # 3) Önizleme
    onizleme_uret(acik_tema, koyu_tema)

    print(f"yazıldı: {ELECTRON / 'icon.png'}")
    print(f"yazıldı: {TRAY}/*.ico ({', '.join(map(str, TRAY_BOYUTLARI))})")
    print(f"yazıldı: {PUBLIC / 'icon.svg'}, {PUBLIC / 'logo.svg'}")
    print(f"önizleme: {ONIZLEME}")


if __name__ == "__main__":
    main()
