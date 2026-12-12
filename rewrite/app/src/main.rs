// sakai-app (Rust + iced) - Faz 2: Home (sohbet listesi) + Chat (calisir akis)
// Gateway: http://127.0.0.1:8520 (Rust gateway)

use futures_util::StreamExt;
use iced::widget::{button, column, horizontal_rule, row, scrollable, text, text_input, Space};
use iced::{Element, Length, Subscription, Task};
use serde::Deserialize;

const GATEWAY: &str = "http://127.0.0.1:8520";

#[derive(Debug, Clone, Deserialize)]
struct ThreadSatir {
    id: String,
    #[serde(default)]
    title: String,
    #[serde(default)]
    summary: String,
    #[serde(default)]
    count: i64,
    #[serde(default, rename = "updatedAt")]
    updated_at: i64,
}

#[derive(Debug, Clone)]
struct MesajSatir {
    rol: String,
    metin: String,
}

#[derive(Default)]
struct Uygulama {
    ekran: Ekran,
    threadler: Vec<ThreadSatir>,
    aktif: Option<String>,
    mesajlar: Vec<MesajSatir>,
    girdi: String,
    mesgul: bool,
    durum: String,
    saglayicilar: Vec<serde_json::Value>,
    amaclar: serde_json::Value,
}

#[derive(Default, Clone, PartialEq)]
enum Ekran {
    #[default]
    Home,
    Chat,
    Ayarlar,
}

#[derive(Debug, Clone)]
enum Mesaj {
    Baslat,
    ListeYuklendi(Vec<ThreadSatir>),
    ListeHata(String),
    YeniSohbet,
    SohbetYaratildi(Box<ThreadSatir>),
    SohbetAc(String),
    SohbetYuklendi(Vec<MesajSatir>),
    SohbetSil(String),
    SohbetSilindi,
    Geri,
    GirdiDegisti(String),
    Gonder,
    Cevap(String),
    CevapHata(String),
    AyarlarAc,
    AyarlarYuklendi(Vec<serde_json::Value>, serde_json::Value),
}

fn gateway_baslat() {
    use std::net::TcpStream;
    use std::time::Duration;
    if TcpStream::connect_timeout(&"127.0.0.1:8520".parse().unwrap(), Duration::from_millis(300)).is_ok() {
        return; // zaten calisiyor (TS ya da Rust gateway)
    }
    let exe = std::env::current_exe().ok();
    let yan = exe.as_ref()
        .and_then(|e| e.parent().map(|d| d.join("sakai-gateway.exe")))
        .filter(|p| p.exists());
    let Some(gw) = yan else { return; };
    // havuz kokunu bul: exe/debug -> target -> rewrite -> sakai kokunde pools/
    let mut kok: Option<std::path::PathBuf> = None;
    if let Some(e) = &exe {
        let mut ust = e.parent().map(|p| p.to_path_buf());
        for _ in 0..5 {
            if let Some(d) = ust {
                if d.join("pools").is_dir() { kok = Some(d); break; }
                ust = d.parent().map(|p| p.to_path_buf());
            }
        }
    }
    let kok = kok.unwrap_or_else(|| std::path::PathBuf::from("."));
    let mut cmd = std::process::Command::new(&gw);
    cmd.env("PORT", "8520")
        .env("SAKAI_POOLS", kok.join("pools"))
        .env("SAKAI_DATA", kok.join("data").join("sakai.db"))
        .current_dir(&kok);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let _ = cmd.spawn();
}

fn main() -> iced::Result {
    gateway_baslat();
    iced::application("sakai", Uygulama::guncelle, Uygulama::gorunum)
        .subscription(|_| Subscription::run(baslat_stream))
        .theme(|_| iced::Theme::Dark)
        .window_size((1120.0, 740.0))
        .run()
}

fn baslat_stream() -> impl futures_util::Stream<Item = Mesaj> {
    futures_util::stream::once(async { Mesaj::Baslat })
}

fn istemci() -> reqwest::Client {
    reqwest::Client::builder().build().unwrap_or_default()
}

async fn listeyi_cek() -> Result<Vec<ThreadSatir>, String> {
    let v: serde_json::Value = istemci()
        .get(format!("{GATEWAY}/sakai/v1/threads"))
        .send().await.map_err(|e| e.to_string())?
        .json().await.map_err(|e| e.to_string())?;
    let items = v.get("items").cloned().unwrap_or(serde_json::json!([]));
    Ok(serde_json::from_value(items).unwrap_or_default())
}

