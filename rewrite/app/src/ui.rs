// ui.rs - arayuz v2: sol menu + ust bar + icerik + durum cubugu
use crate::dil::t;
use crate::{api, tema, App, Browser, Chat, Files, Mesaj, Sekme, SekmeTuru, Terminal, Tur};
use iced::widget::{
    button, column, container, markdown, pick_list, row, scrollable, text, text_editor, text_input,
    Space,
};
use iced::{Alignment, Element, Font, Length};

const GUTTER: u16 = 22;
const ICERIK_GENISLIK: f32 = 960.0;

fn kalin() -> Font {
    Font {
        weight: iced::font::Weight::Semibold,
        ..Font::DEFAULT
    }
}

pub fn gorunum(app: &App) -> Element<'_, Mesaj> {
    column![
        ust_bar(app),
        if app.menu_acik {
            menu_paneli(app)
        } else {
            Space::with_height(0).into()
        },
        ayrac(),
        icerik(app),
        durum_cubugu(app),
    ]
    .width(Length::Fill)
    .height(Length::Fill)
    .into()
}

// ---------- ust bar ----------

fn marka() -> Element<'static, Mesaj> {
    row![
        container(text("s").size(11).color(tema::BG).font(kalin()))
            .width(20)
            .height(20)
            .center_x(20)
            .center_y(20)
            .style(|_| container::Style {
                background: Some(iced::Background::Color(tema::ACCENT)),
                border: iced::Border {
                    color: iced::Color::TRANSPARENT,
                    width: 0.0,
                    radius: 6.0.into(),
                },
                ..container::Style::default()
            }),
        Space::with_width(7),
        text("sakai").size(13).font(kalin()),
        Space::with_width(5),
        text("v1.0").size(9).color(tema::FAINT),
    ]
    .align_y(Alignment::Center)
    .into()
}

fn ust_bar(app: &App) -> Element<'_, Mesaj> {
    let mut seri: Vec<Element<'_, Mesaj>> = Vec::new();
    for (i, s) in app.sekmeler.iter().enumerate() {
        let secili = i == app.aktif;
        let baslik = sekme_baslik(app, s);
        let kisa = if baslik.chars().count() > 22 {
            format!("{}…", baslik.chars().take(22).collect::<String>())
        } else {
            baslik
        };
        seri.push(
            row![
                button(text(kisa).size(11))
                    .on_press(Mesaj::SekmeSec(i))
                    .padding([4, 8])
                    .style(tema::sekme(secili)),
                button(text("×").size(11))
                    .on_press(Mesaj::SekmeKapat(s.kimlik))
                    .padding([2, 4])
                    .style(tema::sade_dugme),
            ]
            .spacing(1)
            .align_y(Alignment::Center)
            .into(),
        );
    }

    let model_cipi = container(
        row![
            text("●").size(7).color(tema::OK),
            text(app.ayar.tier.to_uppercase()).size(9.5).color(tema::MUTED),
        ]
        .spacing(5)
        .align_y(Alignment::Center),
    )
    .padding([4, 9])
    .style(|_| tema::vurgulu_kart());

    container(
        row![
            marka(),
            Space::with_width(12),
            scrollable(row(seri).spacing(2))
                .direction(scrollable::Direction::Horizontal(
                    scrollable::Scrollbar::default()
                ))
                .width(Length::Fill),
            button(text("+").size(13))
                .on_press(Mesaj::MenuAc(!app.menu_acik))
                .padding([1, 8])
                .style(tema::sade_dugme),
            Space::with_width(6),
            model_cipi,
        ]
        .spacing(4)
        .align_y(Alignment::Center),
    )
    .padding([7, 12])
    .width(Length::Fill)
    .style(|_| tema::serit_zemin())
    .into()
}

fn menu_paneli(app: &App) -> Element<'_, Mesaj> {
    let mut ogeler: Vec<Element<'_, Mesaj>> = Vec::new();
    ogeler.push(
        button(text(t(app.dil, "action.newChat")).size(10.5))
            .on_press(Mesaj::YeniSohbet)
            .padding([5, 10])
            .style(tema::birincil)
            .into(),
    );
    for tur in [
        Tur::Home,
        Tur::Sessions,
        Tur::Files,
        Tur::Terminal,
        Tur::Browser,
        Tur::Logs,
        Tur::Settings,
    ] {
        ogeler.push(
            button(text(t(app.dil, tur.anahtar())).size(10.5))
                .on_press(Mesaj::SekmeAc(tur))
                .padding([5, 10])
                .style(tema::dugme)
                .into(),
        );
    }

    container(
        row(ogeler)
            .spacing(6)
            .align_y(Alignment::Center),
    )
    .padding([8, 12])
    .width(Length::Fill)
    .style(|_| tema::kart())
    .into()
}

fn sekme_baslik(app: &App, s: &Sekme) -> String {
    match &s.tur {
        SekmeTuru::Chat(c) => {
            if c.baslik.trim().is_empty() {
                t(app.dil, "nav.chat").to_string()
            } else {
                c.baslik.clone()
            }
        }
        SekmeTuru::Files(f) => f
            .kok
            .file_name()
            .map(|x| x.to_string_lossy().to_string())
            .unwrap_or_else(|| t(app.dil, "nav.files").to_string()),
        SekmeTuru::Home => t(app.dil, "nav.home").to_string(),
        SekmeTuru::Sessions => t(app.dil, "nav.sessions").to_string(),
        SekmeTuru::Logs => t(app.dil, "nav.logs").to_string(),
        SekmeTuru::Terminal(_) => t(app.dil, "nav.terminal").to_string(),
        SekmeTuru::Browser(_) => t(app.dil, "nav.browser").to_string(),
        SekmeTuru::Settings => t(app.dil, "nav.settings").to_string(),
    }
}

