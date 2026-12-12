// sakai-shell: Rust pencere + WebView2 (arayuz HTML/CSS/JS ile)
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoop},
    window::WindowBuilder,
};
use wry::WebViewBuilder;

const SAYFA: &str = r#"<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
  :root {
    --bg: #050505; --panel: #0c0c0e; --panel2: #111114; --line: #1e1e22;
    --text: #ececef; --muted: #8b8b93; --faint: #5f5f68; --accent: #b9b9c2;
  }
  * { box-sizing: border-box; }
  html, body { height: 100%; margin: 0; }
  body {
    background: var(--bg); color: var(--text); overflow: hidden;
    font: 13px/1.55 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  header {
    display: flex; align-items: center; gap: 10px;
    padding: 8px 14px; border-bottom: 1px solid var(--line); background: #0a0a0b;
  }
  .mark { width: 22px; height: 22px; border-radius: 6px; background: var(--accent);
          color: #0a0a0b; display: grid; place-items: center; font-weight: 600; font-size: 12px; }
  .brand { font-weight: 600; font-size: 13px; }
  .ver { color: var(--faint); font-size: 9px; }
  .tab { margin-left: 12px; padding: 4px 10px; border: 1px solid var(--line); border-radius: 8px;
         background: var(--panel2); font-size: 11px; }
  .spacer { flex: 1; }
  .chip { padding: 4px 9px; border: 1px solid var(--line); border-radius: 8px;
          background: var(--panel2); font-size: 9.5px; color: var(--muted); }
  main { padding: 22px 26px; }
  h1 { font-size: 30px; margin: 0 0 2px; font-weight: 600; letter-spacing: -0.01em; }
  .sub { color: var(--muted); font-size: 12px; }
  .row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 20px; }
  .card { background: var(--panel); border: 1px solid var(--line); border-radius: 12px;
          padding: 13px 14px; box-shadow: 0 2px 14px rgba(0,0,0,.55); }
  .card b { display: block; font-size: 12.5px; font-weight: 600; }
  .card span { color: var(--muted); font-size: 10px; }
  .grid { display: grid; grid-template-columns: 1fr 280px; gap: 12px; margin-top: 18px; }
  .panel { background: var(--panel); border: 1px solid var(--line); border-radius: 12px;
           padding: 16px; box-shadow: 0 2px 14px rgba(0,0,0,.55); }
  .label { color: var(--faint); font-size: 8.5px; text-transform: uppercase; letter-spacing: .08em; }
  .kv { display: flex; justify-content: space-between; padding: 7px 0; border-bottom: 1px solid var(--line); font-size: 10.5px; }
  .kv:last-child { border-bottom: 0; }
  .kv span { color: var(--muted); }
  .status { position: fixed; left: 0; right: 0; bottom: 0; height: 26px; display: flex;
            align-items: center; gap: 8px; padding: 0 14px; border-top: 1px solid var(--line);
            background: #0a0a0b; color: var(--faint); font-size: 9.5px; }
  .dot { width: 6px; height: 6px; border-radius: 50%; background: #6fd08c; }
</style>
</head>
<body>
<header>
  <div class="mark">s</div>
  <div class="brand">sakai</div>
  <div class="ver">v1.0</div>
  <div class="tab">Home ×</div>
  <div class="spacer"></div>
  <div class="chip">● AUTO</div>
</header>
<main>
  <h1>Home</h1>
  <div class="sub">Local model workbench</div>
  <div class="row">
    <div class="card"><b>New chat</b><span>Start a conversation</span></div>
    <div class="card"><b>Files</b><span>Browse and edit</span></div>
    <div class="card"><b>Terminal</b><span>Run commands</span></div>
  </div>
  <div class="grid">
    <div class="panel">
      <div class="label">Recent chats</div>
      <div class="kv"><span>Kendini tek cumleyle tanit.</span><b>11:52</b></div>
      <div class="kv"><span>Bu arayuz nasil gorunuyor?</span><b>11:39</b></div>
      <div class="kv"><span>Write only a js code block</span><b>09:36</b></div>
    </div>
    <div class="panel">
      <div class="label">System</div>
      <div class="kv"><span>Gateway</span><b>127.0.0.1:8520</b></div>
      <div class="kv"><span>Models</span><b>46</b></div>
      <div class="kv"><span>Providers</span><b>2/2</b></div>
      <div class="kv"><span>Chats</span><b>11</b></div>
    </div>
  </div>
</main>
<div class="status"><div class="dot"></div> 127.0.0.1:8520 · ready <div class="spacer"></div> 46 models · tier auto · 1 tabs</div>
</body>
</html>"#;

fn main() -> wry::Result<()> {
    let event_loop = EventLoop::new();
    let pencere = WindowBuilder::new()
        .with_title("sakai")
        .with_inner_size(LogicalSize::new(1200.0, 800.0))
        .build(&event_loop)
        .expect("pencere");

    let _webview = WebViewBuilder::new()
        .with_html(SAYFA)
        .with_devtools(true)
        .build(&pencere)?;

    event_loop.run(move |event, _, kontrol| {
        *kontrol = ControlFlow::Wait;
        if let Event::WindowEvent {
            event: WindowEvent::CloseRequested,
            ..
        } = event
        {
            *kontrol = ControlFlow::Exit;
        }
    });
}