async fn sohbeti_cek(id: &str) -> Result<Vec<MesajSatir>, String> {
    let v: serde_json::Value = istemci()
        .get(format!("{GATEWAY}/sakai/v1/threads/{id}"))
        .send().await.map_err(|e| e.to_string())?
        .json().await.map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    if let Some(events) = v.get("events").and_then(|x| x.as_array()) {
        for e in events {
            let rol = e.get("role").and_then(|x| x.as_str()).unwrap_or("assistant").to_string();
            let mut metin = String::new();
            if let Some(content) = e.get("content").and_then(|x| x.as_array()) {
                for b in content {
                    if b.get("type").and_then(|x| x.as_str()) == Some("text") {
                        metin.push_str(b.get("text").and_then(|x| x.as_str()).unwrap_or(""));
                    }
                }
            }
            if !metin.is_empty() {
                out.push(MesajSatir { rol, metin });
            }
        }
    }
    Ok(out)
}

async fn ayarlari_cek() -> Result<(Vec<serde_json::Value>, serde_json::Value), String> {
    let c = istemci();
    let sag: serde_json::Value = c.get(format!("{GATEWAY}/sakai/v1/providers"))
        .send().await.map_err(|e| e.to_string())?
        .json().await.map_err(|e| e.to_string())?;
    let amac: serde_json::Value = c.get(format!("{GATEWAY}/sakai/v1/purposes"))
        .send().await.map_err(|e| e.to_string())?
        .json().await.map_err(|e| e.to_string())?;
    let items = sag.get("items").and_then(|x| x.as_array()).cloned().unwrap_or_default();
    Ok((items, amac))
}

async fn thread_sil(id: &str) -> Result<(), String> {
    istemci()
        .delete(format!("{GATEWAY}/sakai/v1/threads/{id}"))
        .send().await.map_err(|e| e.to_string())?;
    Ok(())
}

async fn thread_yarat() -> Result<ThreadSatir, String> {
    let v: ThreadSatir = istemci()
        .post(format!("{GATEWAY}/sakai/v1/threads"))
        .json(&serde_json::json!({}))
        .send().await.map_err(|e| e.to_string())?
        .json().await.map_err(|e| e.to_string())?;
    Ok(v)
}

async fn cevap_cek(thread_id: &str, gecmis: Vec<MesajSatir>, yeni: String) -> Result<(String, String), String> {
    // gecmis + yeni -> messages
    let mut messages: Vec<serde_json::Value> = Vec::new();
    for m in &gecmis {
        messages.push(serde_json::json!({
            "role": m.rol,
            "content": [{"type": "text", "text": m.metin}],
        }));
    }
    messages.push(serde_json::json!({
        "role": "user",
        "content": [{"type": "text", "text": yeni}],
    }));
    let govde = serde_json::json!({
        "version": "v1",
        "target": "auto",
        "session": thread_id,
        "threadId": thread_id,
        "stream": true,
        "instructions": "",
        "reasoning": {"tier": "auto", "effort": "medium"},
        "messages": messages,
    });
    let resp = istemci()
        .post(format!("{GATEWAY}/sakai/v1/calls"))
        .json(&govde)
        .send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        let metin = resp.text().await.unwrap_or_default();
        return Err(metin);
    }
    let mut stream = resp.bytes_stream();
    let mut tampon = String::new();
    let mut toplam = String::new();
    let mut model = String::new();
    while let Some(chunk) = stream.next().await {
        let bytes = chunk.map_err(|e| e.to_string())?;
        tampon.push_str(&String::from_utf8_lossy(&bytes));
        while let Some(pos) = tampon.find("\n\n") {
            let parca: String = tampon.drain(..pos + 2).collect();
            for satir in parca.lines() {
                if let Some(data) = satir.strip_prefix("data:") {
                    if let Ok(ev) = serde_json::from_str::<serde_json::Value>(data.trim()) {
                        match ev.get("type").and_then(|x| x.as_str()) {
                            Some("start") => {
                                model = format!("{}/{}",
                                    ev.get("provider").and_then(|x| x.as_str()).unwrap_or(""),
                                    ev.get("native").and_then(|x| x.as_str()).unwrap_or(""));
                            }
                            Some("text") => {
                                toplam.push_str(ev.get("text").and_then(|x| x.as_str()).unwrap_or(""));
                            }
                            Some("error") => {
                                let mesaj = ev.get("error").and_then(|x| x.get("message"))
                                    .and_then(|x| x.as_str()).unwrap_or("hata").to_string();
                                return Err(mesaj);
                            }
                            _ => {}
                        }
                    }
                }
            }
        }
    }
    Ok((toplam, model))
}

impl Uygulama {
    fn listeyi_yenile() -> Task<Mesaj> {
        Task::perform(listeyi_cek(), |r| match r {
            Ok(v) => Mesaj::ListeYuklendi(v),
            Err(e) => Mesaj::ListeHata(e),
        })
    }

