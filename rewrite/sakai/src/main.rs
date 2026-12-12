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
fn tray_durum(d: i32) {
    tray::durum_koy(d);
}

#[cfg(not(windows))]
fn tray_durum(_d: i32) {}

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
    SohbetBasla(String),
    ChatParca(String, String),
    ChatBitti(String, serde_json::Value),
    ChatHata(String, String),
    TermVeri(String),
    TermKapat,
    TermYazi(String),
    TermBoyut(String),
    TermBaslat,
    TermIstem(String),
    TermKabuk(String),
    TermDurdur,
    PrefsLogin(bool),
    PrefsGet,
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
        ("POST", ["api", "providers"]) => {
            let g = api::govde_oku(govde);
            match api.saglayici_kaydet(&g) {
                Ok(v) => v,
                Err(e) => json_error(400, &e),
            }
        }
        ("POST", ["api", "providers", "test"]) => api.saglayici_test(&api::govde_oku(govde)),
        ("POST", ["api", "providers", id, "test"]) => {
            let mut g = api::govde_oku(govde);
            g.insert("id".to_string(), serde_json::json!(id));
            api.saglayici_test(&g)
        }
        ("DELETE", ["api", "providers", id]) => serde_json::json!({ "ok": api.saglayici_sil(id) }),
        ("POST", ["api", "pools", "purposes"]) => {
            let g = api::govde_oku(govde);
            let v = g.get("purposes").cloned().unwrap_or(serde_json::json!({}));
            match api.amaclar_kaydet(v) {
                Ok(()) => serde_json::json!({ "ok": true }),
                Err(e) => json_error(400, &e),
            }
        }
        ("POST", ["api", "pools", "model-state"]) => {
            let g = api::govde_oku(govde);
            match api.model_durum_kaydet(serde_json::Value::Object(g)) {
                Ok(()) => serde_json::json!({ "ok": true }),
                Err(e) => json_error(400, &e),
            }
        }
        ("POST", ["api", "pools", "personas"]) => {
            let g = api::govde_oku(govde);
            match api.personalari_kaydet(serde_json::Value::Object(g)) {
                Ok(()) => serde_json::json!({ "ok": true }),
                Err(e) => json_error(400, &e),
            }
        }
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
        ("GET", ["api", "shells"]) => serde_json::json!({ "items": api.kabuklar() }),
        ("POST", ["api", "files", "choose"]) => {
            serde_json::json!({ "path": api.klasor_sec() })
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
    if let Ok(t) = std::env::var("SAKAI_TERM_CMD") {
        q.push(format!("term={}", kodla(&t)));
    }
    if let Ok(l) = std::env::var("SAKAI_LANG") {
        q.push(format!("lang={}", kodla(&l)));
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
        "term-restart" => Some(Komut::TermBaslat),
        "term-ctrlc" => Some(Komut::TermDurdur),
        "prefs-login:1" => Some(Komut::PrefsLogin(true)),
        "prefs-login:0" => Some(Komut::PrefsLogin(false)),
        "prefs-get" => Some(Komut::PrefsGet),
        _ => s
            .strip_prefix("browser-go:")
            .map(|u| Komut::TarayiciYukle(u.to_string()))
            .or_else(|| s.strip_prefix("browser-bounds:").map(|u| Komut::TarayiciSinir(u.to_string())))
            .or_else(|| s.strip_prefix("chat-send:").map(|u| Komut::SohbetBasla(u.to_string())))
            .or_else(|| s.strip_prefix("term-input:").map(|u| Komut::TermYazi(u.to_string())))
            .or_else(|| s.strip_prefix("term-size:").map(|u| Komut::TermBoyut(u.to_string())))
            .or_else(|| s.strip_prefix("term-shell:").map(|u| Komut::TermKabuk(u.to_string()))),
    }
}

/* ---- dis HTTP kapisi: 127.0.0.1:8520 /sakai/v1 ---- */
struct CagriHaz {
    thread_id: String,
    metin: String,
    ekler: Vec<serde_json::Value>,
    gecmis: Vec<serde_json::Value>,
    ek_talimat: String,
    kademe: String,
    effort: String,
    passes: String,
    judge: bool,
}

