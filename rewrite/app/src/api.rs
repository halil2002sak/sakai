// api.rs - gateway ile konusma (tek yer)
use serde::Deserialize;
use serde_json::{json, Value};

pub const GATEWAY: &str = "http://127.0.0.1:8520";

#[derive(Debug, Clone, Deserialize)]
pub struct ThreadSatir {
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub summary: String,
    #[serde(default)]
    pub count: i64,
    #[serde(default, rename = "updatedAt")]
    pub updated_at: i64,
    #[serde(default, rename = "archivedAt")]
    pub archived_at: Option<i64>,
}

#[derive(Debug, Clone)]
pub struct MesajSatir {
    pub rol: String,
    pub metin: String,
    pub meta: Option<Value>,
}

#[derive(Debug, Clone)]
pub struct SohbetAyar {
    pub tier: String,
    pub effort: String,
    pub rounds: String,
    pub talimat: String,
    pub dil: String,
}

fn rt() -> &'static tokio::runtime::Runtime {
    static RT: std::sync::OnceLock<tokio::runtime::Runtime> = std::sync::OnceLock::new();
    RT.get_or_init(|| {
        tokio::runtime::Builder::new_multi_thread()
            .worker_threads(2)
            .enable_all()
            .build()
            .expect("tokio runtime")
    })
}

/// iced'in executor'u tokio degil; reqwest tokio ister.
/// Her istegi kendi runtime'imizda calistirip sonucu bekliyoruz.
async fn calistir<T, F>(is: F) -> Result<T, String>
where
    T: Send + 'static,
    F: std::future::Future<Output = Result<T, String>> + Send + 'static,
{
    rt().spawn(is).await.map_err(|e| e.to_string())?
}

fn istemci() -> reqwest::Client {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(300))
        .build()
        .unwrap_or_default()
}

async fn govde_json(r: reqwest::Response) -> Result<Value, String> {
    let durum = r.status();
    let metin = r.text().await.unwrap_or_default();
    if !durum.is_success() {
        let mesaj = serde_json::from_str::<Value>(&metin)
            .ok()
            .and_then(|v| v.get("message").and_then(|m| m.as_str()).map(|s| s.to_string()))
            .unwrap_or_else(|| format!("HTTP {}", durum.as_u16()));
        return Err(mesaj);
    }
    serde_json::from_str(&metin).map_err(|e| e.to_string())
}

pub async fn threadler(arsiv: bool) -> Result<Vec<ThreadSatir>, String> {
    calistir(async move {
        let url = if arsiv {
            format!("{GATEWAY}/sakai/v1/threads?archived=1")
        } else {
            format!("{GATEWAY}/sakai/v1/threads")
        };
        let v = govde_json(istemci().get(url).send().await.map_err(|e| e.to_string())?).await?;
        let items = v.get("items").cloned().unwrap_or(json!([]));
        Ok(serde_json::from_value(items).unwrap_or_default())
    })
    .await
}

pub async fn thread_ac(id: &str) -> Result<Vec<MesajSatir>, String> {
    let id = id.to_string();
    calistir(async move {
        let v = govde_json(
            istemci()
                .get(format!("{GATEWAY}/sakai/v1/threads/{id}"))
                .send()
                .await
                .map_err(|e| e.to_string())?,
        )
        .await?;
        let mut out = Vec::new();
        if let Some(events) = v.get("events").and_then(|x| x.as_array()) {
            for e in events {
                let rol = e
                    .get("role")
                    .and_then(|x| x.as_str())
                    .unwrap_or("assistant")
                    .to_string();
                let meta = e.get("meta").cloned();
                let mut metin = String::new();
                if let Some(content) = e.get("content").and_then(|x| x.as_array()) {
                    for b in content {
                        if b.get("type").and_then(|x| x.as_str()) == Some("text") {
                            metin.push_str(b.get("text").and_then(|x| x.as_str()).unwrap_or(""));
                        }
                    }
                }
                if !metin.is_empty() {
                    out.push(MesajSatir { rol, metin, meta });
                }
            }
        }
        Ok(out)
    })
    .await
}

