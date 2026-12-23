// capture.cjs - ekran kaydi + canli yayin icin ffmpeg argumanlari (saf yardimcilar).

/** ffmpeg -list_devices ciktisindan kamera ve mikrofon adlarini ayirir. */
function cihazlariAyristir(metin) {
  const kameralar = [];
  const mikrofonlar = [];
  const re = /\]\s+"([^"]+)"\s+\((video|audio)\)/g;
  for (const m of String(metin ?? "").matchAll(re)) {
    const ad = m[1];
    const tip = m[2];
    if (tip === "video" && !kameralar.includes(ad)) kameralar.push(ad);
    if (tip === "audio" && !mikrofonlar.includes(ad)) mikrofonlar.push(ad);
  }
  return { cameras: kameralar, mics: mikrofonlar };
}

function zamanDamgasi(d) {
  const iki = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${iki(d.getMonth() + 1)}${iki(d.getDate())}-${iki(d.getHours())}${iki(d.getMinutes())}${iki(d.getSeconds())}`;
}

/** Yayin adresi + anahtari birlestirir. Twitch/Kick (live-video.net) baglanti adresleri /app/<anahtar> bekler. */
function yayinHedefi(url, key) {
  const hamUrl = String(url ?? "").trim();
  const hamKey = String(key ?? "").trim();
  if (!/^(rtmps?|srt):\/\//i.test(hamUrl)) {
    throw new Error("Yayın adresi rtmp://, rtmps:// veya srt:// ile başlamalı");
  }
  if (/^srt:/i.test(hamUrl)) {
    return hamKey ? `${hamUrl.replace(/\/+$/, "")}/${hamKey}` : hamUrl;
  }
  const m = /^(rtmps?):\/\/([^/?#]+)([^?#]*)/i.exec(hamUrl);
  if (!m) return hamKey ? `${hamUrl.replace(/\/+$/, "")}/${hamKey}` : hamUrl;
  const proto = m[1].toLowerCase();
  const authority = m[2];
  const path = (m[3] || "").replace(/\/+$/, "");
  const host = authority.replace(/:\d+$/, "").toLowerCase();
  const twitch = host === "live-api-s.twitch.com" || /(^|\.)live-video\.net$/.test(host) || /(^|\.)twitch\.tv$/.test(host);
  if (!twitch) return hamKey ? `${hamUrl.replace(/\/+$/, "")}/${hamKey}` : hamUrl;
  const port = proto === "rtmps" && !/:\d+$/.test(authority) ? ":443" : "";
  const base = `${proto}://${authority}${port}`;
  const parcalar = path.split("/").filter(Boolean);
  let stream = hamKey;
  if (parcalar[0] === "app") {
    if (!stream && parcalar.length > 1) stream = parcalar.slice(1).join("/");
  } else if (parcalar.length > 0 && !stream) {
    stream = parcalar.join("/");
  }
  return stream ? `${base}/app/${stream}` : `${base}/app/`;
}

/**
 * Kayit veya yayin icin ffmpeg komutunu kurar.
 * Kamera varsa solda dikey 2:3 (480x720), sagda ekran (1280x720) -> toplam 1760x720 (22:9), aralarinda bosluk yok.
 * Kamera yoksa ekran tek basina 16:9 (1280x720).
 */
function argumanlariKur(cfg, kayitDir) {
  const kamera = String(cfg?.camera ?? "").trim();
  const mic = String(cfg?.mic ?? "").trim();
  const aynala = cfg?.mirror === true;
  const mod = cfg?.mode === "stream" ? "stream" : "record";
  const args = ["-hide_banner", "-loglevel", "warning", "-y"];
  let idx = 0;
  let camIdx = -1;
  let scrIdx = -1;
  let micIdx = -1;

  if (kamera) {
    args.push("-f", "dshow", "-rtbufsize", "64M", "-i", `video=${kamera}`);
    camIdx = idx++;
  }
  args.push("-f", "gdigrab", "-framerate", "30", "-draw_mouse", "1", "-i", "desktop");
  scrIdx = idx++;
  if (mic) {
    args.push("-f", "dshow", "-rtbufsize", "32M", "-i", `audio=${mic}`);
    micIdx = idx++;
  } else if (mod === "stream") {
    // Yayinda mikrofon yoksa sessiz stereo/48k ses ekle (Kick/Twitch uyumlulugu).
    args.push("-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000");
    micIdx = idx++;
  }

  let graph;
  if (camIdx >= 0) {
    graph =
      `[${camIdx}:v]scale=480:720:force_original_aspect_ratio=increase,crop=480:720${aynala ? ",hflip" : ""},setsar=1,fps=30[cam];` +
      `[${scrIdx}:v]split=2[scr0][scr1];` +
      `[scr0]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,boxblur=20:2[scrb];` +
      `[scr1]scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2[scrf];` +
      `[scrb][scrf]overlay=(W-w)/2:(H-h)/2,setsar=1,fps=30[scr];` +
      `[cam][scr]hstack=inputs=2[v]`;
  } else {
    graph =
      `[${scrIdx}:v]split=2[scr0][scr1];` +
      `[scr0]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,boxblur=20:2[scrb];` +
      `[scr1]scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2[scrf];` +
      `[scrb][scrf]overlay=(W-w)/2:(H-h)/2,setsar=1,fps=30[v]`;
  }

  args.push("-filter_complex", graph, "-map", "[v]");
  if (micIdx >= 0) args.push("-map", `${micIdx}:a:0`);
  args.push("-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-r", "30", "-g", "60");
  if (micIdx >= 0) args.push("-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-ac", "2");

  if (mod === "stream") {
    const hedef = yayinHedefi(cfg?.url, cfg?.key);
    const srt = /^srt:/i.test(hedef);
    args.push(
      "-b:v",
      "3500k",
      "-maxrate",
      "3500k",
      "-bufsize",
      "7000k",
      "-tune",
      "zerolatency",
    );
    if (!srt) args.push("-rtmp_live", "live");
    args.push("-f", srt ? "mpegts" : "flv", hedef);
    return { args, file: hedef, mode: mod };
  }

  const dosya = `${String(kayitDir).replace(/[\\/]+$/, "")}/sakai-${zamanDamgasi(new Date())}.mp4`;
  args.push("-crf", "23", "-movflags", "+faststart", dosya);
  return { args, file: dosya, mode: mod };
}

module.exports = { cihazlariAyristir, argumanlariKur, yayinHedefi };
