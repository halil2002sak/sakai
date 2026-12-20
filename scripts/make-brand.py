#!/usr/bin/env python3
"""sakai marka üreticisi — "düğüm" monogramı.

Konsept: S = iki yay + merkez düğüm (yerel gateway: model ↔ araç arasında bağlantı noktası).
Kelime logosu "AKAI" monoline geometrik büyük harfler; S monogramı kelimenin S'si olur -> "SAKAI".
Renkler monocolor paletinden: zemin #0a0a0a (black-2), çizgi #ffffff (white-6), düğüm #4a91f8 (blue-3).

Üretilenler:
  - apps/desktop/electron/icon.png (256, koyu yuvarlak kare + beyaz S + mavi düğüm)
  - apps/desktop/electron/tray/*.ico (16..256 çoklu boyut, tek renk tema/duygu duyarlı)
  - apps/web/public/icon.svg (favicon/manifest)
  - apps/web/public/logo.svg (S monogramı + "AKAI" = SAKAI; currentColor, CSS mask için)
  - data/desktop/brand-preview.png (önizleme)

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
TOP = (128.0, 92.0)
BOTTOM = (128.0, 164.0)
SW_BASE = 26.0
DOT_R = 12.0

BEYAZ = (255, 255, 255)
KOYU = (28, 28, 28)
MAVI = (74, 145, 248)   # monocolor blue-3 — merkez düğüm
ZEMIN = (10, 10, 10)    # monocolor black-2
KOSE_ORANI = 56 / 256

TRAY_BOYUTLARI = [16, 20, 24, 32, 48, 64, 128, 256]
KALINLIK = {16: 3.5, 20: 4.1, 24: 4.8, 32: 5.9, 48: 7.8, 64: 9.8, 128: 15.8, 256: 26.0}


def sw_for(size: int) -> float:
    return KALINLIK.get(size, SW_BASE * size / 256.0)


def nokta(merkez: tuple[float, float], aci_derece: float) -> tuple[float, float]:
    t = math.radians(aci_derece)
    return (merkez[0] + R * math.cos(t), merkez[1] + R * math.sin(t))


def yay(merkez: tuple[float, float], bas: float, bitis: float, adim: int = 240) -> list[tuple[float, float]]:
    return [nokta(merkez, bas + (i / adim) * (bitis - bas)) for i in range(adim + 1)]


def s_poligon(size: int) -> list[tuple[float, float]]:
    """S'nin iki yayını (üst + alt) yoğun nokta dizisi olarak döndürür; orta bağlantı yoktur (düğüm onun yerini alır)."""
    olcek = size / 256.0
    pts = yay(TOP, -45, -225) + yay(BOTTOM, -45, 135)
    return [(x * olcek, y * olcek) for x, y in pts]


def s_ciz(tuval: Image.Image, size: int, renk: tuple[int, int, int], ss: int = 8, nokta_renk: tuple[int, int, int] | None = None) -> None:
    pts = s_poligon(size)
    kalinlik = max(1.0, sw_for(size) * ss)
    yaricap = kalinlik / 2.0
    ciz = ImageDraw.Draw(tuval)
    dolgu = (*renk, 255)
    for x, y in pts:
        ux, uy = x * ss, y * ss
        ciz.ellipse([ux - yaricap, uy - yaricap, ux + yaricap, uy + yaricap], fill=dolgu)
    # merkez düğüm
    nr = max(1.0, DOT_R * size / 256.0) * ss
    cx = cy = 128.0 * size / 256.0 * ss
    ciz.ellipse([cx - nr, cy - nr, cx + nr, cy + nr], fill=(*(nokta_renk or renk), 255))


def ikon_uret(size: int, renk: tuple[int, int, int], *, zemin: tuple[int, int, int] | None = None, nokta_renk: tuple[int, int, int] | None = None) -> Image.Image:
    ss = 8
    buyuk = size * ss
    tuval = Image.new("RGBA", (buyuk, buyuk), (0, 0, 0, 0))
    if zemin is not None:
        ciz = ImageDraw.Draw(tuval)
        r = KOSE_ORANI * buyuk
        ciz.rounded_rectangle([0, 0, buyuk - 1, buyuk - 1], radius=r, fill=(*zemin, 255))
    s_ciz(tuval, size, renk, ss, nokta_renk)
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


D1 = "M 160.5 59.5 A 46 46 0 0 0 95.5 124.5"
D2 = "M 160.5 131.5 A 46 46 0 0 1 95.5 196.5"


def svg_uret() -> None:
    # 1) Uygulama ikonu / favicon (256)
    icon = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" role="img" aria-label="sakai">
  <title>sakai</title>
  <rect width="256" height="256" rx="56" fill="#0a0a0a"/>
  <g fill="none" stroke="#ffffff" stroke-width="26" stroke-linecap="round" stroke-linejoin="round">
    <path d="{D1}"/>
    <path d="{D2}"/>
  </g>
  <circle cx="128" cy="128" r="12" fill="#4a91f8"/>
</svg>
"""
    (PUBLIC / "icon.svg").write_text(icon, encoding="utf-8")

    # 2) Kelime logosu: S monogramı + AKAI (S kelimenin ilk harfi olur -> SAKAI), currentColor
    wm = WORDMARK.read_text(encoding="utf-8")
    yollar = re.findall(r"<path[^>]*/>", wm)
    akai = "\n    ".join(yollar)

    logo = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 140" fill="currentColor" role="img" aria-label="sakai">
  <title>sakai</title>
  <g fill="none" stroke="currentColor" stroke-width="15" stroke-linecap="round" stroke-linejoin="round">
    <g transform="translate(46 70) scale(0.577) translate(-128 -128)" stroke-width="26">
      <path d="{D1}"/>
      <path d="{D2}"/>
    </g>
    <circle cx="46" cy="70" r="6.9" fill="currentColor" stroke="none"/>
    <g transform="translate(98 0)">
    {akai}
    </g>
  </g>
</svg>
"""
    (PUBLIC / "logo.svg").write_text(logo, encoding="utf-8")


def onizleme_uret(acik_tema: list[Image.Image], koyu_tema: list[Image.Image], uygulama: Image.Image) -> None:
    sayfa = Image.new("RGBA", (1160, 470), (30, 30, 30, 255))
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
    # uygulama ikonu büyük önizleme
    sayfa.alpha_composite(uygulama.resize((128, 128), Image.LANCZOS), (1000, 20))
    sayfa.convert("RGB").save(ONIZLEME)


def main() -> None:
    TRAY.mkdir(parents=True, exist_ok=True)
    (KOK / "data" / "desktop").mkdir(parents=True, exist_ok=True)

    # 1) Uygulama ikonu (pencere / görev çubuğu): koyu kare + beyaz S + mavi düğüm
    uygulama = ikon_uret(256, BEYAZ, zemin=ZEMIN, nokta_renk=MAVI)
    uygulama.save(ELECTRON / "icon.png")

    # tray: tek renk (monokrom), tema duyarlı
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
    onizleme_uret(acik_tema, koyu_tema, uygulama)

    print(f"yazıldı: {ELECTRON / 'icon.png'}")
    print(f"yazıldı: {TRAY}/*.ico ({', '.join(map(str, TRAY_BOYUTLARI))})")
    print(f"yazıldı: {PUBLIC / 'icon.svg'}, {PUBLIC / 'logo.svg'}")
    print(f"önizleme: {ONIZLEME}")


if __name__ == "__main__":
    main()
