// sakai-shell: Rust pencere + WebView2.
// Arayuz: yerel Rust sunucusundan (127.0.0.1:8523) servis edilen HTML/CSS/JS.
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoop},
    window::WindowBuilder,
};
use wry::WebViewBuilder;

const PORT: u16 = 8523;

fn arayuz_klasoru() -> std::path::PathBuf {
    // exe yaninda "ui" varsa onu, yoksa gelistirme klasorunu kullan
    if let Ok(exe) = std::env::current_exe() {
        if let Some(d) = exe.parent() {
            let yan = d.join("ui");
            if yan.is_dir() {
                return yan;
            }
            // target/debug -> rewrite/ui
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
            let servis = tower_http::services::ServeDir::new(&kok).append_index_html_on_directories(true);
            let app = axum::Router::new().fallback_service(servis);
            let adres = format!("127.0.0.1:{PORT}");
            if let Ok(dinle) = tokio::net::TcpListener::bind(&adres).await {
                let _ = axum::serve(dinle, app).await;
            }
        });
    });
}

fn main() -> wry::Result<()> {
    let kok = arayuz_klasoru();
    sunucu_baslat(kok.clone());
    // sunucunun acilmasini bekle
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

    let event_loop = EventLoop::new();
    let pencere = WindowBuilder::new()
        .with_title("sakai")
        .with_inner_size(LogicalSize::new(1240.0, 820.0))
        .build(&event_loop)
        .expect("pencere");

    let _webview = WebViewBuilder::new()
        .with_url(format!("http://127.0.0.1:{PORT}/"))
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
