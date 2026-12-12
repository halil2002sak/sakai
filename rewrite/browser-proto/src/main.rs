// browser-proto: iced penceresi + gomulu WebView2 (cocuk pencere)
#![cfg_attr(windows, windows_subsystem = "windows")]

use iced::widget::{button, column, row, text, text_input, Space};
use iced::{Element, Length, Subscription, Task};
use std::cell::RefCell;

thread_local! {
    static TARAYICI: RefCell<Option<wry::WebView>> = const { RefCell::new(None) };
}

const UST_YUKSEKLIK: f64 = 52.0;

fn main() -> iced::Result {
    iced::application("sakai", Uygulama::guncelle, Uygulama::gorunum)
        .subscription(abonelik)
        .theme(|_| iced::Theme::Dark)
        .window_size((1100.0, 760.0))
        .run_with(yeni)
}

#[derive(Default)]
struct Uygulama {
    adres: String,
    acik: bool,
    durum: String,
    boyut: (f32, f32),
}

#[derive(Debug, Clone)]
enum Mesaj {
    Adres(String),
    Ac,
    Kapat,
    YenidenBoyut(f32, f32),
    Hazir(Result<(), String>),
    IdAlindi(Option<iced::window::Id>),
}

fn yeni() -> (Uygulama, Task<Mesaj>) {
    (
        Uygulama {
            adres: "https://example.com".into(),
            acik: false,
            durum: "hazir".into(),
            boyut: (1100.0, 760.0),
        },
        {
            if std::env::var("SAKAI_PROTO_AUTO").is_ok() {
                Task::perform(async {}, |_| Mesaj::Ac)
            } else {
                Task::none()
            }
        },
    )
}

fn abonelik(_: &Uygulama) -> Subscription<Mesaj> {
    iced::window::resize_events().map(|(_id, s)| Mesaj::YenidenBoyut(s.width, s.height))
}

fn sinirlar(boyut: (f32, f32)) -> wry::Rect {
    use wry::dpi::{PhysicalPosition, PhysicalSize};
    let olcek = 1.0; // TODO: DPI
    let x = 0.0;
    let y = UST_YUKSEKLIK;
    let w = (boyut.0 as f64 * olcek).max(1.0);
    let h = ((boyut.1 as f64 - UST_YUKSEKLIK) * olcek).max(1.0);
    wry::Rect {
        position: wry::dpi::Position::Physical(PhysicalPosition::new(x as i32, y as i32)),
        size: wry::dpi::Size::Physical(PhysicalSize::new(w as u32, h as u32)),
    }
}

impl Uygulama {
fn guncelle(&mut self, mesaj: Mesaj) -> Task<Mesaj> {
    match mesaj {
        Mesaj::Adres(s) => self.adres = s,
        Mesaj::Ac => {
            let adres = self.adres.trim().to_string();
            if adres.is_empty() {
                return Task::none();
            }
            let tam = if adres.starts_with("http") { adres } else { format!("https://{adres}") };
            let boyut = self.boyut;
            self.acik = true;
            self.durum = "yukleniyor...".into();
            self.adres = tam.clone();
            return iced::window::get_oldest().map(Mesaj::IdAlindi);
        }
        Mesaj::IdAlindi(id) => {
            let Some(id) = id else {
                self.durum = "pencere yok".into();
                return Task::none();
            };
            let tam = self.adres.clone();
            let boyut = self.boyut;
            return iced::window::run_with_handle(id, move |handle| {
                let sonuc = TARAYICI.with(|k| {
                    if k.borrow().is_some() {
                        return Ok(());
                    }
                    let wv = wry::WebViewBuilder::new()
                        .with_url(&tam)
                        .with_bounds(sinirlar(boyut))
                        .with_devtools(true)
                        .build_as_child(&handle);
                    match wv {
                        Ok(w) => {
                            *k.borrow_mut() = Some(w);
                            Ok(())
                        }
                        Err(e) => Err(e.to_string()),
                    }
                });
                sonuc
            })
            .map(Mesaj::Hazir);
        }
        Mesaj::Kapat => {
            TARAYICI.with(|k| {
                if let Some(w) = k.borrow_mut().take() {
                    let _ = w.set_visible(false);
                    drop(w);
                }
            });
            self.acik = false;
            self.durum = "kapali".into();
        }
        Mesaj::YenidenBoyut(w, h) => {
            self.boyut = (w, h);
            if self.acik {
                TARAYICI.with(|k| {
                    if let Some(wv) = k.borrow().as_ref() {
                        let _ = wv.set_bounds(sinirlar((w, h)));
                    }
                });
            }
        }
        Mesaj::Hazir(sonuc) => match sonuc {
            Ok(_) => self.durum = "tarayici acik".into(),
            Err(e) => {
                self.durum = format!("hata: {e}");
                self.acik = false;
            }
        },
    }
    Task::none()
}

fn gorunum(&self) -> Element<'_, Mesaj> {
    column![
        row![
            text("sakai").size(16),
            Space::with_width(16),
            text_input("https://...", &self.adres)
                .on_input(Mesaj::Adres)
                .on_submit(Mesaj::Ac)
                .padding(8)
                .width(Length::Fill),
            button(text("Ac")).on_press(Mesaj::Ac).padding(8),
            button(text("Kapat")).on_press(Mesaj::Kapat).padding(8),
        ]
        .spacing(8)
        .padding(10)
        .height(Length::Fixed(UST_YUKSEKLIK as f32)),
        iced::widget::container(text(self.durum.clone()).size(12)).padding(10),
    ]
    .height(Length::Fill)
    .into()
}
}
