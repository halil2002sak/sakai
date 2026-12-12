// sakai-app (Rust + iced) - Faz 2 iskeleti: Home + Chat spike.
// Gateway 127.0.0.1:8520'deki Rust sunucusuna baglanacak.

use iced::widget::{column, row, text, text_input, Space};
use iced::{Element, Length, Subscription, Task};

#[derive(Default)]
struct Uygulama {
    girdi: String,
    mesajlar: Vec<String>,
    durum: String,
}

#[derive(Debug, Clone)]
enum Mesaj {
    GirdiDegisti(String),
    Gonder,
    Sifirla,
}

fn main() -> iced::Result {
    iced::application("sakai", Uygulama::guncelle, Uygulama::gorunum)
        .subscription(|_| Subscription::none())
        .run()
}

impl Uygulama {
    fn guncelle(&mut self, mesaj: Mesaj) -> Task<Mesaj> {
        match mesaj {
            Mesaj::GirdiDegisti(s) => self.girdi = s,
            Mesaj::Gonder => {
                if !self.girdi.trim().is_empty() {
                    self.mesajlar.push(format!("sen: {}", self.girdi.trim()));
                    self.girdi.clear();
                    self.durum = "gateway baglantisi Faz 2'de kurulacak".into();
                }
            }
            Mesaj::Sifirla => {
                self.mesajlar.clear();
                self.durum.clear();
            }
        }
        Task::none()
    }

    fn gorunum(&self) -> Element<'_, Mesaj> {
        let baslik = text("sakai").size(28);
        let durum = text(if self.durum.is_empty() {
            "hazir (Rust spike)".to_string()
        } else {
            self.durum.clone()
        })
        .size(13);
        let gecmis: Vec<Element<'_, Mesaj>> =
            self.mesajlar.iter().map(|m| text(m.clone()).size(15).into()).collect();
        column![
            baslik,
            durum,
            Space::with_height(12),
            column(gecmis).spacing(6),
            Space::with_height(Length::Fill),
            row![
                text_input("bir sey yaz...", &self.girdi)
                    .on_input(Mesaj::GirdiDegisti)
                    .on_submit(Mesaj::Gonder)
                    .width(Length::Fill),
                iced::widget::Space::with_width(8),
                iced::widget::button(text("Gonder")).on_press(Mesaj::Gonder),
            ]
            .spacing(8),
        ]
        .spacing(10)
        .padding(20)
        .into()
    }
}