fn tur_discriminant(tur: &Tur) -> std::mem::Discriminant<SekmeTuru> {
    let ornek = match tur {
        Tur::Home => SekmeTuru::Home,
        Tur::Chat => SekmeTuru::Chat(Chat {
            thread_id: None,
            baslik: String::new(),
            mesajlar: Vec::new(),
            girdi: String::new(),
            mesgul: false,
            meta: None,
            hata: None,
            bilgi: String::new(),
            md: Vec::new(),
        }),
        Tur::Sessions => SekmeTuru::Sessions,
        Tur::Logs => SekmeTuru::Logs,
        Tur::Files => SekmeTuru::Files(Files {
            kok: Default::default(),
            girdiler: Vec::new(),
            secili: None,
            editor: text_editor::Content::new(),
            kirli: false,
            mesaj: String::new(),
        }),
        Tur::Terminal => SekmeTuru::Terminal(Terminal {
            girdi: String::new(),
            cikti: String::new(),
            calisiyor: false,
            pty: None,
        }),
        Tur::Browser => SekmeTuru::Browser(Browser {
            url: String::new(),
            mesaj: String::new(),
        }),
        Tur::Settings => SekmeTuru::Settings,
    };
    std::mem::discriminant(&ornek)
}

// ---------- icerik ----------

fn icerik(app: &App) -> Element<'_, Mesaj> {
    match &app.sekme().tur {
        SekmeTuru::Home => home(app),
        SekmeTuru::Chat(c) => chat(app, app.sekme().kimlik, c),
        SekmeTuru::Sessions => sessions(app),
        SekmeTuru::Logs => logs(app),
        SekmeTuru::Files(f) => files(f, app),
        SekmeTuru::Terminal(tm) => terminal(tm, app),
        SekmeTuru::Browser(b) => browser(b, app),
        SekmeTuru::Settings => settings(app),
    }
}

fn durum_cubugu(app: &App) -> Element<'_, Mesaj> {
    let cevrimici = !app.durum.contains("offline");
    container(
        row![
            text("●")
                .size(7)
                .color(if cevrimici { tema::OK } else { tema::BAD }),
            text("127.0.0.1:8520").size(9.5).color(tema::FAINT),
            text("·").size(9).color(tema::LINE2),
            text(app.durum.clone()).size(9.5).color(tema::MUTED),
            Space::with_width(Length::Fill),
            text(format!("{} {}", app.modeller.len(), t(app.dil, "home.models")))
                .size(9.5)
                .color(tema::FAINT),
            text("·").size(9).color(tema::LINE2),
            text(format!("{} {}", t(app.dil, "settings.tier"), app.ayar.tier))
                .size(9.5)
                .color(tema::FAINT),
            text("·").size(9).color(tema::LINE2),
            text(format!("{} {}", app.sekmeler.len(), t(app.dil, "bar.tabs")))
                .size(9.5)
                .color(tema::FAINT),
        ]
        .spacing(7)
        .align_y(Alignment::Center)
        .padding([5, 14]),
    )
    .width(Length::Fill)
    .style(|_| tema::serit_zemin())
    .into()
}

// ---------- ortak ----------

fn kaydirmali<'a>(icerik: impl Into<Element<'a, Mesaj>>) -> scrollable::Scrollable<'a, Mesaj> {
    scrollable(icerik).style(tema::kaydirma)
}

fn orta(icerik: Element<'_, Mesaj>) -> Element<'_, Mesaj> {
    row![
        Space::with_width(Length::Fill),
        container(icerik).width(Length::Fixed(ICERIK_GENISLIK)),
        Space::with_width(Length::Fill),
    ]
    .into()
}

fn sayfa_basligi<'a>(
    app: &'a App,
    baslik: &'a str,
    alt: Option<&'a str>,
) -> Element<'a, Mesaj> {
    let _ = app;
    let mut k = column![text(baslik.to_string()).size(27).font(kalin())].spacing(4);
    if let Some(alt) = alt {
        k = k.push(text(alt.to_string()).size(11.5).color(tema::MUTED));
    }
    k.into()
}

