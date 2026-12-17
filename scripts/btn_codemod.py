"""btn_codemod.py — eski buton sınıflarını kural tabanlı Btn/Input bileşenine dönüştürür.

Kurallar (className -> Btn prop):
  "btn" (default)           -> <Btn>                       </Btn>
  "btn ghost"               -> <Btn variant="ghost">
  "btn primary"             -> <Btn variant="primary">
  "btn danger"              -> <Btn variant="danger">
  "btn mini"                -> <Btn size="sm">
  "btn mini ghost"          -> <Btn variant="ghost" size="sm">
  "btn mini danger"         -> <Btn variant="danger" size="sm">
  "sayfa-btn" (+ dolu/acik/tehlike) -> <Btn> (+variant)
  "uk-aksiyon"              -> <Btn variant="ghost" size="sm">
  `<input className="girdi"...>` -> `<Input...>` (import Input)
Çok satırlı <button ...> etiketleri desteklenir. Özel sınıflar (marka, durum-nokta, chat-sekme...) atlanır.
Kullanım: python scripts/btn_codemod.py [--dry] [--dir apps/web/src]
"""
import re, sys, pathlib

ROOT = pathlib.Path("apps/web/src")
DRY = "--dry" in sys.argv

def btn_props(classes: set[str]) -> tuple[str, str] | None:
    """className kümesinden Btn props (variant,size) döndür; dönüştürülemezse None."""
    if not classes:
        return None
    if "btn" in classes:
        variant = "ghost" if "ghost" in classes else "primary" if "primary" in classes else "danger" if "danger" in classes else ""
        size = "sm" if "mini" in classes else ""
        return variant, size
    if "sayfa-btn" in classes:
        variant = "danger" if "tehlike" in classes else "primary" if "dolu" in classes else "on" if "acik" in classes else ""
        return variant, ""
    if "uk-aksiyon" in classes:
        return "ghost", "sm"
    return None

def props_str(variant: str, size: str) -> str:
    p = []
    if variant:
        p.append(f'variant="{variant}"')
    if size:
        p.append(f'size="{size}"')
    return (" " + " ".join(p)) if p else ""

TAG_RE = re.compile(r'<button\b[^>]*>', re.S)

def convert(src: str) -> tuple[str, int]:
    out = src
    count = 0
    # 1) <button ...> etiketleri
    def repl(m: re.Match) -> str:
        nonlocal count
        tag = m.group(0)
        cm = re.search(r'className="([^"]*)"', tag)
        if not cm:
            return tag
        classes = set(cm.group(1).split())
        bp = btn_props(classes)
        if bp is None:
            return tag
        variant, size = bp
        extra = props_str(variant, size).strip()
        # type="button" Btn'de varsayılan → kaldır (satırı sadeleştir)
        tag = re.sub(r'\s*\btype="button"', '', tag, count=1)
        # className="..." → variant/size props
        tag = tag.replace(cm.group(0), extra)
        tag = tag.replace("<button", "<Btn", 1)
        tag = re.sub(r'[ \t]{2,}', ' ', tag)         # yatay boşlukları sadeleştir
        tag = re.sub(r'\s+>', '>', tag)             # "> " öncesi boşluk
        # satır başındaki fazla boşlukları (çok satırlı etiket) koru
        count += 1
        return tag
    new = TAG_RE.sub(repl, out)
    # 2) kapanış: dönüşen <Btn> bloklarının </button>larını eşle (sayı bazlı sıralı yaklaşım):
    if count:
        # </button> tersten: her <Btn ...> için en yakın eşleşen </button>u bul (basit: aynı sayıda değiştir, sondan)
        parts = new.split("</button>")
        # hangi </button>lar <Btn>e ait: <Btn ...> ile </button> arasındaki tag açıklık sayımı (en kısa eşleşme) — regex ile
        # basitleştirme: her <Btn ...> ... </button> (iç içe button olmadan) → </button> → </Btn>
        new = re.sub(r'(<Btn\b[^>]*>)(?:(?!<button\b).)*?</button>', lambda mm: mm.group(0)[:-len("</button>")] + "</Btn>", new, flags=re.S)
    return new, count

def ensure_import(src: str, names: set[str]) -> str:
    """`from "./ui"` (veya ../ui) import'una Btn/Input ekle; yoksa ekle."""
    if not names:
        return src
    # ilk "from \"./ui\"" (ya da ../ui) satırı
    m = re.search(r'import\s*\{([^}]*)\}\s*from\s*"(\.\.?/ui)"', src)
    if m:
        cur = {x.strip() for x in m.group(1).split(",") if x.strip()}
        add = sorted(n for n in names if n not in cur)
        if not add:
            return src
        yeni = ", ".join(sorted(cur | set(add)))
        return src[:m.start()] + f'import {{ {yeni} }} from "{m.group(2)}"' + src[m.end():]
    # hiç import yok: dosyanın ilk import satırından sonra ekle
    m2 = re.search(r'(^import[^\n]*\n)', src, re.M)
    ins = f'\nimport {{ {", ".join(sorted(names))} }} from "./ui";'
    if m2:
        return src[:m2.end()] + ins + src[m2.end():]
    return ins + "\n" + src

def main():
    files = sorted(p for p in ROOT.rglob("*.tsx") if "geometri2" not in p.parts and "geometri3" not in p.parts)
    total = 0; changed = []
    for p in files:
        src = p.read_text(encoding="utf-8")
        new, c = convert(src)
        if not c:
            continue
        # kullanılan bileşen adları
        names = set()
        if "<Btn" in new: names.add("Btn")
        new = ensure_import(new, names)
        if new != src:
            changed.append((str(p), c)); total += c
            if not DRY: p.write_text(new, encoding="utf-8")
    for f, c in changed: print(f"{c:2d}  {f}")
    print(f"toplam {total} buton; {len(changed)} dosya{' (dry)' if DRY else ''}")
main()
