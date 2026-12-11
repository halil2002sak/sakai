// connections.tsx - kullanici kendi saglayicisini ekler
import { useEffect, useState } from "react";
import { saglayiciApi, type SaglayiciDetay, type TestSonuc } from "./api";
import { Plus, Trash } from "./icons";
import { Sheet } from "./ui";

const ADAPTORLER = ["openai", "anthropic", "google"];

export function ConnectionsSheet(props: {
  open: boolean;
  onClose: () => void;
  gateway: string;
  onChanged: () => void;
  t: (k: string) => string;
}) {
  const { t } = props;
  const [liste, setListe] = useState<SaglayiciDetay[]>([]);
  const [hata, setHata] = useState("");
  const [mesgul, setMesgul] = useState(false);
  const [testler, setTestler] = useState<Record<string, TestSonuc>>({});
  const [form, setForm] = useState({ id: "", adapter: "openai", baseUrl: "", key: "" });
  const [formTest, setFormTest] = useState<TestSonuc | null>(null);
  const [bilgi, setBilgi] = useState("");

  async function yukle() {
    try {
      const r = await saglayiciApi.liste(props.gateway);
      setListe(r.items ?? []);
      setHata("");
    } catch (e) {
      setHata((e as Error).message);
    }
  }

  useEffect(() => {
    if (props.open) {
      yukle();
      setForm({ id: "", adapter: "openai", baseUrl: "", key: "" });
      setFormTest(null);
      setBilgi("");
      setTestler({});
    }
  }, [props.open, props.gateway]);

  async function testEt(p: SaglayiciDetay) {
    setMesgul(true);
    const sonuc = await saglayiciApi.testId(props.gateway, p.id).catch((e: Error) => ({
      ok: false,
      message: e.message,
    }));
    setTestler((x) => ({ ...x, [p.id]: sonuc }));
    setMesgul(false);
  }

  async function formTestEt() {
    setMesgul(true);
    setFormTest(null);
    const sonuc = await saglayiciApi
      .test(props.gateway, { id: form.id, adapter: form.adapter, baseUrl: form.baseUrl, key: form.key })
      .catch((e: Error) => ({ ok: false, message: e.message }));
    setFormTest(sonuc);
    setMesgul(false);
  }

  async function kaydet() {
    if (!form.id.trim() || !form.baseUrl.trim()) return;
    setMesgul(true);
    setHata("");
    setBilgi("");
    try {
      const r = await saglayiciApi.kaydet(props.gateway, {
        id: form.id.trim().toLowerCase(),
        adapter: form.adapter,
        baseUrl: form.baseUrl.trim(),
        ...(form.key.trim() ? { key: form.key.trim() } : {}),
      });
      if (r.scanError) setHata(`${t("connections.failed")}: ${r.scanError}`);
      else setBilgi(`${r.models} ${t("connections.found")}`);
      setForm({ id: "", adapter: "openai", baseUrl: "", key: "" });
      setFormTest(null);
      await yukle();
      props.onChanged();
    } catch (e) {
      setHata((e as Error).message);
    } finally {
      setMesgul(false);
    }
  }

  async function sil(p: SaglayiciDetay) {
    if (!window.confirm(`${t("connections.delete")}\n${p.id}`)) return;
    setMesgul(true);
    try {
      await saglayiciApi.sil(props.gateway, p.id);
      await yukle();
      props.onChanged();
    } catch (e) {
      setHata((e as Error).message);
    } finally {
      setMesgul(false);
    }
  }

  function testYaz(s: TestSonuc | undefined): string {
    if (!s) return "";
    if (s.ok) return `${s.count ?? 0} ${t("connections.found")}`;
    return `${t("connections.failed")}: ${s.message ?? ""}`.slice(0, 70);
  }

  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={t("connections.title")}
      subtitle={t("connections.hint")}
      closeLabel={t("action.close")}
    >
      <div className="baglantilar">
        {liste.length === 0 && <div className="baglanti-bos">{t("connections.empty")}</div>}

        {liste.map((p) => (
          <div key={p.id} className="baglanti">
            <div className="baglanti-ust">
              <span className="mono">{p.id}</span>
              <span className="chip">{p.adapter}</span>
              {p.builtin && <span className="chip soluk">{t("connections.builtin")}</span>}
              <span className={`chip ${p.hasKey ? "soluk" : "tehlike"}`}>
                {p.hasKey ? t("connections.keyOk") : t("connections.noKey")}
              </span>
            </div>
            <div className="baglanti-adres mono">{p.baseUrl}</div>
            <div className="baglanti-alt">
              <span className="chip">
                {p.models} {t("models.title").toLowerCase()}
              </span>
              {testYaz(testler[p.id]) && (
                <span className={`test-not ${testler[p.id]?.ok ? "iyi" : "kotu"}`}>
                  {testYaz(testler[p.id])}
                </span>
              )}
              <span className="esnek" />
              <button
                type="button"
                className="mini-btn"
                disabled={mesgul}
                onClick={() => testEt(p)}
              >
                {t("connections.test")}
              </button>
              {!p.builtin && (
                <button
                  type="button"
                  className="mini-btn tehlike"
                  title={t("connections.delete")}
                  disabled={mesgul}
                  onClick={() => sil(p)}
                >
                  <Trash />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="baglanti-ekle">
        <div className="baglanti-ekle-ust">
          <Plus />
          <span>{t("connections.add")}</span>
        </div>

        <div className="form-izgara">
          <label className="alan">
            <span>{t("connections.id")}</span>
            <input
              className="girdi"
              value={form.id}
              spellCheck={false}
              placeholder="my-provider"
              onChange={(e) => setForm({ ...form, id: e.target.value })}
            />
          </label>

          <label className="alan">
            <span>{t("connections.adapter")}</span>
            <select
              className="girdi"
              value={form.adapter}
              onChange={(e) => setForm({ ...form, adapter: e.target.value })}
            >
              {ADAPTORLER.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>

          <label className="alan genis-alan">
            <span>{t("connections.baseUrl")}</span>
            <input
              className="girdi"
              value={form.baseUrl}
              spellCheck={false}
              placeholder="https://api.example.com/v1"
              onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
            />
          </label>

          <label className="alan genis-alan">
            <span>{t("connections.key")}</span>
            <input
              className="girdi"
              type="password"
              value={form.key}
              spellCheck={false}
              placeholder="sk-..."
              onChange={(e) => setForm({ ...form, key: e.target.value })}
            />
            <em className="alan-not">{t("connections.keyHint")}</em>
          </label>
        </div>

        {formTest && (
          <div className={`test-not ${formTest.ok ? "iyi" : "kotu"}`}>{testYaz(formTest)}</div>
        )}
        {hata && <div className="test-not kotu">{hata}</div>}
        {bilgi && <div className="test-not iyi">{bilgi}</div>}

        <div className="form-alt">
          <button type="button" className="mini-btn" disabled={mesgul} onClick={formTestEt}>
            {mesgul ? t("connections.testing") : t("connections.test")}
          </button>
          <button
            type="button"
            className="kaydet-btn"
            disabled={mesgul || !form.id.trim() || !form.baseUrl.trim()}
            onClick={kaydet}
          >
            {t("connections.save")}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
