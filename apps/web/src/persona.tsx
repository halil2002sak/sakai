// persona.tsx - kisilik profilleri ve panel
import { Plus, Trash } from "./icons";
import { Sheet } from "./ui";

export type Profil = { id: string; ad: string; not: string };

export const TEMEL = `You are sakai, a local AI assistant. Be direct and accurate. Answer in the user's language. Do not invent facts; say when you are unsure. Use tools when they help.`;

export function ilkProfiller(): Profil[] {
  return [{ id: "default", ad: "Default", not: "" }];
}

export function profilTalimat(p: Profil | undefined): string {
  if (!p || !p.not.trim()) return TEMEL;
  return `${TEMEL}

${p.not.trim()}`;
}

export function PersonaSheet(props: {
  open: boolean;
  onClose: () => void;
  profiller: Profil[];
  aktifId: string;
  onSec: (id: string) => void;
  onChange: (liste: Profil[]) => void;
  onKaydet: (p: Profil) => void;
  onSil: (id: string) => void;
  t: (k: string) => string;
}) {
  const { t } = props;
  const aktif = props.profiller.find((p) => p.id === props.aktifId) ?? props.profiller[0];
  const varsayilan = !aktif || aktif.id === "default";

  function guncelle(alan: "ad" | "not", deger: string) {
    if (!aktif) return;
    props.onChange(
      props.profiller.map((p) => (p.id === aktif.id ? { ...p, [alan]: deger } : p)),
    );
  }

  function ekle() {
    const id = crypto.randomUUID().slice(0, 8);
    const yeni: Profil = { id, ad: t("persona.newName"), not: "" };
    props.onChange([...props.profiller, yeni]);
    props.onKaydet(yeni);
    props.onSec(id);
  }

  function sil(id: string) {
    if (id === "default") return;
    if (!window.confirm(t("persona.delete"))) return;
    const kalan = props.profiller.filter((p) => p.id !== id);
    props.onChange(kalan);
    props.onSil(id);
    if (props.aktifId === id) props.onSec("default");
  }

  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={t("persona.title")}
      subtitle={t("persona.hint")}
      wide
      closeLabel={t("action.close")}
    >
      <div className="persona">
        <div className="persona-liste">
          <div className="persona-bas">
            <span>{t("persona.list")}</span>
            <button type="button" className="mini-btn" onClick={ekle}>
              <Plus size={12} />
              {t("persona.new")}
            </button>
          </div>

          {props.profiller.map((p) => (
            <div
              key={p.id}
              className={`persona-satir ${p.id === aktif?.id ? "aktif" : ""}`}
              onClick={() => props.onSec(p.id)}
            >
              <span className="persona-ad">{p.ad || t("persona.unnamed")}</span>
              {p.id === "default" && <span className="chip">{t("persona.base")}</span>}
              {p.id !== "default" && (
                <button
                  type="button"
                  className="mini-btn tehlike"
                  title={t("persona.delete")}
                  onClick={(e) => {
                    e.stopPropagation();
                    sil(p.id);
                  }}
                >
                  <Trash />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="persona-duzen">
          <label className="alan">
            <span>{t("persona.name")}</span>
            <input
              className="girdi"
              value={aktif?.ad ?? ""}
              disabled={varsayilan}
              spellCheck={false}
              onChange={(e) => guncelle("ad", e.target.value)}
              onBlur={() => aktif && !varsayilan && props.onKaydet(aktif)}
            />
          </label>

          <label className="alan">
            <span>{t("persona.instructions")}</span>
            <textarea
              className="girdi persona-metin"
              rows={11}
              value={varsayilan ? TEMEL : aktif?.not ?? ""}
              disabled={varsayilan}
              spellCheck={false}
              onChange={(e) => guncelle("not", e.target.value)}
              onBlur={() => aktif && !varsayilan && props.onKaydet(aktif)}
            />
          </label>

          <div className="alan-not">
            {varsayilan ? t("persona.defaultNote") : t("persona.inherit")}
          </div>

          {!varsayilan && (
            <div className="form-alt">
              <button
                type="button"
                className="kaydet-btn"
                onClick={() => aktif && props.onKaydet(aktif)}
              >
                {t("action.save")}
              </button>
            </div>
          )}
        </div>
      </div>
    </Sheet>
  );
}
