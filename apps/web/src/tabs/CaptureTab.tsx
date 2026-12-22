// tabs/CaptureTab.tsx - ekran kaydi ve canli yayin (FFmpeg sidecar): solda dikey kamera, sagda ekran.
import { useEffect, useRef, useState } from "react";
import {
  CameraIcon,
  CameraOffIcon,
  FolderOpenIcon,
  MicIcon,
  MicOffIcon,
  MonitorIcon,
  RotateCwIcon,
  SquareIcon,
  VideoIcon,
} from "monocolor/react";
import { winApi, type CaptureState } from "../win";
import { Btn, Input, Secim, Segmented, Switch } from "../ui";

const KAM_YOK = "__none__";
const MIC_YOK = "__none__";
const ILK_DURUM: CaptureState = { active: false, mode: null, startedAt: 0, file: "", error: "" };

function dosyaAdi(p: string): string {
  return p.split(/[\\/]/).filter(Boolean).pop() ?? p;
}

function sureYaz(saniye: number): string {
  const s = Math.max(0, Math.floor(saniye));
  const sa = Math.floor(s / 3600);
  const dk = Math.floor((s % 3600) / 60);
  const sn = s % 60;
  const iki = (n: number) => String(n).padStart(2, "0");
  return sa > 0 ? `${sa}:${iki(dk)}:${iki(sn)}` : `${iki(dk)}:${iki(sn)}`;
}

