#!/usr/bin/env python3
"""sakai marka ureticisi - 1:1 kare serif "s + dugum" logosu.

Konsept: Source Serif 4 (650) kucuk harf "s" ve sag altinda dugum noktasi.
Kare (1:1) logo; app ikonunda yuvarlak koyu kare zemin + beyaz s + mavi dugum.
Renkler monocolor paletinden: zemin #0a0a0a (black-2), cizgi #ffffff (white-6), dugum #4a91f8 (blue-3).

Uretilenler:
  - apps/desktop/electron/icon.png (256, koyu yuvarlak kare + beyaz serif s + mavi dugum)
  - apps/desktop/electron/tray/*.ico (16..256 coklu boyut, tek renk tema/duygu duyarli)
  - apps/web/public/icon.svg (favicon/manifest)
  - apps/web/public/logo.svg (1:1 kare marka logosu; currentColor, CSS mask icin)
  - data/desktop/brand-preview.png (onizleme)

Kullanim: python scripts/make-brand.py
"""

from __future__ import annotations

import io
import os
import struct
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

KOK = Path(__file__).resolve().parent.parent
ELECTRON = KOK / "apps" / "desktop" / "electron"
TRAY = ELECTRON / "tray"
PUBLIC = KOK / "apps" / "web" / "public"
ONIZLEME = KOK / "data" / "desktop" / "brand-preview.png"
SERIF = KOK.parent / "monocolor" / "src" / "fonts" / "source-serif-4-latin.woff2"

# --- 1:1 geometri (256 tasarim uzayi) ---
GLYPH = "s"
WEIGHT = 650
OZET = (112.0, 120.0)   # s glif merkezi
DOT = (192.0, 198.0, 10.0)  # dugum noktasi (cx, cy, r)
TILE_R = 56.0

BEYAZ = (255, 255, 255)
KOYU = (28, 28, 28)
MAVI = (74, 145, 248)   # monocolor blue-3
ZEMIN = (10, 10, 10)    # monocolor black-2

TRAY_BOYUTLARI = [16, 20, 24, 32, 48, 64, 128, 256]


def font_yukle(agirlik: int = WEIGHT) -> TTFont:
    f = TTFont(str(SERIF))
    return instantiateVariableFont(f, {"wght": agirlik}, inplace=False)


def glif_olcu(font: TTFont) -> tuple[str, tuple[float, float, float, float], float]:
    gs = font.getGlyphSet()
    ad = font.getBestCmap()[ord(GLYPH)]
    bp = BoundsPen(gs)
    gs[ad].draw(bp)
    return ad, bp.bounds, font["head"].unitsPerEm


def s_yolu(font: TTFont) -> tuple[str, str]:
    gs = font.getGlyphSet()
    ad, bounds, _ = glif_olcu(font)
    xmin, ymin, xmax, ymax = bounds
    # glif yuksekligini 150 birime olcekle, kare icinde ortala
    k = 150.0 / (ymax - ymin)
    tx = OZET[0] - k * (xmin + xmax) / 2.0
    ty = OZET[1] + k * (ymin + ymax) / 2.0
    pen = SVGPathPen(gs)
    gs[ad].draw(pen)
    return pen.getCommands(), f"translate({tx:.2f} {ty:.2f}) scale({k:.5f} {-k:.5f})"


def svg_uret(font: TTFont) -> None:
    yol, donusum = s_yolu(font)
    dot = f'<circle cx="{DOT[0]:g}" cy="{DOT[1]:g}" r="{DOT[2]:g}"'

    logo = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" role="img" aria-label="sakai">
  <title>sakai</title>
  <g fill="currentColor">
    <path transform="{donusum}" d="{yol}"/>
    {dot} fill="currentColor"/>
  </g>
</svg>
"""
    (PUBLIC / "logo.svg").write_text(logo, encoding="utf-8")

    icon = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" role="img" aria-label="sakai">
  <title>sakai</title>
  <rect width="256" height="256" rx="{TILE_R:g}" fill="#0a0a0a"/>
  <g fill="#ffffff">
    <path transform="{donusum}" d="{yol}"/>
  </g>
  {dot} fill="#4a91f8"/>
</svg>
"""
    (PUBLIC / "icon.svg").write_text(icon, encoding="utf-8")