fn kart(icerik: Element<'_, Mesaj>) -> Element<'_, Mesaj> {
    container(icerik)
        .padding(16)
        .width(Length::Fill)
        .style(|_| tema::kart())
        .into()
}

fn ayrac<'a>() -> Element<'a, Mesaj> {
    container(Space::with_height(1))
        .width(Length::Fill)
        .height(1)
        .style(|_| tema::ayrac())
        .into()
}

fn kucuk_etiket<'a>(metin: &str) -> Element<'a, Mesaj> {
    text(metin.to_uppercase())
        .size(8.5)
        .color(tema::FAINT)
        .into()
}

// ---------- Home ----------

fn home(app: &App) -> Element<'_, Mesaj> {
    let anahtarli = app
        .saglayicilar
        .iter()
        .filter(|p| p.get("hasKey").and_then(|x| x.as_bool()).unwrap_or(false))
        .count();

    let mut son: Vec<Element<'_, Mesaj>> = Vec::new();
    if app.threadler.is_empty() {
        son.push(
            container(
                column![
                    text(t(app.dil, "home.empty")).size(12).color(tema::MUTED),
                    Space::with_height(10),
                    button(text(t(app.dil, "action.newChat")).size(10.5))
                        .on_press(Mesaj::YeniSohbet)
                        .padding([6, 11])
                        .style(tema::dugme),
                ]
                .spacing(0)
                .align_x(Alignment::Center),
            )
            .padding([36, 2])
            .width(Length::Fill)
            .center_x(Length::Fill)
            .into(),
        );
    }
    for th in app.threadler.iter().take(8) {
        son.push(thread_satiri(app, th));
    }

    let sag = column![
        kucuk_etiket(t(app.dil, "home.system")),
        Space::with_height(10),
        sistem_satiri(app, "home.gateway", "127.0.0.1:8520"),
        ayrac(),
        sistem_satiri(app, "home.models", &app.modeller.len().to_string()),
        ayrac(),
        sistem_satiri(
            app,
            "home.providers",
            &format!("{anahtarli}/{}", app.saglayicilar.len())
        ),
        ayrac(),
        sistem_satiri(app, "home.threads", &app.threadler.len().to_string()),
    ]
    .spacing(8);

    let govde = column![
        Space::with_height(22),
        sayfa_basligi(app, t(app.dil, "nav.home"), Some(t(app.dil, "home.subtitle"))),
        Space::with_height(20),
        row![
            eylem_karti(
                app,
                "action.newChat",
                "Start a conversation",
                Mesaj::YeniSohbet,
                true
            ),
            eylem_karti(app, "nav.files", "Browse and edit", Mesaj::SekmeAc(Tur::Files), false),
            eylem_karti(
                app,
                "nav.terminal",
                "Run commands",
                Mesaj::SekmeAc(Tur::Terminal),
                false
            ),
        ]
        .spacing(10),
        Space::with_height(18),
        row![
            container(
                column![
                    row![
                        kucuk_etiket(t(app.dil, "home.recent")),
                        Space::with_width(Length::Fill),
                        button(text(t(app.dil, "nav.sessions")).size(9.5))
                            .on_press(Mesaj::SekmeAc(Tur::Sessions))
                            .padding([2, 7])
                            .style(tema::sade_dugme),
                    ]
                    .align_y(Alignment::Center),
                    Space::with_height(8),
                    kaydirmali(column(son).spacing(1)).height(Length::Fill),
                ]
                .spacing(0)
                .height(Length::Fill),
            )
            .padding(16)
            .height(Length::Fill)
            .style(|_| tema::kart()),
            Space::with_width(12),
            container(sag)
                .padding(16)
                .width(Length::Fixed(280.0))
                .height(Length::Fill)
                .style(|_| tema::kart()),
        ]
        .height(Length::Fill),
        Space::with_height(18),
    ]
    .spacing(0)
    .height(Length::Fill);

    container(orta(govde.into()))
        .padding([0, GUTTER])
        .height(Length::Fill)
        .into()
}

fn eylem_karti<'a>(
    app: &'a App,
    anahtar: &str,
    alt: &str,
    mesaj: Mesaj,
    birincil: bool,
) -> Element<'a, Mesaj> {
    let icerik = row![
        container(text("+").size(12).color(if birincil { tema::TEXT } else { tema::MUTED }))
            .width(24)
            .height(24)
            .center_x(24)
            .center_y(24)
            .style(move |_| container::Style {
                background: Some(iced::Background::Color(if birincil {
                    tema::ACCENT_SOFT
                } else {
                    tema::PANEL3
                })),
                border: iced::Border {
                    color: tema::LINE2,
                    width: 1.0,
                    radius: 7.0.into(),
                },
                ..container::Style::default()
            }),
        Space::with_width(10),
        column![
            text(t(app.dil, anahtar)).size(12).font(kalin()),
            Space::with_height(2),
            text(alt.to_string()).size(9.5).color(tema::MUTED),
        ]
        .spacing(0),
    ]
    .align_y(Alignment::Center);

    button(container(icerik).width(Length::Fill).padding([0, 1]))
        .on_press(mesaj)
        .width(Length::Fill)
        .padding([11, 13])
        .style(move |th, st| {
            if birincil {
                let mut s = tema::dugme(th, st);
                s.border.color = tema::LINE2;
                s
            } else {
                tema::dugme(th, st)
            }
        })
        .into()
}

fn sistem_satiri<'a>(app: &'a App, anahtar: &str, deger: &str) -> Element<'a, Mesaj> {
    row![
        text(t(app.dil, anahtar)).size(10.5).color(tema::MUTED),
        Space::with_width(Length::Fill),
        text(deger.to_string()).size(10.5),
    ]
    .align_y(Alignment::Center)
    .into()
}

fn thread_satiri<'a>(app: &'a App, th: &'a api::ThreadSatir) -> Element<'a, Mesaj> {
    let baslik = if th.title.trim().is_empty() {
        t(app.dil, "nav.chat").to_string()
    } else {
        th.title.clone()
    };
    let alt = if th.summary.trim().is_empty() {
        format!("{} messages", th.count)
    } else {
        th.summary.clone()
    };
    button(
        row![
            column![
                text(baslik).size(12),
                text(alt).size(10).color(tema::MUTED),
            ]
            .spacing(2)
            .width(Length::Fill),
            text(tarih(th.updated_at)).size(9.5).color(tema::FAINT),
        ]
        .spacing(10)
        .align_y(Alignment::Center),
    )
    .on_press(Mesaj::SohbetHazir(
        0,
        Some(th.id.clone()),
        th.title.clone(),
        Vec::new(),
    ))
    .width(Length::Fill)
    .padding([7, 8])
    .style(tema::satir_dugme)
    .into()
}

