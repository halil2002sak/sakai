import { describe, expect, test } from "bun:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { cihazlariAyristir, argumanlariKur } = require("../apps/desktop/electron/capture.cjs") as {
  cihazlariAyristir: (metin: string) => { cameras: string[]; mics: string[] };
  argumanlariKur: (
    cfg: { mode?: string; camera?: string; mic?: string; url?: string; key?: string; mirror?: boolean },
    kayitDir: string,
  ) => { args: string[]; file: string; mode: string };
};

describe("capture ffmpeg", () => {
  test("parses video and audio devices from ffmpeg list_devices output", () => {
    const metin = `
[in#0 @ 000] "Logi C270 HD WebCam" (video)
[in#0 @ 000]   Alternative name "@device_pnp_\\?\\usb#vid_046d"
[in#0 @ 000] "Meld Studio Virtual Camera" (none)
[in#0 @ 000] "Mikrofon (Realtek(R) Audio)" (audio)
[in#0 @ 000] "Logi C270 HD WebCam" (video)
`;
    expect(cihazlariAyristir(metin)).toEqual({
      cameras: ["Logi C270 HD WebCam"],
      mics: ["Mikrofon (Realtek(R) Audio)"],
    });
  });

  test("builds 22:9 camera + screen composite with no gap", () => {
    const plan = argumanlariKur(
      { mode: "record", camera: "Cam", mic: "Mic" },
      "C:/tmp/rec",
    );
    expect(plan.mode).toBe("record");
    expect(plan.file).toMatch(/sakai-\d{8}-\d{6}\.mp4$/);
    const graph = plan.args[plan.args.indexOf("-filter_complex") + 1]!;
    expect(graph).toContain("scale=480:720");
    expect(graph).toContain("scale=1280:720");
    expect(graph).toContain("hstack=inputs=2");
    expect(graph).not.toContain("pad=");
    expect(plan.args).toContain("video=Cam");
    expect(plan.args).toContain("audio=Mic");
    expect(plan.args[plan.args.length - 1]).toBe(plan.file);
  });

  test("mirror option flips the camera horizontally", () => {
    const mirror = argumanlariKur({ mode: "record", camera: "Cam", mirror: true }, "C:/tmp/rec");
    expect(mirror.args[mirror.args.indexOf("-filter_complex") + 1]).toContain("crop=480:720,hflip");
    const normal = argumanlariKur({ mode: "record", camera: "Cam" }, "C:/tmp/rec");
    expect(normal.args[normal.args.indexOf("-filter_complex") + 1]).not.toContain("hflip");
  });

  test("screen-only fallback uses 16:9", () => {
    const plan = argumanlariKur({ mode: "record" }, "C:/tmp/rec");
    const graph = plan.args[plan.args.indexOf("-filter_complex") + 1]!;
    expect(graph).toContain("scale=1280:720");
    expect(graph).not.toContain("hstack");
    expect(plan.args).not.toContain("-c:a");
  });

  test("stream combines server URL and key for rtmp or srt", () => {
    const rtmp = argumanlariKur({ mode: "stream", url: "rtmps://live.example.com/app/", key: "abc" }, "C:/tmp");
    expect(rtmp.file).toBe("rtmps://live.example.com/app/abc");
    expect(rtmp.args.slice(-2)).toEqual(["flv", "rtmps://live.example.com/app/abc"]);
    const srt = argumanlariKur({ mode: "stream", url: "srt://host:9000?mode=caller" }, "C:/tmp");
    expect(srt.args.slice(-2)).toEqual(["mpegts", "srt://host:9000?mode=caller"]);
    expect(() => argumanlariKur({ mode: "stream", url: "https://example.com" }, "C:/tmp")).toThrow();
  });

  test("normalizes Twitch ingest URLs to /app/<stream-key> over rtmps 443", () => {
    const host = "rtmps://fa723fc1b171.global-contribute.live-video.net";
    const beklenen = `${host}:443/app/sk_test`;
    for (const cfg of [
      { url: `${host}/`, key: "sk_test" },
      { url: `${host}/app/`, key: "sk_test" },
      { url: `${host}/app`, key: "sk_test" },
      { url: `${host}/sk_test` },
      { url: `${host}/app/sk_test` },
    ]) {
      expect(argumanlariKur({ mode: "stream", ...cfg }, "C:/tmp").file).toBe(beklenen);
    }
    expect(argumanlariKur({ mode: "stream", url: "rtmps://live-api-s.twitch.com", key: "live_x" }, "C:/tmp").file).toBe(
      "rtmps://live-api-s.twitch.com:443/app/live_x",
    );
  });

  test("stream adds silent stereo 48k audio when no mic and live rtmp flag", () => {
    const plan = argumanlariKur({ mode: "stream", url: "rtmps://live.example.com/app/", key: "abc" }, "C:/tmp");
    expect(plan.args).toContain("anullsrc=channel_layout=stereo:sample_rate=48000");
    expect(plan.args).toContain("-rtmp_live");
    expect(plan.args.slice(plan.args.indexOf("-c:a"), plan.args.indexOf("-c:a") + 6)).toEqual([
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-ar",
      "48000",
    ]);
    expect(plan.args).toContain("-ac");
    const srt = argumanlariKur({ mode: "stream", url: "srt://host:9000?mode=caller" }, "C:/tmp");
    expect(srt.args).not.toContain("-rtmp_live");
    expect(srt.args.slice(-2)).toEqual(["mpegts", "srt://host:9000?mode=caller"]);
  });
});
