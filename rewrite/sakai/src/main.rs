// sakai - Rust pencere + WebView2 (tek uygulama)
// Arayuz HTML/CSS/JS olarak exe'nin icine gomulu; localhost/port yok.
#![cfg_attr(windows, windows_subsystem = "windows")]

mod api;
#[cfg(windows)]
mod tray;

#[cfg(windows)]
fn tepsi_hazir() -> bool {
    tray::hazir()
}

#[cfg(not(windows))]
fn tepsi_hazir() -> bool {
    false
}

#[cfg(windows)]
fn tepsi_temizle() {
    tray::temizle();
}

#[cfg(not(windows))]
fn tepsi_temizle() {}

#[cfg(windows)]
fn tekil_kilidi() -> Option<isize> {
    use winapi::um::errhandlingapi::GetLastError;
    use winapi::um::synchapi::CreateMutexW;
    use winapi::um::winuser::{FindWindowW, SetForegroundWindow, ShowWindow, SW_SHOW};
    let ad: Vec<u16> = "Local\\sakai-tekil\0".encode_utf16().collect();
    let h = unsafe { CreateMutexW(std::ptr::null_mut(), 0, ad.as_ptr()) };
    if h.is_null() {
        return None;
    }
    if unsafe { GetLastError() } == 183 {
        // zaten acik: mevcut pencereyi one getirip cik
        let baslik: Vec<u16> = "sakai\0".encode_utf16().collect();
        let mevcut = unsafe { FindWindowW(std::ptr::null(), baslik.as_ptr()) };
        if !mevcut.is_null() {
            unsafe {
                ShowWindow(mevcut, SW_SHOW);
                SetForegroundWindow(mevcut);
            }
        }
        std::process::exit(0);
    }
    Some(h as isize)
}

#[cfg(not(windows))]
fn tekil_kilidi() -> Option<()> {
    None
}

use include_dir::{include_dir, Dir};
use std::sync::Arc;
use api::Api;
use std::borrow::Cow;
use tao::{
    dpi::{LogicalPosition, LogicalSize, Position, Size},
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy},
    window::WindowBuilder,
};
use wry::{
    http::{header::CONTENT_TYPE, Request, Response},
    Rect, WebViewBuilder,
};

static UI: Dir<'_> = include_dir!("$CARGO_MANIFEST_DIR/ui");