    fn guncelle(&mut self, mesaj: Mesaj) -> Task<Mesaj> {
        match mesaj {
            Mesaj::Baslat => Self::listeyi_yenile(),
            Mesaj::ListeYuklendi(v) => {
                self.threadler = v;
                self.durum = "hazir".into();
                Task::none()
            }
            Mesaj::ListeHata(e) => {
                self.durum = format!("gateway yok? {e}");
                Task::none()
            }
            Mesaj::YeniSohbet => Task::perform(thread_yarat(), |r| match r {
                Ok(t) => Mesaj::SohbetYaratildi(Box::new(t)),
                Err(e) => Mesaj::ListeHata(e),
            }),
            Mesaj::SohbetYaratildi(t) => {
                self.aktif = Some(t.id.clone());
                self.mesajlar.clear();
                self.ekran = Ekran::Chat;
                self.durum = "yeni sohbet".into();
                Self::listeyi_yenile()
            }
            Mesaj::SohbetAc(id) => {
                self.aktif = Some(id.clone());
                self.ekran = Ekran::Chat;
                self.mesajlar.clear();
                Task::perform(async move { sohbeti_cek(&id).await }, |r| match r {
                    Ok(v) => Mesaj::SohbetYuklendi(v),
                    Err(e) => Mesaj::ListeHata(e),
                })
            }
            Mesaj::SohbetYuklendi(v) => {
                self.mesajlar = v;
                Task::none()
            }
            Mesaj::SohbetSil(id) => {
                Task::perform(async move { thread_sil(&id).await }, |_| Mesaj::SohbetSilindi)
            }
            Mesaj::SohbetSilindi => Self::listeyi_yenile(),
            Mesaj::Geri => {
                self.ekran = Ekran::Home;
                self.aktif = None;
                Self::listeyi_yenile()
            }
            Mesaj::GirdiDegisti(s) => {
                self.girdi = s;
                Task::none()
            }
            Mesaj::Gonder => {
                let metin = self.girdi.trim().to_string();
                if metin.is_empty() || self.mesgul { return Task::none(); }
                let Some(tid) = self.aktif.clone() else { return Task::none(); };
                let gecmis = self.mesajlar.clone();
                self.mesajlar.push(MesajSatir { rol: "user".into(), metin: metin.clone() });
                self.girdi.clear();
                self.mesgul = true;
                self.durum = "yaziyor...".into();
                Task::perform(async move { cevap_cek(&tid, gecmis, metin).await }, |r| match r {
                    Ok((t, _model)) => Mesaj::Cevap(t),
                    Err(e) => Mesaj::CevapHata(e),
                })
            }
            Mesaj::Cevap(metin) => {
                self.mesgul = false;
                self.durum = "hazir".into();
                self.mesajlar.push(MesajSatir { rol: "assistant".into(), metin });
                Self::listeyi_yenile()
            }
            Mesaj::AyarlarAc => {
                self.ekran = Ekran::Ayarlar;
                Task::perform(ayarlari_cek(), |r| match r {
                    Ok((sag, amac)) => Mesaj::AyarlarYuklendi(sag, amac),
                    Err(e) => Mesaj::ListeHata(e),
                })
            }
            Mesaj::AyarlarYuklendi(sag, amac) => {
                self.saglayicilar = sag;
                self.amaclar = amac;
                self.durum = "ayarlar yuklendi".into();
                Task::none()
            }
            Mesaj::CevapHata(e) => {
                self.mesgul = false;
                self.durum = format!("hata: {e}");
                Task::none()
            }
        }
    }

    fn gorunum(&self) -> Element<'_, Mesaj> {
        // ust bar
        let ust = row![
            text("sakai").size(20),
            Space::with_width(16),
            button(text("Sohbetler")).on_press(if self.ekran == Ekran::Chat { Mesaj::Geri } else { Mesaj::Baslat }),
            button(text("Ayarlar")).on_press(Mesaj::AyarlarAc),
            Space::with_width(Length::Fill),
            text(self.durum.clone()).size(12),
        ]
        .spacing(10)
        .padding(12);