fn tarih(ms: i64) -> String {
    if ms <= 0 {
        return "-".into();
    }
    let sn = ms / 1000;
    let gun = sn / 86400;
    let kalan = sn % 86400;
    let (sa, dk) = (kalan / 3600, (kalan % 3600) / 60);
    let z = gun + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    format!("{d:02}.{m:02}.{y} {sa:02}:{dk:02}")
}

// ---------- Chat ----------

fn chat<'a>(app: &'a App, kimlik: u64, c: &'a Chat) -> Element<'a, Mesaj> {
    let bas = container(
        row![
            column![
                text(if c.baslik.trim().is_empty() {
                    t(app.dil, "nav.chat").to_string()
                } else {
                    c.baslik.clone()
                })
                .size(13)
                .font(kalin()),
                text(match &c.thread_id {
                    Some(id) => format!("{} {}", t(app.dil, "chat.thread"), &id[..id.len().min(8)]),
                    None => String::new(),
                })
                .size(9.5)
                .color(tema::FAINT),
            ]
            .spacing(1),
            Space::with_width(Length::Fill),
            button(text(t(app.dil, "action.regenerate")).size(10))
                .on_press(Mesaj::ChatYeniden(kimlik))
                .padding([4, 8])
                .style(tema::dugme),
            button(text(t(app.dil, "action.why")).size(10))
                .on_press(Mesaj::ChatBilgi(kimlik))
                .padding([4, 8])
                .style(tema::dugme),
        ]
        .spacing(6)
        .align_y(Alignment::Center),
    )
    .padding([10, 20])
    .width(Length::Fill);

    let mut kutular: Vec<Element<'a, Mesaj>> = Vec::new();
    if c.mesajlar.is_empty() {
        kutular.push(
            container(
                column![
                    text(t(app.dil, "chat.empty")).size(14).font(kalin()),
                    Space::with_height(4),
                    text(t(app.dil, "chat.hint")).size(11).color(tema::MUTED),
                ]
                .spacing(0),
            )
            .padding([30, 2])
            .into(),
        );
    }
    for (i, m) in c.mesajlar.iter().enumerate() {
        let md = c.md.get(i).and_then(|x| x.as_ref());
        kutular.push(mesaj_karti(app, kimlik, m, md, i + 1 == c.mesajlar.len()));
    }

    let akis = kaydirmali(column(kutular).spacing(18))
        .id(scrollable::Id::new(format!("chat-{kimlik}")))
        .height(Length::Fill);

    let mut alt: Vec<Element<'a, Mesaj>> = Vec::new();
    if !c.bilgi.is_empty() {
        alt.push(
            container(
                text(c.bilgi.clone())
                    .size(10)
                    .font(Font::MONOSPACE)
                    .color(tema::MUTED),
            )
            .padding([8, 11])
            .width(Length::Fill)
            .style(|_| tema::vurgulu_kart())
            .into(),
        );
    }
    if let Some(h) = &c.hata {
        alt.push(text(h.clone()).size(10.5).color(tema::BAD).into());
    }

    let govde = column![
        akis,
        Space::with_height(8),
        column(alt).spacing(6),
        container(
            row![
                text_input(t(app.dil, "chat.placeholder"), &c.girdi)
                    .on_input(move |s| Mesaj::ChatGirdi(kimlik, s))
                    .on_submit(Mesaj::ChatGonder(kimlik))
                    .padding([10, 12])
                    .style(tema::seffaf_girdi)
                    .width(Length::Fill),
                button(text(if c.mesgul {
                    "…".to_string()
                } else {
                    t(app.dil, "action.send").to_string()
                }))
                .on_press(Mesaj::ChatGonder(kimlik))
                .padding([9, 16])
                .style(tema::birincil),
            ]
            .spacing(8)
            .align_y(Alignment::Center),
        )
        .padding(6)
        .style(|_| tema::kompozitor()),
        Space::with_height(14),
    ]
    .height(Length::Fill);

    column![
        bas,
        ayrac(),
        container(row![
            Space::with_width(Length::Fill),
            container(govde).width(Length::Fixed(820.0)).height(Length::Fill),
            Space::with_width(Length::Fill),
        ])
        .padding([16, 0])
        .height(Length::Fill),
    ]
    .height(Length::Fill)
    .into()
}

