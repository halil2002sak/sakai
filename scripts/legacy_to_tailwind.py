#!/usr/bin/env python3
"""scripts/legacy_to_tailwind.py - legacy.css kurallarini Tailwind @apply'a cevirir.

Basitlik: her kural icin bilinen CSS ozellikleri Tailwind utility'lerine eslenir.
Eslestirilemeyen ozellikler kuralin icinde ham CSS olarak kalir (her zaman dogru).
Kullanım: python scripts/legacy_to_tailwind.py <legacy.css> <cikti.css>
"""
import re, sys
from pathlib import Path

# ozellik -> deger esleyicileri (utility listesi dondurur; bos = ham birak)
SP = lambda n: f"{n/4:g}"
def px(v, scale=4):
    return f"[{v}]" if v.endswith("px") else v

def map_prop(prop, val):
    v = val.strip()
    def A(prefix, v):
        # arbitrary value: bosluk icerenler @apply'da kirilir -> ham birak
        if " " in v or "\t" in v: return []
        return [f"{prefix}-[{v}]"]
    m = {
      "display": {"flex":"flex","grid":"grid","block":"block","inline-block":"inline-block","inline":"inline","inline-flex":"inline-flex","none":"hidden","contents":"contents"},
      "flex-direction": {"column":"flex-col","row":"flex-row","column-reverse":"flex-col-reverse","row-reverse":"flex-row-reverse"},
      "flex-wrap": {"wrap":"flex-wrap","nowrap":"flex-nowrap","wrap-reverse":"flex-wrap-reverse"},
      "justify-content": {"center":"justify-center","flex-start":"justify-start","flex-end":"justify-end","space-between":"justify-between","space-around":"justify-around","stretch":"justify-stretch"},
      "align-items": {"center":"items-center","flex-start":"items-start","flex-end":"items-end","stretch":"items-stretch","baseline":"items-baseline"},
      "text-align": {"left":"text-left","center":"text-center","right":"text-right"},
      "text-transform": {"uppercase":"uppercase","lowercase":"lowercase","capitalize":"capitalize","none":"normal-case"},
      "white-space": {"nowrap":"whitespace-nowrap","pre":"whitespace-pre","pre-wrap":"whitespace-pre-wrap","normal":"whitespace-normal"},
      "text-overflow": {"ellipsis":"text-ellipsis","clip":"text-clip"},
      "overflow": {"hidden":"overflow-hidden","auto":"overflow-auto","visible":"overflow-visible","scroll":"overflow-scroll"},
      "overflow-y": {"auto":"overflow-y-auto","hidden":"overflow-y-hidden","scroll":"overflow-y-scroll"},
      "overflow-x": {"auto":"overflow-x-auto","hidden":"overflow-x-hidden","scroll":"overflow-x-scroll"},
      "position": {"relative":"relative","absolute":"absolute","fixed":"fixed","sticky":"sticky","static":"static"},
      "cursor": {"pointer":"cursor-pointer","default":"cursor-default","grab":"cursor-grab","grabbing":"cursor-grabbing","crosshair":"cursor-crosshair","text":"cursor-text","move":"cursor-move"},
    }
    if prop in m:
        return [m[prop][v]] if v in m[prop] else []
    if prop == "gap": return A("gap", v)
    if prop in ("gap-x","column-gap"): return A("gap-x", v)
    if prop in ("gap-y","row-gap"): return A("gap-y", v)
    if prop == "border-radius": return A("rounded", v)
    if prop == "border":
        if v in ("0","none"): return ["border-0"]
        mm = re.match(r'^(\d+px)\s+(solid|dashed)\s+(.+)$', v)
        if mm:
            w = "border" if mm.group(1)=="1px" else f"border-[{mm.group(1)}]"
            st = "" if mm.group(2)=="solid" else f" border-{mm.group(2)}"
            col = f" border-[{mm.group(3)}]" if " " not in mm.group(3) else ""
            return ([w+st] if st else [w]) + ([col.strip()] if col else [])
        return []
    if prop in ("border-color","border-top-color"): return A("border", v)
    if prop in ("background","background-color"):
        if v in ("transparent","none"): return ["bg-transparent"]
        return A("bg", v)
    if prop == "color": return A("text", v)
    if prop == "font-size": return A("text", v)
    if prop == "font-weight":
        return {"400":"font-normal","500":"font-medium","600":"font-semibold","700":"font-bold"}.get(v) and [{"400":"font-normal","500":"font-medium","600":"font-semibold","700":"font-bold"}[v]] or ([f"font-[{v}]"] if " " not in v else [])
    if prop == "font-family":
        return ["font-mono"] if ("mono" in v or "Consolas" in v) else []
    if prop == "letter-spacing": return A("tracking", v)
    if prop == "line-height": return A("leading", v)
    if prop == "opacity": return A("opacity", v) if " " not in v and "%" not in v else []
    if prop in ("margin","margin-top","margin-bottom","margin-left","margin-right"): return A({"margin":"m","margin-top":"mt","margin-bottom":"mb","margin-left":"ml","margin-right":"mr"}[prop], v)
    if prop in ("padding","padding-top","padding-bottom","padding-left","padding-right","padding-inline"):
        return A({"padding":"p","padding-top":"pt","padding-bottom":"pb","padding-left":"pl","padding-right":"pr","padding-inline":"px"}[prop], v)
    if prop in ("width","min-width","max-width","height","min-height","max-height"):
        return A({"width":"w","min-width":"min-w","max-width":"max-w","height":"h","min-height":"min-h","max-height":"max-h"}[prop], v)
    if prop == "flex":
        if v == "1": return ["flex-1"]
        if v == "none": return ["flex-none"]
        return A("flex", v)
    if prop == "border-bottom": return A("border-b", v)
    if prop == "border-top": return A("border-t", v)
    if prop == "border-left": return A("border-l", v)
    if prop == "border-right": return A("border-r", v)
    if prop == "box-shadow": return [] if " " in v or "," in v else [f"shadow-[{v}]"]
    return []

