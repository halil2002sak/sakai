#!/usr/bin/env python3
"""sakai marka ureticisi - "akis S" monogrami + kucuk harf kelime logosu.

Konsept: tek parca yuvarlak kose S izi (akis / gateway yolu) ve ortasinda dugum noktasi.
Kelime logosu kucuk harf geometrik monoline "sakai"; S harfi sembolle ayni dili konusur.
Renkler monocolor paletinden: zemin #0a0a0a (black-2), cizgi #ffffff (white-6), dugum #4a91f8 (blue-3).

Uretilenler:
  - apps/desktop/electron/icon.png (256, koyu yuvarlak kare + beyaz akis S + mavi dugum)
  - apps/desktop/electron/tray/*.ico (16..256 coklu boyut, tek renk tema/duygu duyarli)
  - apps/web/public/icon.svg (favicon/manifest)
  - apps/web/public/logo.svg (kucuk harf "sakai" kelime logosu; currentColor, CSS mask icin)
  - scripts/assets/sakai-wordmark.svg (kelime logosu kaynagi)
  - data/desktop/brand-preview.png (onizleme)

Kullanim: python scripts/make-brand.py
"""

from __future__ import annotations

import io
import math
import struct
from pathlib import Path

from PIL import Image, ImageDraw

KOK = Path(__file__).resolve().parent.parent
ELECTRON = KOK / "apps" / "desktop" / "electron"
TRAY = ELECTRON / "tray"
PUBLIC = KOK / "apps" / "web" / "public"
WORDMARK = KOK / "scripts" / "assets" / "sakai-wordmark.svg"
ONIZLEME = KOK / "data" / "desktop" / "brand-preview.png"

# --- sembol geometrisi (256 tasarim uzayi) ---
SW_BASE = 26.0
DOT_R = 8.5
DOT_CUT = 16.0
BEYAZ = (255, 255, 255)
KOYU = (28, 28, 28)
MAVI = (74, 145, 248)   # monocolor blue-3
ZEMIN = (10, 10, 10)    # monocolor black-2
KOSE_ORANI = 56 / 256

TRAY_BOYUTLARI = [16, 20, 24, 32, 48, 64, 128, 256]
# ince izler kucuk boyutlarda birbirine yapismasin: oransal kalinlik + hafif taban
KALINLIK = {16: 2.0, 20: 2.4, 24: 2.8, 32: 3.5, 48: 5.0, 64: 6.6, 128: 13.0, 256: 26.0}

# Akis S: ust kol -> sol U donusu -> orta kol -> sag U donusu -> alt kol
TRACE_PATHS = [
    ("line", (184.0, 72.0), (102.0, 72.0)),
    ("arc", (102.0, 100.0), 28.0, -90.0, -270.0),
    ("line", (102.0, 128.0), (154.0, 128.0)),
    ("arc", (154.0, 156.0), 28.0, -90.0, 90.0),
    ("line", (154.0, 184.0), (72.0, 184.0)),
]

SVG_S_PATH = (
    "M 184 72 H 102 A 28 28 0 0 0 102 128 H 154 A 28 28 0 0 1 154 184 H 72"
)

# Kucuk harf "sakai" kelime logosu (400 x 140, cizgi 15, yuvarlak uclar)
WORDMARK_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 140" fill="none" stroke="currentColor" stroke-width="15" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="sakai">
  <title>sakai</title>
  <g>
    <!-- s -->
    <path d="M 86 60 H 48.5 A 14.5 14.5 0 0 0 48.5 89 H 71.5 A 14.5 14.5 0 0 1 71.5 118 H 34" />
    <!-- a -->
    <circle cx="146" cy="89" r="29" />
    <path d="M 175 60 V 118" />
    <!-- k -->
    <path d="M 206 22 V 118" />
    <path d="M 206 90 L 242 60" />
    <path d="M 218 80 L 248 118" />
    <!-- a -->
    <circle cx="308" cy="89" r="29" />
    <path d="M 337 60 V 118" />
    <!-- i -->
    <path d="M 366 60 V 118" />
    <circle cx="366" cy="34" r="7.5" fill="currentColor" stroke="none" />
  </g>
</svg>
"""


def sw_for(size: int) -> float:
    return KALINLIK.get(size, SW_BASE * size / 256.0)


def iz_noktalari(size: int) -> list[tuple[float, float]]:
    """Akis S'nin orta cizgisini (0..size) yogun nokta dizisi olarak dondurur."""
    olcek = size / 256.0
    pts: list[tuple[float, float]] = []

    def ekle(x: float, y: float) -> None:
        pts.append((x * olcek, y * olcek))

    for parca in TRACE_PATHS:
        if parca[0] == "line":
            _, a, b = parca
            ax, ay = a
            bx, by = b
            adim = max(2, int(math.hypot(bx - ax, by - ay) / 2))
            for i in range(adim + 1):
                t = i / adim
                ekle(ax + (bx - ax) * t, ay + (by - ay) * t)
        else:
            _, merkez, r, bas, bitis = parca
            cx, cy = merkez
            adim = max(2, int(abs(bitis - bas) / 1.5))
            for i in range(adim + 1):
                aci = math.radians(bas + (i / adim) * (bitis - bas))
                ekle(cx + r * math.cos(aci), cy + r * math.sin(aci))
    return pts


