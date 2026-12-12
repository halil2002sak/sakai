#![cfg_attr(windows, windows_subsystem = "windows")]
// sakai-app (Rust + iced) - tam arayuz
// Ekranlar: Home, Chat, Sessions, Logs, Files, Terminal, Browser, Settings
// Veri: yerel Rust gateway (127.0.0.1:8520)

mod api;
mod dil;
mod tema;
mod ui;

use dil::{t, Dil};
use iced::widget::text_editor;
use iced::widget::markdown;
use iced::{Element, Subscription, Task};
use serde_json::Value;
use std::path::PathBuf;

pub struct App {
    pub sekmeler: Vec<Sekme>,
    pub aktif: usize,
    pub sonraki: u64,
    pub dil: Dil,
    pub durum: String,
    pub kayitlar: Vec<String>,
    pub threadler: Vec<api::ThreadSatir>,
    pub arsiv: Vec<api::ThreadSatir>,
    pub arsiv_gorunum: bool,
    pub ayar: api::SohbetAyar,
    pub saglayicilar: Vec<Value>,
    pub amaclar: Value,
    pub modeller: Vec<String>,
    pub form: Form,
    pub amac_girdi: String,
    pub talimat_editor: text_editor::Content,
    pub ayar_mesaj: String,
    pub menu_acik: bool,
    pub boyut: (f32, f32),
    pub olcek: f32,
    pub pencere_id: Option<iced::window::Id>,
}

pub struct Sekme {
    pub kimlik: u64,
    pub tur: SekmeTuru,
}

pub enum SekmeTuru {
    Home,
    Chat(Chat),
    Sessions,
    Logs,
    Files(Files),
    Terminal(Terminal),
    Browser(Browser),
    Settings,
}

pub struct Chat {
    pub thread_id: Option<String>,
    pub baslik: String,
    pub mesajlar: Vec<api::MesajSatir>,
    pub girdi: String,
    pub mesgul: bool,
    pub meta: Option<Value>,
    pub hata: Option<String>,
    pub bilgi: String,
    pub md: Vec<Option<Vec<markdown::Item>>>,
}

pub struct Files {
    pub kok: PathBuf,
    pub girdiler: Vec<(String, bool)>,
    pub secili: Option<PathBuf>,
    pub editor: text_editor::Content,
    pub kirli: bool,
    pub mesaj: String,
}

pub struct Terminal {
    pub girdi: String,
    pub cikti: String,
    pub calisiyor: bool,
    pub pty: Option<Pty>,
}

pub struct Pty {
    pub yazici: Box<dyn std::io::Write + Send>,
    pub master: Box<dyn portable_pty::MasterPty + Send>,
    pub tampon: std::sync::Arc<std::sync::Mutex<String>>,
    pub cocuk: Box<dyn portable_pty::Child + Send + Sync>,
}

pub struct Browser {
    pub url: String,
    pub mesaj: String,
    pub acik: bool,
}

thread_local! {
    static TARAYICI: std::cell::RefCell<Option<wry::WebView>> = const { std::cell::RefCell::new(None) };
}

const TARAYICI_UST: f64 = 100.0;
const TARAYICI_ALT: f64 = 30.0;

fn tarayici_sinirlar(boyut: (f32, f32), olcek: f32) -> wry::Rect {
    use wry::dpi::{PhysicalPosition, PhysicalSize};
    let o = olcek.max(0.5) as f64;
    let w = (boyut.0 as f64 * o).max(1.0);
    let h = ((boyut.1 as f64 - TARAYICI_UST - TARAYICI_ALT) * o).max(1.0);
    wry::Rect {
        position: wry::dpi::Position::Physical(PhysicalPosition::new(0, (TARAYICI_UST * o) as i32)),
        size: wry::dpi::Size::Physical(PhysicalSize::new(w as u32, h as u32)),
    }
}

fn tarayici_gorunur(goster: bool, boyut: (f32, f32), olcek: f32) {
    TARAYICI.with(|k| {
        if let Some(w) = k.borrow().as_ref() {
            let _ = w.set_bounds(tarayici_sinirlar(boyut, olcek));
            let _ = w.set_visible(goster);
        }
    });
}

pub struct Form {
    pub id: String,
    pub adapter: String,
    pub base_url: String,
    pub anahtar: String,
}

impl Default for Form {
    fn default() -> Self {
        Self {
            id: String::new(),
            adapter: "openai".into(),
            base_url: String::new(),
            anahtar: String::new(),
        }
    }
}