pub async fn thread_olustur() -> Result<ThreadSatir, String> {
    calistir(async {
        let v = govde_json(
            istemci()
                .post(format!("{GATEWAY}/sakai/v1/threads"))
                .json(&json!({}))
                .send()
                .await
                .map_err(|e| e.to_string())?,
        )
        .await?;
        serde_json::from_value(v).map_err(|e| e.to_string())
    })
    .await
}

pub async fn thread_sil(id: &str, kalici: bool) -> Result<(), String> {
    let id = id.to_string();
    calistir(async move {
        let url = if kalici {
            format!("{GATEWAY}/sakai/v1/threads/{id}?kalici=1")
        } else {
            format!("{GATEWAY}/sakai/v1/threads/{id}")
        };
        govde_json(istemci().delete(url).send().await.map_err(|e| e.to_string())?).await?;
        Ok(())
    })
    .await
}

pub async fn thread_geri_al(id: &str) -> Result<(), String> {
    let id = id.to_string();
    calistir(async move {
        govde_json(
            istemci()
                .post(format!("{GATEWAY}/sakai/v1/threads/{id}/restore"))
                .json(&json!({}))
                .send()
                .await
                .map_err(|e| e.to_string())?,
        )
        .await?;
        Ok(())
    })
    .await
}

pub async fn thread_adlandir(id: &str, baslik: &str) -> Result<(), String> {
    let id = id.to_string();
    let baslik = baslik.to_string();
    calistir(async move {
        govde_json(
            istemci()
                .patch(format!("{GATEWAY}/sakai/v1/threads/{id}"))
                .json(&json!({"title": baslik}))
                .send()
                .await
                .map_err(|e| e.to_string())?,
        )
        .await?;
        Ok(())
    })
    .await
}

pub async fn sohbet(
    thread_id: &str,
    gecmis: &[MesajSatir],
    yeni: &str,
    ayar: &SohbetAyar,
    regen: bool,
) -> Result<(String, Value), String> {
    let thread_id = thread_id.to_string();
    let gecmis: Vec<MesajSatir> = gecmis.to_vec();
    let yeni = yeni.to_string();
    let ayar = ayar.clone();
    calistir(async move {
        let mut messages: Vec<Value> = Vec::new();
        for m in &gecmis {
            if m.rol == "tool" {
                continue;
            }
            messages.push(json!({
                "role": m.rol,
                "content": [{"type": "text", "text": m.metin}],
            }));
        }
        if !regen {
            messages.push(json!({
                "role": "user",
                "content": [{"type": "text", "text": yeni}],
            }));
        }
        let reasoning = json!({
            "tier": ayar.tier,
            "effort": ayar.effort,
            "rounds": ayar.rounds,
            "modality": true
        });
        let govde = json!({
            "version": "v1",
            "target": "auto",
            "session": thread_id,
            "threadId": thread_id,
            "stream": false,
            "instructions": ayar.talimat,
            "reasoning": reasoning,
            "messages": messages,
            "regen": regen,
            "dil": ayar.dil,
        });
        let v = govde_json(
            istemci()
                .post(format!("{GATEWAY}/sakai/v1/calls"))
                .json(&govde)
                .send()
                .await
                .map_err(|e| e.to_string())?,
        )
        .await?;
        let metin = v
            .get("content")
            .and_then(|c| c.as_array())
            .map(|a| {
                a.iter()
                    .filter(|b| b.get("type").and_then(|t| t.as_str()) == Some("text"))
                    .map(|b| b.get("text").and_then(|t| t.as_str()).unwrap_or(""))
                    .collect::<Vec<_>>()
                    .join("")
            })
            .unwrap_or_default();
        let meta = json!({
            "model": format!(
                "{}/{}",
                v.get("provider").and_then(|x| x.as_str()).unwrap_or(""),
                v.get("native").and_then(|x| x.as_str()).unwrap_or("")
            ),
            "finish": v.get("finish").cloned().unwrap_or(json!("stop")),
            "usage": v.get("usage").cloned().unwrap_or(json!({})),
            "tier": ayar.tier,
            "effort": ayar.effort,
            "rounds": ayar.rounds,
        });
        if metin.trim().is_empty() {
            return Err("bos cevap".into());
        }
        Ok((metin, meta))
    })
    .await
}

