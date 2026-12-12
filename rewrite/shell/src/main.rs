// sakai-shell: Rust pencere + WebView2.
// Arayuz: yerel Rust sunucusundan (127.0.0.1:8523) servis edilen HTML/CSS/JS.
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy},
    window::WindowBuilder,
};
use wry::WebViewBuilder;

const PORT: u16 = 8523;

#[derive(Debug, Clone, Copy)]
enum Komut {
    Kucult,
    Buyut,
    Kapat,
    Surukle,
}

fn arayuz_klasoru() -> std::path::PathBuf {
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
            let servis = tower_http::services::ServeDir::new(&kok).append_index_html_on_directories(true);
            let app = axum::Router::new().fallback_service(servis);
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
        .with_url(format!("http://127.0.0.1:{PORT}/"))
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