#[derive(Debug, Clone)]
pub enum Mesaj {
    Baslat,
    Durum(String),
    Kayit(String),
    // sekmeler
    SekmeAc(Tur),
    SekmeSec(usize),
    SekmeKapat(u64),
    MenuAc(bool),
    // thread listesi
    ListeYuklendi(Vec<api::ThreadSatir>, Vec<api::ThreadSatir>),
    ListeHata(String),
    YeniSohbet,
    SohbetHazir(u64, Option<String>, String, Vec<api::MesajSatir>),
    // chat
    ChatGirdi(u64, String),
    ChatGonder(u64),
    ChatCevap(u64, Result<(String, String, Option<Value>), String>),
    ChatYeniden(u64),
    ChatYuklendi(u64, Result<Vec<api::MesajSatir>, String>),
    ChatAkis(u64, api::AkisOlay),
    ChatKopyala(String),
    ChatBilgi(u64),
    // sessions
    ArsivGoster(bool),
    ThreadSil(String, bool),
    ThreadGeriAl(String),
    ThreadYenidenAdlandir(String, String),
    ThreadIslemBitti,
    // logs
    KayitTemizle,
    // files
    DosyaKok(String),
    DosyaListele(Vec<(String, bool)>),
    DosyaGir(String),
    DosyaAc(PathBuf),
    DosyaYuklendi(PathBuf, String),
    DosyaDuzenle(text_editor::Action),
    DosyaKaydet,
    DosyaKaydedildi(Result<String, String>),
    // terminal
    TermGirdi(String),
    TermCalistir,
    TermCikti(String),
    TermTik,
    TermTus(iced::keyboard::Key, iced::keyboard::Modifiers),
    TermTemizle,
    // browser
    TarayiciUrl(String),
    TarayiciAc,
    TarayiciPencere,
    TarayiciKapat,
    TarayiciHazir(Result<(), String>),
    TarayiciId(Option<iced::window::Id>),
    PencereBoyutId(iced::window::Id, f32, f32),
    Olcek(f32),
    // settings
    AyarYuklendi(Vec<Value>, Value, Vec<String>),
    FormAlan(&'static str, String),
    SaglayiciKaydet,
    SaglayiciSil(String),
    SaglayiciTest(String),
    AyarMesaj(String),
    AmacGirdi(String),
    AmacKaydet,
    DilSec(Dil),
    TierSec(String),
    EffortSec(String),
    RoundsSec(String),
    TalimatDuzenle(text_editor::Action),
    TalimatKaydet,
    // baglanti
    Baglanti(iced::widget::markdown::Url),
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Tur {
    Home,
    Chat,
    Sessions,
    Logs,
    Files,
    Terminal,
    Browser,
    Settings,
}

fn log_yaz(satir: &str) {
    use std::io::Write;
    let mut yollar: Vec<std::path::PathBuf> = Vec::new();
    if let Ok(t) = std::env::var("APPDATA") {
        yollar.push(std::path::PathBuf::from(t).join("sakai-rs").join("app.log"));
    }
    yollar.push(std::env::temp_dir().join("sakai-app.log"));
    if let Ok(exe) = std::env::current_exe() {
        if let Some(d) = exe.parent() {
            yollar.push(d.join("sakai-app.log"));
        }
    }
    for yol in yollar {
        if let Some(ust) = yol.parent() {
            let _ = std::fs::create_dir_all(ust);
        }
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&yol) {
            let _ = writeln!(f, "{satir}");
        }
    }
}

fn main() -> iced::Result {
    std::panic::set_hook(Box::new(|bilgi| {
        log_yaz(&format!("PANIC: {bilgi}"));
    }));
    log_yaz("--- sakai app start ---");
    gateway_baslat();
    iced::application("sakai", App::guncelle, ui::gorunum)
        .subscription(App::abonelik)
        .theme(|_| tema::tema())
        .window_size((1180.0, 780.0))
        .run_with(App::yeni)
}

fn gateway_baslat() {
    use std::net::TcpStream;
    use std::time::Duration;
    if TcpStream::connect_timeout(&"127.0.0.1:8520".parse().unwrap(), Duration::from_millis(250)).is_ok() {
        return;
    }
    let exe = std::env::current_exe().ok();
    let yan = exe
        .as_ref()
        .and_then(|e| e.parent().map(|d| d.join("sakai-gateway.exe")))
        .filter(|p| p.exists());
    let Some(gw) = yan else { return };
    let mut kok: Option<PathBuf> = None;
    if let Some(e) = &exe {
        let mut ust = e.parent().map(|p| p.to_path_buf());
        for _ in 0..5 {
            if let Some(d) = ust {
                if d.join("pools").is_dir() {
                    kok = Some(d);
                    break;
                }
                ust = d.parent().map(|p| p.to_path_buf());
            }
        }
    }
    let kok = kok.unwrap_or_else(|| PathBuf::from("."));
    let mut cmd = std::process::Command::new(&gw);
    cmd.env("PORT", "8520")
        .env("SAKAI_POOLS", kok.join("pools"))
        .env("SAKAI_DATA", kok.join("data").join("sakai.db"))
        .current_dir(&kok);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let _ = cmd.spawn();
}

fn ayar_dosyasi() -> PathBuf {
    let taban = std::env::var("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("."));
    taban.join("sakai-rs").join("ayar.json")
}

impl App {
    fn yeni() -> (App, Task<Mesaj>) {
        let dil = Dil::En;
        let ayar = api::SohbetAyar {
            tier: "auto".into(),
            effort: "medium".into(),
            rounds: "medium".into(),
            talimat: String::new(),
            dil: "en".into(),
        };
        let mut app = App {
            sekmeler: vec![Sekme { kimlik: 1, tur: SekmeTuru::Home }],
            aktif: 0,
            sonraki: 2,
            dil,
            durum: t(dil, "status.starting").to_string(),
            kayitlar: Vec::new(),
            threadler: Vec::new(),
            arsiv: Vec::new(),
            arsiv_gorunum: false,
            ayar,
            saglayicilar: Vec::new(),
            amaclar: Value::Null,
            modeller: Vec::new(),
            form: Form::default(),
            amac_girdi: String::new(),
            talimat_editor: text_editor::Content::new(),
            ayar_mesaj: String::new(),
            menu_acik: false,
            boyut: (1180.0, 780.0),
            olcek: 1.0,
            pencere_id: None,
        };
        app.ayar_yukle();
        // gelistirme kolayligi: SAKAI_TAB=files|terminal|browser|settings|sessions|logs|chat
        if let Ok(ad) = std::env::var("SAKAI_TAB") {
            let tur = match ad.as_str() {
                "sessions" => Some(SekmeTuru::Sessions),
                "logs" => Some(SekmeTuru::Logs),
                "files" => Some(SekmeTuru::Files(Files {
                    kok: user_home(),
                    girdiler: Vec::new(),
                    secili: None,
                    editor: text_editor::Content::new(),
                    kirli: false,
                    mesaj: String::new(),
                })),
                "terminal" => Some(SekmeTuru::Terminal(Terminal {
                    girdi: String::new(),
                    cikti: String::new(),
                    calisiyor: false,
                    pty: None,
                })),
                "browser" => Some(SekmeTuru::Browser(Browser {
                    url: String::new(),
                    mesaj: String::new(),
                    acik: false,
                })),
                "settings" => Some(SekmeTuru::Settings),
                "chat" => Some(SekmeTuru::Chat(Chat {
                    thread_id: None,
                    baslik: String::new(),
                    mesajlar: Vec::new(),
                    girdi: String::new(),
                    mesgul: false,
                    meta: None,
                    hata: None,
                    bilgi: String::new(),
                    md: Vec::new(),
                })),
                _ => None,
            };
            if let Some(tur) = tur {
                app.sekmeler = vec![Sekme { kimlik: 1, tur }];
                if matches!(app.sekmeler[0].tur, SekmeTuru::Files(_)) {
                    app.dosya_listele();
                }
            }
        }
        let mut gorev = Task::perform(async {}, |_| Mesaj::Baslat);
        if let Ok(url) = std::env::var("SAKAI_BROWSER_URL") {
            app.sekmeler = vec![Sekme {
                kimlik: 1,
                tur: SekmeTuru::Browser(Browser { url: url.clone(), mesaj: String::new(), acik: false }),
            }];
            app.aktif = 0;
            gorev = Task::batch([gorev, Task::perform(async {}, |_| Mesaj::TarayiciAc)]);
        }
        // gelistirme: SAKAI_THREAD=<id> ile sohbeti ac
        if let Ok(tid) = std::env::var("SAKAI_THREAD") {
            app.sekmeler = vec![Sekme {
                kimlik: 1,
                tur: SekmeTuru::Chat(Chat {
                    thread_id: Some(tid.clone()),
                    baslik: "Chat".into(),
                    mesajlar: Vec::new(),
                    girdi: String::new(),
                    mesgul: false,
                    meta: None,
                    hata: None,
                    bilgi: String::new(),
                    md: Vec::new(),
                }),
            }];
            app.aktif = 0;
            gorev = Task::batch([
                gorev,
                Task::perform(
                    async move { api::thread_ac(&tid).await },
                    |r| Mesaj::ChatYuklendi(1, r),
                ),
            ]);
        }
        // gelistirme: SAKAI_TERM_CMD ile terminalde otomatik komut
        if let Ok(komut) = std::env::var("SAKAI_TERM_CMD") {
            if let Some(SekmeTuru::Terminal(tm)) = app.sekmeler.get_mut(0).map(|s| &mut s.tur) {
                tm.girdi = komut;
                gorev = Task::batch([
                    gorev,
                    Task::perform(async {}, |_| Mesaj::TermCalistir),
                ]);
            }
        }
        // gelistirme: SAKAI_PROMPT ile otomatik mesaj gonder
        if let Ok(istek) = std::env::var("SAKAI_PROMPT") {
            if let Some(SekmeTuru::Chat(c)) = app.sekmeler.get_mut(0).map(|s| &mut s.tur) {
                c.girdi = istek;
                let kimlik = app.sekmeler[0].kimlik;
                gorev = Task::batch([
                    gorev,
                    Task::perform(async {}, move |_| Mesaj::ChatGonder(kimlik)),
                ]);
            }
        }
        (app, gorev)
    }

    fn ayar_yukle(&mut self) {
        let Ok(icerik) = std::fs::read_to_string(ayar_dosyasi()) else { return };
        let Ok(v) = serde_json::from_str::<Value>(&icerik) else { return };
        if let Some(d) = v.get("dil").and_then(|x| x.as_str()) {
            self.dil = if d == "tr" { Dil::Tr } else { Dil::En };
            self.ayar.dil = if self.dil == Dil::Tr { "tr".into() } else { "en".into() };
        }
        if let Some(x) = v.get("tier").and_then(|x| x.as_str()) {
            self.ayar.tier = x.to_string();
        }
        if let Some(x) = v.get("effort").and_then(|x| x.as_str()) {
            self.ayar.effort = x.to_string();
        }
        if let Some(x) = v.get("rounds").and_then(|x| x.as_str()) {
            self.ayar.rounds = x.to_string();
        }
        if let Some(x) = v.get("talimat").and_then(|x| x.as_str()) {
            self.ayar.talimat = x.to_string();
            self.talimat_editor = text_editor::Content::with_text(x);
        }
    }

    fn ayar_yaz(&self) {
        let v = serde_json::json!({
            "dil": if self.dil == Dil::Tr { "tr" } else { "en" },
            "tier": self.ayar.tier,
            "effort": self.ayar.effort,
            "rounds": self.ayar.rounds,
            "talimat": self.ayar.talimat,
        });
        if let Some(ust) = ayar_dosyasi().parent() {
            let _ = std::fs::create_dir_all(ust);
        }
        let _ = std::fs::write(ayar_dosyasi(), serde_json::to_string_pretty(&v).unwrap_or_default());
    }

    pub fn sekme(&self) -> &Sekme {
        &self.sekmeler[self.aktif.min(self.sekmeler.len().saturating_sub(1))]
    }

    pub fn sekme_mut(&mut self) -> &mut Sekme {
        let i = self.aktif.min(self.sekmeler.len().saturating_sub(1));
        &mut self.sekmeler[i]
    }

    pub fn chat_mut(&mut self, kimlik: u64) -> Option<&mut Chat> {
        self.sekmeler.iter_mut().find_map(|s| {
            if s.kimlik == kimlik {
                if let SekmeTuru::Chat(c) = &mut s.tur {
                    return Some(c);
                }
            }
            None
        })
    }

    pub fn chat(&self, kimlik: u64) -> Option<&Chat> {
        self.sekmeler.iter().find_map(|s| {
            if s.kimlik == kimlik {
                if let SekmeTuru::Chat(c) = &s.tur {
                    return Some(c);
                }
            }
            None
        })
    }

    fn md(metin: &str) -> Vec<markdown::Item> {
        markdown::parse(metin).collect()
    }

    fn dibe(kimlik: u64) -> Task<Mesaj> {
        iced::widget::scrollable::snap_to(
            iced::widget::scrollable::Id::new(format!("chat-{kimlik}")),
            iced::widget::scrollable::RelativeOffset::END,
        )
    }

    fn kayit(&mut self, satir: impl Into<String>) {
        let saat = saat_str();
        self.kayitlar.push(format!("{saat}  {}", satir.into()));
        if self.kayitlar.len() > 500 {
            self.kayitlar.remove(0);
        }
    }

    fn kimlik_ver(&mut self) -> u64 {
        let k = self.sonraki;
        self.sonraki += 1;
        k
    }

    fn liste_yenile() -> Task<Mesaj> {
        Task::perform(
            async {
                let a = api::threadler(false).await;
                let b = api::threadler(true).await;
                (a, b)
            },
            |(a, b)| match (a, b) {
                (Ok(x), Ok(y)) => Mesaj::ListeYuklendi(x, y),
                (Err(e), _) | (_, Err(e)) => Mesaj::ListeHata(e),
            },
        )
    }

    fn abonelik(&self) -> Subscription<Mesaj> {
        use iced::keyboard;
        let tuslar = keyboard::on_key_press(|key, mods| {
            if mods.control() && matches!(key.as_ref(), keyboard::Key::Character("s")) {
                Some(Mesaj::DosyaKaydet)
            } else {
                None
            }
        });
        let tik = iced::time::every(std::time::Duration::from_millis(140)).map(|_| Mesaj::TermTik);
        let boyut = iced::window::resize_events().map(|(id, s)| Mesaj::PencereBoyutId(id, s.width, s.height));
        let terminal_mi = matches!(self.sekme().tur, SekmeTuru::Terminal(_));
        let term_tus = if terminal_mi {
            keyboard::on_key_press(|key, mods| Some(Mesaj::TermTus(key, mods)))
        } else {
            Subscription::none()
        };
        Subscription::batch([tuslar, tik, term_tus, boyut])
    }

    fn guncelle(&mut self, mesaj: Mesaj) -> Task<Mesaj> {
        match mesaj {
            Mesaj::Baslat => {
                self.durum = t(self.dil, "status.ready").to_string();
                self.kayit("app started");
                Task::batch([Self::liste_yenile(), Task::perform(api::ayarlar(), |r| match r {
                    Ok((s, a, m)) => Mesaj::AyarYuklendi(s, a, m),
                    Err(e) => Mesaj::ListeHata(e),
                })])
            }
            Mesaj::Durum(s) => {
                self.durum = s;
                Task::none()
            }
            Mesaj::Kayit(s) => {
                self.kayit(s);
                Task::none()
            }
            Mesaj::MenuAc(v) => {
                self.menu_acik = v;
                self.tarayici_senkron();
                Task::none()
            }
            Mesaj::SekmeAc(tur) => {
                self.menu_acik = false;
                let kimlik = self.kimlik_ver();
                let ad = t(self.dil, tur.anahtar()).to_string();
                let yeni = match tur {
                    Tur::Home => Sekme { kimlik, tur: SekmeTuru::Home },
                    Tur::Sessions => Sekme { kimlik, tur: SekmeTuru::Sessions },
                    Tur::Logs => Sekme { kimlik, tur: SekmeTuru::Logs },
                    Tur::Files => Sekme {
                        kimlik,
                        tur: SekmeTuru::Files(Files {
                            kok: user_home(),
                            girdiler: Vec::new(),
                            secili: None,
                            editor: text_editor::Content::new(),
                            kirli: false,
                            mesaj: String::new(),
                        }),
                    },
                    Tur::Terminal => Sekme {
                        kimlik,
                        tur: SekmeTuru::Terminal(Terminal {
                            girdi: String::new(),
                            cikti: String::new(),
                            calisiyor: false,
                            pty: None,
                        }),
                    },
                    Tur::Browser => Sekme {
                        kimlik,
                        tur: SekmeTuru::Browser(Browser { url: String::new(), mesaj: String::new(), acik: false }),
                    },
                    Tur::Settings => Sekme { kimlik, tur: SekmeTuru::Settings },
                    Tur::Chat => {
                        self.aktif = self.sekmeler.len();
                        self.sekmeler.push(Sekme {
                            kimlik,
                            tur: SekmeTuru::Chat(Chat {
                                thread_id: None,
                                baslik: ad.clone(),
                                mesajlar: Vec::new(),
                                girdi: String::new(),
                                mesgul: false,
                                meta: None,
                                hata: None,
                                bilgi: String::new(),
                                md: Vec::new(),
                            }),
                        });
                        self.durum = t(self.dil, "status.newChat").to_string();
                        return Task::none();
                    }
                };
                // ayni tur varsa ona gec
                if let Some(i) = self
                    .sekmeler
                    .iter()
                    .position(|s| std::mem::discriminant(&s.tur) == std::mem::discriminant(&yeni.tur))
                {
                    self.aktif = i;
                    return Task::none();
                }
                self.aktif = self.sekmeler.len();
                self.sekmeler.push(yeni);
                let dosya = matches!(self.sekme().tur, SekmeTuru::Files(_));
                if dosya {
                    self.dosya_listele();
                }
                self.tarayici_senkron();
                Task::none()
            }
            Mesaj::SekmeSec(i) => {
                if i < self.sekmeler.len() {
                    self.aktif = i;
                }
                self.tarayici_senkron();
                Task::none()
            }
            Mesaj::SekmeKapat(kimlik) => {
                if let Some(i) = self.sekmeler.iter().position(|s| s.kimlik == kimlik) {
                    self.sekmeler.remove(i);
                    if self.sekmeler.is_empty() {
                        let k = self.kimlik_ver();
                        self.sekmeler.push(Sekme { kimlik: k, tur: SekmeTuru::Home });
                        self.aktif = 0;
                    } else if self.aktif >= i && self.aktif > 0 {
                        self.aktif -= 1;
                    }
                }
                self.tarayici_senkron();
                Task::none()
            }
            Mesaj::ListeYuklendi(a, b) => {
                self.threadler = a;
                self.arsiv = b;
                Task::none()
            }
            Mesaj::ListeHata(e) => {
                self.durum = format!("{}: {e}", t(self.dil, "status.offline"));
                self.kayit(format!("list error: {e}"));
                Task::none()
            }
            Mesaj::YeniSohbet => Task::perform(api::thread_olustur(), |r| match r {
                Ok(t) => Mesaj::SohbetHazir(0, Some(t.id), t.title, Vec::new()),
                Err(e) => Mesaj::ListeHata(e),
            }),
            Mesaj::SohbetHazir(kimlik, thread_id, baslik, mesajlar) => {
                if kimlik == 0 {
                    // yeni sekme
                    let k = self.kimlik_ver();
                    let ad = if baslik.trim().is_empty() {
                        t(self.dil, "nav.chat").to_string()
                    } else {
                        baslik
                    };
                    let md = mesajlar.iter().map(|m| Some(Self::md(&m.metin))).collect();
                    let bos = mesajlar.is_empty();
                    let tid = thread_id.clone();
                    self.sekmeler.push(Sekme {
                        kimlik: k,
                        tur: SekmeTuru::Chat(Chat {
                            thread_id,
                            baslik: ad,
                            mesajlar,
                            girdi: String::new(),
                            mesgul: false,
                            meta: None,
                            hata: None,
                            bilgi: String::new(),
                            md,
                        }),
                    });
                    self.aktif = self.sekmeler.len() - 1;
                    if bos {
                        if let Some(id) = tid {
                            return Task::perform(
                                async move { api::thread_ac(&id).await },
                                move |r| Mesaj::ChatYuklendi(k, r),
                            );
                        }
                    }
                } else if let Some(c) = self.chat_mut(kimlik) {
                    c.thread_id = thread_id;
                    c.md = mesajlar.iter().map(|m| Some(Self::md(&m.metin))).collect();
                    c.mesajlar = mesajlar;
                    c.mesgul = false;
                }
                Self::liste_yenile()
            }
            Mesaj::ChatGirdi(kimlik, s) => {
                if let Some(c) = self.chat_mut(kimlik) {
                    c.girdi = s;
                }
                Task::none()
            }
            Mesaj::ChatGonder(kimlik) => {
                let Some(c) = self.chat(kimlik) else { return Task::none() };
                if c.mesgul {
                    return Task::none();
                }
                let metin = c.girdi.trim().to_string();
                if metin.is_empty() {
                    return Task::none();
                }
                let gecmis = c.mesajlar.clone();
                let thread_id = c.thread_id.clone();
                let ayar = self.ayar.clone();
                let dil = if self.dil == Dil::Tr { "tr".to_string() } else { "en".to_string() };
                let mut ayar = ayar;
                ayar.dil = dil;
                if let Some(c) = self.chat_mut(kimlik) {
                    c.mesajlar.push(api::MesajSatir {
                        rol: "user".into(),
                        metin: metin.clone(),
                        meta: None,
                    });
                    c.md.push(None);
                    c.girdi.clear();
                    c.mesgul = true;
                    c.hata = None;
                }
                self.durum = t(self.dil, "status.thinking").to_string();
                // bos asistan balonu: akis buraya yazacak
                if let Some(c) = self.chat_mut(kimlik) {
                    c.mesajlar.push(api::MesajSatir {
                        rol: "assistant".into(),
                        metin: String::new(),
                        meta: None,
                    });
                    c.md.push(None);
                }
                let gorev = Task::stream(api::akis(
                    thread_id,
                    gecmis,
                    metin,
                    ayar,
                    false,
                ))
                .map(move |olay| Mesaj::ChatAkis(kimlik, olay));
                Task::batch([Self::dibe(kimlik), gorev])
            }
            Mesaj::ChatAkis(kimlik, olay) => {
                match olay {
                    api::AkisOlay::Thread(tid) => {
                        if let Some(c) = self.chat_mut(kimlik) {
                            c.thread_id = Some(tid);
                        }
                    }
                    api::AkisOlay::Metin(parca) => {
                        if let Some(c) = self.chat_mut(kimlik) {
                            if let Some(son) = c.mesajlar.last_mut() {
                                if son.rol == "assistant" {
                                    son.metin.push_str(&parca);
                                }
                            }
                        }
                    }
                    api::AkisOlay::Bitti(meta) => {
                        if let Some(c) = self.chat_mut(kimlik) {
                            if let Some(son) = c.mesajlar.last_mut() {
                                son.meta = Some(meta.clone());
                            }
                            let metin = c
                                .mesajlar
                                .last()
                                .map(|m| m.metin.clone())
                                .unwrap_or_default();
                            if let Some(slot) = c.md.last_mut() {
                                *slot = Some(Self::md(&metin));
                            }
                            c.meta = Some(meta);
                            c.mesgul = false;
                        }
                        self.durum = t(self.dil, "status.ready").to_string();
                        return Task::batch([Self::dibe(kimlik), Self::liste_yenile()]);
                    }
                    api::AkisOlay::Hata(e) => {
                        if let Some(c) = self.chat_mut(kimlik) {
                            c.mesgul = false;
                            c.hata = Some(e.clone());
                        }
                        self.durum = format!("{}: {e}", t(self.dil, "status.error"));
                        self.kayit(format!("stream error: {e}"));
                    }
                }
                Self::dibe(kimlik)
            }
            Mesaj::ChatCevap(kimlik, sonuc) => {
                match sonuc {
                    Ok((tid, cevap, meta)) => {
                        if let Some(c) = self.chat_mut(kimlik) {
                            c.thread_id = Some(tid);
                            c.md.push(Some(Self::md(&cevap)));
                            c.mesajlar.push(api::MesajSatir {
                                rol: "assistant".into(),
                                metin: cevap,
                                meta: meta.clone(),
                            });
                            c.meta = meta;
                            c.mesgul = false;
                        }
                        self.durum = t(self.dil, "status.ready").to_string();
                    }
                    Err(e) => {
                        if let Some(c) = self.chat_mut(kimlik) {
                            c.mesgul = false;
                            c.hata = Some(e.clone());
                        }
                        self.durum = format!("{}: {e}", t(self.dil, "status.error"));
                        self.kayit(format!("chat error: {e}"));
                    }
                }
                Task::batch([Self::dibe(kimlik), Self::liste_yenile()])
            }
            Mesaj::ChatYuklendi(kimlik, sonuc) => {
                match sonuc {
                    Ok(mesajlar) => {
                        if let Some(c) = self.chat_mut(kimlik) {
                            c.md = mesajlar.iter().map(|m| Some(Self::md(&m.metin))).collect();
                            c.mesajlar = mesajlar;
                            c.mesgul = false;
                        }
                        Self::dibe(kimlik)
                    }
                    Err(e) => {
                        if let Some(c) = self.chat_mut(kimlik) {
                            c.hata = Some(e);
                        }
                        Task::none()
                    }
                }
            }
            Mesaj::ChatYeniden(kimlik) => {
                let Some(c) = self.chat(kimlik) else { return Task::none() };
                let Some(tid) = c.thread_id.clone() else { return Task::none() };
                let mut gecmis = c.mesajlar.clone();
                while let Some(son) = gecmis.last() {
                    if son.rol == "assistant" {
                        gecmis.pop();
                    } else {
                        break;
                    }
                }
                if let Some(c) = self.chat_mut(kimlik) {
                    while let Some(son) = c.mesajlar.last() {
                        if son.rol == "assistant" {
                            c.mesajlar.pop();
                            c.md.pop();
                        } else {
                            break;
                        }
                    }
                    c.mesgul = true;
                    c.hata = None;
                }
                let mut ayar = self.ayar.clone();
                ayar.dil = if self.dil == Dil::Tr { "tr".into() } else { "en".into() };
                self.durum = t(self.dil, "status.thinking").to_string();
                if let Some(c) = self.chat_mut(kimlik) {
                    c.mesajlar.push(api::MesajSatir {
                        rol: "assistant".into(),
                        metin: String::new(),
                        meta: None,
                    });
                    c.md.push(None);
                }
                Task::stream(api::akis(Some(tid), gecmis, String::new(), ayar, true))
                    .map(move |olay| Mesaj::ChatAkis(kimlik, olay))
            }
            Mesaj::ChatKopyala(metin) => {
                self.kayit("copied to clipboard");
                iced::clipboard::write(metin)
            }
            Mesaj::ChatBilgi(kimlik) => {
                if let Some(c) = self.chat_mut(kimlik) {
                    c.bilgi = if c.bilgi.is_empty() {
                        match &c.meta {
                            Some(m) => format!(
                                "model: {}\ntier: {} | effort: {} | passes: {}\nusage: {} -> {}\nfinish: {}",
                                m.get("model").and_then(|x| x.as_str()).unwrap_or("-"),
                                m.get("tier").and_then(|x| x.as_str()).unwrap_or("-"),
                                m.get("effort").and_then(|x| x.as_str()).unwrap_or("-"),
                                m.get("rounds").and_then(|x| x.as_str()).unwrap_or("-"),
                                m.get("usage").and_then(|u| u.get("input")).and_then(|x| x.as_i64()).unwrap_or(0),
                                m.get("usage").and_then(|u| u.get("output")).and_then(|x| x.as_i64()).unwrap_or(0),
                                m.get("finish").and_then(|x| x.as_str()).unwrap_or("-"),
                            ),
                            None => "no data".into(),
                        }
                    } else {
                        String::new()
                    };
                }
                Task::none()
            }
            Mesaj::ArsivGoster(v) => {
                self.arsiv_gorunum = v;
                Task::none()
            }
            Mesaj::ThreadSil(id, kalici) => {
                self.kayit(format!("delete thread {id} (permanent: {kalici})"));
                Task::perform(
                    async move {
                        let _ = api::thread_sil(&id, kalici).await;
                    },
                    |_| Mesaj::ThreadIslemBitti,
                )
            }
            Mesaj::ThreadGeriAl(id) => Task::perform(
                async move {
                    let _ = api::thread_geri_al(&id).await;
                },
                |_| Mesaj::ThreadIslemBitti,
            ),
            Mesaj::ThreadYenidenAdlandir(id, baslik) => Task::perform(
                async move {
                    let _ = api::thread_adlandir(&id, &baslik).await;
                },
                |_| Mesaj::ThreadIslemBitti,
            ),
            Mesaj::ThreadIslemBitti => Self::liste_yenile(),
            Mesaj::KayitTemizle => {
                self.kayitlar.clear();
                Task::none()
            }
            Mesaj::DosyaKok(yol) => {
                if let SekmeTuru::Files(f) = &mut self.sekme_mut().tur {
                    f.kok = PathBuf::from(yol);
                }
                self.dosya_listele();
                Task::none()
            }
            Mesaj::DosyaListele(girdiler) => {
                if let SekmeTuru::Files(f) = &mut self.sekme_mut().tur {
                    f.girdiler = girdiler;
                }
                Task::none()
            }
            Mesaj::DosyaGir(ad) => {
                let kok = match &self.sekme().tur {
                    SekmeTuru::Files(f) => f.kok.clone(),
                    _ => return Task::none(),
                };
                if ad == ".." {
                    if let Some(ust) = kok.parent() {
                        if let SekmeTuru::Files(f) = &mut self.sekme_mut().tur {
                            f.kok = ust.to_path_buf();
                        }
                    }
                    self.dosya_listele();
                    return Task::none();
                }
                let yol = kok.join(&ad);
                if yol.is_dir() {
                    if let SekmeTuru::Files(f) = &mut self.sekme_mut().tur {
                        f.kok = yol;
                    }
                    self.dosya_listele();
                    return Task::none();
                }
                Task::perform(
                    async move {
                        let icerik = std::fs::read_to_string(&yol).unwrap_or_else(|_| "binary or unreadable file".into());
                        (yol, icerik)
                    },
                    |(y, i)| Mesaj::DosyaYuklendi(y, i),
                )
            }
            Mesaj::DosyaAc(yol) => {
                let yol2 = yol.clone();
                Task::perform(
                    async move {
                        let icerik = std::fs::read_to_string(&yol2).unwrap_or_else(|_| "binary or unreadable file".into());
                        (yol2, icerik)
                    },
                    |(y, i)| Mesaj::DosyaYuklendi(y, i),
                )
            }
            Mesaj::DosyaYuklendi(yol, icerik) => {
                if let SekmeTuru::Files(f) = &mut self.sekme_mut().tur {
                    f.secili = Some(yol);
                    f.editor = text_editor::Content::with_text(&icerik);
                    f.kirli = false;
                    f.mesaj.clear();
                }
                Task::none()
            }
            Mesaj::DosyaDuzenle(aksiyon) => {
                if let SekmeTuru::Files(f) = &mut self.sekme_mut().tur {
                    f.editor.perform(aksiyon);
                    f.kirli = true;
                }
                Task::none()
            }
            Mesaj::DosyaKaydet => {
                let (yol, icerik) = match &self.sekme().tur {
                    SekmeTuru::Files(f) => match &f.secili {
                        Some(y) => (y.clone(), f.editor.text()),
                        None => return Task::none(),
                    },
                    _ => return Task::none(),
                };
                Task::perform(
                    async move {
                        std::fs::write(&yol, icerik)
                            .map(|_| format!("saved: {}", yol.display()))
                            .map_err(|e| e.to_string())
                    },
                    Mesaj::DosyaKaydedildi,
                )
            }
            Mesaj::DosyaKaydedildi(sonuc) => {
                if let SekmeTuru::Files(f) = &mut self.sekme_mut().tur {
                    match sonuc {
                        Ok(m) => {
                            f.kirli = false;
                            f.mesaj = m;
                        }
                        Err(e) => f.mesaj = format!("error: {e}"),
                    }
                }
                Task::none()
            }
            Mesaj::TermGirdi(s) => {
                if let SekmeTuru::Terminal(tm) = &mut self.sekme_mut().tur {
                    tm.girdi = s;
                }
                Task::none()
            }
            Mesaj::TermCalistir => {
                let komut = match &self.sekme().tur {
                    SekmeTuru::Terminal(tm) => tm.girdi.clone(),
                    _ => return Task::none(),
                };
                if let SekmeTuru::Terminal(tm) = &mut self.sekme_mut().tur {
                    if tm.pty.is_none() {
                        match pty_ac() {
                            Ok(p) => {
                                tm.pty = Some(p);
                            }
                            Err(e) => {
                                log_yaz(&format!("pty hatasi: {e}"));
                                tm.cikti.push_str(&format!("terminal acilamadi: {e}\n"));
                                return Task::none();
                            }
                        }
                    }
                    if let Some(p) = tm.pty.as_mut() {
                        let _ = p.yazici.write_all(komut.as_bytes());
                        let _ = p.yazici.write_all(b"\r\n");
                        let _ = p.yazici.flush();
                    }
                    tm.girdi.clear();
                }
                Task::none()
            }
            Mesaj::TermTus(tus, mods) => {
                let Some(dizi) = tusa_cevir(&tus, mods) else {
                    return Task::none();
                };
                if let SekmeTuru::Terminal(tm) = &mut self.sekme_mut().tur {
                    if tm.pty.is_none() {
                        match pty_ac() {
                            Ok(p) => tm.pty = Some(p),
                            Err(e) => {
                                tm.cikti.push_str(&format!("terminal acilamadi: {e}\n"));
                                return Task::none();
                            }
                        }
                    }
                    if let Some(p) = tm.pty.as_mut() {
                        let _ = p.yazici.write_all(dizi.as_bytes());
                        let _ = p.yazici.flush();
                    }
                }
                Task::none()
            }
            Mesaj::TermTik => {
                for s in self.sekmeler.iter_mut() {
                    if let SekmeTuru::Terminal(tm) = &mut s.tur {
                        if let Some(p) = &mut tm.pty {
                            let parca = {
                                let mut b = p.tampon.lock().unwrap();
                                std::mem::take(&mut *b)
                            };
                            if parca.contains("\u{1b}[6n") {
                                // PowerShell imlec konumu istiyor; cevap ver
                                let _ = p.yazici.write_all(b"\x1b[1;1R");
                                let _ = p.yazici.flush();
                            }
                            if !parca.is_empty() {
                                let temiz = ansi_temizle(&parca);
                                tm.cikti.push_str(&temiz);
                                if tm.cikti.len() > 200_000 {
                                    let kes = tm.cikti.len() - 120_000;
                                    tm.cikti = tm.cikti[kes..].to_string();
                                }
                            }
                        }
                    }
                }
                Task::none()
            }
            Mesaj::TermCikti(s) => {
                if let SekmeTuru::Terminal(tm) = &mut self.sekme_mut().tur {
                    tm.cikti.push_str(&s);
                    if !tm.cikti.ends_with('\n') {
                        tm.cikti.push('\n');
                    }
                    tm.calisiyor = false;
                }
                Task::none()
            }
            Mesaj::TermTemizle => {
                if let SekmeTuru::Terminal(tm) = &mut self.sekme_mut().tur {
                    tm.cikti.clear();
                }
                Task::none()
            }
            Mesaj::TarayiciUrl(s) => {
                if let SekmeTuru::Browser(b) = &mut self.sekme_mut().tur {
                    b.url = s;
                }
                Task::none()
            }
            Mesaj::TarayiciPencere => {
                let url = match &self.sekme().tur {
                    SekmeTuru::Browser(b) => b.url.trim().to_string(),
                    _ => return Task::none(),
                };
                if url.is_empty() {
                    return Task::none();
                }
                let tam = if url.starts_with("http://") || url.starts_with("https://") {
                    url
                } else {
                    format!("https://{url}")
                };
                let _ = std::process::Command::new("cmd")
                    .args(["/C", "start", "", &tam])
                    .spawn();
                if let SekmeTuru::Browser(b) = &mut self.sekme_mut().tur {
                    b.mesaj = format!("system browser: {tam}");
                }
                Task::none()
            }
            Mesaj::TarayiciKapat => {
                tarayici_gorunur(false, self.boyut, self.olcek);
                if let SekmeTuru::Browser(b) = &mut self.sekme_mut().tur {
                    b.acik = false;
                    b.mesaj = "kapali".into();
                }
                Task::none()
            }
            Mesaj::PencereBoyutId(id, w, h) => {
                self.pencere_id = Some(id);
                self.boyut = (w, h);
                let gorunur = matches!(self.sekme().tur, SekmeTuru::Browser(ref b) if b.acik);
                tarayici_gorunur(gorunur, self.boyut, self.olcek);
                Task::none()
            }
            Mesaj::Olcek(o) => {
                self.olcek = o;
                Task::none()
            }
            Mesaj::TarayiciId(id) => {
                self.pencere_id = id;
                if let (Some(_), SekmeTuru::Browser(b)) = (id, &self.sekme().tur) {
                    if !b.acik && !b.url.trim().is_empty() {
                        return Task::done(Mesaj::TarayiciAc);
                    }
                }
                Task::none()
            }
            Mesaj::TarayiciHazir(sonuc) => {
                match sonuc {
                    Ok(_) => {
                        if let SekmeTuru::Browser(b) = &mut self.sekme_mut().tur {
                            b.acik = true;
                            b.mesaj = "yuklendi".into();
                        }
                        tarayici_gorunur(true, self.boyut, self.olcek);
                    }
                    Err(e) => {
                        if let SekmeTuru::Browser(b) = &mut self.sekme_mut().tur {
                            b.acik = false;
                            b.mesaj = format!("hata: {e}");
                        }
                    }
                }
                Task::none()
            }
            Mesaj::TarayiciAc => {
                let url = match &self.sekme().tur {
                    SekmeTuru::Browser(b) => b.url.trim().to_string(),
                    _ => return Task::none(),
                };
                if url.is_empty() {
                    return Task::none();
                }
                let tam = if url.starts_with("http://") || url.starts_with("https://") {
                    url
                } else {
                    format!("https://{url}")
                };
                let boyut = self.boyut;
                let olcek = self.olcek;
                if let SekmeTuru::Browser(b) = &mut self.sekme_mut().tur {
                    b.mesaj = "yukleniyor...".into();
                }
                let mevcut_id = self.pencere_id;
                let id_gorevi = match mevcut_id {
                    Some(id) => Task::done(Mesaj::TarayiciId(Some(id))),
                    None => iced::window::get_oldest().map(Mesaj::TarayiciId),
                };
                let _ = id_gorevi;
                let id = mevcut_id;
                let gorev = match id {
                    Some(id) => iced::window::run_with_handle(id, move |handle| {
                        let sonuc = TARAYICI.with(|k| {
                            if let Some(w) = k.borrow().as_ref() {
                                let _ = w.load_url(&tam);
                                let _ = w.set_bounds(tarayici_sinirlar(boyut, olcek));
                                let _ = w.set_visible(true);
                                return Ok(());
                            }
                            match wry::WebViewBuilder::new()
                                .with_url(&tam)
                                .with_bounds(tarayici_sinirlar(boyut, olcek))
                                .with_devtools(true)
                                .build_as_child(&handle)
                            {
                                Ok(w) => {
                                    *k.borrow_mut() = Some(w);
                                    Ok(())
                                }
                                Err(e) => Err(e.to_string()),
                            }
                        });
                        sonuc
                    })
                    .map(Mesaj::TarayiciHazir),
                    None => iced::window::get_oldest().map(Mesaj::TarayiciId),
                };
                gorev
            }
            Mesaj::AyarYuklendi(sag, amac, modeller) => {
                self.saglayicilar = sag;
                let chat = amac
                    .get("purposes")
                    .and_then(|p| p.get("chat"))
                    .and_then(|c| c.get("models"))
                    .and_then(|m| m.as_array())
                    .map(|a| a.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect::<Vec<_>>())
                    .unwrap_or_default();
                self.amac_girdi = chat.join(", ");
                self.amaclar = amac;
                self.modeller = modeller;
                Task::none()
            }
            Mesaj::FormAlan(alan, deger) => {
                match alan {
                    "id" => self.form.id = deger,
                    "adapter" => self.form.adapter = deger,
                    "baseUrl" => self.form.base_url = deger,
                    "key" => self.form.anahtar = deger,
                    _ => {}
                }
                Task::none()
            }
            Mesaj::SaglayiciKaydet => {
                let govde = serde_json::json!({
                    "id": self.form.id.trim(),
                    "adapter": self.form.adapter.trim(),
                    "baseUrl": self.form.base_url.trim(),
                    "key": self.form.anahtar.trim(),
                });
                Task::perform(api::saglayici_kaydet(govde), |r| match r {
                    Ok(v) => {
                        let n = v.get("models").and_then(|x| x.as_u64()).unwrap_or(0);
                        Mesaj::AyarMesaj(format!("provider saved, {n} models"))
                    }
                    Err(e) => Mesaj::AyarMesaj(format!("error: {e}")),
                })
            }
            Mesaj::SaglayiciSil(id) => Task::perform(
                async move {
                    match api::saglayici_sil(&id).await {
                        Ok(_) => Mesaj::AyarMesaj(format!("provider removed: {id}")),
                        Err(e) => Mesaj::AyarMesaj(format!("error: {e}")),
                    }
                },
                |m| m,
            ),
            Mesaj::SaglayiciTest(id) => Task::perform(
                async move {
                    match api::saglayici_test(&id).await {
                        Ok(m) => Mesaj::AyarMesaj(format!("{id}: {m}")),
                        Err(e) => Mesaj::AyarMesaj(format!("{id}: {e}")),
                    }
                },
                |m| m,
            ),
            Mesaj::AyarMesaj(s) => {
                self.ayar_mesaj = s.clone();
                self.kayit(s);
                Task::perform(api::ayarlar(), |r| match r {
                    Ok((s, a, m)) => Mesaj::AyarYuklendi(s, a, m),
                    Err(_) => Mesaj::AyarMesaj(String::new()),
                })
            }
            Mesaj::AmacGirdi(s) => {
                self.amac_girdi = s;
                Task::none()
            }
            Mesaj::AmacKaydet => {
                let modeller: Vec<String> = self
                    .amac_girdi
                    .split(',')
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty())
                    .collect();
                Task::perform(api::amaclar_kaydet(modeller), |r| match r {
                    Ok(_) => Mesaj::AyarMesaj("chat models saved".into()),
                    Err(e) => Mesaj::AyarMesaj(format!("error: {e}")),
                })
            }
            Mesaj::DilSec(d) => {
                self.dil = d;
                self.ayar.dil = if d == Dil::Tr { "tr".into() } else { "en".into() };
                self.ayar_yaz();
                Task::none()
            }
            Mesaj::TierSec(s) => {
                self.ayar.tier = s;
                self.ayar_yaz();
                Task::none()
            }
            Mesaj::EffortSec(s) => {
                self.ayar.effort = s;
                self.ayar_yaz();
                Task::none()
            }
            Mesaj::RoundsSec(s) => {
                self.ayar.rounds = s;
                self.ayar_yaz();
                Task::none()
            }
            Mesaj::TalimatDuzenle(a) => {
                self.talimat_editor.perform(a);
                Task::none()
            }
            Mesaj::TalimatKaydet => {
                self.ayar.talimat = self.talimat_editor.text();
                self.ayar_yaz();
                self.ayar_mesaj = "instructions saved".into();
                Task::none()
            }
            Mesaj::Baglanti(url) => {
                let _ = std::process::Command::new("cmd")
                    .args(["/C", "start", "", url.as_str()])
                    .spawn();
                Task::none()
            }
        }
    }

    fn tarayici_senkron(&self) {
        let gorunur = !self.menu_acik
            && matches!(self.sekme().tur, SekmeTuru::Browser(ref b) if b.acik);
        tarayici_gorunur(gorunur, self.boyut, self.olcek);
    }

    fn dosya_listele(&mut self) {
        let kok = match &self.sekme().tur {
            SekmeTuru::Files(f) => f.kok.clone(),
            _ => return,
        };
        let mut girdiler: Vec<(String, bool)> = Vec::new();
        if let Some(ust) = kok.parent() {
            let _ = ust;
            girdiler.push(("..".to_string(), true));
        }
        if let Ok(rd) = std::fs::read_dir(&kok) {
            let mut liste: Vec<(String, bool)> = rd
                .filter_map(|e| e.ok())
                .map(|e| {
                    let ad = e.file_name().to_string_lossy().to_string();
                    let dizin = e.file_type().map(|t| t.is_dir()).unwrap_or(false);
                    (ad, dizin)
                })
                .filter(|(ad, _)| !ad.starts_with('.'))
                .collect();
            liste.sort_by(|a, b| match (a.1, b.1) {
                (true, false) => std::cmp::Ordering::Less,
                (false, true) => std::cmp::Ordering::Greater,
                _ => a.0.to_lowercase().cmp(&b.0.to_lowercase()),
            });
            girdiler.extend(liste);
        }
        if let SekmeTuru::Files(f) = &mut self.sekme_mut().tur {
            f.girdiler = girdiler;
        }
    }

    pub fn gorunum(&self) -> Element<'_, Mesaj> {
        ui::gorunum(self)
    }
}

