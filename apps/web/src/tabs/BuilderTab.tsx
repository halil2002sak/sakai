// tabs/BuilderTab.tsx - mini uygulama: sekil olusturucu (boolean islemleri).
import { useState, useSyncExternalStore } from "react";
import { studioAl, studioDinle, studioYaz, type StudioOge } from "../studio-state";
import { booleanHesapla, type BooleanIslem } from "../studio-boolean";
import { Bolum, Kart, Not, Sayfa } from "../layout";
import { Btn, Segmented } from "../ui";

function ogeAdi(e: StudioOge, t: (k: string) => string): string {
  if (e.type === "text") return (e.text ?? "").trim().slice(0, 26) || t("studio.tool.text");
  if (e.type === "rect") return t("studio.tool.rect");
  if (e.type === "ellipse") return t("studio.tool.ellipse");
  if (e.type === "line") return t("studio.tool.line");
  return "Path";
}

export function BuilderTab(props: { t: (k: string) => string }) {
  const { t } = props;
  const doc = useSyncExternalStore(studioDinle, studioAl, studioAl);
  const [secili, setSecili] = useState<string[]>([]);
  const [islem, setIslem] = useState<BooleanIslem>("birlestir");
  const [mesgul, setMesgul] = useState(false);
  const [bilgi, setBilgi] = useState("");
  const [hata, setHata] = useState("");

  function sec(id: string) {
    setSecili((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
    setBilgi("");
    setHata("");
  }

  async function uygula() {
    if (mesgul) return;
    const seciliOgeler = doc.elements.filter((e) => secili.includes(e.id));
    if (seciliOgeler.length < 2) {
      setHata(t("builder.needTwo"));
      return;
    }
    setMesgul(true);
    setHata("");
    setBilgi("");
    const sonuc = await booleanHesapla(seciliOgeler, islem);
    if (!sonuc) {
      setHata(t("builder.failed"));
      setMesgul(false);
      return;
    }
    const guncel = studioAl();
    const ilkIdx = guncel.elements.findIndex((e) => e.id === seciliOgeler[0]!.id);
    const kalan = guncel.elements.filter((e) => !secili.includes(e.id));
    const ekleIdx = Math.max(0, Math.min(ilkIdx < 0 ? kalan.length : ilkIdx, kalan.length));
    kalan.splice(ekleIdx, 0, sonuc);
    studioYaz({ ...guncel, elements: kalan });
    setSecili([sonuc.id]);
    setBilgi(t("builder.applied"));
    setMesgul(false);
  }

  return (
    <Sayfa genis>
      <Bolum baslik={t("builder.title")} aciklama={t("builder.hint")}>
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Kart baslik={t("builder.pick")}>
            <div className="flex flex-col gap-1">
              {doc.elements.length === 0 && <p className="py-3 text-[11.5px] text-faint">{t("builder.empty")}</p>}
              {doc.elements.map((e, i) => {
                const acik = secili.includes(e.id);
                return (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => sec(e.id)}
                    className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left text-[12px] transition-colors ${
                      acik ? "border-accent bg-surface-2 text-text" : "border-transparent text-muted hover:bg-surface-2 hover:text-text"
                    }`}
                  >
                    <span
                      className={`grid size-4 shrink-0 place-items-center rounded border text-[10px] ${
                        acik ? "border-accent bg-accent text-accent-fg" : "border-border"
                      }`}
                    >
                      {acik ? "✓" : ""}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{ogeAdi(e, t)}</span>
                    <span className="shrink-0 font-mono text-[10px] text-faint">#{i + 1}</span>
                    <span
                      className="size-3.5 shrink-0 rounded border border-border"
                      style={{ background: e.fill && e.fill !== "transparent" ? e.fill : "transparent" }}
                    />
                  </button>
                );
              })}
            </div>
          </Kart>

          <div className="flex flex-col gap-4">
            <Kart baslik={t("builder.operation")}>
              <div className="flex flex-col gap-3">
                <Segmented
                  size="sm"
                  value={islem}
                  options={[
                    { value: "birlestir" as const, label: t("studio.union") },
                    { value: "cikar" as const, label: t("studio.subtract") },
                    { value: "kesisim" as const, label: t("studio.intersect") },
                    { value: "disla" as const, label: t("studio.exclude") },
                  ]}
                  onChange={(v) => {
                    setIslem(v);
                    setBilgi("");
                    setHata("");
                  }}
                />
                <p className="text-[11px] leading-relaxed text-faint">{t("studio.subtractHint")}</p>
                <Btn variant="primary" size="sm" disabled={mesgul || secili.length < 2} onClick={() => void uygula()}>
                  {mesgul ? t("builder.applying") : t("builder.apply")}
                </Btn>
                {bilgi && <p className="text-[11px] text-muted">{bilgi}</p>}
                {hata && <p className="text-[11px] text-red-3">{hata}</p>}
              </div>
            </Kart>
            <Not>{t("builder.note")}</Not>
          </div>
        </div>
      </Bolum>
    </Sayfa>
  );
}