fn cagri_hazirlik(api: &Api, govde: &serde_json::Value) -> Result<CagriHaz, (u16, serde_json::Value)> {
    let mesajlar = govde
        .get("messages")
        .and_then(|v| v.as_array())
        .filter(|a| !a.is_empty())
        .ok_or_else(|| (400, serde_json::json!({"code": "bad_request", "message": "messages gerekli"})))?;
    let reasoning = govde.get("reasoning").cloned().unwrap_or(serde_json::json!({}));
    let kademe = reasoning.get("tier").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let effort = reasoning.get("effort").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let passes = reasoning.get("rounds").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let judge = reasoning.get("judge").and_then(|v| v.as_bool()).unwrap_or(false);

    let mut ekler: Vec<serde_json::Value> = Vec::new();
    let mut normalised: Vec<serde_json::Value> = Vec::new();
    let mut sistemler: Vec<String> = Vec::new();
    if let Some(ins) = govde.get("instructions").and_then(|v| v.as_str()) {
        if !ins.trim().is_empty() {
            sistemler.push(ins.to_string());
        }
    }
    for m in mesajlar {
        let rol = m.get("role").and_then(|v| v.as_str()).unwrap_or("user").to_string();
        let (metin, medya) = match m.get("content") {
            Some(serde_json::Value::String(s)) => (s.clone(), Vec::<serde_json::Value>::new()),
            Some(serde_json::Value::Array(parcalar)) => {
                let mut t = String::new();
                let mut med: Vec<serde_json::Value> = Vec::new();
                for p in parcalar {
                    let tur = p.get("type").and_then(|v| v.as_str()).unwrap_or("");
                    match tur {
                        "text" => {
                            if let Some(s) = p.get("text").and_then(|v| v.as_str()) {
                                if !t.is_empty() {
                                    t.push('\n');
                                }
                                t.push_str(s);
                            }
                        }
                        "image" | "audio" | "video" => {
                            let url = p
                                .get("url")
                                .and_then(|v| v.as_str())
                                .or_else(|| p.get("image_url").and_then(|v| v.as_str()))
                                .or_else(|| p.get("file_url").and_then(|v| v.as_str()))
                                .unwrap_or("")
                                .to_string();
                            if !url.is_empty() {
                                med.push(serde_json::json!({"tur": tur, "url": url}));
                            }
                        }
                        "file" => {
                            let ad = p.get("name").and_then(|v| v.as_str()).unwrap_or("file");
                            if !t.is_empty() {
                                t.push('\n');
                            }
                            t.push_str(&format!("[file: {ad}]"));
                        }
                        _ => {}
                    }
                }
                (t, med)
            }
            _ => (String::new(), Vec::new()),
        };
        if rol == "system" {
            if !metin.is_empty() {
                sistemler.push(metin);
            }
            continue;
        }
        ekler.extend(medya);
        normalised.push(serde_json::json!({"role": rol, "content": metin}));
    }
    let son_kullanici = normalised
        .iter()
        .rposition(|m| m.get("role").and_then(|v| v.as_str()) == Some("user"))
        .ok_or_else(|| (400, serde_json::json!({"code": "bad_request", "message": "kullanici mesaji yok"})))?;
    let metin = normalised[son_kullanici]
        .get("content")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    if metin.trim().is_empty() && ekler.is_empty() {
        return Err((400, serde_json::json!({"code": "bad_request", "message": "bos mesaj"})));
    }
    let gecmis: Vec<serde_json::Value> = normalised[..son_kullanici].to_vec();
    let thread_id = govde
        .get("threadId")
        .and_then(|v| v.as_str())
        .filter(|id| api.thread_varmi(id))
        .unwrap_or("")
        .to_string();
    Ok(CagriHaz {
        thread_id,
        metin,
        ekler,
        gecmis,
        ek_talimat: sistemler.join("\n\n"),
        kademe,
        effort,
        passes,
        judge,
    })
}

fn cagri_calistir(api: &Arc<Api>, haz: &CagriHaz) -> Result<serde_json::Value, String> {
    let (tx, rx) = std::sync::mpsc::channel::<String>();
    let api2 = api.clone();
    let haz2 = CagriHaz {
        thread_id: haz.thread_id.clone(),
        metin: haz.metin.clone(),
        ekler: haz.ekler.clone(),
        gecmis: haz.gecmis.clone(),
        ek_talimat: haz.ek_talimat.clone(),
        kademe: haz.kademe.clone(),
        effort: haz.effort.clone(),
        passes: haz.passes.clone(),
        judge: haz.judge,
    };
    let isci = std::thread::spawn(move || {
        api2.sohbet_akis_harici(
            &haz2.thread_id,
            &haz2.metin,
            &haz2.ekler,
            &haz2.kademe,
            &haz2.effort,
            &haz2.passes,
            haz2.judge,
            Some(haz2.gecmis.clone()),
            &haz2.ek_talimat,
            &tx,
        )
    });
    for _parca in rx {}
    isci.join().ok().and_then(|r| r.ok()).ok_or_else(|| "thread hatasi".to_string())
}

fn http_yaz_json(stream: &mut std::net::TcpStream, durum: u16, govde: &serde_json::Value) {
    use std::io::Write;
    let metin = govde.to_string();
    let baslik = format!(
        "HTTP/1.1 {durum} X\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, PATCH, DELETE, OPTIONS\r\nAccess-Control-Allow-Headers: content-type, authorization\r\nConnection: close\r\n\r\n",
        metin.len()
    );
    let _ = stream.write_all(baslik.as_bytes());
    let _ = stream.write_all(metin.as_bytes());
    let _ = stream.flush();
}

fn http_chunk_yaz(stream: &mut std::net::TcpStream, veri: &str) {
    use std::io::Write;
    let _ = write!(stream, "{:x}\r\n{}\r\n", veri.len(), veri);
    let _ = stream.flush();
}

