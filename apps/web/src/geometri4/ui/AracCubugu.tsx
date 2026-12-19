// geometri4/ui/AracCubugu.tsx — düzenleme araç çubuğu
// Düzen: [Seçim] [Çizim] [Biçimle] → [Şekil Oluşturucu modları] | [Yapıştırma · Kâğıt] [Geri/Yinele]
//        [Seçiliye işlem: Sil · Kopyala · Öne · Arkaya · Hizala ▾] [Yapıştır] | [Renk] [Kalınlık] | [Temizle] [✓ Bitir]
import { useEffect, useRef, useState } from "react";
import { Magnet, Undo2, Redo2, Trash2, X, AlignCenterHorizontal } from "lucide-react";
import { GRUPLAR, PALETTE, BINA_MODLAR, type Arac, type BinaMod } from "../model/araclar";
import { KAGIT_AD, type Kagit } from "../state/useDefterler";

export type SecimOzet = { adet: number; fill: string; stroke: string; sw: number } | null;
type HizaYon = "sol" | "ortaY" | "sag" | "ust" | "ortaX" | "alt";

const HIZALAR: { yon: HizaYon; ad: string; simge: string }[] = [
  { yon: "sol", ad: "Sola hizala", simge: "⇤" },
  { yon: "ortaY", ad: "Yatay ortala", simge: "⇔" },
  { yon: "sag", ad: "Sağa hizala", simge: "⇥" },
  { yon: "ust", ad: "Üste hizala", simge: "⤒" },
  { yon: "ortaX", ad: "Dikey ortala", simge: "⇕" },
  { yon: "alt", ad: "Alta hizala", simge: "⤓" },
];