def s_ciz(
    tuval: Image.Image,
    size: int,
    renk: tuple[int, int, int],
    ss: int = 8,
    *,
    zemin: tuple[int, int, int] | None = None,
    nokta_renk: tuple[int, int, int] | None = None,
) -> None:
    pts = iz_noktalari(size)
    kalinlik = max(1.0, sw_for(size) * ss)
    yaricap = kalinlik / 2.0
    ciz = ImageDraw.Draw(tuval)
    dolgu = (*renk, 255)
    for x, y in pts:
        ux, uy = x * ss, y * ss
        ciz.ellipse([ux - yaricap, uy - yaricap, ux + yaricap, uy + yaricap], fill=dolgu)
    # merkez dugum: renkliyse (uygulama ikonu) zemin rengiyle oyuk ac, sonra noktayi koy
    cx = cy = 128.0 * size / 256.0 * ss
    if nokta_renk is not None and zemin is not None and nokta_renk != renk:
        oyuk = DOT_CUT * size / 256.0 * ss
        ciz.ellipse([cx - oyuk, cy - oyuk, cx + oyuk, cy + oyuk], fill=(*zemin, 255))
        nr = DOT_R * size / 256.0 * ss
        ciz.ellipse([cx - nr, cy - nr, cx + nr, cy + nr], fill=(*nokta_renk, 255))
    else:
        nr = max(1.0, DOT_R * size / 256.0) * ss
        ciz.ellipse([cx - nr, cy - nr, cx + nr, cy + nr], fill=dolgu)


def ikon_uret(
    size: int,
    renk: tuple[int, int, int],
    *,
    zemin: tuple[int, int, int] | None = None,
    nokta_renk: tuple[int, int, int] | None = None,
) -> Image.Image:
    ss = 8
    buyuk = size * ss
    tuval = Image.new("RGBA", (buyuk, buyuk), (0, 0, 0, 0))
    if zemin is not None:
        ciz = ImageDraw.Draw(tuval)
        r = KOSE_ORANI * buyuk
        ciz.rounded_rectangle([0, 0, buyuk - 1, buyuk - 1], radius=r, fill=(*zemin, 255))
    s_ciz(tuval, size, renk, ss, zemin=zemin, nokta_renk=nokta_renk)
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
    # 1) Uygulama ikonu / favicon (256)
    icon = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" role="img" aria-label="sakai">
  <title>sakai</title>
  <rect width="256" height="256" rx="56" fill="#0a0a0a"/>
  <g fill="none" stroke="#ffffff" stroke-width="26" stroke-linecap="round" stroke-linejoin="round">
    <path d="{SVG_S_PATH}"/>
  </g>
  <circle cx="128" cy="128" r="16" fill="#0a0a0a"/>
  <circle cx="128" cy="128" r="8.5" fill="#4a91f8"/>
</svg>
"""
    (PUBLIC / "icon.svg").write_text(icon, encoding="utf-8")

    # 2) Kelime logosu (currentColor; CSS mask ile renklenir)
    WORDMARK.parent.mkdir(parents=True, exist_ok=True)
    WORDMARK.write_text(WORDMARK_SVG, encoding="utf-8")
    (PUBLIC / "logo.svg").write_text(WORDMARK_SVG, encoding="utf-8")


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
    # uygulama ikonu buyuk onizleme
    sayfa.alpha_composite(uygulama.resize((128, 128), Image.LANCZOS), (1000, 20))
    sayfa.convert("RGB").save(ONIZLEME)


def main() -> None:
    TRAY.mkdir(parents=True, exist_ok=True)
    (KOK / "data" / "desktop").mkdir(parents=True, exist_ok=True)

    # 1) Uygulama ikonu (pencere / gorev cubugu): koyu kare + beyaz akis S + mavi dugum
    uygulama = ikon_uret(256, BEYAZ, zemin=ZEMIN, nokta_renk=MAVI)
    uygulama.save(ELECTRON / "icon.png")

    # tray: tek renk (monokrom), tema duyarli
    acik_tema = [ikon_uret(b, KOYU) for b in TRAY_BOYUTLARI]   # acik gorev cubugu -> koyu S
    koyu_tema = [ikon_uret(b, BEYAZ) for b in TRAY_BOYUTLARI]  # koyu gorev cubugu -> beyaz S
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

    # 2) SVG favicon + baslik logosu
    svg_uret()

    # 3) onizleme
    onizleme_uret(acik_tema, koyu_tema, uygulama)

    print(f"yazildi: {ELECTRON / 'icon.png'}")
    print(f"yazildi: {TRAY}/*.ico ({', '.join(map(str, TRAY_BOYUTLARI))})")
    print(f"yazildi: {PUBLIC / 'icon.svg'}, {PUBLIC / 'logo.svg'}")
    print(f"onizleme: {ONIZLEME}")


if __name__ == "__main__":
    main()
