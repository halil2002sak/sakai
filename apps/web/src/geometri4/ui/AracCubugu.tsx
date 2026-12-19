// geometri4/ui/AracCubugu.tsx — düzenleme araç çubuğu (araçlar, snap, kağıt, geçmiş, hizalama, renk/kalınlık, bitir)
import { Magnet, Undo2, Redo2, Trash2, X } from "lucide-react";
import { GRUPLAR, PALETTE, type Arac } from "../model/araclar";
import { KAGIT_AD, type Kagit } from "../state/useDefterler";

export type SecimOzet = { adet: number; fill: string; stroke: string; sw: number } | null;

export function AracCubugu(props: {
  arac: Arac;
  aracSec: (a: Arac) => void;
  snapAcik: boolean;
  snapDegistir: () => void;
  kagit: Kagit;
  kagitDegistir: () => void;
  secim: SecimOzet;
  geriAl: () => void;
  yinele: () => void;
  sil: () => void;
  kopyala: () => void;
  yapistir: () => void;
  oneGetir: () => void;
  arkayaGonder: () => void;
  hizala: (yon: "sol" | "ortaY" | "sag" | "ust" | "ortaX" | "alt") => void;
  boolein: (op: "unite" | "subtract" | "intersect" | "exclude") => void;
  cizRenk: string;
  renkSec: (c: string) => void;
  cizKal: number;
  kalSec: (k: number) => void;
  temizle: () => void;
  bitir: () => void;
}) {
  const p = props;
  const kagitIkon = (k: Kagit) => (k === "noktali" ? "⋮" : k === "kareli" ? "▦" : k === "cizgili" ? "≡" : k === "axonometrik" ? "◈" : "▢");
  return (
    <div className="geo-df-duzbar">
      {GRUPLAR.map((g) => (
        <div key={g.ad} className="geo-df-aracgrup" title={g.ad}>
          {g.araclar.map((a) => (
            <button key={a.id} type="button" className="geo-tool" data-on={p.arac === a.id ? 1 : 0}
              title={`${a.ad} (${a.tus})`} aria-label={a.ad} onClick={() => p.aracSec(a.id)}>{a.ikon}</button>
          ))}
        </div>
      ))}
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
      {p.secim && p.secim.adet > 0 && (
        <div className="geo-df-aracgrup">
          <button type="button" className="geo-tool" title="Seçilileri sil (Del)" aria-label="Seçilileri sil" onClick={p.sil}><Trash2 size={15} /></button>
          <button type="button" className="geo-tool" title="Kopyala (Ctrl+C)" aria-label="Kopyala" onClick={p.kopyala}><span className="geo-df-yaz">⧉</span></button>
          <button type="button" className="geo-tool" title="Yapıştır (Ctrl+V)" aria-label="Yapıştır" onClick={p.yapistir}><span className="geo-df-yaz">📋</span></button>
          <button type="button" className="geo-tool" title="Öne getir" aria-label="Öne getir" onClick={p.oneGetir}><span className="geo-df-yaz">↑</span></button>
          <button type="button" className="geo-tool" title="Arkaya gönder" aria-label="Arkaya gönder" onClick={p.arkayaGonder}><span className="geo-df-yaz">↓</span></button>
        </div>
      )}
      {p.secim && p.secim.adet >= 2 && (
        <div className="geo-df-aracgrup">
          <button type="button" className="geo-tool" title="Sola hizala" aria-label="Sola hizala" onClick={() => p.hizala("sol")}><span className="geo-df-yaz">⇤</span></button>
          <button type="button" className="geo-tool" title="Yatay ortala" aria-label="Yatay ortala" onClick={() => p.hizala("ortaY")}><span className="geo-df-yaz">⇔</span></button>
          <button type="button" className="geo-tool" title="Sağa hizala" aria-label="Sağa hizala" onClick={() => p.hizala("sag")}><span className="geo-df-yaz">⇥</span></button>
          <button type="button" className="geo-tool" title="Üste hizala" aria-label="Üste hizala" onClick={() => p.hizala("ust")}><span className="geo-df-yaz">⤒</span></button>
          <button type="button" className="geo-tool" title="Dikey ortala" aria-label="Dikey ortala" onClick={() => p.hizala("ortaX")}><span className="geo-df-yaz">⇕</span></button>
          <button type="button" className="geo-tool" title="Alta hizala" aria-label="Alta hizala" onClick={() => p.hizala("alt")}><span className="geo-df-yaz">⤓</span></button>
        </div>
      )}
      {p.secim && p.secim.adet > 0 && (
        <div className="geo-df-aracgrup">
          <button type="button" className="geo-tool" title="Seçilileri sil (Del)" aria-label="Seçilileri sil" onClick={p.sil}><Trash2 size={15} /></button>
          <button type="button" className="geo-tool" title="Birleştir (2+ seç)" aria-label="Birleştir" onClick={() => { if (p.secim!.adet >= 2) p.boolein("unite"); }}><span className="geo-df-yaz">∪</span></button>
          <button type="button" className="geo-tool" title="Çıkar (2+ seç)" aria-label="Çıkar" onClick={() => { if (p.secim!.adet >= 2) p.boolein("subtract"); }}><span className="geo-df-yaz">−</span></button>
          <button type="button" className="geo-tool" title="Kesiştir (2+ seç)" aria-label="Kesiştir" onClick={() => { if (p.secim!.adet >= 2) p.boolein("intersect"); }}><span className="geo-df-yaz">∩</span></button>
          <button type="button" className="geo-tool" title="Dışla (2+ seç)" aria-label="Dışla" onClick={() => { if (p.secim!.adet >= 2) p.boolein("exclude"); }}><span className="geo-df-yaz">⊥</span></button>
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