fn havuz_cevap(api: &Api, tur: &str, id: Option<&str>) -> (u16, serde_json::Value) {
    let icerik = if tur == "providers" {
        api.havuzlar()["providers"].clone()
    } else if tur == "models" {
        api.havuzlar()["models"].clone()
    } else {
        api.havuz_tur(tur)
    };
    if let Some(kayit_id) = id {
        let bulunan: Option<serde_json::Value> = match &icerik {
            serde_json::Value::Array(arr) => arr
                .iter()
                .find(|x| {
                    x.get("id").and_then(|v| v.as_str()) == Some(kayit_id)
                        || x.get("ref").and_then(|v| v.as_str()) == Some(kayit_id)
                        || x.get("name").and_then(|v| v.as_str()) == Some(kayit_id)
                })
                .cloned(),
            serde_json::Value::Object(obj) => obj.get(kayit_id).map(|v| {
                let mut m = serde_json::Map::new();
                m.insert("id".to_string(), serde_json::json!(kayit_id));
                if let Some(vo) = v.as_object() {
                    for (k, val) in vo {
                        m.insert(k.clone(), val.clone());
                    }
                } else {
                    m.insert("value".to_string(), v.clone());
                }
                serde_json::Value::Object(m)
            }),
            _ => None,
        };
        return match bulunan {
            Some(k) => (200, k),
            None => (404, serde_json::json!({"code": "not_found", "message": "kayit yok"})),
        };
    }
    match &icerik {
        serde_json::Value::Array(arr) => (200, serde_json::json!({"count": arr.len(), "items": arr})),
        serde_json::Value::Object(obj) => {
            let items: Vec<serde_json::Value> = obj
                .iter()
                .map(|(k, v)| {
                    let mut m = serde_json::Map::new();
                    m.insert("id".to_string(), serde_json::json!(k));
                    if let Some(vo) = v.as_object() {
                        for (kk, vv) in vo {
                            m.insert(kk.clone(), vv.clone());
                        }
                    } else {
                        m.insert("value".to_string(), v.clone());
                    }
                    serde_json::Value::Object(m)
                })
                .collect();
            (200, serde_json::json!({"count": items.len(), "items": items}))
        }
        _ => (200, serde_json::json!({"count": 0, "items": []})),
    }
}