def split_decls(body):
    """body icindeki ';' ile ayrilmis bildirimleri (parantezleri koruyarak) bol."""
    out=[]; cur=""; depth=0
    for ch in body:
        if ch in "([": depth+=1
        elif ch in ")]": depth-=1
        if ch==";" and depth==0:
            if cur.strip(): out.append(cur.strip()); cur=""
        else: cur+=ch
    if cur.strip(): out.append(cur.strip())
    return out

def convert(src: str) -> str:
    out=[]; i=0; n=len(src)
    # yorumlari koruyarak tara
    while i<n:
        j=src.find("{", i)
        if j<0: out.append(src[i:]); break
        pre=src[i:j]
        # selector olmadan (yorum iceren) kisim: pre'yi oldugu gibi yaz
        sel=pre.strip()
        # at-rule'lar (media/keyframes/supports): dokunma, oldugu gibi al
        depth=1; k=j+1
        while k<n and depth:
            if src[k]=="{": depth+=1
            elif src[k]=="}": depth-=1
            k+=1
        body=src[j+1:k-1]
        if sel.startswith("@") or "{" in body:
            out.append(pre+"{"+body+"}"); i=k; continue
        decls=split_decls(body)
        utils=[]; raw=[]
        for d in decls:
            if ":" not in d: continue
            prop,val=d.split(":",1); prop=prop.strip(); val=val.strip()
            ws=map_prop(prop,val)
            if ws: utils.extend(ws)
            else: raw.append(d)
        # selector: iceride :hover vb. varsa @apply icinde & kullanilamaz -> ayri kural
        sc = " ".join(sel.split())
        if any(ch in sc for ch in ":,>+~[]*") or not sc:
            out.append(pre+"{"+body+"}"); i=k; continue
        rule = sc + " {\n    @apply " + " ".join(utils) + ";\n" if utils else sc + " {\n"
        rule = sc + " {\n"
        if utils: rule += "    @apply " + " ".join(utils) + ";\n"
        rule += "".join("    "+d+";\n" for d in raw)
        rule += "  }\n"
        out.append(rule); i=k
    return "".join(out)

if __name__ == "__main__":
    src = Path(sys.argv[1]).read_text(encoding="utf-8")
    res = convert(src)
    Path(sys.argv[2]).write_text(res, encoding="utf-8")
    print("donusturuldu", len(src), "->", len(res))
