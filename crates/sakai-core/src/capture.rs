//! FFmpeg argument construction and stream-target normalization for Capture.

use std::path::Path;

use serde::{Deserialize, Serialize};

pub const CAMERA_WIDTH: u32 = 480;
pub const CAMERA_HEIGHT: u32 = 720;
pub const SCREEN_WIDTH: u32 = 1280;
pub const SCREEN_HEIGHT: u32 = 720;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CaptureMode {
    Record,
    Stream,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct CaptureConfig {
    pub mode: Option<CaptureMode>,
    pub camera: String,
    pub mic: String,
    pub url: String,
    pub key: String,
    pub mirror: bool,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceList {
    pub cameras: Vec<String>,
    pub mics: Vec<String>,
}

/// Parse `ffmpeg -list_devices true -f dshow -i dummy` output into camera/microphone names.
pub fn parse_devices(output: &str) -> DeviceList {
    let mut list = DeviceList::default();
    for line in output.lines() {
        let Some(rest) = line.split_once("] ") else { continue };
        let rest = rest.1.trim();
        let Some(name_start) = rest.find('"') else { continue };
        let Some(name_end) = rest[name_start + 1..].find('"') else { continue };
        let name = &rest[name_start + 1..name_start + 1 + name_end];
        let tail = &rest[name_start + 1 + name_end + 1..];
        let kind = tail.trim().trim_start_matches('(').trim_end_matches(')');
        if kind == "video" && !list.cameras.iter().any(|item| item == name) {
            list.cameras.push(name.to_string());
        } else if kind == "audio" && !list.mics.iter().any(|item| item == name) {
            list.mics.push(name.to_string());
        }
    }
    list
}

fn is_twitch_or_kick_host(host: &str) -> bool {
    let host = host.to_ascii_lowercase();
    host == "live-api-s.twitch.com"
        || host == "live-video.net"
        || host.ends_with(".live-video.net")
        || host == "twitch.tv"
        || host.ends_with(".twitch.tv")
}

/// Build the final stream target from a server URL and optional stream key.
/// Twitch/Kick ingest hosts are normalized to `rtmps://host:443/app/<key>`.
pub fn stream_target(url: &str, key: &str) -> Result<String, String> {
    let url = url.trim();
    let key = key.trim();
    let lower = url.to_ascii_lowercase();
    if !(lower.starts_with("rtmp://") || lower.starts_with("rtmps://") || lower.starts_with("srt://")) {
        return Err("stream URL must start with rtmp://, rtmps:// or srt://".into());
    }
    if lower.starts_with("srt://") {
        return Ok(if key.is_empty() {
            url.to_string()
        } else {
            format!("{}/{}", url.trim_end_matches('/'), key)
        });
    }
    let after_scheme = url.split_once("://").map(|(_, rest)| rest).unwrap_or(url);
    let (authority, raw_path) = match after_scheme.find('/') {
        Some(index) => (&after_scheme[..index], &after_scheme[index..]),
        None => (after_scheme, ""),
    };
    let path = raw_path.trim_end_matches('/');
    let host_without_port = authority.rsplit_once(':').map(|(host, _)| host).unwrap_or(authority);
    if !is_twitch_or_kick_host(host_without_port) {
        return Ok(if key.is_empty() {
            url.to_string()
        } else {
            format!("{}/{}", url.trim_end_matches('/'), key)
        });
    }
    let scheme = if lower.starts_with("rtmps://") { "rtmps" } else { "rtmp" };
    let port = if scheme == "rtmps" && !authority.contains(':') { ":443" } else { "" };
    let base = format!("{scheme}://{authority}{port}");
    let parts: Vec<&str> = path.split('/').filter(|part| !part.is_empty()).collect();
    let mut stream = key.to_string();
    if parts.first() == Some(&"app") {
        if stream.is_empty() && parts.len() > 1 {
            stream = parts[1..].join("/");
        }
    } else if !parts.is_empty() && stream.is_empty() {
        stream = parts.join("/");
    }
    Ok(if stream.is_empty() {
        format!("{base}/app/")
    } else {
        format!("{base}/app/{stream}")
    })
}

pub struct CapturePlan {
    pub args: Vec<String>,
    pub file: String,
}

/// Build FFmpeg arguments for recording or live streaming.
/// Layout with camera: 480x720 camera + 1280x720 screen side by side (no gap); otherwise 1280x720 screen only.
pub fn build_args(cfg: &CaptureConfig, output_dir: &Path, timestamp: &str) -> Result<CapturePlan, String> {
    let mode = cfg.mode.unwrap_or(CaptureMode::Record);
    let camera = cfg.camera.trim();
    let mic = cfg.mic.trim();
    let mirror = cfg.mirror;
    let mut args: Vec<String> = vec!["-hide_banner", "-loglevel", "warning", "-y"]
        .into_iter()
        .map(String::from)
        .collect();

    let mut camera_index: Option<usize> = None;
    let screen_index: usize;
    let mut mic_index: Option<usize> = None;
    let mut next_index = 0usize;

    if !camera.is_empty() {
        args.extend(["-f".into(), "dshow".into(), "-rtbufsize".into(), "64M".into(), "-i".into(), format!("video={camera}")]);
        camera_index = Some(next_index);
        next_index += 1;
    }
    args.extend([
        "-f".into(),
        "gdigrab".into(),
        "-framerate".into(),
        "30".into(),
        "-draw_mouse".into(),
        "1".into(),
        "-i".into(),
        "desktop".into(),
    ]);
    screen_index = next_index;
    next_index += 1;

    if !mic.is_empty() {
        args.extend(["-f".into(), "dshow".into(), "-rtbufsize".into(), "32M".into(), "-i".into(), format!("audio={mic}")]);
        mic_index = Some(next_index);
        next_index += 1;
    } else if mode == CaptureMode::Stream {
        args.extend([
            "-f".into(),
            "lavfi".into(),
            "-i".into(),
            "anullsrc=channel_layout=stereo:sample_rate=48000".into(),
        ]);
        mic_index = Some(next_index);
        next_index += 1;
    }
    let _ = next_index;

    let camera_chain = |index: usize| {
        format!(
            "[{index}:v]scale={CAMERA_WIDTH}:{CAMERA_HEIGHT}:force_original_aspect_ratio=increase,crop={CAMERA_WIDTH}:{CAMERA_HEIGHT}{},setsar=1,fps=30[cam];",
            if mirror { ",hflip" } else { "" }
        )
    };
    let screen_prefix = format!("[{screen_index}:v]split=2[scr0][scr1];");
    let screen_main = format!(
        "[scr0]scale={SCREEN_WIDTH}:{SCREEN_HEIGHT}:force_original_aspect_ratio=increase,crop={SCREEN_WIDTH}:{SCREEN_HEIGHT},boxblur=20:2[scrb];[scr1]scale={SCREEN_WIDTH}:{SCREEN_HEIGHT}:force_original_aspect_ratio=decrease:force_divisible_by=2[scrf];[scrb][scrf]overlay=(W-w)/2:(H-h)/2,setsar=1,fps=30"
    );
    let graph = match camera_index {
        Some(index) => format!("{}{}{}[scr];[cam][scr]hstack=inputs=2[v]", camera_chain(index), screen_prefix, screen_main),
        None => format!("{}{}[v]", screen_prefix, screen_main),
    };

    args.extend(["-filter_complex".into(), graph, "-map".into(), "[v]".into()]);
    if let Some(index) = mic_index {
        args.extend(["-map".into(), format!("{index}:a:0")]);
    }
    args.extend(
        ["-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-r", "30", "-g", "60"]
            .into_iter()
            .map(String::from),
    );
    if mic_index.is_some() {
        args.extend(
            ["-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-ac", "2"]
                .into_iter()
                .map(String::from),
        );
    }

    match mode {
        CaptureMode::Stream => {
            let target = stream_target(&cfg.url, &cfg.key)?;
            let is_srt = target.to_ascii_lowercase().starts_with("srt://");
            args.extend(
                ["-b:v", "3500k", "-maxrate", "3500k", "-bufsize", "7000k", "-tune", "zerolatency"]
                    .into_iter()
                    .map(String::from),
            );
            if !is_srt {
                args.extend(["-rtmp_live".into(), "live".into()]);
            }
            args.extend(["-f".into(), if is_srt { "mpegts".into() } else { "flv".into() }, target.clone()]);
            Ok(CapturePlan { args, file: target })
        }
        CaptureMode::Record => {
            let file = format!(
                "{}/sakai-{timestamp}.mp4",
                output_dir.to_string_lossy().replace('\\', "/").trim_end_matches('/')
            );
            args.extend(["-crf".into(), "23".into(), "-movflags".into(), "+faststart".into(), file.clone()]);
            Ok(CapturePlan { args, file })
        }
    }
}