impl Tur {
    pub fn anahtar(&self) -> &'static str {
        match self {
            Tur::Home => "nav.home",
            Tur::Chat => "nav.chat",
            Tur::Sessions => "nav.sessions",
            Tur::Logs => "nav.logs",
            Tur::Files => "nav.files",
            Tur::Terminal => "nav.terminal",
            Tur::Browser => "nav.browser",
            Tur::Settings => "nav.settings",
        }
    }
}

pub fn user_home() -> PathBuf {
    std::env::var("USERPROFILE")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("."))
}

fn tusa_cevir(tus: &iced::keyboard::Key, mods: iced::keyboard::Modifiers) -> Option<String> {
    use iced::keyboard::key::Named;
    use iced::keyboard::Key;
    if mods.control() {
        if let Key::Character(s) = tus {
            if let Some(c) = s.chars().next() {
                let c = c.to_ascii_lowercase();
                if c.is_ascii_alphabetic() {
                    return Some(((c as u8 - b'a' + 1) as char).to_string());
                }
            }
        }
    }
    match tus {
        Key::Character(s) => Some(s.to_string()),
        Key::Named(Named::Enter) => Some("\r".into()),
        Key::Named(Named::Backspace) => Some("\u{7f}".into()),
        Key::Named(Named::Tab) => Some("\t".into()),
        Key::Named(Named::Escape) => Some("\u{1b}".into()),
        Key::Named(Named::Space) => Some(" ".into()),
        Key::Named(Named::ArrowUp) => Some("\u{1b}[A".into()),
        Key::Named(Named::ArrowDown) => Some("\u{1b}[B".into()),
        Key::Named(Named::ArrowRight) => Some("\u{1b}[C".into()),
        Key::Named(Named::ArrowLeft) => Some("\u{1b}[D".into()),
        Key::Named(Named::Home) => Some("\u{1b}[H".into()),
        Key::Named(Named::End) => Some("\u{1b}[F".into()),
        Key::Named(Named::Delete) => Some("\u{1b}[3~".into()),
        _ => None,
    }
}