pub async fn ayarlar() -> Result<(Vec<Value>, Value, Vec<String>), String> {
    calistir(async {
        let c = istemci();
        let sag = govde_json(
            c.get(format!("{GATEWAY}/sakai/v1/providers"))
                .send()
                .await
                .map_err(|e| e.to_string())?,
        )
        .await?;
        let amac = govde_json(
            c.get(format!("{GATEWAY}/sakai/v1/purposes"))
                .send()
                .await
                .map_err(|e| e.to_string())?,
        )
        .await?;
        let items = sag
            .get("items")
            .and_then(|x| x.as_array())
            .cloned()
            .unwrap_or_default();
        let modeller = amac
            .get("available")
            .and_then(|x| x.as_array())
            .map(|a| {
                a.iter()
                    .filter_map(|x| x.as_str().map(|s| s.to_string()))
                    .collect()
            })
            .unwrap_or_default();
        Ok((items, amac, modeller))
    })
    .await
}

pub async fn saglayici_kaydet(govde: Value) -> Result<Value, String> {
    calistir(async move {
        govde_json(
            istemci()
                .post(format!("{GATEWAY}/sakai/v1/providers"))
                .json(&govde)
                .send()
                .await
                .map_err(|e| e.to_string())?,
        )
        .await
    })
    .await
}

pub async fn saglayici_sil(id: &str) -> Result<(), String> {
    let id = id.to_string();
    calistir(async move {
        govde_json(
            istemci()
                .delete(format!("{GATEWAY}/sakai/v1/providers/{id}"))
                .send()
                .await
                .map_err(|e| e.to_string())?,
        )
        .await?;
        Ok(())
    })
    .await
}

pub async fn saglayici_test(id: &str) -> Result<String, String> {
    let id = id.to_string();
    calistir(async move {
        let v = govde_json(
            istemci()
                .post(format!("{GATEWAY}/sakai/v1/providers/{id}/test"))
                .json(&json!({}))
                .send()
                .await
                .map_err(|e| e.to_string())?,
        )
        .await?;
        if v.get("ok").and_then(|x| x.as_bool()) == Some(true) {
            Ok(format!(
                "{} model bulundu",
                v.get("count").and_then(|x| x.as_u64()).unwrap_or(0)
            ))
        } else {
            Err(v
                .get("message")
                .and_then(|x| x.as_str())
                .unwrap_or("test basarisiz")
                .to_string())
        }
    })
    .await
}

pub async fn amaclar_kaydet(modeller: Vec<String>) -> Result<(), String> {
    calistir(async move {
        govde_json(
            istemci()
                .post(format!("{GATEWAY}/sakai/v1/purposes"))
                .json(&json!({"purposes": {"chat": {"models": modeller}}}))
                .send()
                .await
                .map_err(|e| e.to_string())?,
        )
        .await?;
        Ok(())
    })
    .await
}

// ---------- akis (streaming) ----------

#[derive(Debug, Clone)]
pub enum AkisOlay {
    Thread(String),
    Metin(String),
    Bitti(Value),
    Hata(String),
}

fn sohbet_govdesi(
    thread_id: &str,
    gecmis: &[MesajSatir],
    yeni: &str,
    ayar: &SohbetAyar,
    regen: bool,
    stream: bool,
) -> Value {
    let mut messages: Vec<Value> = Vec::new();
    for m in gecmis {
        if m.rol == "tool" {
            continue;
        }
        messages.push(json!({
            "role": m.rol,
            "content": [{"type": "text", "text": m.metin}],
        }));
    }
    if !regen {
        messages.push(json!({
            "role": "user",
            "content": [{"type": "text", "text": yeni}],
        }));
    }
    json!({
        "version": "v1",
        "target": "auto",
        "session": thread_id,
        "threadId": thread_id,
        "stream": stream,
        "instructions": ayar.talimat,
        "reasoning": {
            "tier": ayar.tier,
            "effort": ayar.effort,
            "rounds": ayar.rounds,
            "modality": true
        },
        "messages": messages,
        "regen": regen,
        "dil": ayar.dil,
    })
}

