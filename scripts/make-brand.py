#!/usr/bin/env python3
"""sakai marka ureticisi - dairesel S logosu.

Konsept: iki zitt yaydan olusan dairesel S markasi (currentColor).
Renkler monocolor paletinden: zemin #0a0a0a (black-2), cizgi #ffffff (white-6).

Uretilenler:
  - apps/desktop/electron/icon.png (256, koyu yuvarlak kare + beyaz S)
  - apps/desktop/electron/tray/*.ico (16..256 coklu boyut, tek renk tema/duygu duyarli)
  - apps/web/public/icon.svg (favicon/manifest)
  - apps/web/public/logo.svg (1:1 marka logosu; currentColor, CSS mask icin)
  - data/desktop/brand-preview.png (onizleme)

Kullanim: python scripts/make-brand.py
"""

from __future__ import annotations

import io
import struct
from pathlib import Path

from PIL import Image, ImageDraw

KOK = Path(__file__).resolve().parent.parent
ELECTRON = KOK / "apps" / "desktop" / "electron"
TRAY = ELECTRON / "tray"
PUBLIC = KOK / "apps" / "web" / "public"
ONIZLEME = KOK / ".sakai" / "data" / "desktop" / "brand-preview.png"

BEYAZ = (255, 255, 255)
KOYU = (28, 28, 28)
ZEMIN = (10, 10, 10)
TILE_R = 56.0 / 256.0
VIEW = 104.0
CENTER = 52.0

TRAY_BOYUTLARI = [16, 20, 24, 32, 48, 64, 128, 256]

# Ust yay: M + 4 cubic C (x,y ciftleri)
UST_SEGMENTLER = [
    ("M", [(8.5, 55.0)]),
    ("C", [(10.5, 29.0), (30.5, 9.0), (56.5, 9.0)]),
    ("C", [(76.5, 9.0), (90.5, 19.0), (95.5, 35.0)]),
    ("C", [(82.5, 21.0), (62.5, 23.0), (46.5, 34.0)]),
    ("C", [(34.5, 42.0), (24.5, 51.0), (8.5, 55.0)]),
]

UST_SVG = "M 8.5 55 C 10.5 29 30.5 9 56.5 9 C 76.5 9 90.5 19 95.5 35 C 82.5 21 62.5 23 46.5 34 C 34.5 42 24.5 51 8.5 55 Z"


def noktalar(segmentler: list[tuple[str, list[tuple[float, float]]]], n: int = 40) -> list[tuple[float, float]]:
    out: list[tuple[float, float]] = []
    cur = (0.0, 0.0)
    for tip, pts in segmentler:
        if tip == "M":
            cur = pts[0]
            out.append(cur)
        elif tip == "C":
            p1, p2, p3 = pts
            for i in range(1, n + 1):
                t = i / n
                mt = 1 - t
                x = mt**3 * cur[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t**3 * p3[0]
                y = mt**3 * cur[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t**3 * p3[1]
                out.append((x, y))
            cur = p3
    return out


def dondur180(pts: list[tuple[float, float]]) -> list[tuple[float, float]]:
    return [(2 * CENTER - x, 2 * CENTER - y) for x, y in pts]


UST = noktalar(UST_SEGMENTLER)
ALT = dondur180(UST)


def svg_uret() -> None:
    logo = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 104 104" role="img" aria-label="sakai">
  <title>sakai</title>
  <g fill="currentColor">
    <path d="{UST_SVG}"/>
    <path d="{UST_SVG}" transform="rotate(180 52 52)"/>
  </g>
</svg>
"""
    (PUBLIC / "logo.svg").write_text(logo, encoding="utf-8")
    icon = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 104 104" role="img" aria-label="sakai">
  <title>sakai</title>
  <rect width="104" height="104" rx="22.75" fill="#0a0a0a"/>
  <g fill="#ffffff">
    <path d="{UST_SVG}"/>
    <path d="{UST_SVG}" transform="rotate(180 52 52)"/>
  </g>
</svg>
"""
    (PUBLIC / "icon.svg").write_text(icon, encoding="utf-8")


def ikon_uret(size: int, renk: tuple[int, int, int], *, zemin: tuple[int, int, int] | None = None) -> Image.Image:
    ss = 8
    b = size * ss
    tuval = Image.new("RGBA", (b, b), (0, 0, 0, 0))
    ciz = ImageDraw.Draw(tuval)
    if zemin is not None:
        ciz.rounded_rectangle([0, 0, b - 1, b - 1], radius=TILE_R * b, fill=(*zemin, 255))
    k = b / VIEW
    for poly in (UST, ALT):
        ciz.polygon([(x * k, y * k) for x, y in poly], fill=(*renk, 255))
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
    sayfa.alpha_composite(uygulama.resize((128, 128), Image.LANCZOS), (1000, 20))
    sayfa.convert("RGB").save(ONIZLEME)


def main() -> None:
    TRAY.mkdir(parents=True, exist_ok=True)
    ONIZLEME.parent.mkdir(parents=True, exist_ok=True)

    svg_uret()

    uygulama = ikon_uret(256, BEYAZ, zemin=ZEMIN)
    uygulama.save(ELECTRON / "icon.png")
    uygulama.save(ELECTRON / "icon.ico", format="ICO", sizes=[(b, b) for b in TRAY_BOYUTLARI])

    acik_tema = [ikon_uret(b, KOYU) for b in TRAY_BOYUTLARI]
    koyu_tema = [ikon_uret(b, BEYAZ) for b in TRAY_BOYUTLARI]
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

    onizleme_uret(acik_tema, koyu_tema, uygulama)

    print(f"yazildi: {ELECTRON / 'icon.png'}")
    print(f"yazildi: {ELECTRON / 'icon.ico'}")
    print(f"yazildi: {TRAY}/*.ico ({', '.join(map(str, TRAY_BOYUTLARI))})")
    print(f"yazildi: {PUBLIC / 'icon.svg'}, {PUBLIC / 'logo.svg'}")
    print(f"onizleme: {ONIZLEME}")


if __name__ == "__main__":
    main()
