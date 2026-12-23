use sakai_core::capture::{build_args, parse_devices, stream_target, CaptureConfig, CaptureMode, DeviceList};
use std::path::Path;

#[test]
fn parses_dshow_devices() {
    let output = r#"
[in#0 @ 000] "Logi C270 HD WebCam" (video)
[in#0 @ 000]   Alternative name "@device_pnp_\\?\usb"
[in#0 @ 000] "Mikrofon (Realtek(R) Audio)" (audio)
[in#0 @ 000] "Logi C270 HD WebCam" (video)
"#;
    assert_eq!(
        parse_devices(output),
        DeviceList {
            cameras: vec!["Logi C270 HD WebCam".into()],
            mics: vec!["Mikrofon (Realtek(R) Audio)".into()],
        }
    );
}

#[test]
fn builds_camera_plus_screen_composite_without_gap() {
    let cfg = CaptureConfig {
        mode: Some(CaptureMode::Record),
        camera: "Cam".into(),
        mic: "Mic".into(),
        mirror: true,
        ..Default::default()
    };
    let plan = build_args(&cfg, Path::new("C:/tmp/rec"), "20260101-120000").unwrap();
    let graph = &plan.args[plan.args.iter().position(|arg| arg == "-filter_complex").unwrap() + 1];
    assert!(graph.contains("scale=480:720"));
    assert!(graph.contains("crop=480:720,hflip"));
    assert!(graph.contains("scale=1280:720"));
    assert!(graph.contains("hstack=inputs=2"));
    assert!(!graph.contains("pad="));
    assert!(plan.file.ends_with("sakai-20260101-120000.mp4"));
    assert_eq!(plan.args.last().unwrap(), &plan.file);
}

#[test]
fn screen_only_has_no_camera_chain() {
    let cfg = CaptureConfig { mode: Some(CaptureMode::Record), ..Default::default() };
    let plan = build_args(&cfg, Path::new("C:/tmp"), "t").unwrap();
    let graph = &plan.args[plan.args.iter().position(|arg| arg == "-filter_complex").unwrap() + 1];
    assert!(graph.contains("scale=1280:720"));
    assert!(!graph.contains("hstack"));
    assert!(!plan.args.iter().any(|arg| arg == "-c:a"));
}

#[test]
fn normalizes_twitch_and_kick_ingest_urls() {
    let host = "rtmps://fa723fc1b171.global-contribute.live-video.net";
    let expected = format!("{host}:443/app/sk_test");
    for (url, key) in [
        (format!("{host}/"), "sk_test"),
        (format!("{host}/app/"), "sk_test"),
        (format!("{host}/app"), "sk_test"),
        (format!("{host}/sk_test"), ""),
        (format!("{host}/app/sk_test"), ""),
    ] {
        assert_eq!(stream_target(&url, key).unwrap(), expected);
    }
    assert_eq!(stream_target("rtmps://live.example.com/app/", "abc").unwrap(), "rtmps://live.example.com/app/abc");
    assert!(stream_target("https://example.com", "").is_err());
}

#[test]
fn stream_adds_silent_stereo_audio_and_rtmp_live_flag() {
    let cfg = CaptureConfig {
        mode: Some(CaptureMode::Stream),
        url: "rtmps://live.example.com/app/".into(),
        key: "abc".into(),
        ..Default::default()
    };
    let plan = build_args(&cfg, Path::new("C:/tmp"), "t").unwrap();
    assert!(plan.args.iter().any(|arg| arg == "anullsrc=channel_layout=stereo:sample_rate=48000"));
    assert!(plan.args.iter().any(|arg| arg == "-rtmp_live"));
    assert_eq!(plan.file, "rtmps://live.example.com/app/abc");
    assert_eq!(&plan.args[plan.args.len() - 2..], &["flv".to_string(), plan.file.clone()]);

    let srt = build_args(
        &CaptureConfig { mode: Some(CaptureMode::Stream), url: "srt://host:9000?mode=caller".into(), ..Default::default() },
        Path::new("C:/tmp"),
        "t",
    )
    .unwrap();
    assert!(!srt.args.iter().any(|arg| arg == "-rtmp_live"));
    assert_eq!(&srt.args[srt.args.len() - 2..], &["mpegts".to_string(), "srt://host:9000?mode=caller".to_string()]);
}