export function AracCubugu(props: {
  arac: Arac;
  aracSec: (a: Arac) => void;
  snapAcik: boolean;
  snapDegistir: () => void;
  kagit: Kagit;
  kagitDegistir: () => void;
  secim: SecimOzet;
  binaMod: BinaMod;
  /** modu seç; 2+ seçili varsa seçiliye hemen uygular */
  binaModSec: (m: BinaMod) => void;
  /** panoda kopyalanmış öğe var mı */
  panoVar: boolean;
  geriAl: () => void;
  yinele: () => void;
  sil: () => void;
  kopyala: () => void;
  yapistir: () => void;
  oneGetir: () => void;
  arkayaGonder: () => void;
  hizala: (yon: HizaYon) => void;
  cizRenk: string;
  renkSec: (c: string) => void;
  cizKal: number;
  kalSec: (k: number) => void;
  temizle: () => void;
  bitir: () => void;
}) {
  const p = props;
  const kagitIkon = (k: Kagit) => (k === "noktali" ? "⋮" : k === "kareli" ? "▦" : k === "cizgili" ? "≡" : k === "axonometrik" ? "◈" : "▢");
  const secimVar = Boolean(p.secim && p.secim.adet > 0);
  const coklu = Boolean(p.secim && p.secim.adet >= 2);

  // --- Hizala açılır menüsü (dışarı tık / Esc kapat)
  const [hizalaAcik, setHizalaAcik] = useState(false);
  const hizalaRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!hizalaAcik) return;
    const kapat = (ev: PointerEvent) => { if (!hizalaRef.current?.contains(ev.target as Node)) setHizalaAcik(false); };
    const esc = (ev: KeyboardEvent) => { if (ev.key === "Escape") setHizalaAcik(false); };
    document.addEventListener("pointerdown", kapat, true);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", kapat, true);
      document.removeEventListener("keydown", esc);
    };
  }, [hizalaAcik]);
  // seçim bittiğinde menü açık kalmasın
  useEffect(() => { if (!coklu) setHizalaAcik(false); }, [coklu]);

  return (
    <div className="geo-df-duzbar">
      {GRUPLAR.map((g) => (
        <div key={g.ad} className="geo-df-aracgrup" role="group" aria-label={g.ad} title={g.ad}>
          {g.araclar.map((a) => (
            <button key={a.id} type="button" className="geo-tool" data-on={p.arac === a.id ? 1 : 0}
              title={`${a.ad} (${a.tus})`} aria-label={a.ad} onClick={() => p.aracSec(a.id)}>{a.ikon}</button>
          ))}
        </div>
      ))}

      {/* Şekil Oluşturucu modları: araç seçiliyken ya da 2+ seçim varken görünür */}
      {(p.arac === "bina" || coklu) && (
        <div className="geo-df-aracgrup geo-df-binamodlar" role="group" aria-label="Şekil Oluşturucu modu"
          title={coklu ? "Şekil modu — seçili şekillere uygula" : "Şekil oluşturucu modu"}>
          {BINA_MODLAR.map((m) => (
            <button key={m.id} type="button" className="geo-tool geo-df-modbtn" data-on={p.binaMod === m.id ? 1 : 0}
              title={`${m.ad} — ${m.ipucu}`} aria-label={m.ad} onClick={() => p.binaModSec(m.id)}>
              <span className="geo-df-yaz">{m.simge}</span>
            </button>
          ))}
        </div>
      )}

      <span className="geo-df-aracayir" />
      <div className="geo-df-aracgrup">
        <button type="button" className="geo-tool" title="Yapıştırma (snap) — Aç/Kapa" aria-label="Yapıştırma" data-on={p.snapAcik ? 1 : 0}
          onClick={p.snapDegistir}><Magnet size={15} /></button>
        <button type="button" className="geo-tool geo-df-kagit" title={`Kağıt: ${KAGIT_AD[p.kagit]} — tıkla, değiştir`} aria-label="Kağıt türü"
          onClick={p.kagitDegistir}><span className="geo-df-yaz">{kagitIkon(p.kagit)}</span></button>
      </div>
      <div className="geo-df-aracgrup">
        <button type="button" className="geo-tool" title="Geri al (Ctrl+Z)" aria-label="Geri al" onClick={p.geriAl}><Undo2 size={16} /></button>
        <button type="button" className="geo-tool" title="Yinele (Ctrl+Shift+Z)" aria-label="Yinele" onClick={p.yinele}><Redo2 size={16} /></button>
      </div>

      {secimVar && (
        <div className="geo-df-aracgrup">
          <button type="button" className="geo-tool" title="Seçilileri sil (Del)" aria-label="Seçilileri sil" onClick={p.sil}><Trash2 size={15} /></button>
          <button type="button" className="geo-tool" title="Kopyala (Ctrl+C)" aria-label="Kopyala" onClick={p.kopyala}><span className="geo-df-yaz">⧉</span></button>
          <button type="button" className="geo-tool" title="Öne getir" aria-label="Öne getir" onClick={p.oneGetir}><span className="geo-df-yaz">↑</span></button>
          <button type="button" className="geo-tool" title="Arkaya gönder" aria-label="Arkaya gönder" onClick={p.arkayaGonder}><span className="geo-df-yaz">↓</span></button>
          {coklu && (
            <div className="geo-df-hizala" ref={hizalaRef}>
              <button type="button" className="geo-tool" title="Hizala" aria-label="Hizala" data-on={hizalaAcik ? 1 : 0}
                onClick={() => setHizalaAcik((v) => !v)}><AlignCenterHorizontal size={16} /></button>
              {hizalaAcik && (
                <div className="geo-df-hizala-menu" role="menu" aria-label="Hizalama yönü">
                  {HIZALAR.map((h) => (
                    <button key={h.yon} type="button" className="geo-tool" role="menuitem" title={h.ad} aria-label={h.ad}
                      onClick={() => { p.hizala(h.yon); setHizalaAcik(false); }}><span className="geo-df-yaz">{h.simge}</span></button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {p.panoVar && (
        <div className="geo-df-aracgrup">
          <button type="button" className="geo-tool" title="Yapıştır (Ctrl+V)" aria-label="Yapıştır" onClick={p.yapistir}><span className="geo-df-yaz">📋</span></button>
        </div>
      )}

      <span className="geo-df-aracayir" />
      <div className="geo-df-aracgrup geo-df-renkler" role="group" aria-label="Çizgi rengi">
        {PALETTE.map((c) => (
          <button key={c} type="button" className="geo-df-renk" style={{ background: c }} data-on={p.cizRenk === c ? 1 : 0}
            title={`Renk ${c}`} aria-label={`Renk ${c}`} onClick={() => p.renkSec(c)} />
        ))}
      </div>
      <div className="geo-df-aracgrup geo-df-kalinliklar" role="group" aria-label="Çizgi kalınlığı">
        {[1, 2, 4, 8].map((k) => (
          <button key={k} type="button" className="geo-df-kalin" data-on={p.cizKal === k ? 1 : 0}
            title={`Kalınlık ${k}px`} aria-label={`Kalınlık ${k}px`} onClick={() => p.kalSec(k)}>
            <span style={{ height: k, width: 14, background: "currentColor", borderRadius: k, display: "block" }} />
          </button>
        ))}
      </div>
      <span className="geo-df-aracayir" />
      <button type="button" className="geo-tool" title="Yüz içeriğini temizle" aria-label="Yüzü temizle" onClick={p.temizle}><X size={15} /></button>
      <button type="button" className="geo-sekme-ekle geo-df-bitir" title="Bitir" aria-label="Bitir" onClick={p.bitir}>✓ Bitir</button>
    </div>
  );
}
