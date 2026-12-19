import { useState } from "react";
// geometri4/ui/Kitaplik.tsx — kitaplık rafı (dikey kitaplar) + yeni defter formu + sağ tık menüsü
import { BookOpen, Plus } from "lucide-react";
import { BOYUTLAR, KAGIT_SIRA, KAGIT_AD, IZGARA_ADIM, IZGARA_SIRA, IZGARA_AD, MIN_YAPRAK, type Kagit, type Boyut, type Izgara, type Defter } from "../state/useDefterler";
import { PALETTE } from "../model/araclar";

export type DefterFormu = { ad: string; aciklama: string; renk: string; boyut: Boyut; desen: Kagit; izgara: Izgara; yaprak: number };

export function Kitaplik(props: {
  defterler: Defter[];
  onAc: (id: string) => void;
  onSil: (id: string) => void;
  onAd: (id: string, ad: string) => void;
  onEkle: (f: DefterFormu) => void;
}) {
  const { defterler: list } = props;
  const [form, setForm] = useState<DefterFormu | null>(null);
  const [rafMenu, setRafMenu] = useState<{ defterId: string; x: number; y: number } | null>(null);
  const [rafYenidenAd, setRafYenidenAd] = useState<{ defterId: string; ad: string } | null>(null);
  return (
    <div className="geo-edit geo-svgedit geo-defter geo-raf">
      <div className="geo-raf-ust">
        <BookOpen size={16} />
        <span>Kitaplık</span>
        <span className="geo-raf-not">Bir deftere tıkla, kapağını aç. Sağ tık: işlemler.</span>
        <span style={{ flex: 1 }} />
        <button type="button" className="geo-raf-yeni" onClick={() => setForm({ ad: "", aciklama: "", renk: PALETTE[1]!, boyut: "A4", desen: "noktali", izgara: "orta", yaprak: MIN_YAPRAK })}><Plus size={15} /> Yeni defter</button>
      </div>
      <div className="geo-raf-alan" onClick={() => setRafMenu(null)}>
        <div className="geo-raf-icerik">
          {list.map((d) => (
            <button key={d.id} type="button" className="geo-raf-kitap" style={{ background: d.renk, height: 220 + Math.min(140, d.yapraklar.length * 16) }}
              data-boyut={d.boyut ?? "A4"} data-desen={d.desen ?? "noktali"}
              onClick={() => props.onAc(d.id)}
              onContextMenu={(e) => { e.preventDefault(); setRafMenu({ defterId: d.id, x: e.clientX, y: e.clientY }); }}
              title={`${d.ad} · ${d.yapraklar.length} yaprak · ${d.boyut ?? "A4"} · ${KAGIT_AD[d.desen ?? "noktali"]}`}>
              <span className="geo-raf-sirt-ic">
                <span className="geo-raf-sirt-ad">{d.ad}</span>
                <span className="geo-raf-sirt-sayi">{d.yapraklar.length * 2}</span>
              </span>
            </button>
          ))}
          {list.length === 0 && (
            <div className="geo-raf-bos">Henüz defter yok — <b>+ Yeni defter</b> ile başla.</div>
          )}
        </div>
        <div className="geo-raf-tahta" />
      </div>

      {/* sağ tık menüsü */}
      {rafMenu && (() => {
        const d = list.find((x) => x.id === rafMenu.defterId);
        if (!d) return null;
        const kapat = () => setRafMenu(null);
        return (
          <div className="geo-raf-menu" style={{ left: rafMenu.x, top: rafMenu.y }} onMouseDown={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => { setRafYenidenAd({ defterId: d.id, ad: d.ad }); kapat(); }}>Yeniden adlandır</button>
            <hr />
            <button type="button" className="tehlike" onClick={() => { if (confirm(`"${d.ad}" defteri silinsin mi?`)) props.onSil(d.id); kapat(); }}>Defteri sil</button>
          </div>
        );
      })()}

      {/* yeniden adlandırma */}
      {rafYenidenAd && (
        <div className="geo-raf-modal" onClick={() => setRafYenidenAd(null)}>
          <form className="geo-raf-kart" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); const y = rafYenidenAd.ad.trim(); if (y) props.onAd(rafYenidenAd.defterId, y); setRafYenidenAd(null); }}>
            <h3>Defteri yeniden adlandır</h3>
            <label>Ad<input autoFocus value={rafYenidenAd.ad} onChange={(e) => setRafYenidenAd({ ...rafYenidenAd, ad: e.target.value })} maxLength={40} /></label>
            <div className="geo-raf-form-btn">
              <button type="button" className="geo-df-geri-btn" onClick={() => setRafYenidenAd(null)}>Vazgeç</button>
              <button type="submit" className="geo-df-bitir">Tamam</button>
            </div>
          </form>
        </div>
      )}

      {/* yeni defter formu */}
      {form && (
        <div className="geo-raf-modal" onClick={() => setForm(null)}>
          <form className="geo-raf-kart" onClick={(e) => e.stopPropagation()} onSubmit={(e) => {
            e.preventDefault();
            props.onEkle({ ad: form.ad, aciklama: form.aciklama, renk: form.renk, boyut: form.boyut, desen: form.desen, izgara: form.izgara, yaprak: form.yaprak });
            setForm(null);
          }}>
            <h3>Yeni defter</h3>
            <label>Ad<input autoFocus value={form.ad} placeholder={`Defter ${list.length + 1}`} onChange={(e) => setForm({ ...form, ad: e.target.value })} maxLength={40} /></label>
            <label>Açıklama (kapak alt yazısı)<input value={form.aciklama} placeholder="isteğe bağlı" onChange={(e) => setForm({ ...form, aciklama: e.target.value })} maxLength={60} /></label>
            <div className="geo-raf-form-satir">
              <div>
                <span className="geo-raf-form-lbl">Renk</span>
                <div className="geo-raf-form-renkler">
                  {PALETTE.map((c) => (
                    <button key={c} type="button" className="geo-df-renk" style={{ background: c }} data-on={form.renk === c ? 1 : 0}
                      title={`Renk ${c}`} aria-label={`Renk ${c}`} onClick={() => setForm({ ...form, renk: c })} />
                  ))}
                </div>
              </div>
              <div>
                <span className="geo-raf-form-lbl">Boyut</span>
                <div className="geo-raf-form-sec">
                  {(["A4", "A5"] as Boyut[]).map((b) => (
                    <button key={b} type="button" data-on={form.boyut === b ? 1 : 0} onClick={() => setForm({ ...form, boyut: b })}>{BOYUTLAR[b].ad}</button>
                  ))}
                </div>
              </div>
            </div>
            <div className="geo-raf-form-satir">
              <div>
                <span className="geo-raf-form-lbl">Yaprak deseni</span>
                <div className="geo-raf-form-sec">
                  {KAGIT_SIRA.map((k) => (
                    <button key={k} type="button" data-on={form.desen === k ? 1 : 0} onClick={() => setForm({ ...form, desen: k })}>{KAGIT_AD[k]}</button>
                  ))}
                </div>
              </div>
              <div>
                <span className="geo-raf-form-lbl">Desen boyutu</span>
                <div className="geo-raf-form-sec">
                  {IZGARA_SIRA.map((z) => (
                    <button key={z} type="button" data-on={form.izgara === z ? 1 : 0} onClick={() => setForm({ ...form, izgara: z })}>{IZGARA_AD[z]} ({IZGARA_ADIM[z]}px)</button>
                  ))}
                </div>
              </div>
              <div>
                <span className="geo-raf-form-lbl">Yaprak sayısı (min {MIN_YAPRAK})</span>
                <input type="number" min={MIN_YAPRAK} max={40} value={form.yaprak} onChange={(e) => setForm({ ...form, yaprak: Math.max(MIN_YAPRAK, Math.min(40, Number(e.target.value) || MIN_YAPRAK)) })} />
              </div>
            </div>
            <p className="geo-raf-form-not">Boyut, desen ve yaprak sayısı defter oluşturulunca değiştirilemez.</p>
            <div className="geo-raf-form-btn">
              <button type="button" className="geo-df-geri-btn" onClick={() => setForm(null)}>Vazgeç</button>
              <button type="submit" className="geo-df-bitir">Oluştur</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