fn mesaj_karti<'a>(
    app: &'a App,
    kimlik: u64,
    m: &'a api::MesajSatir,
    md: Option<&'a Vec<markdown::Item>>,
    son: bool,
) -> Element<'a, Mesaj> {
    let kullanici = m.rol == "user";

    if kullanici {
        return row![
            Space::with_width(Length::Fill),
            container(text(m.metin.clone()).size(13))
                .max_width(600)
                .padding([10, 14])
                .style(|_| tema::kullanici_balonu()),
        ]
        .into();
    }

    let govde: Element<'a, Mesaj> = if let Some(items) = md {
        let stil = markdown::Style::from_palette(tema::tema().palette());
        markdown::view(items.iter(), markdown::Settings::with_text_size(13.5), stil)
            .map(Mesaj::Baglanti)
    } else {
        text(m.metin.clone()).size(13.5).width(Length::Fill).into()
    };

    let mut bas = row![
        text(t(app.dil, "chat.sakai").to_uppercase())
            .size(8.5)
            .color(tema::FAINT),
        Space::with_width(Length::Fill),
    ]
    .align_y(Alignment::Center);
    if son {
        bas = bas.push(
            button(text(t(app.dil, "action.copy")).size(9))
                .on_press(Mesaj::ChatKopyala(m.metin.clone()))
                .padding([2, 6])
                .style(tema::sade_dugme),
        );
        bas = bas.push(
            button(text(t(app.dil, "action.why")).size(9))
                .on_press(Mesaj::ChatBilgi(kimlik))
                .padding([2, 6])
                .style(tema::sade_dugme),
        );
    }

    container(column![bas, govde].spacing(7))
        .padding([0, 2])
        .width(Length::Fill)
        .style(|_| tema::asistan_alani())
        .into()
}

// ---------- Sessions ----------

fn sessions(app: &App) -> Element<'_, Mesaj> {
    let arsivde = app.arsiv_gorunum;
    let liste = if arsivde { &app.arsiv } else { &app.threadler };

    let bas = row![
        sayfa_basligi(app, t(app.dil, "nav.sessions"), None),
        Space::with_width(Length::Fill),
        button(text(t(app.dil, "sessions.active")).size(10.5))
            .on_press(Mesaj::ArsivGoster(false))
            .padding([5, 10])
            .style(tema::sekme(!arsivde)),
        button(text(t(app.dil, "sessions.archive")).size(10.5))
            .on_press(Mesaj::ArsivGoster(true))
            .padding([5, 10])
            .style(tema::sekme(arsivde)),
    ]
    .spacing(6)
    .align_y(Alignment::Center);

    let mut satirlar: Vec<Element<'_, Mesaj>> = Vec::new();
    if liste.is_empty() {
        satirlar.push(
            container(text(t(app.dil, "sessions.empty")).size(12).color(tema::MUTED))
                .padding([16, 4])
                .into(),
        );
    }
    for th in liste {
        let baslik = if th.title.trim().is_empty() {
            t(app.dil, "nav.chat").to_string()
        } else {
            th.title.clone()
        };
        let alt = if th.summary.trim().is_empty() {
            format!("{} messages", th.count)
        } else {
            th.summary.clone()
        };
        let mut dugmeler: Vec<Element<'_, Mesaj>> = Vec::new();
        if arsivde {
            dugmeler.push(
                button(text(t(app.dil, "action.restore")).size(9.5))
                    .on_press(Mesaj::ThreadGeriAl(th.id.clone()))
                    .padding([3, 7])
                    .style(tema::dugme)
                    .into(),
            );
            dugmeler.push(
                button(text(t(app.dil, "action.erase")).size(9.5))
                    .on_press(Mesaj::ThreadSil(th.id.clone(), true))
                    .padding([3, 7])
                    .style(tema::tehlike)
                    .into(),
            );
        } else {
            dugmeler.push(
                button(text(t(app.dil, "action.open")).size(9.5))
                    .on_press(Mesaj::SohbetHazir(
                        0,
                        Some(th.id.clone()),
                        th.title.clone(),
                        Vec::new(),
                    ))
                    .padding([3, 7])
                    .style(tema::dugme)
                    .into(),
            );
            dugmeler.push(
                button(text(t(app.dil, "action.delete")).size(9.5))
                    .on_press(Mesaj::ThreadSil(th.id.clone(), false))
                    .padding([3, 7])
                    .style(tema::tehlike)
                    .into(),
            );
        }
        satirlar.push(
            container(
                row![
                    column![
                        text(baslik).size(12),
                        text(alt).size(10).color(tema::MUTED),
                    ]
                    .spacing(2)
                    .width(Length::Fill),
                    text(tarih(th.updated_at)).size(9.5).color(tema::FAINT),
                    row(dugmeler).spacing(5),
                ]
                .spacing(10)
                .align_y(Alignment::Center),
            )
            .padding([9, 11])
            .width(Length::Fill)
            .style(|_| tema::vurgulu_kart())
            .into(),
        );
    }

    kaydirmali(
        container(orta(
            column![
                Space::with_height(20),
                bas,
                Space::with_height(12),
                column(satirlar).spacing(5),
                Space::with_height(10),
                text(t(app.dil, "sessions.deleted"))
                    .size(9.5)
                    .color(tema::FAINT),
                Space::with_height(16),
            ]
            .into(),
        ))
        .padding([0, GUTTER])
        .width(Length::Fill),
    )
    .height(Length::Fill)
    .into()
}

// ---------- Logs ----------

