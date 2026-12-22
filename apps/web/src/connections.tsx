// connections.tsx - dis model saglayicilari: ekle, duzenle, test et, sil.
import { useEffect, useRef, useState } from "react";
import { Btn, Input, Select } from "./ui";
import { saglayiciApi, type SaglayiciDetay, type TestSonuc } from "./api";

const ADAPTORLER = [
  { id: "openai", etiket: "connections.type.openai", ornek: "https://api.openai.com/v1" },
  { id: "anthropic", etiket: "connections.type.anthropic", ornek: "https://api.anthropic.com/v1" },
  { id: "google", etiket: "connections.type.google", ornek: "https://generativelanguage.googleapis.com/v1beta" },
] as const;

export function ConnectionsView(props: {
  gateway: string;
  onChanged: () => void;
  duzenle: boolean;
  t: (k: string) => string;
}) {
  const { t } = props;
  const [liste, setListe] = useState<SaglayiciDetay[]>([]);
  const [hata, setHata] = useState("");
  const [mesgul, setMesgul] = useState(false);
  const [testler, setTestler] = useState<Record<string, TestSonuc>>({});
  const [form, setForm] = useState({ id: "", adapter: "openai", baseUrl: "", key: "" });
  const [formAcik, setFormAcik] = useState(false);
  const [duzenlenen, setDuzenlenen] = useState<string | null>(null);
  const [formTest, setFormTest] = useState<TestSonuc | null>(null);
  const [bilgi, setBilgi] = useState("");
  const [silinecek, setSilinecek] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement | null>(null);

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
    void yukle();
    setTestler({});
    setSilinecek(null);
  }, [props.gateway]);

  useEffect(() => {
    if (!props.duzenle) {
      setFormAcik(false);
      setDuzenlenen(null);
      setSilinecek(null);
    }
  }, [props.duzenle]);

  useEffect(() => {
    if (!formAcik) return;
    const z = window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 80);
    return () => window.clearTimeout(z);
  }, [formAcik, duzenlenen]);

  function temizle() {
    setForm({ id: "", adapter: "openai", baseUrl: "", key: "" });
    setFormTest(null);
    setBilgi("");
    setHata("");
    setDuzenlenen(null);
  }

  function ekleAc() {
    temizle();
    setFormAcik(true);
  }

  function duzenleAc(p: SaglayiciDetay) {
    setForm({ id: p.id, adapter: p.adapter, baseUrl: p.baseUrl, key: "" });
    setFormTest(null);
    setBilgi("");
    setHata("");
    setDuzenlenen(p.id);
    setFormAcik(true);
  }

  function kapat() {
    setFormAcik(false);
    temizle();
  }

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
      setFormAcik(false);
      temizle();
      await yukle();
      props.onChanged();
    } catch (e) {
      setHata((e as Error).message);
    } finally {
      setMesgul(false);
    }
  }

  async function sil(p: SaglayiciDetay) {
    setMesgul(true);
    setHata("");
    try {
      await saglayiciApi.sil(props.gateway, p.id);
      setSilinecek(null);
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
    return `${t("connections.failed")}: ${s.message ?? ""}`.slice(0, 90);
  }

  const adaptorOrnek = ADAPTORLER.find((a) => a.id === form.adapter)?.ornek ?? "https://api.example.com/v1";

  return (
    <div className="flex flex-col gap-3">
      {(props.duzenle || bilgi || hata) && (
        <div className="flex flex-wrap items-center gap-2">
          {props.duzenle && (
            <Btn variant={formAcik ? "default" : "primary"} size="sm" onClick={formAcik ? kapat : ekleAc}>
              {formAcik ? t("action.cancel") : t("connections.add")}
            </Btn>
          )}
          {mesgul && <span className="text-[11px] text-faint">{t("connections.testing")}</span>}
          {bilgi && !formAcik && <span className="text-[11px] text-muted">{bilgi}</span>}
          {hata && !formAcik && <span className="text-[11px] text-red-3">{hata}</span>}
        </div>
      )}

      {liste.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface p-4 text-[12px] text-muted">{t("connections.empty")}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {liste.map((p) => (
            <div key={p.id} className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="font-mono text-[12px] font-medium text-text">{p.id}</span>
                <span className="rounded-md border border-border px-1.5 py-0.5 text-[10px] uppercase tracking-[0.08em] text-muted">
                  {ADAPTORLER.find((a) => a.id === p.adapter) ? t(`connections.type.${p.adapter}`) : p.adapter}
                </span>
                {p.builtin && (
                  <span className="rounded-md border border-border px-1.5 py-0.5 text-[10px] uppercase tracking-[0.08em] text-faint">
                    {t("connections.builtin")}
                  </span>
                )}
                <span
                  className={`rounded-md border px-1.5 py-0.5 text-[10px] uppercase tracking-[0.08em] ${
                    p.hasKey || !p.keyEnv ? "border-border text-faint" : "border-border text-red-3"
                  }`}
                >
                  {p.keyEnv ? (p.hasKey ? t("connections.keyOk") : t("connections.noKey")) : t("connections.noKeyNeeded")}
                </span>
              </div>
              <div className="truncate font-mono text-[11px] text-faint">{p.baseUrl}</div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md border border-border px-1.5 py-0.5 text-[10.5px] text-muted">
                  {p.models} {t("models.total")}
                </span>
                {testYaz(testler[p.id]) && (
                  <span className={`text-[11px] ${testler[p.id]?.ok ? "text-muted" : "text-red-3"}`}>
                    {testYaz(testler[p.id])}
                  </span>
                )}
                <span className="flex-1" />
                {silinecek === p.id ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-muted">{t("connections.delete")}</span>
                    <Btn variant="danger" size="sm" disabled={mesgul} onClick={() => void sil(p)}>
                      {t("connections.deleteBtn")}
                    </Btn>
                    <Btn variant="ghost" size="sm" disabled={mesgul} onClick={() => setSilinecek(null)}>
                      {t("action.cancel")}
                    </Btn>
                  </div>
                ) : (
                  props.duzenle && (
                    <>
                      <Btn variant="ghost" size="sm" disabled={mesgul} onClick={() => void testEt(p)}>
                        {t("connections.test")}
                      </Btn>
                      <Btn variant="ghost" size="sm" disabled={mesgul} onClick={() => duzenleAc(p)}>
                        {t("connections.edit")}
                      </Btn>
                      {!p.builtin && (
                        <Btn
                          variant="ghost"
                          size="sm"
                          disabled={mesgul}
                          className="text-red-3 hover:bg-red-1/20 hover:text-red-3"
                          onClick={() => setSilinecek(p.id)}
                        >
                          {t("connections.deleteBtn")}
                        </Btn>
                      )}
                    </>
                  )
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {props.duzenle && formAcik && (
        <div ref={formRef} className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
          <div className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
            {duzenlenen ? `${t("connections.editTitle")}: ${duzenlenen}` : t("connections.add")}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-[10.5px] uppercase tracking-[0.08em] text-faint">{t("connections.id")}</span>
              <Input
                value={form.id}
                spellCheck={false}
                disabled={!!duzenlenen}
                placeholder="my-provider"
                onChange={(e) => setForm({ ...form, id: e.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[10.5px] uppercase tracking-[0.08em] text-faint">{t("connections.adapter")}</span>
              <Select value={form.adapter} onChange={(e) => setForm({ ...form, adapter: e.target.value })}>
                {ADAPTORLER.map((a) => (
                  <option key={a.id} value={a.id}>
                    {t(a.etiket)}
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-[10.5px] uppercase tracking-[0.08em] text-faint">{t("connections.baseUrl")}</span>
              <Input
                value={form.baseUrl}
                spellCheck={false}
                placeholder={adaptorOrnek}
                onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-[10.5px] uppercase tracking-[0.08em] text-faint">{t("connections.key")}</span>
              <Input
                type="password"
                value={form.key}
                spellCheck={false}
                placeholder="sk-..."
                onChange={(e) => setForm({ ...form, key: e.target.value })}
              />
              <span className="text-[10.5px] text-faint">{t("connections.keyHint")}</span>
            </label>
          </div>
          {formTest && (
            <div className={`text-[11px] ${formTest.ok ? "text-muted" : "text-red-3"}`}>{testYaz(formTest)}</div>
          )}
          {hata && <div className="text-[11px] text-red-3">{hata}</div>}
          {bilgi && <div className="text-[11px] text-muted">{bilgi}</div>}
          <div className="flex items-center gap-2">
            <Btn variant="ghost" size="sm" disabled={mesgul} onClick={() => void formTestEt()}>
              {mesgul ? t("connections.testing") : t("connections.test")}
            </Btn>
            <Btn
              variant="primary"
              size="sm"
              disabled={mesgul || !form.id.trim() || !form.baseUrl.trim()}
              onClick={() => void kaydet()}
            >
              {t("connections.save")}
            </Btn>
          </div>
        </div>
      )}
    </div>
  );
}
