// engine.tsx - Yerel Stüdyo: llama.cpp motoru, GGUF indirme (HuggingFace), model yükleme/boşaltma ve ayarlar.
import { useEffect, useRef, useState } from "react";
import { engineApi, type EngineStatus } from "./api";
import { Btn, Field, Input, Select, Switch } from "./ui";

function mb(n: number): string {
  if (!n) return "0 MB";
  return n >= 1e9 ? `${(n / 1e9).toFixed(2)} GB` : `${Math.round(n / 1e6)} MB`;
}

function yuzde(oran: number): string {
  return `${Math.max(0, Math.min(100, Math.round(oran * 100)))}%`;
}

export function EnginePanel(props: { gateway: string; onChanged?: () => void; t: (k: string) => string }) {
  const { t, gateway } = props;
  const [durum, setDurum] = useState<EngineStatus | null>(null);
  const [hata, setHata] = useState("");
  const [baglantiHata, setBaglantiHata] = useState("");
  const [repo, setRepo] = useState("nvidia/NVIDIA-Nemotron-3.5-Bolt-E2B-2GB");
  const [dosyalar, setDosyalar] = useState<{ path: string; size: number }[]>([]);
  const [arama, setArama] = useState("");
  const [aramaSonuc, setAramaSonuc] = useState<{ id: string; downloads: number }[]>([]);
  const [mesgul, setMesgul] = useState("");
  const [ctx, setCtx] = useState(8192);
  const [ngl, setNgl] = useState(99);
  const [port, setPort] = useState(8765);
  const [model, setModel] = useState("");
  const oncekiDurum = useRef("");
  const oncekiIndirme = useRef("");

  async function yenile() {
    try {
      const d = await engineApi.durum(gateway);
      setDurum(d);
      setBaglantiHata("");
      return d;
    } catch (e) {
      setBaglantiHata((e as Error).message);
      return null;
    }
  }

  useEffect(() => {
    void yenile().then((d) => {
      if (!d) return;
      setCtx(d.config.ctx);
      setNgl(d.config.gpuLayers);
      setPort(d.config.port);
      setModel(d.config.model || d.modeller[0]?.id || "");
    });
    const z = setInterval(() => void yenile(), 1000);
    return () => clearInterval(z);
  }, [gateway]);

  // sunucu hazır olunca / indirme bitince model listesini tazele
  useEffect(() => {
    if (!durum) return;
    const s = `${durum.server.state}|${durum.server.alias ?? ""}`;
    if (s !== oncekiDurum.current) {
      oncekiDurum.current = s;
      // her durum degisiminde (running, stopped, error) model listesini tazele
      props.onChanged?.();
    }
    const i = `${durum.indirme?.durum ?? ""}|${durum.indirme?.yol ?? ""}`;
    if (i !== oncekiIndirme.current) {
      oncekiIndirme.current = i;
      if (durum.indirme?.durum === "bitti") props.onChanged?.();
    }
  }, [durum]);

  // kayitli model artik diskte yoksa ilk mevcut modele dus
  useEffect(() => {
    const liste = durum?.modeller ?? [];
    if (!liste.length) return;
    if (!liste.some((m) => m.id === model)) setModel(liste[0]!.id);
  }, [durum?.modeller, model]);

  async function calistir(ad: string, is: () => Promise<unknown>) {
    if (mesgul) return;
    setMesgul(ad);
    setHata("");
    try {
      await is();
      const d = await yenile();
      if (ad === "save" && d) {
        setCtx(d.config.ctx);
        setNgl(d.config.gpuLayers);
        setPort(d.config.port);
      }
    } catch (e) {
      setHata((e as Error).message);
    } finally {
      setMesgul("");
    }
  }

  async function dosyaGetir() {
    await calistir("files", async () => {
      const r = await engineApi.hfDosyalar(gateway, repo);
      setDosyalar(r.files);
    });
  }

  async function ara() {
    await calistir("search", async () => {
      const r = await engineApi.hfAra(gateway, arama);
      setAramaSonuc(r.items);
    });
  }

  const sunucu = durum?.server;
  const calisiyor = sunucu?.state === "running";
  const basliyor = sunucu?.state === "starting";
  const kurulum = durum?.kurulum;
  const indirme = durum?.indirme;
  const kurulu = durum?.runtime?.installed === true;
  const modeller = durum?.modeller ?? [];
  const ctxListe = [2048, 4096, 8192, 16384, 32768, 65536];
  if (ctx > 0 && !ctxListe.includes(ctx)) ctxListe.push(ctx);
  ctxListe.sort((a, b) => a - b);

  return (
    <div className="motor">
      <div className="motor-ust">
        <div className="motor-durum">
          <span className={`nokta ${calisiyor ? "iyi" : sunucu?.state === "error" ? "kotu" : ""}`} />
          <b>
            {calisiyor
              ? `${t("engine.running")}: ${sunucu?.alias ?? ""}`
              : basliyor
                ? t("engine.starting")
                : sunucu?.state === "error"
                  ? t("engine.error")
                  : t("engine.stopped")}
          </b>
          {calisiyor && sunucu && (
            <span className="mono motor-meta">
              ctx {sunucu.ctx} · ngl {sunucu.gpuLayers} · :{sunucu.port}
            </span>
          )}
        </div>
        <div className="motor-eylem">
          {calisiyor || basliyor ? (
            <Btn variant="danger" size="sm" onClick={() => void calistir("unload", () => engineApi.bosalt(gateway))}>
              {t("engine.unload")}
            </Btn>
          ) : (
            <Btn
              variant="primary"
              size="sm"
              disabled={!kurulu || !model || mesgul !== "" || basliyor}
              onClick={() => void calistir("load", () => engineApi.yukle(gateway, { model, ctx, gpuLayers: ngl, port }))}
            >
              {t("engine.load")}
            </Btn>
          )}
        </div>
      </div>

      {hata && <div className="test-not kotu">{hata}</div>}
      {baglantiHata && !hata && <div className="test-not kotu">{baglantiHata}</div>}
      {sunucu?.state === "error" && sunucu.hata && <div className="test-not kotu">{sunucu.hata}</div>}

      {/* Motor (llama.cpp) */}
      <div className="motor-kart">
        <div className="motor-kart-ust">
          <div>
            <b>{t("engine.runtime")}</b>
            <p className="grup-not">
              {kurulu
                ? `${t("engine.installed")}: llama.cpp ${durum?.runtime?.tag ?? ""} (${durum?.runtime?.variant ?? ""})`
                : t("engine.notInstalled")}
            </p>
          </div>
          <div className="motor-eylem">
            <Btn
              variant="default"
              size="sm"
              disabled={kurulum?.aktif || mesgul !== "" || calisiyor || basliyor}
              onClick={() => void calistir("rt-vulkan", () => engineApi.runtime(gateway, "vulkan"))}
            >
              {kurulum?.aktif ? t("engine.installing") : t("engine.installVulkan")}
            </Btn>
            <Btn
              variant="ghost"
              size="sm"
              disabled={kurulum?.aktif || mesgul !== "" || calisiyor || basliyor}
              onClick={() => void calistir("rt-cpu", () => engineApi.runtime(gateway, "cpu"))}
            >
              {t("engine.installCpu")}
            </Btn>
          </div>
        </div>
        {kurulum?.aktif && (
          <div className="motor-ilerleme">
            <div className="motor-bar">
              <span style={{ width: yuzde(kurulum.total ? kurulum.bytes / kurulum.total : 0) }} />
            </div>
            <span className="mono">
              {mb(kurulum.bytes)} / {mb(kurulum.total)}
            </span>
          </div>
        )}
        {kurulum?.hata && <div className="test-not kotu">{kurulum.hata}</div>}
      </div>

      {/* Model + ayarlar */}
      <div className="motor-kart">
        <b>{t("engine.modelSettings")}</b>
        <div className="motor-izgara">
          <Field label={t("engine.model")} hint={t("engine.modelHint")}>
            <Select value={model} onChange={(e) => setModel(e.target.value)} disabled={calisiyor || basliyor}>
              {!modeller.length && <option value="">{t("engine.noModels")}</option>}
              {modeller.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.ad} · {mb(m.boyut)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("engine.ctx")} hint={t("engine.ctxHint")}>
            <Select value={String(ctx)} onChange={(e) => setCtx(Number(e.target.value))} disabled={calisiyor || basliyor}>
              {ctxListe.map((n) => (
                <option key={n} value={n}>
                  {n} ({(n / 1024).toFixed(0)}k)
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("engine.gpuLayers")} hint={t("engine.gpuLayersHint")}>
            <Input type="number" min={0} max={999} value={ngl} onChange={(e) => setNgl(Number(e.target.value))} disabled={calisiyor || basliyor} />
          </Field>
          <Field label={t("engine.port")} hint={t("engine.portHint")}>
            <Input type="number" min={1024} max={65535} value={port} onChange={(e) => setPort(Number(e.target.value))} disabled={calisiyor || basliyor} />
          </Field>
        </div>
        <div className="motor-ayar-alt">
          <label className="motor-kutu">
            <Switch
              checked={durum?.config.autoLoad ?? true}
              onChange={(v) => void calistir("auto", () => engineApi.ayar(gateway, { autoLoad: v }))}
            />
            <span>{t("engine.autoLoad")}</span>
          </label>
          <Btn
            variant="default"
            size="sm"
            disabled={mesgul !== "" || basliyor}
            onClick={() => void calistir("save", () => engineApi.ayar(gateway, { model, ctx, gpuLayers: ngl, port }))}
          >
            {t("engine.save")}
          </Btn>
        </div>
      </div>

      {/* HuggingFace indirme */}
      <div className="motor-kart">
        <b>{t("engine.hfTitle")}</b>
        <p className="grup-not">{t("engine.hfHint")}</p>
        <div className="motor-hf-satir">
          <Input value={repo} spellCheck={false} onChange={(e) => { setRepo(e.target.value); setDosyalar([]); }} placeholder="sahip/model-GGUF" />
          <Btn variant="default" size="sm" disabled={mesgul !== "" || indirme?.aktif} onClick={() => void dosyaGetir()}>
            {t("engine.hfFiles")}
          </Btn>
          <Btn
            variant="primary"
            size="sm"
            disabled={mesgul !== "" || indirme?.aktif}
            onClick={() => void calistir("download", () => engineApi.indir(gateway, repo))}
          >
            {t("engine.download")}
          </Btn>
        </div>

        <div className="motor-hf-satir">
          <Input value={arama} spellCheck={false} onChange={(e) => setArama(e.target.value)} placeholder={t("engine.hfSearchPlaceholder")} />
          <Btn variant="ghost" size="sm" disabled={!arama.trim() || mesgul !== ""} onClick={() => void ara()}>
            {t("engine.hfSearch")}
          </Btn>
        </div>

        {aramaSonuc.length > 0 && (
          <div className="motor-dosyalar">
            {aramaSonuc.map((x) => (
              <button key={x.id} type="button" className="motor-dosya" onClick={() => { setRepo(x.id); setDosyalar([]); }} title={t("engine.hfUse")}>
                <span className="mono">{x.id}</span>
                <small>↓ {x.downloads}</small>
              </button>
            ))}
          </div>
        )}

        {dosyalar.length > 0 && (
          <div className="motor-dosyalar">
            {dosyalar.map((f) => (
              <div key={f.path} className="motor-dosya">
                <span className="mono">{f.path}</span>
                <small>{mb(f.size)}</small>
                <Btn
                  variant="ghost"
                  size="sm"
                  disabled={indirme?.aktif || mesgul !== ""}
                  onClick={() => void calistir("download-file", () => engineApi.indir(gateway, repo, f.path))}
                >
                  {t("engine.download")}
                </Btn>
              </div>
            ))}
          </div>
        )}

        {indirme && indirme.durum !== "bos" && (
          <div className="motor-ilerleme">
            {indirme.aktif ? (
              <>
                <div className="motor-bar">
                  <span style={{ width: yuzde(indirme.total ? indirme.bytes / indirme.total : 0) }} />
                </div>
                <span className="mono">
                  {yuzde(indirme.total ? indirme.bytes / indirme.total : 0)} · {mb(indirme.bytes)} / {mb(indirme.total)} · {mb(indirme.hiz)}/sn
                </span>
                <Btn variant="ghost" size="sm" onClick={() => void calistir("cancel", () => engineApi.indirIptal(gateway))}>
                  {t("engine.cancel")}
                </Btn>
              </>
            ) : indirme.durum === "bitti" ? (
              <span className="test-not iyi">{t("engine.downloadDone")}: {indirme.yol}</span>
            ) : indirme.durum === "hata" ? (
              <span className="test-not kotu">{indirme.hata ?? t("engine.error")}</span>
            ) : (
              <span className="grup-not">{t("engine.cancelled")}</span>
            )}
          </div>
        )}
      </div>

      {/* Motor logu */}
      {durum && durum.loglar.length > 0 && (
        <details className="motor-log">
          <summary>{t("engine.logs")}</summary>
          <pre>{durum.loglar.slice(-15).join("\n")}</pre>
        </details>
      )}
    </div>
  );
}