fn logs(app: &App) -> Element<'_, Mesaj> {
    let bas = row![
        sayfa_basligi(app, t(app.dil, "logs.title"), None),
        Space::with_width(Length::Fill),
        button(text(t(app.dil, "action.clear")).size(10))
            .on_press(Mesaj::KayitTemizle)
            .padding([4, 9])
            .style(tema::dugme),
    ]
    .spacing(6)
    .align_y(Alignment::Center);

    let govde: Element<'_, Mesaj> = if app.kayitlar.is_empty() {
        text(t(app.dil, "logs.empty")).size(11).color(tema::MUTED).into()
    } else {
        text(app.kayitlar.join("\n"))
            .size(10.5)
            .font(Font::MONOSPACE)
            .width(Length::Fill)
            .into()
    };

    column![
        container(orta(column![Space::with_height(20), bas].into()))
            .padding([0, GUTTER])
            .width(Length::Fill),
        Space::with_height(10),
        kaydirmali(
            container(orta(
                container(
                    kaydirmali(container(govde).padding(14).width(Length::Fill))
                )
                .width(Length::Fill)
                .height(Length::Fill)
                .style(|_| tema::kart())
                .into()
            ))
            .padding([0, GUTTER])
            .width(Length::Fill)
        )
        .height(Length::Fill),
        Space::with_height(12),
    ]
    .height(Length::Fill)
    .into()
}

// ---------- Files ----------

fn files<'a>(f: &'a Files, app: &'a App) -> Element<'a, Mesaj> {
    let bas = row![
        text(t(app.dil, "files.path")).size(9.5).color(tema::FAINT),
        text_input("", &f.kok.to_string_lossy())
            .on_submit(Mesaj::DosyaKok(String::new()))
            .padding(7)
            .style(tema::girdi)
            .width(Length::Fill),
        button(text(t(app.dil, "action.up")).size(10))
            .on_press(Mesaj::DosyaGir("..".into()))
            .padding([7, 10])
            .style(tema::dugme),
        button(text(t(app.dil, "action.save")).size(10))
            .on_press(Mesaj::DosyaKaydet)
            .padding([7, 10])
            .style(tema::birincil),
    ]
    .spacing(6)
    .align_y(Alignment::Center);

    let mut liste: Vec<Element<'a, Mesaj>> = Vec::new();
    if f.girdiler.len() <= 1 {
        liste.push(
            text(t(app.dil, "files.empty"))
                .size(10.5)
                .color(tema::MUTED)
                .into(),
        );
    }
    for (ad, dizin) in &f.girdiler {
        let etiket = if *dizin {
            format!(">  {ad}")
        } else {
            format!("    {ad}")
        };
        let secili = f
            .secili
            .as_ref()
            .and_then(|p| p.file_name().map(|x| x.to_string_lossy().to_string()))
            .map(|x| &x == ad)
            .unwrap_or(false);
        liste.push(
            button(
                container(text(etiket).size(11))
                    .width(Length::Fill)
                    .padding([0, 2]),
            )
            .on_press(Mesaj::DosyaGir(ad.clone()))
            .width(Length::Fill)
            .padding([4, 6])
            .style(tema::yan_oge(secili))
            .into(),
        );
    }

    let sol = container(kaydirmali(column(liste).spacing(0)).height(Length::Fill))
        .width(240)
        .padding(8)
        .style(|_| tema::kart());

    let kirli: Element<'a, Mesaj> = if f.kirli {
        text(t(app.dil, "files.dirty")).size(9).color(tema::WARN).into()
    } else {
        Space::with_width(0).into()
    };

    let sag: Element<'a, Mesaj> = match &f.secili {
        Some(yol) => column![
            row![
                text(
                    yol.file_name()
                        .map(|x| x.to_string_lossy().to_string())
                        .unwrap_or_default()
                )
                .size(11),
                Space::with_width(8),
                kirli,
                Space::with_width(Length::Fill),
                text(t(app.dil, "files.saveHint")).size(9).color(tema::FAINT),
            ]
            .align_y(Alignment::Center),
            container(
                text_editor(&f.editor)
                    .on_action(Mesaj::DosyaDuzenle)
                    .style(tema::editor_stil)
                    .height(Length::Fill)
                    .padding(10)
            )
            .height(Length::Fill)
            .style(|_| tema::editor()),
            text(f.mesaj.clone()).size(9).color(tema::MUTED),
        ]
        .spacing(6)
        .into(),
        None => container(text(t(app.dil, "files.noFile")).size(11).color(tema::MUTED))
            .padding(20)
            .style(|_| tema::kart())
            .into(),
    };

    column![
        container(bas).padding([10, GUTTER]),
        container(
            row![
                sol,
                Space::with_width(10),
                container(sag)
                    .width(Length::Fill)
                    .height(Length::Fill)
            ]
            .height(Length::Fill)
        )
        .padding([0, GUTTER])
        .height(Length::Fill),
        Space::with_height(10),
    ]
    .height(Length::Fill)
    .into()
}

// ---------- Terminal ----------

fn terminal<'a>(tm: &'a Terminal, app: &'a App) -> Element<'a, Mesaj> {
    let bas = row![
        sayfa_basligi(app, t(app.dil, "term.title"), Some(t(app.dil, "term.note"))),
        Space::with_width(Length::Fill),
        button(text(t(app.dil, "action.clear")).size(10))
            .on_press(Mesaj::TermTemizle)
            .padding([4, 9])
            .style(tema::dugme),
    ]
    .spacing(6)
    .align_y(Alignment::Center);

    let govde: Element<'a, Mesaj> = if tm.cikti.trim().is_empty() {
        text(t(app.dil, "term.empty")).size(11).color(tema::MUTED).into()
    } else {
        text(tm.cikti.clone())
            .size(11)
            .font(Font::MONOSPACE)
            .width(Length::Fill)
            .into()
    };

    column![
        container(bas).padding([14, GUTTER]),
        container(
            container(
                kaydirmali(container(govde).padding(14).width(Length::Fill))
            )
            .width(Length::Fill)
            .height(Length::Fill)
            .style(|_| tema::kart())
        )
        .padding([0, GUTTER])
        .height(Length::Fill),
        container(text(t(app.dil, "term.hint")).size(9.5).color(tema::FAINT))
            .padding([6, GUTTER]),
    ]
    .height(Length::Fill)
    .into()
}

