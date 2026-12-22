// tabs/ProfileTab.tsx - profil sekmesi: avatar, isim, yerel ozet.
import { useRef } from "react";
import { UserIcon } from "monocolor/react";
import { Btn, Input } from "../ui";
import { Bolum, Kart, Not, Sayfa } from "../layout";

function gorselKucult(dataUrl: string, boyut = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, boyut / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * k));
      const h = Math.max(1, Math.round(img.height * k));
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      if (!ctx) return reject(new Error("canvas"));
      ctx.drawImage(img, 0, 0, w, h);
      resolve(c.toDataURL("image/jpeg", 0.86));
    };
    img.onerror = () => reject(new Error("image"));
    img.src = dataUrl;
  });
}

export function ProfileTab(props: {
  name: string;
  onName: (v: string) => void;
  avatar: string;
  onAvatar: (v: string) => void;
  lang: string;
  gateway: string;
  version: string;
  sessions: number;
  messages: number;
  models: number;
  t: (k: string) => string;
}) {
  const { t } = props;
  const dosyaRef = useRef<HTMLInputElement | null>(null);
  const harf = props.name.trim() ? props.name.trim()[0]!.toUpperCase() : "";
  const kartlar = [
    { ad: t("profile.sessions"), deger: props.sessions },
    { ad: t("profile.messages"), deger: props.messages },
    { ad: t("profile.models"), deger: props.models },
  ];

  async function fotoSec(file: File | undefined) {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const kucuk = await gorselKucult(String(reader.result));
        props.onAvatar(kucuk);
      } catch {
        /* gecersiz gorsel */
      }
    };
    reader.readAsDataURL(file);
  }

  return (
    <Sayfa>
      <Bolum baslik={t("profile.title")} aciklama={t("profile.hint")}>
        <Kart>
          <div className="flex flex-wrap items-center gap-4">
            <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-bg-2">
              {props.avatar ? (
                <img src={props.avatar} alt="" className="size-full object-cover" />
              ) : harf ? (
                <span className="text-[26px] font-semibold text-muted">{harf}</span>
              ) : (
                <UserIcon size="lg" className="text-faint" />
              )}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                {t("profile.photo")}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={dosyaRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void fotoSec(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <Btn variant="default" size="sm" onClick={() => dosyaRef.current?.click()}>
                  {t("profile.choosePhoto")}
                </Btn>
                {props.avatar && (
                  <Btn variant="ghost" size="sm" onClick={() => props.onAvatar("")}>
                    {t("profile.removePhoto")}
                  </Btn>
                )}
              </div>
              <Not>{t("profile.photoHint")}</Not>
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-1.5 border-t border-border pt-4">
            <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">{t("profile.name")}</span>
            <Input
              value={props.name}
              spellCheck={false}
              placeholder={t("profile.unknown")}
              onChange={(e) => props.onName(e.target.value)}
            />
            <Not>{t("profile.nameHint")}</Not>
          </div>
        </Kart>

        <div className="grid gap-3 sm:grid-cols-3">
          {kartlar.map((k) => (
            <Kart key={k.ad}>
              <b className="text-[22px] font-semibold leading-none tracking-tight text-text tabular-nums">{k.deger}</b>
              <span className="mt-1.5 text-[10px] uppercase tracking-[0.09em] text-faint">{k.ad}</span>
            </Kart>
          ))}
        </div>

        <Kart>
          <div className="flex items-center justify-between gap-3 border-b border-border py-2 text-[12px] last:border-b-0">
            <span className="text-faint">{t("language")}</span>
            <span className="font-mono text-text">{props.lang.toUpperCase()}</span>
          </div>
          <div className="flex items-center justify-between gap-3 border-b border-border py-2 text-[12px] last:border-b-0">
            <span className="text-faint">{t("settings.gateway")}</span>
            <span className="font-mono text-text">{props.gateway.replace(/^https?:\/\//, "")}</span>
          </div>
          <div className="flex items-center justify-between gap-3 border-b border-border py-2 text-[12px] last:border-b-0">
            <span className="text-faint">{t("settings.version")}</span>
            <span className="font-mono text-text">{props.version}</span>
          </div>
        </Kart>
      </Bolum>
    </Sayfa>
  );
}
