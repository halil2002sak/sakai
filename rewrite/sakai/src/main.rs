// sakai - Rust pencere + WebView2 (tek uygulama)
// Arayuz HTML/CSS/JS olarak exe'nin icine gomulu; localhost/port yok.
#![cfg_attr(windows, windows_subsystem = "windows")]

mod api;

use include_dir::{include_dir, Dir};
use std::sync::Arc;
use api::Api;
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

fn api_yanit(api: &Api, yol: &str, metot: &str, govde: &[u8]) -> Response<Cow<'static, [u8]>> {
    let parcalar: Vec<&str> = yol.trim_matches('/').split('/').collect();
    // /api/<...>
    let v = match (metot, parcalar.as_slice()) {
        ("GET", ["api", "meta"]) => api.meta(),
        ("GET", ["api", "threads"]) => api.threadler(),
        ("POST", ["api", "threads"]) => {
            let b = api::govde_oku(govde);
            let baslik = b.get("title").and_then(|v| v.as_str()).unwrap_or("");
            api.thread_olustur(baslik)
        }
        ("GET", ["api", "threads", id]) => api.thread_detay(id),
        ("POST", ["api", "chat"]) => {
            let b = api::govde_oku(govde);
            let tid = b.get("threadId").and_then(|v| v.as_str()).unwrap_or("");
            let metin = b.get("text").and_then(|v| v.as_str()).unwrap_or("");
            if tid.is_empty() || metin.trim().is_empty() {
                json_error(400, "threadId ve text gerekli")
            } else {
                match api.sohbet(tid, metin) {
                    Ok(v) => v,
                    Err(e) => json_error(502, &e),
                }
            }
        }
        _ => json_error(404, "yol yok"),
    };
    let (durum, gov) = api::json_yanit(&v);
    Response::builder()
        .status(durum)
        .header(CONTENT_TYPE, "application/json; charset=utf-8")
        .body(Cow::Owned(gov))
        .unwrap()
}

fn json_error(kod: u16, mesaj: &str) -> serde_json::Value {
    serde_json::json!({ "code": kod, "message": mesaj })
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

    let api = Arc::new(Api::yeni());
    let api2 = api.clone();
    let _webview = WebViewBuilder::new()
        .with_custom_protocol("sakai".into(), move |_id, istek: Request<Vec<u8>>| {
            let yol = istek.uri().path().to_string();
            if yol.starts_with("/api/") {
                return api_yanit(&api2, &yol, istek.method().as_str(), istek.body());
            }
            yanit(&yol)
        })
        .with_url({
            let mut url = String::from("sakai://localhost/");
            if let Ok(p) = std::env::var("SAKAI_PROMPT") {
                let kodlu: String = p
                    .bytes()
                    .map(|b| {
                        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~' | b' ') {
                            (b as char).to_string()
                        } else {
                            format!("%{b:02X}")
                        }
                    })
                    .collect();
                url.push_str(&format!("?prompt={}", kodlu.replace(' ', "%20")));
            }
            url
        })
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