function normAd(s: string): string {
  return s
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function CaptureTab(props: { t: (k: string) => string; aktif: boolean }) {
  const { t } = props;
  const api = winApi()?.capture;
  const [cihazlar, setCihazlar] = useState<{ cameras: string[]; mics: string[]; error?: string }>({ cameras: [], mics: [] });
  const [cihazHazir, setCihazHazir] = useState(false);
  const [cihazYukleniyor, setCihazYukleniyor] = useState(false);
  const [kam, setKam] = useState(() => localStorage.getItem("sakai_cap_camera") ?? "");
  const [mic, setMic] = useState(() => localStorage.getItem("sakai_cap_mic") ?? "");
  const [mod, setMod] = useState<"record" | "stream">(() =>
    localStorage.getItem("sakai_cap_mode") === "stream" ? "stream" : "record",
  );
  const [url, setUrl] = useState(() => localStorage.getItem("sakai_cap_url") ?? "");
  const [key, setKey] = useState(() => localStorage.getItem("sakai_cap_key") ?? "");
  const [ayna, setAyna] = useState(() => localStorage.getItem("sakai_cap_mirror") !== "0");
  const [durum, setDurum] = useState<CaptureState>(ILK_DURUM);
  const [hata, setHata] = useState("");
  const [ekranlar, setEkranlar] = useState<{ id: string; name: string; thumbnail: string }[]>([]);
  const [kameraHata, setKameraHata] = useState(false);
  const [simdi, setSimdi] = useState(() => Date.now());
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const aktifRef = useRef(false);
  aktifRef.current = durum.active;
  const kameraDurdurRef = useRef<(() => void) | null>(null);

  async function cihazlariYukle() {
    if (!api) return;
    setCihazYukleniyor(true);
    try {
      const c = await api.devices();
      setCihazlar(c);
    } catch (e) {
      setCihazlar({ cameras: [], mics: [], error: (e as Error).message });
    }
    setCihazHazir(true);
    setCihazYukleniyor(false);
  }

  useEffect(() => {
    void cihazlariYukle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!cihazHazir) return;
    setKam((eski) => {
      if (eski === KAM_YOK) return eski;
      if (eski && cihazlar.cameras.includes(eski)) return eski;
      return cihazlar.cameras[0] ?? KAM_YOK;
    });
    setMic((eski) => {
      if (eski === MIC_YOK) return eski;
      if (eski && cihazlar.mics.includes(eski)) return eski;
      return cihazlar.mics[0] ?? MIC_YOK;
    });
  }, [cihazlar, cihazHazir]);

  useEffect(() => {
    localStorage.setItem("sakai_cap_camera", kam);
  }, [kam]);
  useEffect(() => {
    localStorage.setItem("sakai_cap_mic", mic);
  }, [mic]);
  useEffect(() => {
    localStorage.setItem("sakai_cap_mode", mod);
  }, [mod]);
  useEffect(() => {
    localStorage.setItem("sakai_cap_url", url);
  }, [url]);
  useEffect(() => {
    localStorage.setItem("sakai_cap_key", key);
  }, [key]);
  useEffect(() => {
    localStorage.setItem("sakai_cap_mirror", ayna ? "1" : "0");
  }, [ayna]);

  // ana surec durumu
  useEffect(() => {
    if (!api) return;
    let iptal = false;
    void api
      .state()
      .then((s) => {
        if (!iptal) setDurum(s);
      })
      .catch(() => {});
    const off = api.onState((s) => setDurum(s));
    return () => {
      iptal = true;
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (durum.active) setHata("");
  }, [durum.active]);

  // Pane kapanirsa arkada kalmasin: aktif kayit/yayini durdur.
  useEffect(() => {
    return () => {
      if (aktifRef.current) void api?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // sure sayaci
  useEffect(() => {
    if (!durum.active) return;
    setSimdi(Date.now());
    const id = window.setInterval(() => setSimdi(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [durum.active]);
  const sure = durum.active && durum.startedAt ? (simdi - durum.startedAt) / 1000 : 0;

  // ekran onizleme kareleri (yalnizca bos ve gorunurken)
  useEffect(() => {
    if (!api || !props.aktif || durum.active) return;
    let iptal = false;
    const yukle = async () => {
      try {
        const k = await api.screens();
        if (!iptal) setEkranlar(k);
      } catch {
        /* onizleme opsiyonel */
      }
    };
    void yukle();
    const id = window.setInterval(() => void yukle(), 1800);
    return () => {
      iptal = true;
      window.clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.aktif, durum.active]);

  // kamera onizlemesi (kayit/yayin sirasinda kapatilir, ffmpeg cihazi kullanabilsin)
  useEffect(() => {
    if (!props.aktif || durum.active || kam === KAM_YOK) {
      setKameraHata(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setKameraHata(true);
      return;
    }
    let iptal = false;
    let stream: MediaStream | null = null;
    const kapat = () => {
      iptal = true;
      stream?.getTracks().forEach((tr) => tr.stop());
      stream = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    };
    kameraDurdurRef.current = kapat;
    setKameraHata(false);
    void (async () => {
      try {
        let deviceId: string | undefined;
        try {
          const cihazListe = await navigator.mediaDevices.enumerateDevices();
          const hedefAd = normAd(kam);
          const eslesme = cihazListe.find((d) => {
            if (d.kind !== "videoinput" || !d.label) return false;
            const ad = normAd(d.label);
            return ad === hedefAd || ad.includes(hedefAd) || hedefAd.includes(ad);
          });
          deviceId = eslesme?.deviceId || undefined;
        } catch {
          /* ad eslesmezse varsayilan kamera */
        }
        const s = await navigator.mediaDevices.getUserMedia({
          video: deviceId
            ? { deviceId: { exact: deviceId }, width: { ideal: 720 }, height: { ideal: 1280 } }
            : { width: { ideal: 720 }, height: { ideal: 1280 } },
          audio: false,
        });
        if (iptal) {
          s.getTracks().forEach((tr) => tr.stop());
          return;
        }
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        if (!iptal) setKameraHata(true);
      }
    })();
    return () => {
      kapat();
      if (kameraDurdurRef.current === kapat) kameraDurdurRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.aktif, durum.active, kam]);

  async function baslat() {
    if (!api) return;
    setHata("");
    if (mod === "stream") {
      if (!/^(rtmps?|srt):\/\//i.test(url.trim())) {
        setHata(t("capture.needUrl"));
        return;
      }
    }
    // Onizleme kamerayi biraksin; DirectShow cihazi ffmpeg'e devretsin.
    kameraDurdurRef.current?.();
    await new Promise((r) => setTimeout(r, 250));
    const r = await api.start({
      mode: mod,
      camera: kam === KAM_YOK ? "" : kam,
      mic: mic === MIC_YOK ? "" : mic,
      url: url.trim(),
      key: key.trim(),
      mirror: ayna,
    });
    if (!r.ok) setHata(r.error || t("capture.error"));
  }

  async function durdur() {
    if (!api) return;
    await api.stop();
  }

  if (!api) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <VideoIcon size="lg" className="text-faint" />
        <p className="max-w-[300px] text-[12px] leading-relaxed text-muted">{t("capture.desktopOnly")}</p>
      </div>
    );
  }

  const kameraVar = kam !== KAM_YOK;
  const ekran = ekranlar[0];
  const aktif = durum.active;
  const gosterilenHata = durum.error || hata;
  const modEtiket = mod === "stream" ? t("capture.live") : t("capture.recording");
  const baslikEtiket = mod === "stream" ? t("capture.startStream") : t("capture.startRecord");

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-bg p-4">
      <div className="mx-auto flex w-full max-w-[1080px] flex-col gap-4">
        {/* onizleme: solda dikey kamera, sagda ekran, aralarinda bosluk yok */}
        <div
          className="relative w-full overflow-hidden rounded-xl border border-border bg-black-1"
          style={{ aspectRatio: kameraVar ? "1760 / 720" : "16 / 9" }}
        >
          <div
            className="grid h-full w-full"
            style={{ gridTemplateColumns: kameraVar ? "3fr 8fr" : "1fr" }}
          >
            {kameraVar && (
              <div className="relative h-full min-h-0 overflow-hidden bg-bg-2">
                {props.aktif && !aktif && !kameraHata ? (
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    className="size-full object-cover"
                    style={{ transform: ayna ? "scaleX(-1)" : undefined }}
                  />
                ) : (
                  <div className="flex size-full flex-col items-center justify-center gap-2 bg-surface-2 text-faint">
                    {kameraHata ? <CameraOffIcon size="lg" /> : <CameraIcon size="lg" />}
                    <span className="px-1 text-center text-[10px]">{t("capture.cameraPlaceholder")}</span>
                  </div>
                )}
              </div>
            )}
            <div className="relative h-full min-h-0 overflow-hidden bg-bg-2">
              {ekran?.thumbnail ? (
                <>
                  <img
                    src={ekran.thumbnail}
                    alt=""
                    draggable={false}
                    className="absolute inset-0 size-full scale-110 object-cover opacity-50 blur-xl"
                  />
                  <img
                    src={ekran.thumbnail}
                    alt={t("capture.screen")}
                    draggable={false}
                    className="relative size-full object-contain"
                  />
                </>
              ) : (
                <div className="flex size-full flex-col items-center justify-center gap-2 text-faint">
                  <MonitorIcon size="lg" />
                  <span className="text-[10px]">{t("capture.screenPlaceholder")}</span>
                </div>
              )}
            </div>
          </div>

          {aktif && (
            <div className="absolute left-3 top-3 flex items-center gap-2 rounded-md border border-border bg-surface/90 px-2.5 py-1 text-[10.5px] font-medium text-text">
              <span className={`size-1.5 rounded-full ${durum.mode === "stream" ? "bg-bad" : "bg-accent"}`} />
              <span>{modEtiket}</span>
              <span className="font-mono tabular-nums text-muted">{sureYaz(sure)}</span>
            </div>
          )}
          <div className="absolute bottom-3 right-3 rounded-md border border-border bg-surface/90 px-2 py-1 font-mono text-[10px] text-faint">
            {kameraVar ? "22:9 · 1760×720" : "16:9 · 1280×720"} · 30 fps
          </div>
        </div>

        {/* kontroller */}
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                {t("capture.mode")}
              </span>
              <Segmented
                size="sm"
                value={mod}
                disabled={aktif}
                options={[
                  { value: "record" as const, label: t("capture.record") },
                  { value: "stream" as const, label: t("capture.stream") },
                ]}
                onChange={setMod}
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 text-[11px] text-muted">
                <Switch checked={ayna} onChange={setAyna} disabled={aktif} label={t("capture.mirror")} />
                <span>{t("capture.mirror")}</span>
              </label>
              <span className="rounded-md border border-border bg-bg-2 px-2 py-1 font-mono text-[10.5px] text-muted">
                {t("capture.quality")}
              </span>
              <button
                type="button"
                title={t("capture.refresh")}
                aria-label={t("capture.refresh")}
                disabled={cihazYukleniyor || aktif}
                onClick={() => void cihazlariYukle()}
                className="grid size-7 place-items-center rounded-md border border-border bg-surface text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:pointer-events-none disabled:opacity-40"
              >
                <RotateCwIcon size="xs" />
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                <CameraIcon size="xs" />
                {t("capture.camera")}
              </span>
              <Secim
                value={kam || KAM_YOK}
                disabled={aktif}
                options={[
                  ...cihazlar.cameras.map((c) => ({ value: c, label: c })),
                  { value: KAM_YOK, label: t("capture.noCamera") },
                ]}
                onChange={setKam}
                title={t("capture.camera")}
                label={t("capture.camera")}
                className="w-full"
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                {mic === MIC_YOK ? <MicOffIcon size="xs" /> : <MicIcon size="xs" />}
                {t("capture.mic")}
              </span>
              <Secim
                value={mic || MIC_YOK}
                disabled={aktif}
                options={[
                  ...cihazlar.mics.map((m) => ({ value: m, label: m })),
                  { value: MIC_YOK, label: t("capture.micOff") },
                ]}
                onChange={setMic}
                title={t("capture.mic")}
                label={t("capture.mic")}
                className="w-full"
              />
            </label>
          </div>

          {mod === "stream" && (
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,260px)]">
              <label className="flex min-w-0 flex-col gap-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                  {t("capture.server")}
                </span>
                <Input
                  value={url}
                  disabled={aktif}
                  spellCheck={false}
                  placeholder={t("capture.urlPlaceholder")}
                  onChange={(e) => setUrl(e.target.value)}
                />
              </label>
              <label className="flex min-w-0 flex-col gap-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                  {t("capture.streamKey")}
                </span>
                <Input
                  type="password"
                  value={key}
                  disabled={aktif}
                  spellCheck={false}
                  autoComplete="off"
                  placeholder={t("capture.keyHint")}
                  onChange={(e) => setKey(e.target.value)}
                />
              </label>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-3">
            {aktif ? (
              <Btn variant="danger" size="md" className="min-w-[128px] gap-2" onClick={() => void durdur()}>
                <SquareIcon size="sm" />
                <span>{t("capture.stop")}</span>
              </Btn>
            ) : (
              <Btn variant="primary" size="md" className="min-w-[128px] gap-2" onClick={() => void baslat()}>
                <VideoIcon size="sm" />
                <span>{baslikEtiket}</span>
              </Btn>
            )}
            {aktif && (
              <span className="font-mono text-[12px] tabular-nums text-muted">{sureYaz(sure)}</span>
            )}
            {!aktif && durum.file && durum.mode === "record" && (
              <span className="min-w-0 max-w-[300px] truncate text-[11px] text-faint" title={durum.file}>
                {dosyaAdi(durum.file)}
              </span>
            )}
            <span className="flex-1" />
            <Btn variant="ghost" size="sm" onClick={() => void api.openFolder()}>
              <FolderOpenIcon size="sm" />
              <span>{t("capture.openFolder")}</span>
            </Btn>
          </div>

          {gosterilenHata && (
            <p className="whitespace-pre-wrap break-words rounded-lg border border-bad/30 bg-bad/10 px-3 py-2 text-[11px] leading-relaxed text-bad">
              {gosterilenHata}
            </p>
          )}
          <p className="text-[10.5px] leading-relaxed text-faint">{t("capture.streamHint")}</p>
        </div>
      </div>
    </div>
  );
}
