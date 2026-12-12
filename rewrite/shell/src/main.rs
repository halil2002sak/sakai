#![cfg_attr(windows, windows_subsystem = "windows")]
// sakai-shell: Rust pencere + WebView2.
// Arayuz: yerel Rust sunucusundan (127.0.0.1:8523) servis edilen HTML/CSS/JS.
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy},
    window::WindowBuilder,
};
use axum::{extract::Query, extract::State, response::Json, routing::{get, post}, Router};
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use wry::WebViewBuilder;

const PORT: u16 = 8523;

#[derive(Clone)]
struct SunucuDurum {
    kok: Arc<Mutex<PathBuf>>,
    prefs: PathBuf,
}

fn kok_klasor() -> PathBuf {
    std::env::var("USERPROFILE")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("."))
}

fn prefs_yolu() -> PathBuf {
    std::env::var("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("."))
        .join("sakai-rs")
        .join("prefs.json")
}

/// kok altinda kal (yol kacisi engeli)
fn guvenli_yol(kok: &std::path::Path, rel: &str) -> Option<PathBuf> {
    let rel = rel.replace('\\', "/");
    if rel.starts_with('/') || rel.contains(':') {
        return None;
    }
    for parca in rel.split('/') {
        if parca == ".." {
            return None;
        }
    }
    Some(kok.join(rel))
}

async fn term_calistir(Json(govde): Json<Value>) -> Json<Value> {
    let komut = govde.get("cmd").and_then(|v| v.as_str()).unwrap_or("");
    if komut.trim().is_empty() {
        return Json(json!({"ok": false, "cikti": ""}));
    }
    let cikti = std::process::Command::new("powershell")
        .args(["-NoLogo", "-NoProfile", "-Command", komut])
        .output();
    match cikti {
        Ok(o) => {
            let mut s = String::from_utf8_lossy(&o.stdout).to_string();
            s.push_str(&String::from_utf8_lossy(&o.stderr));
            if s.trim().is_empty() {
                s = format!("(exit {})\n", o.status.code().unwrap_or(-1));
            }
            Json(json!({"ok": true, "cikti": s}))
        }
        Err(e) => Json(json!({"ok": false, "cikti": format!("error: {e}\n")})),
    }
}

fn edge_yolu() -> Option<PathBuf> {
    for a in [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ] {
        let p = PathBuf::from(a);
        if p.exists() {
            return Some(p);
        }
    }
    None
}

async fn tarayici_ac(Json(govde): Json<Value>) -> Json<Value> {
    let url = govde.get("url").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
    if url.is_empty() {
        return Json(json!({"ok": false, "message": "empty url"}));
    }
    let tam = if url.starts_with("http://") || url.starts_with("https://") {
        url
    } else {
        format!("https://{url}")
    };
    match edge_yolu() {
        Some(edge) => {
            let _ = std::process::Command::new(edge)
                .args([format!("--app={tam}"), "--window-size=1200,820".to_string()])
                .spawn();
            Json(json!({"ok": true}))
        }
        None => {
            let _ = std::process::Command::new("cmd")
                .args(["/C", "start", "", &tam])
                .spawn();
            Json(json!({"ok": true}))
        }
    }
}

async fn prefs_get(State(d): State<SunucuDurum>) -> Json<Value> {
    let v = std::fs::read_to_string(&d.prefs)
        .ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .unwrap_or_else(|| json!({}));
    Json(v)
}

async fn prefs_set(State(d): State<SunucuDurum>, Json(govde): Json<Value>) -> Json<Value> {
    if let Some(ust) = d.prefs.parent() {
        let _ = std::fs::create_dir_all(ust);
    }
    let _ = std::fs::write(&d.prefs, serde_json::to_string_pretty(&govde).unwrap_or_default());
    Json(json!({"ok": true}))
}

async fn dosya_kok(State(d): State<SunucuDurum>, Json(govde): Json<Value>) -> Json<Value> {
    let yol = govde.get("path").and_then(|v| v.as_str()).unwrap_or("");
    let p = PathBuf::from(yol);
    if p.is_dir() {
        *d.kok.lock().unwrap() = p;
        Json(json!({"ok": true}))
    } else {
        Json(json!({"ok": false, "message": "not a folder"}))
    }
}

async fn dosya_sec() -> Json<Value> {
    let secim = rfd::FileDialog::new().pick_folder();
    match secim {
        Some(p) => Json(json!({"path": p.to_string_lossy()})),
        None => Json(json!({"path": Value::Null})),
    }
}

async fn dosya_liste(
    State(d): State<SunucuDurum>,
    Query(q): Query<std::collections::HashMap<String, String>>,
) -> Json<Value> {
    let rel = q.get("rel").cloned().unwrap_or_default();
    let kok = d.kok.lock().unwrap().clone();
    let hedef = if rel.is_empty() {
        kok.clone()
    } else {
        match guvenli_yol(&kok, &rel) {
            Some(p) => p,
            None => return Json(json!([])),
        }
    };
    let mut liste: Vec<Value> = Vec::new();
    if let Ok(rd) = std::fs::read_dir(&hedef) {
        for giris in rd.filter_map(|e| e.ok()) {
            let ad = giris.file_name().to_string_lossy().to_string();
            if ad.starts_with('.') {
                continue;
            }
            let klasor = giris.file_type().map(|t| t.is_dir()).unwrap_or(false);
            let yol = if rel.is_empty() {
                ad.clone()
            } else {
                format!("{}/{}", rel.trim_end_matches('/'), ad)
            };
            liste.push(json!({"ad": ad, "yol": yol, "klasor": klasor}));
        }
    }
    liste.sort_by(|a, b| {
        let ak = a.get("klasor").and_then(|v| v.as_bool()).unwrap_or(false);
        let bk = b.get("klasor").and_then(|v| v.as_bool()).unwrap_or(false);
        match (ak, bk) {
            (true, false) => std::cmp::Ordering::Less,
            (false, true) => std::cmp::Ordering::Greater,
            _ => {
                let aa = a.get("ad").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
                let bb = b.get("ad").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
                aa.cmp(&bb)
            }
        }
    });
    Json(Value::Array(liste))
}

async fn dosya_oku(
    State(d): State<SunucuDurum>,
    Query(q): Query<std::collections::HashMap<String, String>>,
) -> (axum::http::StatusCode, String) {
    let yol = q.get("yol").cloned().unwrap_or_default();
    let kok = d.kok.lock().unwrap().clone();
    let Some(p) = guvenli_yol(&kok, &yol) else {
        return (axum::http::StatusCode::FORBIDDEN, "path outside root".into());
    };
    match std::fs::read_to_string(&p) {
        Ok(s) => (axum::http::StatusCode::OK, s),
        Err(e) => (axum::http::StatusCode::BAD_REQUEST, e.to_string()),
    }
}

async fn dosya_yaz(State(d): State<SunucuDurum>, Json(govde): Json<Value>) -> Json<Value> {
    let yol = govde.get("yol").and_then(|v| v.as_str()).unwrap_or("");
    let icerik = govde.get("icerik").and_then(|v| v.as_str()).unwrap_or("");
    let kok = d.kok.lock().unwrap().clone();
    let Some(p) = guvenli_yol(&kok, yol) else {
        return Json(json!({"ok": false, "message": "path outside root"}));
    };
    match std::fs::write(&p, icerik) {
        Ok(_) => Json(json!({"ok": true})),
        Err(e) => Json(json!({"ok": false, "message": e.to_string()})),
    }
}

async fn dosya_yeni(State(d): State<SunucuDurum>, Json(govde): Json<Value>) -> Json<Value> {
    let yol = govde.get("yol").and_then(|v| v.as_str()).unwrap_or("");
    let kok = d.kok.lock().unwrap().clone();
    let Some(p) = guvenli_yol(&kok, yol) else {
        return Json(json!({"ok": false, "message": "path outside root"}));
    };
    if let Some(ust) = p.parent() {
        let _ = std::fs::create_dir_all(ust);
    }
    match std::fs::write(&p, "") {
        Ok(_) => Json(json!({"ok": true})),
        Err(e) => Json(json!({"ok": false, "message": e.to_string()})),
    }
}

#[derive(Debug, Clone, Copy)]
enum Komut {
    Kucult,
    Buyut,
    Kapat,
    Surukle,
}

fn arayuz_klasoru() -> std::path::PathBuf {
    if let Ok(ozel) = std::env::var("SAKAI_UI_DIR") {
        let p = std::path::PathBuf::from(ozel);
        if p.is_dir() {
            return p;
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(d) = exe.parent() {
            let yan = d.join("ui");
            if yan.is_dir() {
                return yan;
            }
            let mut ust = Some(d.to_path_buf());
            for _ in 0..4 {
                if let Some(x) = ust {
                    let aday = x.join("ui");
                    if aday.is_dir() {
                        return aday;
                    }
                    ust = x.parent().map(|p| p.to_path_buf());
                }
            }
        }
    }
    std::path::PathBuf::from("ui")
}

fn sunucu_baslat(kok: std::path::PathBuf) {
    std::thread::spawn(move || {
        let rt = tokio::runtime::Runtime::new().expect("tokio");
        rt.block_on(async move {
            let durum = SunucuDurum {
                kok: Arc::new(Mutex::new(kok_klasor())),
                prefs: prefs_yolu(),
            };
            let servis = tower_http::services::ServeDir::new(&kok).append_index_html_on_directories(true);
            let app = Router::new()
                .route("/api/prefs", get(prefs_get).post(prefs_set))
                .route("/api/term/run", post(term_calistir))
                .route("/api/open", post(tarayici_ac))
                .route("/api/files/root", post(dosya_kok))
                .route("/api/files/choose", post(dosya_sec))
                .route("/api/files/list", get(dosya_liste))
                .route("/api/files/read", get(dosya_oku))
                .route("/api/files/write", post(dosya_yaz))
                .route("/api/files/new", post(dosya_yeni))
                .fallback_service(servis)
                .with_state(durum);
            let adres = format!("127.0.0.1:{PORT}");
            if let Ok(dinle) = tokio::net::TcpListener::bind(&adres).await {
                let _ = axum::serve(dinle, app).await;
            }
        });
    });
}

fn komut_coz(govde: &str) -> Option<Komut> {
    match govde {
        "minimize" => Some(Komut::Kucult),
        "maximize" => Some(Komut::Buyut),
        "close" => Some(Komut::Kapat),
        "drag" => Some(Komut::Surukle),
        _ => None,
    }
}

fn main() -> wry::Result<()> {
    let kok = arayuz_klasoru();
    sunucu_baslat(kok.clone());
    for _ in 0..40 {
        if std::net::TcpStream::connect_timeout(
            &format!("127.0.0.1:{PORT}").parse().unwrap(),
            std::time::Duration::from_millis(100),
        )
        .is_ok()
        {
            break;
        }
        std::thread::sleep(std::time::Duration::from_millis(100));
    }

    let event_loop = EventLoopBuilder::<Komut>::with_user_event().build();
    let proxy: EventLoopProxy<Komut> = event_loop.create_proxy();

    let pencere = WindowBuilder::new()
        .with_title("sakai")
        .with_decorations(false)
        .with_inner_size(LogicalSize::new(1240.0, 820.0))
        .with_min_inner_size(LogicalSize::new(900.0, 600.0))
        .build(&event_loop)
        .expect("pencere");

    let _webview = WebViewBuilder::new()
        .with_url(format!(
            "http://127.0.0.1:{PORT}/?v={}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_millis())
                .unwrap_or(0)
        ))
        .with_devtools(true)
        .with_ipc_handler(move |istek| {
            if let Some(k) = komut_coz(istek.body().trim()) {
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
            } => {
                *kontrol = ControlFlow::Exit;
            }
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