// ---------- Browser ----------

fn browser<'a>(b: &'a Browser, app: &'a App) -> Element<'a, Mesaj> {
    let hizli: Vec<&str> = vec!["github.com", "docs.rs", "crates.io", "news.ycombinator.com"];
    let mut cipler: Vec<Element<'a, Mesaj>> = Vec::new();
    for site in hizli {
        cipler.push(
            button(text(site).size(10))
                .on_press(Mesaj::TarayiciUrl(format!("https://{site}")))
                .padding([4, 8])
                .style(tema::dugme)
                .into(),
        );
    }

    let govde = column![
        sayfa_basligi(
            app,
            t(app.dil, "browser.title"),
            Some(t(app.dil, "browser.note"))
        ),
        Space::with_height(16),
        row![
            text_input(t(app.dil, "browser.url"), &b.url)
                .on_input(Mesaj::TarayiciUrl)
                .on_submit(Mesaj::TarayiciAc)
                .padding(9)
                .style(tema::girdi)
                .width(Length::Fill),
            button(text(t(app.dil, "browser.window")).size(10.5))
                .on_press(Mesaj::TarayiciPencere)
                .padding([9, 14])
                .style(tema::birincil),
            button(text(t(app.dil, "browser.open")).size(10.5))
                .on_press(Mesaj::TarayiciAc)
                .padding([9, 12])
                .style(tema::dugme),
        ]
        .spacing(8)
        .align_y(Alignment::Center),
        Space::with_height(10),
        row(cipler).spacing(6),
        Space::with_height(10),
        text(b.mesaj.clone()).size(10).color(tema::MUTED),
    ]
    .spacing(0);

    container(orta(govde.into()))
        .padding([0, GUTTER])
        .padding([22, 0])
        .height(Length::Fill)
        .into()
}

// ---------- Settings ----------