        let govde: Element<'_, Mesaj> = match self.ekran {
            Ekran::Home => self.home_gorunum(),
            Ekran::Chat => self.chat_gorunum(),
            Ekran::Ayarlar => self.ayarlar_gorunum(),
        };

        column![ust, horizontal_rule(1), govde].into()
    }

    fn home_gorunum(&self) -> Element<'_, Mesaj> {
        let mut sutunlar: Vec<Element<'_, Mesaj>> = Vec::new();
        sutunlar.push(
            row![
                text("Sohbetler").size(22),
                Space::with_width(Length::Fill),
                button(text("Yeni sohbet")).on_press(Mesaj::YeniSohbet),
            ]
            .padding(16)
            .into(),
        );
        if self.threadler.is_empty() {
            sutunlar.push(text("Henuz sohbet yok.").size(14).into());
        }
        for t in &self.threadler {
            let baslik = if t.title.trim().is_empty() { "Yeni sohbet".to_string() } else { t.title.clone() };
            let alt = if t.summary.trim().is_empty() {
                format!("{} mesaj", t.count)
            } else {
                t.summary.clone()
            };
            let satir = row![
                button(
                    column![
                        text(baslik).size(15),
                        text(alt).size(12),
                    ]
                    .spacing(3),
                )
                .on_press(Mesaj::SohbetAc(t.id.clone()))
                .width(Length::Fill)
                .padding(10),
                button(text("Sil")).on_press(Mesaj::SohbetSil(t.id.clone())).padding(8),
            ]
            .spacing(8);
            sutunlar.push(satir.padding(4).into());
        }
        scrollable(column(sutunlar).spacing(4).padding(8)).height(Length::Fill).into()
    }

    fn ayarlar_gorunum(&self) -> Element<'_, Mesaj> {
        let mut sutunlar: Vec<Element<'_, Mesaj>> = Vec::new();
        sutunlar.push(text("Ayarlar").size(22).into());
        sutunlar.push(text(format!("Gateway: {GATEWAY}")).size(13).into());
        sutunlar.push(text("Saglayicilar").size(16).into());
        if self.saglayicilar.is_empty() {
            sutunlar.push(text("(bos - gateway calismiyor olabilir)").size(13).into());
        }
        for p in &self.saglayicilar {
            let id = p.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let base = p.get("baseUrl").and_then(|v| v.as_str()).unwrap_or("");
            let has_key = p.get("hasKey").and_then(|v| v.as_bool()).unwrap_or(false);
            let n = p.get("models").and_then(|v| v.as_u64()).unwrap_or(0);
            sutunlar.push(text(format!("{id}  {base}  anahtar: {}  model: {n}", if has_key { "var" } else { "yok" })).size(13).into());
        }
        sutunlar.push(Space::with_height(12).into());
        sutunlar.push(text("Amaclar (chat modelleri)").size(16).into());
        let chat_modeller = self.amaclar.get("purposes").and_then(|x| x.get("chat"))
            .and_then(|x| x.get("models")).and_then(|x| x.as_array());
        match chat_modeller {
            Some(a) if !a.is_empty() => {
                for m in a {
                    sutunlar.push(text(format!("- {}", m.as_str().unwrap_or(""))).size(13).into());
                }
            }
            _ => sutunlar.push(text("(kisit yok - tum modeller)").size(13).into()),
        }
        sutunlar.push(text("Not: saglayici ekleme/silme ve amac duzenleme sonraki adimda eklenecek.").size(12).into());
        scrollable(column(sutunlar).spacing(6).padding(16)).height(Length::Fill).into()
    }

    fn chat_gorunum(&self) -> Element<'_, Mesaj> {
        let mut sutunlar: Vec<Element<'_, Mesaj>> = Vec::new();
        sutunlar.push(
            row![
                button(text("< Geri")).on_press(Mesaj::Geri),
                Space::with_width(12),
                text("Sohbet").size(18),
            ]
            .padding(12)
            .into(),
        );
        sutunlar.push(horizontal_rule(1).into());
        let mut mesajlar: Vec<Element<'_, Mesaj>> = Vec::new();
        if self.mesajlar.is_empty() {
            mesajlar.push(text("Yazmaya basla...").size(14).into());
        }
        for m in &self.mesajlar {
            let kim = if m.rol == "user" { "sen" } else { "sakai" };
            mesajlar.push(
                column![
                    text(kim).size(12),
                    text(m.metin.clone()).size(15),
                ]
                .spacing(3)
                .padding(6)
                .into(),
            );
        }
        sutunlar.push(scrollable(column(mesajlar).spacing(8).padding(14)).height(Length::Fill).into());
        sutunlar.push(
            row![
                text_input("bir sey yaz...", &self.girdi)
                    .on_input(Mesaj::GirdiDegisti)
                    .on_submit(Mesaj::Gonder)
                    .width(Length::Fill)
                    .padding(10),
                button(text(if self.mesgul { "..." } else { "Gonder" }))
                    .on_press(Mesaj::Gonder)
                    .padding(10),
            ]
            .spacing(8)
            .padding(12)
            .into(),
        );
        column(sutunlar).height(Length::Fill).into()
    }
}