pub fn akis(
    thread_id: Option<String>,
    gecmis: Vec<MesajSatir>,
    yeni: String,
    ayar: SohbetAyar,
    regen: bool,
) -> impl futures_util::Stream<Item = AkisOlay> + Send + 'static {
    use futures_util::StreamExt;
    let (tx, rx) = tokio::sync::mpsc::unbounded_channel::<AkisOlay>();
    rt().spawn(async move {
        let tid = match thread_id {
            Some(x) if !x.is_empty() => x,
            _ => match thread_olustur().await {
                Ok(t) => {
                    let _ = tx.send(AkisOlay::Thread(t.id.clone()));
                    t.id
                }
                Err(e) => {
                    let _ = tx.send(AkisOlay::Hata(e));
                    return;
                }
            },
        };
        let govde = sohbet_govdesi(&tid, &gecmis, &yeni, &ayar, regen, true);
        let resp = match istemci()
            .post(format!("{GATEWAY}/sakai/v1/calls"))
            .json(&govde)
            .send()
            .await
        {
            Ok(r) => r,
            Err(e) => {
                let _ = tx.send(AkisOlay::Hata(e.to_string()));
                return;
            }
        };
        if !resp.status().is_success() {
            let durum = resp.status().as_u16();
            let metin = resp.text().await.unwrap_or_default();
            let mesaj = serde_json::from_str::<Value>(&metin)
                .ok()
                .and_then(|v| v.get("message").and_then(|m| m.as_str()).map(|s| s.to_string()))
                .unwrap_or_else(|| format!("HTTP {durum}"));
            let _ = tx.send(AkisOlay::Hata(mesaj));
            return;
        }
        let mut stream = resp.bytes_stream();
        let mut tampon = String::new();
        let mut toplam = String::new();
        let mut model = String::new();
        let mut usage = json!({"input": 0, "output": 0});
        let mut finish = "stop".to_string();
        let mut bitti = false;
        while let Some(parca) = stream.next().await {
            let bayt = match parca {
                Ok(b) => b,
                Err(e) => {
                    let _ = tx.send(AkisOlay::Hata(e.to_string()));
                    return;
                }
            };
            tampon.push_str(&String::from_utf8_lossy(&bayt));
            while let Some(pos) = tampon.find("\n\n") {
                let blok: String = tampon.drain(..pos + 2).collect();
                for satir in blok.lines() {
                    let Some(veri) = satir.strip_prefix("data:") else { continue };
                    let Ok(ev) = serde_json::from_str::<Value>(veri.trim()) else { continue };
                    match ev.get("type").and_then(|x| x.as_str()) {
                        Some("start") => {
                            model = format!(
                                "{}/{}",
                                ev.get("provider").and_then(|x| x.as_str()).unwrap_or(""),
                                ev.get("native").and_then(|x| x.as_str()).unwrap_or("")
                            );
                        }
                        Some("text") => {
                            if let Some(parca) = ev.get("text").and_then(|x| x.as_str()) {
                                toplam.push_str(parca);
                                let _ = tx.send(AkisOlay::Metin(parca.to_string()));
                            }
                        }
                        Some("done") => {
                            if let Some(u) = ev.get("usage") {
                                usage = u.clone();
                            }
                            if let Some(f) = ev.get("finish").and_then(|x| x.as_str()) {
                                finish = f.to_string();
                            }
                            bitti = true;
                        }
                        Some("error") => {
                            let mesaj = ev
                                .get("error")
                                .and_then(|e| e.get("message"))
                                .and_then(|x| x.as_str())
                                .unwrap_or("akis hatasi")
                                .to_string();
                            let _ = tx.send(AkisOlay::Hata(mesaj));
                            return;
                        }
                        _ => {}
                    }
                }
            }
        }
        if bitti || !toplam.is_empty() {
            let meta = json!({
                "model": if model.is_empty() { "auto".to_string() } else { model },
                "finish": finish,
                "usage": usage,
                "tier": ayar.tier,
                "effort": ayar.effort,
                "rounds": ayar.rounds,
            });
            let _ = tx.send(AkisOlay::Bitti(meta));
        } else {
            let _ = tx.send(AkisOlay::Hata("bos cevap".into()));
        }
    });
    futures_util::stream::unfold(rx, |mut rx| async move {
        rx.recv().await.map(|v| (v, rx))
    })
}