fn settings(app: &App) -> Element<'_, Mesaj> {
    let genel = kart(
        column![
            kucuk_etiket(t(app.dil, "settings.general")),
            Space::with_height(10),
            ayar_satiri(
                app,
                "settings.language",
                pick_list(
                    crate::dil::Dil::TUMU.to_vec(),
                    Some(app.dil),
                    Mesaj::DilSec
                )
                .padding(6)
                .text_size(11)
                .into()
            ),
            ayar_satiri(
                app,
                "settings.tier",
                pick_list(
                    vec![
                        "auto".to_string(),
                        "low".to_string(),
                        "medium".to_string(),
                        "high".to_string()
                    ],
                    Some(app.ayar.tier.clone()),
                    Mesaj::TierSec
                )
                .padding(6)
                .text_size(11)
                .into()
            ),
            ayar_satiri(
                app,
                "settings.effort",
                pick_list(
                    vec!["low".to_string(), "medium".to_string(), "high".to_string()],
                    Some(app.ayar.effort.clone()),
                    Mesaj::EffortSec
                )
                .padding(6)
                .text_size(11)
                .into()
            ),
            ayar_satiri(
                app,
                "settings.rounds",
                pick_list(
                    vec!["low".to_string(), "medium".to_string(), "high".to_string()],
                    Some(app.ayar.rounds.clone()),
                    Mesaj::RoundsSec
                )
                .padding(6)
                .text_size(11)
                .into()
            ),
            Space::with_height(14),
            row![
                kucuk_etiket(t(app.dil, "settings.instructions")),
                Space::with_width(Length::Fill),
                button(text(t(app.dil, "action.save")).size(9.5))
                    .on_press(Mesaj::TalimatKaydet)
                    .padding([3, 8])
                    .style(tema::dugme),
            ]
            .align_y(Alignment::Center),
            Space::with_height(6),
            container(
                text_editor(&app.talimat_editor)
                    .on_action(Mesaj::TalimatDuzenle)
                    .style(tema::editor_stil)
                    .height(120)
                    .padding(8)
            )
            .style(|_| tema::editor()),
        ]
        .spacing(7)
        .into(),
    );

    let mut sag_kartlar: Vec<Element<'_, Mesaj>> = Vec::new();
    for p in &app.saglayicilar {
        let id = p.get("id").and_then(|x| x.as_str()).unwrap_or("").to_string();
        let base = p.get("baseUrl").and_then(|x| x.as_str()).unwrap_or("");
        let has_key = p.get("hasKey").and_then(|x| x.as_bool()).unwrap_or(false);
        let n = p.get("models").and_then(|x| x.as_u64()).unwrap_or(0);
        let builtin = p.get("builtin").and_then(|x| x.as_bool()).unwrap_or(false);
        let mut dugmeler: Vec<Element<'_, Mesaj>> = vec![
            button(text(t(app.dil, "action.test")).size(9))
                .on_press(Mesaj::SaglayiciTest(id.clone()))
                .padding([2, 6])
                .style(tema::dugme)
                .into(),
        ];
        if !builtin {
            dugmeler.push(
                button(text(t(app.dil, "action.remove")).size(9))
                    .on_press(Mesaj::SaglayiciSil(id.clone()))
                    .padding([2, 6])
                    .style(tema::tehlike)
                    .into(),
            );
        }
        sag_kartlar.push(
            container(
                column![
                    row![
                        text(id).size(11.5).font(kalin()),
                        Space::with_width(8),
                        text(if has_key {
                            format!("{} ok", t(app.dil, "settings.hasKey"))
                        } else {
                            format!("{} -", t(app.dil, "settings.hasKey"))
                        })
                        .size(9)
                        .color(if has_key { tema::OK } else { tema::BAD }),
                        Space::with_width(Length::Fill),
                        text(format!("{} {}", n, t(app.dil, "settings.models")))
                            .size(9)
                            .color(tema::MUTED),
                    ]
                    .align_y(Alignment::Center),
                    text(base.to_string()).size(9).color(tema::FAINT),
                    row(dugmeler).spacing(4),
                ]
                .spacing(4),
            )
            .padding([8, 9])
            .width(Length::Fill)
            .style(|_| tema::vurgulu_kart())
            .into(),
        );
    }

    let form = container(
        column![
            kucuk_etiket(t(app.dil, "settings.addProvider")),
            Space::with_height(6),
            row![
                text_input(t(app.dil, "settings.id"), &app.form.id)
                    .on_input(|s| Mesaj::FormAlan("id", s))
                    .padding(7)
                    .style(tema::girdi)
                    .width(Length::Fill),
                text_input(t(app.dil, "settings.baseUrl"), &app.form.base_url)
                    .on_input(|s| Mesaj::FormAlan("baseUrl", s))
                    .padding(7)
                    .style(tema::girdi)
                    .width(Length::Fill),
            ]
            .spacing(6),
            row![
                pick_list(
                    vec![
                        "openai".to_string(),
                        "anthropic".to_string(),
                        "google".to_string()
                    ],
                    Some(app.form.adapter.clone()),
                    |s: String| Mesaj::FormAlan("adapter", s)
                )
                .padding(6)
                .text_size(11),
                text_input(t(app.dil, "settings.key"), &app.form.anahtar)
                    .on_input(|s| Mesaj::FormAlan("key", s))
                    .padding(7)
                    .style(tema::girdi)
                    .secure(true)
                    .width(Length::Fill),
                button(text(t(app.dil, "action.save")).size(9.5))
                    .on_press(Mesaj::SaglayiciKaydet)
                    .padding([7, 11])
                    .style(tema::birincil),
            ]
            .spacing(6)
            .align_y(Alignment::Center),
        ]
        .spacing(5),
    )
    .padding(10)
    .width(Length::Fill)
    .style(|_| tema::kart());

    let saglayicilar = kart(
        column![
            kucuk_etiket(t(app.dil, "settings.providers")),
            Space::with_height(8),
            column(sag_kartlar).spacing(5),
            Space::with_height(8),
            form,
        ]
        .spacing(0)
        .into(),
    );

    let amac = kart(
        column![
            kucuk_etiket(t(app.dil, "settings.purposes")),
            Space::with_height(4),
            text(t(app.dil, "settings.purposeHint"))
                .size(9.5)
                .color(tema::FAINT),
            Space::with_height(6),
            row![
                text_input("provider/model, ...", &app.amac_girdi)
                    .on_input(Mesaj::AmacGirdi)
                    .on_submit(Mesaj::AmacKaydet)
                    .padding(7)
                    .style(tema::girdi)
                    .width(Length::Fill),
                button(text(t(app.dil, "action.save")).size(9.5))
                    .on_press(Mesaj::AmacKaydet)
                    .padding([7, 11])
                    .style(tema::birincil),
            ]
            .spacing(6)
            .align_y(Alignment::Center),
            Space::with_height(8),
            kucuk_etiket(t(app.dil, "settings.available")),
            Space::with_height(4),
            container(
                kaydirmali(
                    text(app.modeller.join("\n"))
                        .size(9.5)
                        .font(Font::MONOSPACE)
                        .color(tema::MUTED)
                        .width(Length::Fill)
                )
                .height(100)
            )
            .padding(8)
            .style(|_| tema::editor()),
        ]
        .spacing(0)
        .into(),
    );

    let mesaj: Element<'_, Mesaj> = if app.ayar_mesaj.is_empty() {
        Space::with_height(0).into()
    } else {
        text(app.ayar_mesaj.clone()).size(10).color(tema::MUTED).into()
    };

    kaydirmali(
        container(orta(
            column![
                Space::with_height(22),
                sayfa_basligi(app, t(app.dil, "settings.title"), None),
                Space::with_height(14),
                row![
                    container(genel).width(Length::FillPortion(1)),
                    Space::with_width(12),
                    container(column![saglayicilar, amac].spacing(10))
                        .width(Length::FillPortion(1)),
                ],
                Space::with_height(8),
                mesaj,
                Space::with_height(20),
            ]
            .into(),
        ))
        .padding([0, GUTTER])
        .width(Length::Fill),
    )
    .height(Length::Fill)
    .into()
}

fn ayar_satiri<'a>(
    app: &'a App,
    anahtar: &str,
    kontrol: Element<'a, Mesaj>,
) -> Element<'a, Mesaj> {
    row![
        text(t(app.dil, anahtar)).size(10.5).color(tema::MUTED),
        Space::with_width(Length::Fill),
        kontrol,
    ]
    .align_y(Alignment::Center)
    .into()
}