fn http_yonlendir(api: &Arc<Api>, method: &str, parcalar: &[String], sorgu: &str, govde: &serde_json::Value) -> (u16, serde_json::Value) {
    let hata = |kod: &str, mesaj: &str| (if kod == "not_found" { 404 } else { 400 }, serde_json::json!({"code": kod, "message": mesaj}));
    if method == "OPTIONS" {
        return (204, serde_json::Value::Null);
    }
    if parcalar.is_empty() || parcalar[0] != "sakai" || parcalar.get(1).map(|s| s.as_str()) != Some("v1") {
        if parcalar.len() == 1 && parcalar[0] == "health" && method == "GET" {
            return (200, serde_json::json!({"ok": true}));
        }
        return hata("not_found", "yol yok");
    }
    match (method, parcalar.get(2).map(|s| s.as_str())) {
        ("POST", Some("calls")) => match cagri_hazirlik(api, govde) {
            Err((k, v)) => (k, v),
            Ok(haz) => {
                let _ = haz.thread_id.clone();
                match cagri_calistir(api, &haz) {
                    Ok(v) => {
                        let meta = v.get("meta").cloned().unwrap_or(serde_json::json!({}));
                        (200, serde_json::json!({
                            "id": if haz.thread_id.is_empty() { "auto" } else { haz.thread_id.as_str() },
                            "model": meta.get("model").cloned().unwrap_or(serde_json::json!("auto")),
                            "provider": meta.get("provider").cloned().unwrap_or(serde_json::Value::Null),
                            "native": meta.get("native").cloned().unwrap_or(serde_json::Value::Null),
                            "content": [{"type": "text", "text": v.get("metin").cloned().unwrap_or(serde_json::json!(""))}],
                            "usage": meta.get("usage").cloned().unwrap_or(serde_json::json!({})),
                            "finish": "stop",
                            "meta": meta,
                        }))
                    }
                    Err(e) => (400, serde_json::json!({"code": "internal", "message": e})),
                }
            }
        },
        ("GET", Some("models")) => (200, serde_json::json!({"object": "list", "data": [{"id": "auto", "object": "model", "owned_by": "sakai"}]})),
        ("GET", Some("tiers")) => (200, api.tiers_ozet()),
        ("GET", Some("purposes")) => {
            let p = api.havuz_tur("purposes");
            let refs: Vec<serde_json::Value> = api
                .havuzlar()["models"]
                .as_array()
                .map(|a| a.iter().filter_map(|m| m.get("ref").cloned()).collect())
                .unwrap_or_default();
            let mut out = p.as_object().cloned().unwrap_or_default();
            out.insert("available".to_string(), serde_json::Value::Array(refs));
            (200, serde_json::Value::Object(out))
        }
        ("POST", Some("purposes")) => {
            let v = govde.get("purposes").cloned().unwrap_or(govde.clone());
            match api.amaclar_kaydet(v.clone()) {
                Ok(()) => (200, serde_json::json!({"ok": true, "purposes": v})),
                Err(e) => (400, serde_json::json!({"code": "bad_request", "message": e})),
            }
        }
        ("POST", Some("decide")) => {
            let state = govde
                .get("state")
                .and_then(|v| v.as_str())
                .or_else(|| govde.get("text").and_then(|v| v.as_str()))
                .unwrap_or("")
                .trim()
                .to_string();
            if state.is_empty() {
                return hata("bad_request", "state gerekli");
            }
            let tier = govde.get("tier").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let verilen: Vec<String> = govde
                .get("adaylar")
                .and_then(|v| v.as_array())
                .map(|a| a.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect())
                .unwrap_or_default();
            let adaylar: Vec<String> = if !verilen.is_empty() {
                verilen
            } else {
                api.havuzlar()["models"]
                    .as_array()
                    .map(|a| {
                        a.iter()
                            .filter(|m| tier.is_empty() || tier == "auto" || m.get("tier").and_then(|v| v.as_str()) == Some(tier.as_str()))
                            .filter_map(|m| m.get("ref").and_then(|v| v.as_str()).map(|s| s.to_string()))
                            .collect()
                    })
                    .unwrap_or_default()
            };
            let (secilen, args, hakem) = api.karar_dis(&state, &tier, &adaylar);
            let mut out = serde_json::json!({"model": hakem, "tier": tier, "hakem": hakem, "karar": args});
            if let Some(s) = secilen {
                out["secilen"] = serde_json::json!(s);
            }
            (200, out)
        }
        ("POST", Some("tasks")) => {
            let ad = parcalar.get(3).map(|s| s.as_str()).unwrap_or("");
            if ad.is_empty() {
                return hata("not_found", "gorev adi yok");
            }
            match api.gorev_calistir(ad, govde) {
                Ok(v) => (200, v),
                Err(e) => (502, serde_json::json!({"code": "upstream", "message": e})),
            }
        }
        ("GET", Some("pools")) => havuz_cevap(api, parcalar.get(3).map(|s| s.as_str()).unwrap_or(""), parcalar.get(4).map(|s| s.as_str())),
        ("GET", Some("threads")) if parcalar.len() == 3 => {
            let arsiv = sorgu.split('&').any(|p| p == "archived=1");
            let mut v = api.threadler(arsiv);
            let n = v.get("items").and_then(|i| i.as_array()).map(|a| a.len()).unwrap_or(0);
            if let Some(o) = v.as_object_mut() {
                o.insert("count".to_string(), serde_json::json!(n));
            }
            (200, v)
        }
        ("POST", Some("threads")) if parcalar.len() == 3 => {
            let baslik = govde.get("title").and_then(|v| v.as_str()).unwrap_or("");
            (200, api.thread_olustur(baslik))
        }
        ("POST", Some("threads")) if parcalar.get(3).map(|s| s.as_str()) == Some("import") => (200, api.thread_import(govde)),
        ("GET", Some("threads")) => {
            let id = parcalar.get(3).map(|s| s.as_str()).unwrap_or("");
            if id.is_empty() || !api.thread_varmi(id) {
                return hata("not_found", "thread yok");
            }
            (200, api.thread_detay(id))
        }
        ("PATCH", Some("threads")) => {
            let id = parcalar.get(3).map(|s| s.as_str()).unwrap_or("");
            let baslik = govde.get("title").and_then(|v| v.as_str()).unwrap_or("");
            (200, serde_json::json!({"ok": api.thread_adlandir(id, baslik)}))
        }
        ("POST", Some("threads")) if parcalar.get(4).map(|s| s.as_str()) == Some("restore") => {
            let id = parcalar.get(3).map(|s| s.as_str()).unwrap_or("");
            (200, serde_json::json!({"ok": api.thread_geri(id)}))
        }
        ("DELETE", Some("threads")) => {
            let id = parcalar.get(3).map(|s| s.as_str()).unwrap_or("");
            let kalici = sorgu.split('&').any(|p| p == "kalici=1");
            let ok = if kalici { api.thread_sil(id) } else { api.thread_arsivle(id) };
            (200, serde_json::json!({"ok": ok}))
        }
        ("GET", Some("providers")) if parcalar.len() == 3 => {
            let items = api.havuzlar()["providers"].clone();
            let n = items.as_array().map(|a| a.len()).unwrap_or(0);
            (200, serde_json::json!({"count": n, "items": items}))
        }
        ("POST", Some("providers")) if parcalar.len() == 3 => {
            let g = govde.as_object().cloned().unwrap_or_default();
            match api.saglayici_kaydet(&g) {
                Ok(v) => (200, v),
                Err(e) => (400, serde_json::json!({"code": "bad_request", "message": e})),
            }
        }
        ("POST", Some("providers")) if parcalar.get(3).map(|s| s.as_str()) == Some("test") => (200, api.saglayici_test(govde.as_object().unwrap_or(&serde_json::Map::new()))),
        ("POST", Some("providers")) if parcalar.get(4).map(|s| s.as_str()) == Some("test") => {
            let mut g = govde.as_object().cloned().unwrap_or_default();
            g.insert("id".to_string(), serde_json::json!(parcalar.get(3).cloned().unwrap_or_default()));
            (200, api.saglayici_test(&g))
        }
        ("DELETE", Some("providers")) => {
            let id = parcalar.get(3).map(|s| s.as_str()).unwrap_or("");
            (200, serde_json::json!({"ok": api.saglayici_sil(id)}))
        }
        ("GET", Some("profiles")) if parcalar.len() == 3 => {
            let pers = api.havuzlar()["personas"].clone();
            let items = pers.get("items").cloned().unwrap_or(serde_json::json!([]));
            let n = items.as_array().map(|a| a.len()).unwrap_or(0);
            (200, serde_json::json!({"count": n, "items": items}))
        }
        ("POST", Some("profiles")) if parcalar.len() == 3 => {
            let pers = api.havuzlar()["personas"].clone();
            let mut items: Vec<serde_json::Value> = pers.get("items").and_then(|v| v.as_array()).cloned().unwrap_or_default();
            let pid = govde
                .get("id")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| uuid::Uuid::new_v4().to_string()[..8].to_string());
            let ad = govde
                .get("ad")
                .and_then(|v| v.as_str())
                .or_else(|| govde.get("name").and_then(|v| v.as_str()))
                .unwrap_or("")
                .to_string();
            let not = govde.get("not").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let kayit = serde_json::json!({"id": pid, "ad": ad, "not": not});
            if let Some(i) = items.iter().position(|p| p.get("id").and_then(|v| v.as_str()) == Some(pid.as_str())) {
                items[i] = kayit.clone();
            } else {
                items.push(kayit.clone());
            }
            let aktif = if pid == "default" { "default".to_string() } else { pers.get("aktif").and_then(|v| v.as_str()).unwrap_or("default").to_string() };
            match api.personalari_kaydet(serde_json::json!({"items": items, "aktif": aktif})) {
                Ok(()) => (200, serde_json::json!({"ok": true, "item": kayit})),
                Err(e) => (400, serde_json::json!({"code": "bad_request", "message": e})),
            }
        }
        ("DELETE", Some("profiles")) => {
            let id = parcalar.get(3).map(|s| s.as_str()).unwrap_or("");
            if id == "default" {
                return (200, serde_json::json!({"ok": false}));
            }
            let pers = api.havuzlar()["personas"].clone();
            let mut items: Vec<serde_json::Value> = pers.get("items").and_then(|v| v.as_array()).cloned().unwrap_or_default();
            let once = items.len();
            items.retain(|p| p.get("id").and_then(|v| v.as_str()) != Some(id));
            let aktif = pers.get("aktif").and_then(|v| v.as_str()).unwrap_or("default");
            let aktif2 = if aktif == id { "default".to_string() } else { aktif.to_string() };
            let ok = items.len() != once;
            let _ = api.personalari_kaydet(serde_json::json!({"items": items, "aktif": aktif2}));
            (200, serde_json::json!({"ok": ok}))
        }
        _ => hata("not_found", &format!("yol yok: /{}", parcalar.join("/"))),
    }
}

