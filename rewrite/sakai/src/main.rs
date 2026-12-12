// sakai - Rust pencere + WebView2 (tek uygulama)
// Arayuz HTML/CSS/JS olarak exe'nin icine gomulu; localhost/port yok.
#![cfg_attr(windows, windows_subsystem = "windows")]

use include_dir::{include_dir, Dir};
use std::borrow::Cow;
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy},
    window::WindowBuilder,
};
use wry::{
    http::{header::CONTENT_TYPE, Request, Response},
    WebViewBuilder,
};

static UI: Dir<'_> = include_dir!("$CARGO_MANIFEST_DIR/ui");

#[derive(Debug, Clone, Copy)]
enum Komut {
    Kucult,
    Buyut,
    Kapat,
    Surukle,
}

fn mime(yol: &str) -> &'static str {
    match yol.rsplit('.').next().unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "js" => "text/javascript; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "ico" => "image/x-icon",
        "json" => "application/json",
        "woff2" => "font/woff2",
        _ => "application/octet-stream",
    }
}

fn yanit(yol: &str) -> Response<Cow<'static, [u8]>> {
    let yol = yol.trim_start_matches('/');
    let yol = if yol.is_empty() { "index.html" } else { yol };
    match UI.get_file(yol) {
        Some(dosya) => Response::builder()
            .header(CONTENT_TYPE, mime(yol))
            .body(Cow::Borrowed(dosya.contents()))
            .unwrap(),
        None => Response::builder()
            .status(404)
            .header(CONTENT_TYPE, "text/plain; charset=utf-8")
            .body(Cow::Borrowed(&b"not found"[..]))
            .unwrap(),
    }
}

fn komut_coz(govde: &str) -> Option<Komut> {
    match govde.trim() {
        "minimize" => Some(Komut::Kucult),
        "maximize" => Some(Komut::Buyut),
        "close" => Some(Komut::Kapat),
        "drag" => Some(Komut::Surukle),
        _ => None,
    }
}

fn main() -> wry::Result<()> {
    let event_loop = EventLoopBuilder::<Komut>::with_user_event().build();
    let proxy: EventLoopProxy<Komut> = event_loop.create_proxy();

    let pencere = WindowBuilder::new()
        .with_title("sakai")
        .with_decorations(false)
        .with_inner_size(LogicalSize::new(1200.0, 800.0))
        .with_min_inner_size(LogicalSize::new(900.0, 600.0))
        .build(&event_loop)
        .expect("pencere");

    let _webview = WebViewBuilder::new()
        .with_custom_protocol("sakai".into(), |_id, istek: Request<Vec<u8>>| {
            yanit(istek.uri().path())
        })
        .with_url("sakai://localhost/")
        .with_devtools(true)
        .with_ipc_handler(move |istek| {
            if let Some(k) = komut_coz(istek.body()) {
                let _ = proxy.send_event(k);
            }
        })
        .build(&pencere)?;

    event_loop.run(move |event, _, kontrol| {
        *kontrol = ControlFlow::Wait;
        match event {
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => *kontrol = ControlFlow::Exit,
            Event::UserEvent(komut) => match komut {
                Komut::Kucult => pencere.set_minimized(true),
                Komut::Buyut => {
                    let max = pencere.is_maximized();
                    pencere.set_maximized(!max);
                }
                Komut::Kapat => *kontrol = ControlFlow::Exit,
                Komut::Surukle => {
                    let _ = pencere.drag_window();
                }
            },
            _ => {}
        }
    })
}