fn edge_yolu() -> Option<std::path::PathBuf> {
    let adaylar = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ];
    for a in adaylar {
        let p = std::path::PathBuf::from(a);
        if p.exists() {
            return Some(p);
        }
    }
    None
}

fn pty_ac() -> Result<Pty, String> {
    use portable_pty::{native_pty_system, CommandBuilder, PtySize};
    let sistem = native_pty_system();
    let cift = sistem
        .openpty(PtySize {
            rows: 30,
            cols: 120,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| e.to_string())?;
    let mut cmd = CommandBuilder::new("powershell.exe");
    cmd.args(["-NoLogo", "-NoProfile", "-NonInteractive"]);
    cmd.env("TERM", "xterm-256color");
    let cocuk = cift.slave.spawn_command(cmd).map_err(|e| e.to_string())?;
    drop(cift.slave);
    let mut okuyucu = cift.master.try_clone_reader().map_err(|e| e.to_string())?;
    let yazici = cift.master.take_writer().map_err(|e| e.to_string())?;
    let tampon = std::sync::Arc::new(std::sync::Mutex::new(String::new()));
    let tampon2 = tampon.clone();
    std::thread::spawn(move || {
        use std::io::Read;
        let mut buf = [0u8; 4096];
        loop {
            match okuyucu.read(&mut buf) {
                Ok(0) => {
                    log_yaz("pty oku: bitti");
                    break;
                }
                Ok(n) => {
                    let parca = String::from_utf8_lossy(&buf[..n]).to_string();
                    let mut b = tampon2.lock().unwrap();
                    b.push_str(&parca);
                    if b.len() > 300_000 {
                        let kes = b.len() - 150_000;
                        *b = b[kes..].to_string();
                    }
                }
                Err(e) => {
                    log_yaz(&format!("pty okuma hatasi: {e}"));
                    break;
                }
            }
        }
    });
    Ok(Pty {
        yazici,
        master: cift.master,
        tampon,
        cocuk,
    })
}

/// ANSI kacis dizilerini temizle (basit)
fn ansi_temizle(metin: &str) -> String {
    let mut out = String::with_capacity(metin.len());
    let mut kalan = metin.chars().peekable();
    while let Some(c) = kalan.next() {
        if c == '\x1b' {
            if let Some('[') = kalan.peek() {
                kalan.next();
                while let Some(&x) = kalan.peek() {
                    kalan.next();
                    if ('@'..='~').contains(&x) {
                        break;
                    }
                }
                continue;
            } else if let Some(']') = kalan.peek() {
                kalan.next();
                while let Some(&x) = kalan.peek() {
                    kalan.next();
                    if x == '\x07' {
                        break;
                    }
                }
                continue;
            }
            continue;
        }
        if c == '\r' {
            continue;
        }
        out.push(c);
    }
    out
}

fn saat_str() -> String {
    let simdi = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let gun = simdi / 86400;
    let kalan = simdi % 86400;
    let (sa, dk, sn) = (kalan / 3600, (kalan % 3600) / 60, kalan % 60);
    let _ = gun;
    format!("{sa:02}:{dk:02}:{sn:02}")
}