class IkonCizici:
    def __init__(self) -> None:
        self.font = font_yukle()
        self.ad, self.bounds, self.upem = glif_olcu(self.font)
        self.ymin, self.ymax = self.bounds[1], self.bounds[3]
        self.gh = self.ymax - self.ymin
        fd, self.ttf_yolu = tempfile.mkstemp(suffix=".ttf")
        os.close(fd)
        self.font.save(self.ttf_yolu)
        self._font_cache: dict[int, ImageFont.FreeTypeFont] = {}

    def kapat(self) -> None:
        try:
            os.unlink(self.ttf_yolu)
        except OSError:
            pass

    def _yazi_tipi(self, px: int) -> ImageFont.FreeTypeFont:
        p = max(1, px)
        if p not in self._font_cache:
            self._font_cache[p] = ImageFont.truetype(self.ttf_yolu, p)
        return self._font_cache[p]

    def uret(
        self,
        size: int,
        renk: tuple[int, int, int],
        *,
        zemin: tuple[int, int, int] | None = None,
        nokta_renk: tuple[int, int, int] | None = None,
    ) -> Image.Image:
        ss = 8
        buyuk = size * ss
        tuval = Image.new("RGBA", (buyuk, buyuk), (0, 0, 0, 0))
        ciz = ImageDraw.Draw(tuval)
        if zemin is not None:
            ciz.rounded_rectangle([0, 0, buyuk - 1, buyuk - 1], radius=TILE_R / 256.0 * buyuk, fill=(*zemin, 255))
        hedef_h = 150.0 / 256.0 * buyuk
        px = max(1, round(hedef_h * self.upem / self.gh))
        yazi_tipi = self._yazi_tipi(px)
        olcu = ciz.textbbox((0, 0), GLYPH, font=yazi_tipi)
        hedef_x = OZET[0] / 256.0 * buyuk
        hedef_y = OZET[1] / 256.0 * buyuk
        x = hedef_x - (olcu[0] + olcu[2]) / 2.0
        y = hedef_y - (olcu[1] + olcu[3]) / 2.0
        ciz.text((x, y), GLYPH, font=yazi_tipi, fill=(*renk, 255))
        cx = DOT[0] / 256.0 * buyuk
        cy = DOT[1] / 256.0 * buyuk
        r = max(1.0, DOT[2] / 256.0 * buyuk)
        ciz.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(*(nokta_renk or renk), 255))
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
    (KOK / "data" / "desktop").mkdir(parents=True, exist_ok=True)

    font = font_yukle()
    svg_uret(font)

    cizici = IkonCizici()
    try:
        # 1) Uygulama ikonu (pencere / gorev cubugu)
        uygulama = cizici.uret(256, BEYAZ, zemin=ZEMIN, nokta_renk=MAVI)
        uygulama.save(ELECTRON / "icon.png")

        # tray: tek renk (monokrom), tema duyarli
        acik_tema = [cizici.uret(b, KOYU) for b in TRAY_BOYUTLARI]
        koyu_tema = [cizici.uret(b, BEYAZ) for b in TRAY_BOYUTLARI]
        ico_yaz(TRAY / "tray-light.ico", acik_tema)
        ico_yaz(TRAY / "tray-dark.ico", koyu_tema)

        durum_renkleri = {
            "tray-idle.ico": BEYAZ,
            "tray-busy.ico": (215, 215, 215),
            "tray-error.ico": (255, 110, 110),
            "tray-offline.ico": (150, 150, 150),
        }
        for ad, renk in durum_renkleri.items():
            ico_yaz(TRAY / ad, [cizici.uret(b, renk) for b in TRAY_BOYUTLARI])

        onizleme_uret(acik_tema, koyu_tema, uygulama)
    finally:
        cizici.kapat()

    print(f"yazildi: {ELECTRON / 'icon.png'}")
    print(f"yazildi: {TRAY}/*.ico ({', '.join(map(str, TRAY_BOYUTLARI))})")
    print(f"yazildi: {PUBLIC / 'icon.svg'}, {PUBLIC / 'logo.svg'}")
    print(f"onizleme: {ONIZLEME}")


if __name__ == "__main__":
    main()