#[derive(Debug, Clone)]
enum Komut {
    Kucult,
    Buyut,
    Kapat,
    Surukle,
    TarayiciYukle(String),
    TarayiciSinir(String),
    TarayiciGizle,
    TarayiciGeri,
    TarayiciIleri,
    TarayiciYenile,
    TarayiciAdres(String),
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

fn sorgu_coz(sorgu: &str) -> std::collections::HashMap<String, String> {
    let mut m = std::collections::HashMap::new();
    for parca in sorgu.split('&').filter(|p| !p.is_empty()) {
        let (k, v) = parca.split_once('=').unwrap_or((parca, ""));
        m.insert(k.to_string(), yuzde_coz(v));
    }
    m
}

fn yuzde_coz(s: &str) -> String {
    let b = s.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(n) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(n);
                i += 3;
                continue;
            }
        }
        if b[i] == b'+' {
            out.push(b' ');
        } else {
            out.push(b[i]);
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn api_yanit(
    api: &Api,
    yol: &str,
    sorgu: &str,
    metot: &str,
    govde: &[u8],
) -> Response<Cow<'static, [u8]>> {
    let parcalar: Vec<&str> = yol.trim_matches('/').split('/').collect();
    let q = sorgu_coz(sorgu);
    // /api/<...>
    let v = match (metot, parcalar.as_slice()) {
        ("GET", ["api", "meta"]) => api.meta(),
        ("GET", ["api", "threads"]) => {
            api.threadler(q.get("arsiv").map(|v| v == "1").unwrap_or(false))
        }
        ("GET", ["api", "logs"]) => api.gunlukler(),
        ("GET", ["api", "pools"]) => api.havuzlar(),
        ("POST", ["api", "threads", id, "archive"]) => {
            serde_json::json!({ "ok": api.thread_arsivle(id) })
        }
        ("POST", ["api", "threads", id, "restore"]) => {
            serde_json::json!({ "ok": api.thread_geri(id) })
        }
        ("POST", ["api", "threads"]) => {
            let b = api::govde_oku(govde);
            let baslik = b.get("title").and_then(|v| v.as_str()).unwrap_or("");
            api.thread_olustur(baslik)
        }
        ("GET", ["api", "threads", id]) => api.thread_detay(id),
        ("GET", ["api", "files", "list"]) => {
            api.dosya_liste(q.get("rel").map(|s| s.as_str()).unwrap_or(""))
        }
        ("GET", ["api", "files", "read"]) => {
            let yol = q.get("yol").cloned().unwrap_or_default();
            match api.dosya_oku(&yol) {
                Ok(s) => serde_json::json!({ "icerik": s }),
                Err(e) => json_error(400, &e),
            }
        }
        ("POST", ["api", "files", "write"]) => {
            let b = api::govde_oku(govde);
            let yol = b.get("yol").and_then(|v| v.as_str()).unwrap_or("");
            let icerik = b.get("icerik").and_then(|v| v.as_str()).unwrap_or("");
            match api.dosya_yaz(yol, icerik) {
                Ok(_) => serde_json::json!({ "ok": true }),
                Err(e) => json_error(400, &e),
            }
        }
        ("POST", ["api", "files", "root"]) => {
            let b = api::govde_oku(govde);
            let yol = b.get("path").and_then(|v| v.as_str()).unwrap_or("");
            serde_json::json!({ "ok": api.kok_ayarla(yol) })
        }
        ("POST", ["api", "term"]) => {
            let b = api::govde_oku(govde);
            let komut = b.get("cmd").and_then(|v| v.as_str()).unwrap_or("");
            if komut.trim().is_empty() {
                json_error(400, "komut bos")
            } else {
                serde_json::json!({ "cikti": api.kabuk(komut) })
            }
        }
        ("DELETE", ["api", "threads", id]) => serde_json::json!({ "ok": api.thread_sil(id) }),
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

fn baslangic_url() -> String {
    let mut url = String::from("sakai://localhost/");
    let mut q: Vec<String> = Vec::new();
    if let Ok(tab) = std::env::var("SAKAI_TAB") {
        q.push(format!("tab={}", kodla(&tab)));
    }
    if let Ok(p) = std::env::var("SAKAI_PROMPT") {
        q.push(format!("prompt={}", kodla(&p)));
    }
    if let Ok(u) = std::env::var("SAKAI_BROWSER_URL") {
        q.push(format!("browser={}", kodla(&u)));
    }
    if let Ok(qs) = std::env::var("SAKAI_QS") {
        q.push(qs);
    }
    if !q.is_empty() {
        url.push('?');
        url.push_str(&q.join("&"));
    }
    url
}

fn kodla(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

fn gunle(satir: &str) {
    use std::io::Write;
    let yol = std::env::current_dir()
        .unwrap_or_else(|_| std::path::PathBuf::from("."))
        .join("data")
        .join("tray.log");
    if let Some(ust) = yol.parent() {
        let _ = std::fs::create_dir_all(ust);
    }
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&yol) {
        let _ = writeln!(f, "{satir}");
    }
}

fn sinir_kirpag(boyut: tao::dpi::PhysicalSize<u32>, olcek: f64, x: f64, y: f64, w: f64, h: f64) -> (f64, f64, f64, f64) {
    let genis = boyut.width as f64 / olcek.max(0.01);
    let yuksek = boyut.height as f64 / olcek.max(0.01);
    let cx = x.clamp(0.0, genis.max(0.0));
    let cy = y.clamp(0.0, yuksek.max(0.0));
    let cw = w.clamp(0.0, (genis - cx).max(0.0));
    let ch = h.clamp(0.0, (yuksek - cy).max(0.0));
    (cx, cy, cw, ch)
}

fn sinir_coz(s: &str) -> Option<(f64, f64, f64, f64)> {
    let mut it = s.split(',');
    let x: f64 = it.next()?.trim().parse().ok()?;
    let y: f64 = it.next()?.trim().parse().ok()?;
    let w: f64 = it.next()?.trim().parse().ok()?;
    let h: f64 = it.next()?.trim().parse().ok()?;
    Some((x, y, w.max(0.0), h.max(0.0)))
}

fn komut_coz(govde: &str) -> Option<Komut> {
    let s = govde.trim();
    match s {
        "minimize" => Some(Komut::Kucult),
        "maximize" => Some(Komut::Buyut),
        "close" => Some(Komut::Kapat),
        "drag" => Some(Komut::Surukle),
        "browser-hide" => Some(Komut::TarayiciGizle),
        "browser-back" => Some(Komut::TarayiciGeri),
        "browser-forward" => Some(Komut::TarayiciIleri),
        "browser-reload" => Some(Komut::TarayiciYenile),
        _ => s
            .strip_prefix("browser-go:")
            .map(|u| Komut::TarayiciYukle(u.to_string()))
            .or_else(|| s.strip_prefix("browser-bounds:").map(|u| Komut::TarayiciSinir(u.to_string()))),
    }
}

fn main() -> wry::Result<()> {
    let _tekil_kilit = tekil_kilidi();
    let event_loop = EventLoopBuilder::<Komut>::with_user_event().build();
    let proxy: EventLoopProxy<Komut> = event_loop.create_proxy();
    let proxy_guest = proxy.clone();

    let pencere = WindowBuilder::new()
        .with_title("sakai")
        .with_decorations(false)
        .with_inner_size(LogicalSize::new(1200.0, 800.0))
        .with_min_inner_size(LogicalSize::new(900.0, 600.0))
        .build(&event_loop)
        .expect("pencere");

    let api = Arc::new(Api::yeni());
    let api2 = api.clone();
    #[cfg(windows)]
    {
        use raw_window_handle::{HasWindowHandle, RawWindowHandle};
        if let Ok(h) = pencere.window_handle() {
            if let RawWindowHandle::Win32(w) = h.as_raw() {
                tray::baslat(w.hwnd.get());
            }
        }
    }

    let arayuz_wv = WebViewBuilder::new()
        .with_asynchronous_custom_protocol("sakai".into(), move |_id, istek: Request<Vec<u8>>, responder| {
            let api3 = api2.clone();
            std::thread::spawn(move || {
                let yol = istek.uri().path().to_string();
                let yanit2 = if yol.starts_with("/api/") {
                    let sorgu = istek.uri().query().unwrap_or("").to_string();
                    api_yanit(&api3, &yol, &sorgu, istek.method().as_str(), istek.body())
                } else {
                    yanit(&yol)
                };
                responder.respond(yanit2.map(|g| g.into_owned()));
            });
        })
        .with_url(baslangic_url())
        .with_devtools(true)
        .with_ipc_handler(move |istek| {
            if let Some(k) = komut_coz(istek.body()) {
                let _ = proxy.send_event(k);
            }
        })
        .build(&pencere)?;

    // gomulu tarayici: ayni pencere, arayuz WebView'inin ustunde; sinirlar JS'ten gelir
    let tarayici_wv = WebViewBuilder::new()
        .with_url("about:blank")
        .with_devtools(true)
        .with_bounds(Rect {
            position: Position::Logical(LogicalPosition::new(0.0, 0.0)),
            size: Size::Logical(LogicalSize::new(0.0, 0.0)),
        })
        .with_navigation_handler(move |url| {
            let _ = proxy_guest.send_event(Komut::TarayiciAdres(url));
            true
        })
        .build_as_child(&pencere)?;
    let _ = tarayici_wv.set_visible(false);
    gunle(&format!("guest olusturuldu ic={:?} olcek={}", pencere.inner_size(), pencere.scale_factor()));
    let ana_id = pencere.id();
    let mut tarayici_rect: (f64, f64, f64, f64) = (0.0, 0.0, 0.0, 0.0);
    let mut tarayici_sayfa = String::new();
    let mut tarayici_gorunur = false;

    event_loop.run(move |event, _, kontrol| {
        *kontrol = ControlFlow::Wait;
        match event {
            Event::WindowEvent {
                window_id,
                event: WindowEvent::Resized(_),
                ..
            } => {
                if window_id == ana_id && tarayici_gorunur {
                    let (x, y, w, h) = tarayici_rect;
                    let (cx, cy, cw, ch) =
                        sinir_kirpag(pencere.inner_size(), pencere.scale_factor(), x, y, w, h);
                    tarayici_rect = (cx, cy, cw, ch);
                    let _ = tarayici_wv.set_bounds(Rect {
                        position: Position::Logical(LogicalPosition::new(cx, cy)),
                        size: Size::Logical(LogicalSize::new(cw, ch)),
                    });
                }
            }
            Event::WindowEvent {
                window_id,
                event: WindowEvent::CloseRequested,
                ..
            } => {
                if window_id == ana_id {
                    if tepsi_hazir() {
                        pencere.set_visible(false);
                    } else {
                        tepsi_temizle();
                        *kontrol = ControlFlow::Exit;
                    }
                }
            }
            Event::UserEvent(Komut::TarayiciYukle(url)) => {
                if url != tarayici_sayfa {
                    tarayici_sayfa = url.clone();
                    let _ = tarayici_wv.load_url(&url);
                }
                if tarayici_rect.2 > 0.0 && tarayici_rect.3 > 0.0 {
                    let _ = tarayici_wv.set_visible(true);
                    tarayici_gorunur = true;
                }
            }
            Event::UserEvent(Komut::TarayiciSinir(sinir)) => {
                gunle(&format!("sinir geldi: {sinir} ic={:?} olcek={}", pencere.inner_size(), pencere.scale_factor()));
                if let Some((x, y, w, h)) = sinir_coz(&sinir) {
                    let (cx, cy, cw, ch) = sinir_kirpag(pencere.inner_size(), pencere.scale_factor(), x, y, w, h);
                    gunle(&format!("sinir kirpildi: {cx},{cy},{cw},{ch}"));
                    tarayici_rect = (cx, cy, cw, ch);
                    let _ = tarayici_wv.set_bounds(Rect {
                        position: Position::Logical(LogicalPosition::new(cx, cy)),
                        size: Size::Logical(LogicalSize::new(cw, ch)),
                    });
                    tarayici_gorunur = cw > 0.0 && ch > 0.0;
                    let _ = tarayici_wv.set_visible(tarayici_gorunur);
                }
            }
            Event::UserEvent(Komut::TarayiciGizle) => {
                gunle("gizle geldi");
                // once sifirla, sonra gizle: tasma/artik goruntu kalmasin
                let _ = tarayici_wv.set_bounds(Rect {
                    position: Position::Logical(LogicalPosition::new(0.0, 0.0)),
                    size: Size::Logical(LogicalSize::new(0.0, 0.0)),
                });
                let _ = tarayici_wv.set_visible(false);
                tarayici_gorunur = false;
            }
            Event::UserEvent(Komut::TarayiciAdres(url)) => {
                if url != "about:blank" {
                    tarayici_sayfa = url.clone();
                    let js = format!(
                        "window.__sakaiBrowserUrl && window.__sakaiBrowserUrl({})",
                        serde_json::to_string(&url).unwrap_or_else(|_| "\"\"".to_string())
                    );
                    let _ = arayuz_wv.evaluate_script(&js);
                }
            }
            Event::UserEvent(komut) => match komut {
                Komut::Kucult => pencere.set_minimized(true),
                Komut::Buyut => {
                    let max = pencere.is_maximized();
                    pencere.set_maximized(!max);
                }
                Komut::Kapat => {
                    tepsi_temizle();
                    *kontrol = ControlFlow::Exit;
                }
                Komut::Surukle => {
                    let _ = pencere.drag_window();
                }
                Komut::TarayiciGeri => {
                    let _ = tarayici_wv.evaluate_script("history.back()");
                }
                Komut::TarayiciIleri => {
                    let _ = tarayici_wv.evaluate_script("history.forward()");
                }
                Komut::TarayiciYenile => {
                    let _ = tarayici_wv.evaluate_script("location.reload()");
                }
                Komut::TarayiciYukle(_)
                | Komut::TarayiciSinir(_)
                | Komut::TarayiciGizle
                | Komut::TarayiciAdres(_) => {}
            },
            _ => {}
        }
    })
}