fn http_baglanti(api: Arc<Api>, mut stream: std::net::TcpStream) {
    use std::io::{Read, Write};
    let _ = stream.set_read_timeout(Some(std::time::Duration::from_secs(15)));
    let _ = stream.set_nodelay(true);
    let mut veri: Vec<u8> = Vec::new();
    let mut buf = [0u8; 8192];
    let baslik_sonu;
    loop {
        match stream.read(&mut buf) {
            Ok(0) => return,
            Ok(n) => {
                veri.extend_from_slice(&buf[..n]);
                if let Some(pos) = veri.windows(4).position(|w| w == b"\r\n\r\n") {
                    baslik_sonu = pos + 4;
                    break;
                }
                if veri.len() > 65536 {
                    return;
                }
            }
            Err(_) => return,
        }
    }
    let baslik_metin = String::from_utf8_lossy(&veri[..baslik_sonu]).to_string();
    let mut satirlar = baslik_metin.lines();
    let ilk = satirlar.next().unwrap_or("").to_string();
    let mut ip = ilk.split_whitespace();
    let method = ip.next().unwrap_or("GET").to_string();
    let yol = ip.next().unwrap_or("/").to_string();
    let mut clen: usize = 0;
    for s in satirlar {
        if let Some((k, v)) = s.split_once(':') {
            if k.trim().eq_ignore_ascii_case("content-length") {
                clen = v.trim().parse().unwrap_or(0);
            }
        }
    }
    let mut govdebayt: Vec<u8> = veri[baslik_sonu..].to_vec();
    while govdebayt.len() < clen && clen <= 32 * 1024 * 1024 {
        match stream.read(&mut buf) {
            Ok(0) => break,
            Ok(n) => govdebayt.extend_from_slice(&buf[..n]),
            Err(_) => break,
        }
    }
    govdebayt.truncate(clen);
    let govde: serde_json::Value = serde_json::from_slice(&govdebayt).unwrap_or(serde_json::Value::Null);
    let (yol_temiz, sorgu) = match yol.split_once('?') {
        Some((y, s)) => (y.to_string(), s.to_string()),
        None => (yol.clone(), String::new()),
    };
    let parcalar: Vec<String> = yol_temiz
        .split('/')
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .collect();

    let akis_istegi = method == "POST"
        && parcalar.len() >= 3
        && parcalar[0] == "sakai"
        && parcalar[1] == "v1"
        && parcalar[2] == "calls"
        && govde.get("stream").and_then(|v| v.as_bool()).unwrap_or(false);

    if akis_istegi {
        match cagri_hazirlik(&api, &govde) {
            Err((kod, v)) => http_yaz_json(&mut stream, kod, &v),
            Ok(haz) => {
                let bas = "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream; charset=utf-8\r\nCache-Control: no-cache\r\nAccess-Control-Allow-Origin: *\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n";
                if stream.write_all(bas.as_bytes()).is_err() {
                    return;
                }
                let _ = stream.flush();
                let (tx, rx) = std::sync::mpsc::channel::<String>();
                let api2 = api.clone();
                let haz2 = haz;
                let isci = std::thread::spawn(move || {
                    api2.sohbet_akis_harici(
                        &haz2.thread_id,
                        &haz2.metin,
                        &haz2.ekler,
                        &haz2.kademe,
                        &haz2.effort,
                        &haz2.passes,
                        haz2.judge,
                        Some(haz2.gecmis.clone()),
                        &haz2.ek_talimat,
                        &tx,
                    )
                });
                for parca in rx {
                    let ev = serde_json::json!({"type": "text", "text": parca});
                    http_chunk_yaz(&mut stream, &format!("data: {ev}\n\n"));
                }
                match isci.join() {
                    Ok(Ok(v)) => {
                        let meta = v.get("meta").cloned().unwrap_or(serde_json::json!({}));
                        let ev = serde_json::json!({"type": "done", "finish": "stop", "usage": meta.get("usage").cloned().unwrap_or(serde_json::json!({})), "meta": meta});
                        http_chunk_yaz(&mut stream, &format!("data: {ev}\n\n"));
                    }
                    Ok(Err(e)) => {
                        let ev = serde_json::json!({"type": "error", "error": {"code": "upstream", "message": e}});
                        http_chunk_yaz(&mut stream, &format!("data: {ev}\n\n"));
                    }
                    Err(_) => {}
                }
                let _ = stream.write_all(b"0\r\n\r\n");
                let _ = stream.flush();
            }
        }
        return;
    }

    let (durum, cevap) = http_yonlendir(&api, &method, &parcalar, &sorgu, &govde);
    if durum == 204 {
        let _ = stream.write_all(b"HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, PATCH, DELETE, OPTIONS\r\nAccess-Control-Allow-Headers: content-type, authorization\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
        let _ = stream.flush();
    } else {
        http_yaz_json(&mut stream, durum, &cevap);
    }
}

fn http_baslat(api: Arc<Api>) {
    std::thread::spawn(move || {
        let port: u16 = std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(8520);
        let dinleyici = match std::net::TcpListener::bind(("127.0.0.1", port)) {
            Ok(d) => d,
            Err(e) => {
                gunle(&format!("http kapisi acilamadi ({port}): {e}"));
                return;
            }
        };
        gunle(&format!("http kapisi dinliyor: 127.0.0.1:{port}"));
        for stream in dinleyici.incoming() {
            if let Ok(s) = stream {
                let api2 = api.clone();
                std::thread::spawn(move || http_baglanti(api2, s));
            }
        }
    });
}

fn baslangic_durumu() -> bool {
    std::process::Command::new("reg")
        .args(["query", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run", "/v", "sakai"])
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

fn baslangic_ayarla(acik: bool) {
    let anahtar = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
    if acik {
        if let Ok(exe) = std::env::current_exe() {
            let _ = std::process::Command::new("reg")
                .args(["add", anahtar, "/v", "sakai", "/t", "REG_SZ", "/d", &format!("\"{}\"", exe.display()), "/f"])
                .output();
        }
    } else {
        let _ = std::process::Command::new("reg")
            .args(["delete", anahtar, "/v", "sakai", "/f"])
            .output();
    }
}

struct TermOturum {
    master: Box<dyn portable_pty::MasterPty + Send>,
    yazici: Box<dyn std::io::Write + Send>,
    cocuk: Box<dyn portable_pty::Child + Send>,
}

fn term_ac(proxy: EventLoopProxy<Komut>, cols: u16, rows: u16, kabuk: &str) -> Option<TermOturum> {
    use portable_pty::{CommandBuilder, PtySize};
    use std::io::Read;
    let sistem = portable_pty::native_pty_system();
    let es = match sistem.openpty(PtySize { rows, cols, pixel_width: cols * 8, pixel_height: rows * 16 }) {
        Ok(es) => es,
        Err(e) => {
            gunle(&format!("term openpty hata: {e}"));
            return None;
        }
    };
    let mut komut = match kabuk {
        "pwsh" => {
            let mut c = CommandBuilder::new("pwsh");
            c.args(["-NoLogo"]);
            c.env("TERM", "xterm-256color");
            c
        }
        "cmd" => {
            let mut c = CommandBuilder::new("cmd");
            c.args(["/Q"]);
            c
        }
        "gitbash" => {
            let mut c = CommandBuilder::new(r"C:\Program Files\Git\bin\bash.exe");
            c.args(["--login", "-i"]);
            c.env("TERM", "xterm-256color");
            c
        }
        "wsl" => {
            let mut c = CommandBuilder::new("wsl");
            c.args(["-e", "bash", "-l"]);
            c.env("TERM", "xterm-256color");
            c
        }
        _ => {
            let mut c = CommandBuilder::new("powershell");
            c.args(["-NoLogo"]);
            c.env("TERM", "xterm-256color");
            c
        }
    };
    let mut cocuk = match es.slave.spawn_command(komut) {
        Ok(c) => c,
        Err(e) => {
            gunle(&format!("term spawn hata: {e}"));
            return None;
        }
    };
    let _ = es.master.resize(PtySize { rows, cols, pixel_width: cols * 8, pixel_height: rows * 16 });
    drop(es.slave);
    let yazici = match es.master.take_writer() {
        Ok(w) => w,
        Err(e) => {
            gunle(&format!("term writer hata: {e}"));
            return None;
        }
    };
    let mut okuyucu = match es.master.try_clone_reader() {
        Ok(r) => r,
        Err(e) => {
            gunle(&format!("term reader hata: {e}"));
            return None;
        }
    };
    gunle("term baslatildi (pty)");
    let _ = cocuk.try_wait();
    std::thread::spawn(move || {
        let mut buf = [0u8; 4096];
        loop {
            match okuyucu.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => {
                    let s = String::from_utf8_lossy(&buf[..n]).to_string();
                    if proxy.send_event(Komut::TermVeri(s)).is_err() {
                        break;
                    }
                }
                Err(_) => break,
            }
        }
        let _ = proxy.send_event(Komut::TermKapat);
    });
    Some(TermOturum { master: es.master, yazici, cocuk })
}

fn term_bas_klasor() -> std::path::PathBuf {
    std::env::var("USERPROFILE")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|_| std::env::current_dir().unwrap_or_else(|_| std::path::PathBuf::from(".")))
}

fn main() -> wry::Result<()> {
    let _tekil_kilit = tekil_kilidi();
    let event_loop = EventLoopBuilder::<Komut>::with_user_event().build();
    let proxy: EventLoopProxy<Komut> = event_loop.create_proxy();
    let proxy_guest = proxy.clone();
    let proxy_olay = proxy.clone();

    let pencere = WindowBuilder::new()
        .with_title("sakai")
        .with_decorations(false)
        .with_inner_size(LogicalSize::new(1200.0, 800.0))
        .with_min_inner_size(LogicalSize::new(900.0, 600.0))
        .build(&event_loop)
        .expect("pencere");

    let api = Arc::new(Api::yeni());
    http_baslat(api.clone());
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
    let mut term_cwd = term_bas_klasor();
    let mut term_kabuk = "powershell".to_string();
    let mut term: Option<TermOturum> = None;
    let mut term_cols: u16 = 80;
    let mut term_rows: u16 = 24;
    let mut buyuk_mu = false;

    event_loop.run(move |event, _, kontrol| {
        *kontrol = ControlFlow::Wait;
        match event {
            Event::WindowEvent {
                window_id,
                event: WindowEvent::Resized(_),
                ..
            } => {
                if window_id == ana_id {
                    let m = pencere.is_maximized();
                    if m != buyuk_mu {
                        buyuk_mu = m;
                        let _ = arayuz_wv.evaluate_script(&format!(
                            "window.__sakaiMax && window.__sakaiMax({m})"
                        ));
                    }
                    if tarayici_gorunur {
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
            Event::UserEvent(Komut::ChatParca(cid, parca)) => {
                let js = format!(
                    "window.__sakaiChatParca && window.__sakaiChatParca({}, {})",
                    serde_json::to_string(&cid).unwrap_or_else(|_| "\"\"".into()),
                    serde_json::to_string(&parca).unwrap_or_else(|_| "\"\"".into())
                );
                let _ = arayuz_wv.evaluate_script(&js);
            }
            Event::UserEvent(Komut::ChatBitti(cid, meta)) => {
                tray_durum(0);
                let js = format!(
                    "window.__sakaiChatBitti && window.__sakaiChatBitti({}, {})",
                    serde_json::to_string(&cid).unwrap_or_else(|_| "\"\"".into()),
                    serde_json::to_string(&meta).unwrap_or_else(|_| "{}".into())
                );
                let _ = arayuz_wv.evaluate_script(&js);
            }
            Event::UserEvent(Komut::ChatHata(cid, msg)) => {
                tray_durum(2);
                let js = format!(
                    "window.__sakaiChatHata && window.__sakaiChatHata({}, {})",
                    serde_json::to_string(&cid).unwrap_or_else(|_| "\"\"".into()),
                    serde_json::to_string(&msg).unwrap_or_else(|_| "\"\"".into())
                );
                let _ = arayuz_wv.evaluate_script(&js);
            }
            Event::UserEvent(Komut::SohbetBasla(ham)) => {
                let v: serde_json::Value = serde_json::from_str(&ham).unwrap_or(serde_json::json!({}));
                let cid = v.get("cid").and_then(|x| x.as_str()).unwrap_or("").to_string();
                let tid = v.get("threadId").and_then(|x| x.as_str()).unwrap_or("").to_string();
                let metin = v.get("text").and_then(|x| x.as_str()).unwrap_or("").to_string();
                let kademe = v.get("tier").and_then(|x| x.as_str()).unwrap_or("").to_string();
                let effort = v.get("effort").and_then(|x| x.as_str()).unwrap_or("").to_string();
                let passes = v.get("passes").and_then(|x| x.as_str()).unwrap_or("").to_string();
                let judge_aktif = v.get("judge").and_then(|x| x.as_bool()).unwrap_or(false);
                let ekler: Vec<serde_json::Value> = v
                    .get("ekler")
                    .and_then(|x| x.as_array())
                    .cloned()
                    .unwrap_or_default();
                if tid.is_empty() || metin.is_empty() {
                    let _ = proxy_olay.send_event(Komut::ChatHata(cid, "gecersiz istek".into()));
                } else {
                    tray_durum(1);
                    let api_c = api.clone();
                    let proxy_c = proxy_olay.clone();
                    std::thread::spawn(move || {
                        let (tx, rx) = std::sync::mpsc::channel::<String>();
                        let api2 = api_c.clone();
                        let tid2 = tid.clone();
                        let metin2 = metin.clone();
                        let kademe2 = kademe.clone();
                        let effort2 = effort.clone();
                        let passes2 = passes.clone();
                        let ekler2 = ekler.clone();
                        let isci = std::thread::spawn(move || {
                            api2.sohbet_akis(&tid2, &metin2, &ekler2, &kademe2, &effort2, &passes2, judge_aktif, &tx)
                        });
                        for parca in rx {
                            if proxy_c.send_event(Komut::ChatParca(cid.clone(), parca)).is_err() {
                                break;
                            }
                        }
                        match isci.join() {
                            Ok(Ok(v)) => {
                                let meta = v.get("meta").cloned().unwrap_or(serde_json::json!({}));
                                let _ = proxy_c.send_event(Komut::ChatBitti(cid.clone(), meta));
                            }
                            Ok(Err(e)) => {
                                let _ = proxy_c.send_event(Komut::ChatHata(cid.clone(), e));
                            }
                            Err(_) => {
                                let _ = proxy_c.send_event(Komut::ChatHata(cid.clone(), "thread hatasi".into()));
                            }
                        }
                    });
                }
            }
            Event::UserEvent(Komut::TermVeri(veri)) => {
                let js = format!(
                    "window.__sakaiTermVeri && window.__sakaiTermVeri({})",
                    serde_json::to_string(&veri).unwrap_or_else(|_| "\"\"".into())
                );
                let _ = arayuz_wv.evaluate_script(&js);
            }
            Event::UserEvent(Komut::TermKapat) => {
                term = None;
                let _ = arayuz_wv.evaluate_script("window.__sakaiTermKapat && window.__sakaiTermKapat()");
            }
            Event::UserEvent(Komut::TermIstem(cwd)) => {
                term_cwd = std::path::PathBuf::from(&cwd);
                let js = format!(
                    "window.__sakaiTermIstem && window.__sakaiTermIstem({})",
                    serde_json::to_string(&cwd).unwrap_or_else(|_| "\"\"".into())
                );
                let _ = arayuz_wv.evaluate_script(&js);
            }
            Event::UserEvent(Komut::TermYazi(ham)) => {
                use std::io::Write;
                let metin: String = serde_json::from_str(&ham).unwrap_or_default();
                if term.is_none() {
                    term = term_ac(proxy_olay.clone(), term_cols, term_rows, &term_kabuk);
                    if term.is_some() {
                        let _ = arayuz_wv.evaluate_script("window.__sakaiTermModu && window.__sakaiTermModu('pty')");
                    }
                }
                if let Some(t) = term.as_mut() {
                    let _ = t.yazici.write_all(metin.as_bytes());
                    let _ = t.yazici.flush();
                } else {
                    let komut = metin.trim_end_matches(['\r', '\n']).to_string();
                    let cwd = term_cwd.clone();
                    let kabuk = term_kabuk.clone();
                    let api_c = api.clone();
                    let proxy_c = proxy_olay.clone();
                    std::thread::spawn(move || {
                        let (cikti, yeni) = api_c.kabuk_oturum(&cwd, &komut, &kabuk);
                        if !cikti.is_empty() {
                            let _ = proxy_c.send_event(Komut::TermVeri(cikti));
                        }
                        let _ = proxy_c.send_event(Komut::TermIstem(yeni.to_string_lossy().to_string()));
                    });
                }
            }
            Event::UserEvent(Komut::TermBoyut(ham)) => {
                let parcalar: Vec<&str> = ham.split(',').collect();
                if parcalar.len() == 2 {
                    if let (Ok(c), Ok(r)) = (parcalar[0].trim().parse::<u16>(), parcalar[1].trim().parse::<u16>()) {
                        term_cols = c.max(10);
                        term_rows = r.max(5);
                        if term.is_none() {
                            term = term_ac(proxy_olay.clone(), term_cols, term_rows, &term_kabuk);
                            if term.is_some() {
                                let _ = arayuz_wv.evaluate_script("window.__sakaiTermModu && window.__sakaiTermModu('pty')");
                            }
                        }
                        if let Some(t) = term.as_mut() {
                            let _ = t.master.resize(portable_pty::PtySize {
                                rows: term_rows,
                                cols: term_cols,
                                pixel_width: term_cols * 8,
                                pixel_height: term_rows * 16,
                            });
                        }
                    }
                }
            }
            Event::UserEvent(Komut::TermBaslat) => {
                if let Some(mut eski) = term.take() {
                    let _ = eski.cocuk.kill();
                }
                term_cwd = term_bas_klasor();
                let _ = arayuz_wv.evaluate_script("window.__sakaiTermTemizle && window.__sakaiTermTemizle()");
                term = term_ac(proxy_olay.clone(), term_cols, term_rows, &term_kabuk);
                if term.is_some() {
                    let _ = arayuz_wv.evaluate_script("window.__sakaiTermModu && window.__sakaiTermModu('pty')");
                } else {
                    let js = format!(
                        "window.__sakaiTermIstem && window.__sakaiTermIstem({})",
                        serde_json::to_string(&term_cwd.to_string_lossy().to_string()).unwrap_or_else(|_| "\"\"".into())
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
                Komut::TermDurdur => {
                    use std::io::Write;
                    if let Some(t) = term.as_mut() {
                        let _ = t.yazici.write_all(b"\x03");
                        let _ = t.yazici.flush();
                    } else {
                        api.term_durdur();
                    }
                }
                Komut::TermKabuk(kabuk) => {
                    term_kabuk = kabuk;
                }
                Komut::PrefsLogin(acik) => {
                    baslangic_ayarla(acik);
                }
                Komut::PrefsGet => {
                    let js = format!(
                        "window.__sakaiPrefs && window.__sakaiPrefs({{\"startAtLogin\": {}}})",
                        baslangic_durumu()
                    );
                    let _ = arayuz_wv.evaluate_script(&js);
                }
                Komut::TarayiciYukle(_)
                | Komut::TarayiciSinir(_)
                | Komut::TarayiciGizle
                | Komut::TarayiciAdres(_)
                | Komut::SohbetBasla(_)
                | Komut::ChatParca(_, _)
                | Komut::ChatBitti(_, _)
                | Komut::ChatHata(_, _)
                | Komut::TermVeri(_)
                | Komut::TermKapat
                | Komut::TermYazi(_)
                | Komut::TermBoyut(_)
                | Komut::TermBaslat
                | Komut::TermIstem(_) => {}
            },
            _ => {}
        }
    })
}
