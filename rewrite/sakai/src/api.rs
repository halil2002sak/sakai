// api.rs - yerel isler: DB, havuzlar, model cagrisi
use rusqlite::{params, Connection};
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;

pub struct Api {
    pub db: Mutex<Connection>,
    pub saglayicilar: Mutex<Vec<Value>>,
    pub modeller: Mutex<Vec<Value>>,
    pub amaclar: Mutex<Value>,
    pub anahtarlar: Mutex<HashMap<String, String>>,
    pub kok: Mutex<PathBuf>,
    pub model_durum: Mutex<Value>,
    pub personalar: Mutex<Value>,
}

fn izle(satir: &str) {
    use std::io::Write;
    let yol = std::env::current_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
        .join("data")
        .join("api.log");
    if let Some(ust) = yol.parent() {
        let _ = std::fs::create_dir_all(ust);
    }
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&yol) {
        let _ = writeln!(f, "{satir}");
    }
}

fn simdi() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn dosya_json(yol: &std::path::Path) -> Value {
    std::fs::read_to_string(yol)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or(Value::Null)
}

fn dizi(v: &Value, k: &str) -> Vec<Value> {
    v.get(k).and_then(|x| x.as_array()).cloned().unwrap_or_default()
}

pub fn havuz_klasoru() -> PathBuf {
    if let Ok(p) = std::env::var("SAKAI_POOLS") {
        return PathBuf::from(p);
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(d) = exe.parent() {
            let yan = d.join("pools");
            if yan.is_dir() {
                return yan;
            }
            let mut ust = Some(d.to_path_buf());
            for _ in 0..4 {
                if let Some(x) = ust {
                    let aday = x.join("pools");
                    if aday.is_dir() {
                        return aday;
                    }
                    ust = x.parent().map(|p| p.to_path_buf());
                }
            }
        }
    }
    PathBuf::from("pools")
}

fn veri_yolu() -> PathBuf {
    if let Ok(p) = std::env::var("SAKAI_DATA") {
        return PathBuf::from(p);
    }
    let taban = std::env::var("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("."));
    taban.join("sakai-rs").join("sakai.db")
}

fn sema(db: &Connection) {
    let _ = db.execute_batch(
        "PRAGMA journal_mode=WAL;
         CREATE TABLE IF NOT EXISTS threads (
           id TEXT PRIMARY KEY, title TEXT NOT NULL DEFAULT '',
           project TEXT NOT NULL DEFAULT 'default', summary TEXT NOT NULL DEFAULT '',
           created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, archived_at INTEGER);
         CREATE TABLE IF NOT EXISTS events (
           id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, seq INTEGER NOT NULL,
           role TEXT NOT NULL, kind TEXT NOT NULL, content TEXT NOT NULL,
           meta TEXT, created_at INTEGER NOT NULL);
         CREATE INDEX IF NOT EXISTS ix_events_thread ON events (thread_id, seq);",
    );
}

impl Api {
    pub fn yeni() -> Api {
        let havuz = havuz_klasoru();
        let saglayicilar = dizi(&dosya_json(&havuz.join("providers.json")), "providers");
        let modeller = dizi(&dosya_json(&havuz.join("models.json")), "models");
        let amaclar = dosya_json(&havuz.join("purposes.json"));

        let mut anahtarlar: HashMap<String, String> = HashMap::new();
        for (k, v) in dosya_json(&havuz.join("keys.json"))
            .get("keys")
            .and_then(|v| v.as_object())
            .cloned()
            .unwrap_or_default()
        {
            if let Some(s) = v.as_str() {
                anahtarlar.insert(k, s.to_string());
            }
        }

        let yol = veri_yolu();
        if let Some(ust) = yol.parent() {
            let _ = std::fs::create_dir_all(ust);
        }
        // yazilamayan yerde (kum havuzu / dusuk butunluk) proje icine dus
        let yedek_ac = || {
            let yedek = std::env::current_dir()
                .unwrap_or_else(|_| PathBuf::from("."))
                .join("data")
                .join("sakai.db");
            if let Some(ust) = yedek.parent() {
                let _ = std::fs::create_dir_all(ust);
            }
            Connection::open(&yedek).expect("db yedek")
        };
        let db = match Connection::open(&yol) {
            Ok(d) => {
                sema(&d);
                // gercek yazma denemesi: basarisizsa sessizce kaybetmek yerine yedega dus
                match d.execute_batch(
                    "BEGIN IMMEDIATE; CREATE TABLE IF NOT EXISTS _yaz_test (a INTEGER); DROP TABLE IF EXISTS _yaz_test; COMMIT;",
                ) {
                    Ok(_) => d,
                    Err(_) => {
                        let _ = d.execute_batch("ROLLBACK;");
                        yedek_ac()
                    }
                }
            }
            Err(_) => yedek_ac(),
        };
        sema(&db);

        let model_durum = dosya_json(&havuz.join("model-state.json"));
        let model_durum = if model_durum.is_object() { model_durum } else { json!({}) };
        let personalar = dosya_json(&havuz.join("personas.json"));
        let personalar = if personalar.is_object() && personalar.get("items").is_some() {
            personalar
        } else {
            json!({"items": [{"id": "default", "ad": "Default", "not": ""}], "aktif": "default"})
        };

        Api {
            db: Mutex::new(db),
            saglayicilar: Mutex::new(saglayicilar),
            modeller: Mutex::new(modeller),
            amaclar: Mutex::new(amaclar),
            anahtarlar: Mutex::new(anahtarlar),
            model_durum: Mutex::new(model_durum),
            personalar: Mutex::new(personalar),
            kok: Mutex::new(
                std::env::var("USERPROFILE")
                    .map(PathBuf::from)
                    .unwrap_or_else(|_| PathBuf::from(".")),
            ),
        }
    }

    pub fn anahtar(&self, env: &str) -> String {
        if let Ok(v) = std::env::var(env) {
            if !v.is_empty() {
                return v;
            }
        }
        self.anahtarlar.lock().unwrap().get(env).cloned().unwrap_or_default()
    }

    pub fn meta(&self) -> Value {
        let sag = self.saglayicilar.lock().unwrap().clone();
        let anahtarli = sag
            .iter()
            .filter(|p| {
                let k = p.get("keyEnv").and_then(|v| v.as_str()).unwrap_or("");
                !self.anahtar(k).is_empty()
            })
            .count();
        json!({
            "modeller": self.modeller.lock().unwrap().len(),
            "saglayicilar": sag.len(),
            "anahtarli": anahtarli,
            "amaclar": self.amaclar.lock().unwrap().clone(),
        })
    }

    pub fn havuzlar(&self) -> Value {
        let havuz = havuz_klasoru();
        let saglayicilar = dizi(&dosya_json(&havuz.join("providers.json")), "providers");
        let modeller = dizi(&dosya_json(&havuz.join("models.json")), "models");
        let amaclar = dosya_json(&havuz.join("purposes.json"))
            .get("purposes")
            .cloned()
            .unwrap_or_else(|| json!({}));
        let tiers_json = dosya_json(&havuz.join("tiers.json"));
        let modality = tiers_json.get("modality").cloned().unwrap_or_else(|| json!({}));

        // model -> kademe (tiers.json uyeliginden)
        let mut kademe: HashMap<String, String> = HashMap::new();
        if let Some(tiers) = tiers_json.get("tiers").and_then(|v| v.as_object()) {
            for (ad, bilgi) in tiers {
                if let Some(liste) = bilgi.get("models").and_then(|v| v.as_array()) {
                    for m in liste {
                        if let Some(r) = m.as_str() {
                            kademe.entry(r.to_string()).or_insert_with(|| ad.clone());
                        }
                    }
                }
            }
        }

        let mod_cikti: Vec<Value> = modeller
            .iter()
            .map(|m| {
                let r = m.get("ref").and_then(|v| v.as_str()).unwrap_or("");
                json!({
                    "ref": r,
                    "provider": m.get("provider").and_then(|v| v.as_str()).unwrap_or(""),
                    "tags": m.get("tags").and_then(|v| v.as_array()).cloned().unwrap_or_default(),
                    "tier": kademe.get(r).cloned().unwrap_or_default(),
                })
            })
            .collect();

        let sag_cikti: Vec<Value> = saglayicilar
            .iter()
            .map(|p| {
                let id = p.get("id").and_then(|v| v.as_str()).unwrap_or("");
                let key_env = p.get("keyEnv").and_then(|v| v.as_str()).unwrap_or("");
                json!({
                    "id": id,
                    "adapter": p.get("adapter").and_then(|v| v.as_str()).unwrap_or(""),
                    "baseUrl": p.get("baseUrl").and_then(|v| v.as_str()).unwrap_or(""),
                    "hasKey": !self.anahtar(key_env).is_empty(),
                    "builtin": true,
                    "models": modeller.iter().filter(|m| m.get("provider").and_then(|v| v.as_str()) == Some(id)).count(),
                })
            })
            .collect();

        let say = |dosya: &str, anahtar: &str| -> usize {
            dosya_json(&havuz.join(dosya))
                .get(anahtar)
                .and_then(|v| v.as_array())
                .map(|a| a.len())
                .unwrap_or(0)
        };

        json!({
            "providers": sag_cikti,
            "models": mod_cikti,
            "purposes": amaclar,
            "modality": modality,
            "modelDurum": self.model_durum.lock().unwrap().clone(),
            "personas": self.personalar.lock().unwrap().clone(),
            "counts": {
                "tools": say("tools.json", "tools"),
                "agents": say("agents.json", "agents"),
                "workflows": say("workflows.json", "workflows"),
                "swarms": say("swarms.json", "swarms"),
                "tasks": say("tasks.json", "tasks"),
            },
        })
    }

    pub fn threadler(&self, arsiv: bool) -> Value {
        let db = self.db.lock().unwrap();
        let kosul = if arsiv {
            "archived_at IS NOT NULL"
        } else {
            "archived_at IS NULL"
        };
        let mut stmt = db
            .prepare(&format!(
                "SELECT id,title,summary,created_at,updated_at,
                   (SELECT COUNT(*) FROM events e WHERE e.thread_id=t.id)
                 FROM threads t WHERE {kosul} ORDER BY updated_at DESC"
            ))
            .unwrap();
        let satirlar: Vec<Value> = stmt
            .query_map([], |r| {
                Ok(json!({
                    "id": r.get::<_, String>(0)?,
                    "title": r.get::<_, String>(1)?,
                    "summary": r.get::<_, String>(2)?,
                    "createdAt": r.get::<_, i64>(3)?,
                    "updatedAt": r.get::<_, i64>(4)?,
                    "count": r.get::<_, i64>(5)?,
                }))
            })
            .map(|x| x.filter_map(|r| r.ok()).collect())
            .unwrap_or_default();
        json!({ "items": satirlar })
    }

    pub fn thread_detay(&self, id: &str) -> Value {
        let db = self.db.lock().unwrap();
        let thread: Value = db
            .query_row(
                "SELECT id,title,summary,created_at,updated_at FROM threads WHERE id=?1",
                params![id],
                |r| {
                    Ok(json!({
                        "id": r.get::<_, String>(0)?,
                        "title": r.get::<_, String>(1)?,
                        "summary": r.get::<_, String>(2)?,
                        "createdAt": r.get::<_, i64>(3)?,
                        "updatedAt": r.get::<_, i64>(4)?,
                    }))
                },
            )
            .unwrap_or(Value::Null);
        let mut stmt = db
            .prepare("SELECT role, content, meta FROM events WHERE thread_id=?1 ORDER BY seq")
            .unwrap();
        let olaylar: Vec<Value> = stmt
            .query_map(params![id], |r| {
                let content: String = r.get(1)?;
                let meta: Option<String> = r.get(2)?;
                Ok(json!({
                    "role": r.get::<_, String>(0)?,
                    "content": serde_json::from_str::<Value>(&content).unwrap_or(json!([])),
                    "meta": meta.and_then(|m| serde_json::from_str::<Value>(&m).ok()),
                }))
            })
            .map(|x| x.filter_map(|r| r.ok()).collect())
            .unwrap_or_default();
        json!({ "thread": thread, "events": olaylar })
    }

    pub fn thread_olustur(&self, baslik: &str) -> Value {
        let id = uuid::Uuid::new_v4().to_string();
        let now = simdi();
        let db = self.db.lock().unwrap();
        let _ = db.execute(
            "INSERT INTO threads (id,title,project,summary,created_at,updated_at)
             VALUES (?1,?2,'default','',?3,?3)",
            params![id, baslik, now],
        );
        json!({ "id": id, "title": baslik, "createdAt": now, "updatedAt": now, "count": 0 })
    }

    pub fn olay_ekle(&self, thread_id: &str, rol: &str, icerik: &Value, meta: Option<&Value>) {
        let db = self.db.lock().unwrap();
        let seq: i64 = db
            .query_row(
                "SELECT COALESCE(MAX(seq),0)+1 FROM events WHERE thread_id=?1",
                params![thread_id],
                |r| r.get(0),
            )
            .unwrap_or(1);
        let _ = db.execute(
            "INSERT INTO events (id,thread_id,seq,role,kind,content,meta,created_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8)",
            params![
                uuid::Uuid::new_v4().to_string(),
                thread_id,
                seq,
                rol,
                if rol == "user" { "message" } else { "answer" },
                icerik.to_string(),
                meta.map(|m| m.to_string()),
                simdi()
            ],
        );
        let _ = db.execute(
            "UPDATE threads SET updated_at=?1 WHERE id=?2",
            params![simdi(), thread_id],
        );
    }

    fn saglayicilar_kopya(&self) -> Vec<Value> {
        self.saglayicilar.lock().unwrap().clone()
    }

    fn modeller_kopya(&self) -> Vec<Value> {
        self.modeller.lock().unwrap().clone()
    }

    fn model_kademesi(&self, model_ref: &str) -> String {
        let tiers_json = dosya_json(&havuz_klasoru().join("tiers.json"));
        if let Some(tiers) = tiers_json.get("tiers").and_then(|v| v.as_object()) {
            for (ad, bilgi) in tiers {
                if let Some(liste) = bilgi.get("models").and_then(|v| v.as_array()) {
                    if liste.iter().any(|m| m.as_str() == Some(model_ref)) {
                        return ad.clone();
                    }
                }
            }
        }
        String::new()
    }

    fn adaylar(&self, kademe_onceligi: &str) -> Vec<(Value, Value)> {
        let saglayicilar = self.saglayicilar_kopya();
        let modeller = self.modeller_kopya();
        let kapali = self
            .model_durum
            .lock()
            .unwrap()
            .get("kapali")
            .and_then(|v| v.as_object())
            .cloned()
            .unwrap_or_default();
        let amaclar = self.amaclar.lock().unwrap().clone();
        let chat_secim: Vec<String> = amaclar
            .get("purposes")
            .and_then(|p| p.get("chat"))
            .and_then(|c| c.get("models"))
            .and_then(|m| m.as_array())
            .map(|a| a.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect())
            .unwrap_or_default();
        let chat_var = |r: &str| chat_secim.is_empty() || chat_secim.iter().any(|x| x == r);

        let mut out = Vec::new();
        for m in &modeller {
            let r = m.get("ref").and_then(|v| v.as_str()).unwrap_or("");
            if kapali.get(r).and_then(|v| v.as_bool()).unwrap_or(false) {
                continue;
            }
            if !chat_var(r) {
                continue;
            }
            let pid = m.get("provider").and_then(|v| v.as_str()).unwrap_or("");
            let Some(p) = saglayicilar
                .iter()
                .find(|p| p.get("id").and_then(|v| v.as_str()) == Some(pid))
            else {
                continue;
            };
            let env = p.get("keyEnv").and_then(|v| v.as_str()).unwrap_or("");
            if !self.anahtar(env).is_empty() {
                out.push((p.clone(), m.clone()));
            }
        }
        if out.is_empty() && (!chat_secim.is_empty() || !kapali.is_empty()) {
            // secim hicbir aday birakmadiysa tum havuza don
            return self.adaylar_hepsi(kademe_onceligi);
        }
        if !kademe_onceligi.is_empty() && kademe_onceligi != "auto" {
            let pref = kademe_onceligi.to_string();
            out.sort_by_key(|(_, m)| {
                let r = m.get("ref").and_then(|v| v.as_str()).unwrap_or("");
                if self.model_kademesi(r) == pref { 0 } else { 1 }
            });
        }
        out
    }

    fn adaylar_hepsi(&self, kademe_onceligi: &str) -> Vec<(Value, Value)> {
        let saglayicilar = self.saglayicilar_kopya();
        let modeller = self.modeller_kopya();
        let mut out = Vec::new();
        for m in &modeller {
            let pid = m.get("provider").and_then(|v| v.as_str()).unwrap_or("");
            let Some(p) = saglayicilar
                .iter()
                .find(|p| p.get("id").and_then(|v| v.as_str()) == Some(pid))
            else {
                continue;
            };
            let env = p.get("keyEnv").and_then(|v| v.as_str()).unwrap_or("");
            if !self.anahtar(env).is_empty() {
                out.push((p.clone(), m.clone()));
            }
        }
        if !kademe_onceligi.is_empty() && kademe_onceligi != "auto" {
            let pref = kademe_onceligi.to_string();
            out.sort_by_key(|(_, m)| {
                let r = m.get("ref").and_then(|v| v.as_str()).unwrap_or("");
                if self.model_kademesi(r) == pref { 0 } else { 1 }
            });
        }
        out
    }

    fn sistem_metni(&self) -> String {
        let temel = "You are sakai, a local AI assistant. Be direct and accurate. Answer in the user's language. Do not invent facts; say when you are unsure. Use tools when they help.";
        let pers = self.personalar.lock().unwrap().clone();
        let aktif_id = pers.get("aktif").and_then(|v| v.as_str()).unwrap_or("default");
        let not = pers
            .get("items")
            .and_then(|v| v.as_array())
            .and_then(|a| a.iter().find(|p| p.get("id").and_then(|x| x.as_str()) == Some(aktif_id)))
            .and_then(|p| p.get("not"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim();
        if not.is_empty() {
            format!("{temel}\n\n{not}")
        } else {
            temel.to_string()
        }
    }

    fn gecmis(&self, thread_id: &str) -> Vec<Value> {
        let mut mesajlar: Vec<Value> = Vec::new();
        let db = self.db.lock().unwrap();
        let mut stmt = db
            .prepare("SELECT role, content FROM events WHERE thread_id=?1 ORDER BY seq")
            .unwrap();
        let eski: Vec<(String, String)> = stmt
            .query_map(params![thread_id], |r| Ok((r.get(0)?, r.get(1)?)))
            .map(|x| x.filter_map(|r| r.ok()).collect())
            .unwrap_or_default();
        for (rol, icerik) in eski {
            let v: Value = serde_json::from_str(&icerik).unwrap_or(json!([]));
            let t = v
                .as_array()
                .map(|a| {
                    a.iter()
                        .filter(|b| b.get("type").and_then(|x| x.as_str()) == Some("text"))
                        .map(|b| b.get("text").and_then(|x| x.as_str()).unwrap_or(""))
                        .collect::<Vec<_>>()
                        .join("")
                })
                .unwrap_or_default();
            if !t.is_empty() {
                mesajlar.push(json!({"role": rol, "content": t}));
            }
        }
        mesajlar
    }

    fn dene(
        &self,
        sag: &Value,
        model: &Value,
        mesajlar: &[Value],
    ) -> Result<(String, Value), String> {
        let env = sag.get("keyEnv").and_then(|v| v.as_str()).unwrap_or("");
        let anahtar = self.anahtar(env);
        let base = sag
            .get("baseUrl")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim_end_matches('/');
        let native = model.get("native").and_then(|v| v.as_str()).unwrap_or("");
        let govde = json!({ "model": native, "messages": mesajlar });

        let rt = tokio::runtime::Runtime::new().map_err(|e| e.to_string())?;
        let v: Value = rt.block_on(async {
            let c = reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(60))
                .build()
                .map_err(|e| e.to_string())?;
            let r = c
                .post(format!("{base}/chat/completions"))
                .header("Content-Type", "application/json")
                .header("Authorization", format!("Bearer {anahtar}"))
                .json(&govde)
                .send()
                .await
                .map_err(|e| e.to_string())?;
            let durum = r.status();
            let metin = r.text().await.unwrap_or_default();
            izle(&format!(
                "dene {}/{} -> {}: {}",
                sag.get("id").and_then(|x| x.as_str()).unwrap_or(""),
                native,
                durum.as_u16(),
                &metin.chars().take(200).collect::<String>()
            ));
            let v: Value = serde_json::from_str(&metin).unwrap_or(json!({}));
            if !durum.is_success() {
                let m = v
                    .get("error")
                    .and_then(|e| e.get("message"))
                    .and_then(|x| x.as_str())
                    .or_else(|| v.get("detail").and_then(|x| x.as_str()))
                    .or_else(|| v.get("message").and_then(|x| x.as_str()))
                    .unwrap_or("upstream error");
                return Err(m.to_string());
            }
            Ok(v)
        })?;

        let icerik = v
            .get("choices")
            .and_then(|c| c.as_array())
            .and_then(|a| a.first())
            .and_then(|c| c.get("message"))
            .and_then(|m| m.get("content"))
            .and_then(|t| t.as_str())
            .unwrap_or("")
            .to_string();
        if icerik.trim().is_empty() {
            return Err("bos cevap".into());
        }
        Ok((icerik, v))
    }

    pub fn kok_ayarla(&self, yol: &str) -> bool {
        let p = PathBuf::from(yol);
        if p.is_dir() {
            *self.kok.lock().unwrap() = p;
            true
        } else {
            false
        }
    }

    fn guvenli(&self, rel: &str) -> Option<PathBuf> {
        let rel = rel.replace('\\', "/");
        if rel.starts_with('/') || rel.contains(':') {
            return None;
        }
        if rel.split('/').any(|p| p == "..") {
            return None;
        }
        let kok = self.kok.lock().unwrap().clone();
        Some(kok.join(rel))
    }

    pub fn dosya_liste(&self, rel: &str) -> Value {
        let kok = self.kok.lock().unwrap().clone();
        let hedef = if rel.is_empty() {
            kok
        } else {
            match self.guvenli(rel) {
                Some(p) => p,
                None => return json!([]),
            }
        };
        let mut liste: Vec<Value> = Vec::new();
        if let Ok(rd) = std::fs::read_dir(&hedef) {
            for g in rd.filter_map(|e| e.ok()) {
                let ad = g.file_name().to_string_lossy().to_string();
                if ad.starts_with('.') {
                    continue;
                }
                let klasor = g.file_type().map(|t| t.is_dir()).unwrap_or(false);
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
                _ => a
                    .get("ad")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_lowercase()
                    .cmp(&b.get("ad").and_then(|v| v.as_str()).unwrap_or("").to_lowercase()),
            }
        });
        Value::Array(liste)
    }

    pub fn dosya_oku(&self, yol: &str) -> Result<String, String> {
        let p = self.guvenli(yol).ok_or("yol disarda")?;
        std::fs::read_to_string(&p).map_err(|e| e.to_string())
    }

    pub fn dosya_yaz(&self, yol: &str, icerik: &str) -> Result<(), String> {
        let p = self.guvenli(yol).ok_or("yol disarda")?;
        if let Some(ust) = p.parent() {
            let _ = std::fs::create_dir_all(ust);
        }
        std::fs::write(&p, icerik).map_err(|e| e.to_string())
    }

    pub fn thread_arsivle(&self, id: &str) -> bool {
        let db = self.db.lock().unwrap();
        db.execute(
            "UPDATE threads SET archived_at=?1 WHERE id=?2 AND archived_at IS NULL",
            params![simdi(), id],
        )
        .unwrap_or(0)
            > 0
    }

    pub fn thread_geri(&self, id: &str) -> bool {
        let db = self.db.lock().unwrap();
        db.execute(
            "UPDATE threads SET archived_at=NULL WHERE id=?1 AND archived_at IS NOT NULL",
            params![id],
        )
        .unwrap_or(0)
            > 0
    }

    pub fn gunlukler(&self) -> Value {
        let yol = std::env::current_dir()
            .unwrap_or_else(|_| PathBuf::from("."))
            .join("data")
            .join("api.log");
        let metin = std::fs::read_to_string(&yol).unwrap_or_default();
        let satirlar: Vec<Value> = metin
            .lines()
            .rev()
            .take(300)
            .collect::<Vec<_>>()
            .iter()
            .rev()
            .map(|s| json!(s))
            .collect();
        json!({ "items": satirlar })
    }

    pub fn thread_sil(&self, id: &str) -> bool {
        let db = self.db.lock().unwrap();
        let _ = db.execute("DELETE FROM events WHERE thread_id=?1", params![id]);
        db.execute("DELETE FROM threads WHERE id=?1", params![id])
            .unwrap_or(0)
            > 0
    }

    pub fn kabuk_oturum(&self, cwd: &std::path::Path, komut: &str) -> (String, PathBuf) {
        let temiz = komut.trim_end_matches(['\r', '\n']);
        let cwd_str = cwd.to_string_lossy().replace('\'', "''");
        let script = format!(
            "Set-Location -LiteralPath '{cwd_str}'; {temiz}; Write-Output ('__SAKAI_CWD__' + $PWD.Path)"
        );
        match std::process::Command::new("powershell")
            .args(["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", &script])
            .output()
        {
            Ok(o) => {
                let mut s = String::from_utf8_lossy(&o.stdout).to_string();
                s.push_str(&String::from_utf8_lossy(&o.stderr));
                let mut yeni = cwd.to_path_buf();
                let mut satirlar: Vec<&str> = s.lines().collect();
                if let Some(i) = satirlar.iter().rposition(|l| l.starts_with("__SAKAI_CWD__")) {
                    let yol = satirlar[i].trim_start_matches("__SAKAI_CWD__").trim();
                    if !yol.is_empty() {
                        yeni = PathBuf::from(yol);
                    }
                    satirlar.remove(i);
                }
                let mut cikti = satirlar.join("\n");
                if !cikti.is_empty() {
                    cikti.push('\n');
                }
                (cikti, yeni)
            }
            Err(e) => (format!("error: {e}\n"), cwd.to_path_buf()),
        }
    }

    pub fn kabuk(&self, komut: &str) -> String {
        match std::process::Command::new("powershell")
            .args(["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", komut])
            .output()
        {
            Ok(o) => {
                let mut s = String::from_utf8_lossy(&o.stdout).to_string();
                s.push_str(&String::from_utf8_lossy(&o.stderr));
                if s.trim().is_empty() {
                    s = format!("(exit {})\n", o.status.code().unwrap_or(-1));
                }
                s
            }
            Err(e) => format!("error: {e}\n"),
        }
    }

    fn havuz_yaz(&self, dosya: &str, anahtar: &str, deger: Value) -> Result<(), String> {
        let yol = havuz_klasoru().join(dosya);
        let mut mevcut = dosya_json(&yol);
        if !mevcut.is_object() {
            mevcut = json!({});
        }
        mevcut[anahtar] = deger;
        let metin = serde_json::to_string_pretty(&mevcut).map_err(|e| e.to_string())?;
        std::fs::write(&yol, metin).map_err(|e| e.to_string())
    }

    fn saglayici_liste_test(&self, base: &str, anahtar: &str) -> Result<usize, String> {
        let base = base.trim().trim_end_matches('/');
        if base.is_empty() {
            return Err("baseUrl bos".into());
        }
        let rt = tokio::runtime::Runtime::new().map_err(|e| e.to_string())?;
        rt.block_on(async {
            let c = reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(15))
                .build()
                .map_err(|e| e.to_string())?;
            let mut istek = c.get(format!("{base}/models"));
            if !anahtar.is_empty() {
                istek = istek.header("Authorization", format!("Bearer {anahtar}"));
            }
            let r = istek.send().await.map_err(|e| e.to_string())?;
            let durum = r.status();
            let metin = r.text().await.unwrap_or_default();
            if !durum.is_success() {
                let v: Value = serde_json::from_str(&metin).unwrap_or(json!({}));
                let m = v
                    .get("error")
                    .and_then(|e| e.get("message"))
                    .and_then(|x| x.as_str())
                    .or_else(|| v.get("detail").and_then(|x| x.as_str()))
                    .unwrap_or("upstream error");
                return Err(m.to_string());
            }
            let v: Value = serde_json::from_str(&metin).unwrap_or(json!({}));
            let sayi = v
                .get("data")
                .and_then(|d| d.as_array())
                .map(|a| a.len())
                .unwrap_or(0);
            Ok(sayi)
        })
    }

    pub fn saglayici_test(&self, govde: &Map<String, Value>) -> Value {
        let id = govde.get("id").and_then(|v| v.as_str()).unwrap_or("");
        let (mut base, mut anahtar) = (String::new(), String::new());
        if let Some(p) = self.saglayicilar_kopya().iter().find(|p| p.get("id").and_then(|v| v.as_str()) == Some(id)) {
            base = p.get("baseUrl").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let env = p.get("keyEnv").and_then(|v| v.as_str()).unwrap_or("");
            anahtar = self.anahtar(env);
        }
        if let Some(b) = govde.get("baseUrl").and_then(|v| v.as_str()) {
            if !b.trim().is_empty() {
                base = b.to_string();
            }
        }
        if let Some(k) = govde.get("key").and_then(|v| v.as_str()) {
            if !k.trim().is_empty() {
                anahtar = k.to_string();
            }
        }
        match self.saglayici_liste_test(&base, &anahtar) {
            Ok(sayi) => json!({"ok": true, "count": sayi, "message": format!("{sayi} models found")}),
            Err(e) => json!({"ok": false, "count": 0, "message": e}),
        }
    }

    pub fn saglayici_kaydet(&self, govde: &Map<String, Value>) -> Result<Value, String> {
        let id = govde
            .get("id")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_lowercase();
        let adapter = govde.get("adapter").and_then(|v| v.as_str()).unwrap_or("openai").to_string();
        let base_url = govde
            .get("baseUrl")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        if id.is_empty() || base_url.is_empty() {
            return Err("id ve baseUrl gerekli".into());
        }
        let verilen_key = govde.get("key").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();

        let mut saglayicilar = self.saglayicilar_kopya();
        let mevcut = saglayicilar.iter().find(|p| p.get("id").and_then(|v| v.as_str()) == Some(id.as_str()));
        let key_env = mevcut
            .and_then(|p| p.get("keyEnv").and_then(|v| v.as_str()).map(|s| s.to_string()))
            .unwrap_or_else(|| {
                let ad: String = id.chars().map(|c| if c.is_ascii_alphanumeric() { c.to_ascii_uppercase() } else { '_' }).collect();
                format!("{ad}_API_KEY")
            });
        let anahtar = if !verilen_key.is_empty() {
            verilen_key.clone()
        } else {
            self.anahtar(&key_env)
        };

        let yeni = json!({"id": id, "adapter": adapter, "baseUrl": base_url, "keyEnv": key_env});
        if let Some(i) = saglayicilar.iter().position(|p| p.get("id").and_then(|v| v.as_str()) == Some(id.as_str())) {
            saglayicilar[i] = yeni;
        } else {
            saglayicilar.push(yeni);
        }
        self.havuz_yaz("providers.json", "providers", json!(saglayicilar))?;
        *self.saglayicilar.lock().unwrap() = saglayicilar;

        if !verilen_key.is_empty() {
            let mut anahtarlar = self.anahtarlar.lock().unwrap().clone();
            anahtarlar.insert(key_env.clone(), verilen_key.clone());
            let harita: Map<String, Value> = anahtarlar.iter().map(|(k, v)| (k.clone(), json!(v))).collect();
            self.havuz_yaz("keys.json", "keys", Value::Object(harita))?;
            *self.anahtarlar.lock().unwrap() = anahtarlar;
        }

        // modelleri tara
        let tarama = self.saglayici_liste_test(&base_url, &anahtar);
        let (bulunan, tarama_hatasi) = match &tarama {
            Ok(sayi) => (*sayi, None),
            Err(e) => (0, Some(e.clone())),
        };
        if tarama.is_ok() {
            if let Ok(liste) = self.provider_modelleri(&base_url, &anahtar) {
                let mut modeller = self.modeller_kopya();
                for mid in liste {
                    let r = format!("{id}/{mid}");
                    if !modeller.iter().any(|m| m.get("ref").and_then(|v| v.as_str()) == Some(r.as_str())) {
                        modeller.push(json!({"ref": r, "provider": id, "native": mid, "caps": ["text"], "tags": []}));
                    }
                }
                let _ = self.havuz_yaz("models.json", "models", json!(modeller));
                *self.modeller.lock().unwrap() = modeller;
            }
        }
        Ok(json!({"ok": true, "models": bulunan, "scanError": tarama_hatasi}))
    }

    fn provider_modelleri(&self, base: &str, anahtar: &str) -> Result<Vec<String>, String> {
        let base = base.trim().trim_end_matches('/');
        let rt = tokio::runtime::Runtime::new().map_err(|e| e.to_string())?;
        rt.block_on(async {
            let c = reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(15))
                .build()
                .map_err(|e| e.to_string())?;
            let mut istek = c.get(format!("{base}/models"));
            if !anahtar.is_empty() {
                istek = istek.header("Authorization", format!("Bearer {anahtar}"));
            }
            let r = istek.send().await.map_err(|e| e.to_string())?;
            if !r.status().is_success() {
                return Err("upstream error".into());
            }
            let v: Value = serde_json::from_str(&r.text().await.unwrap_or_default()).unwrap_or(json!({}));
            let out = v
                .get("data")
                .and_then(|d| d.as_array())
                .map(|a| a.iter().filter_map(|x| x.get("id").and_then(|i| i.as_str()).map(|s| s.to_string())).collect::<Vec<_>>())
                .unwrap_or_default();
            Ok(out)
        })
    }

    pub fn saglayici_sil(&self, id: &str) -> bool {
        let mut saglayicilar = self.saglayicilar_kopya();
        let once = saglayicilar.len();
        saglayicilar.retain(|p| p.get("id").and_then(|v| v.as_str()) != Some(id));
        if saglayicilar.len() == once {
            return false;
        }
        let _ = self.havuz_yaz("providers.json", "providers", json!(saglayicilar));
        *self.saglayicilar.lock().unwrap() = saglayicilar;
        let mut modeller = self.modeller_kopya();
        modeller.retain(|m| m.get("provider").and_then(|v| v.as_str()) != Some(id));
        let _ = self.havuz_yaz("models.json", "models", json!(modeller));
        *self.modeller.lock().unwrap() = modeller;
        true
    }

    pub fn amaclar_kaydet(&self, deger: Value) -> Result<(), String> {
        let yol = havuz_klasoru().join("purposes.json");
        let mut mevcut = dosya_json(&yol);
        if !mevcut.is_object() {
            mevcut = json!({"format": "sakai/pools/purposes/1"});
        }
        mevcut["purposes"] = deger;
        let metin = serde_json::to_string_pretty(&mevcut).map_err(|e| e.to_string())?;
        std::fs::write(&yol, metin).map_err(|e| e.to_string())?;
        *self.amaclar.lock().unwrap() = mevcut;
        Ok(())
    }

    pub fn model_durum_kaydet(&self, deger: Value) -> Result<(), String> {
        let metin = serde_json::to_string_pretty(&deger).map_err(|e| e.to_string())?;
        std::fs::write(havuz_klasoru().join("model-state.json"), metin).map_err(|e| e.to_string())?;
        *self.model_durum.lock().unwrap() = deger;
        Ok(())
    }

    pub fn personalari_kaydet(&self, deger: Value) -> Result<(), String> {
        let metin = serde_json::to_string_pretty(&deger).map_err(|e| e.to_string())?;
        std::fs::write(havuz_klasoru().join("personas.json"), metin).map_err(|e| e.to_string())?;
        *self.personalar.lock().unwrap() = deger;
        Ok(())
    }

    pub fn sohbet(&self, thread_id: &str, metin: &str) -> Result<Value, String> {
        let mut mesajlar = vec![json!({"role": "system", "content": self.sistem_metni()})];
        mesajlar.extend(self.gecmis(thread_id));
        mesajlar.push(json!({"role": "user", "content": metin}));

        let adaylar = self.adaylar("");
        if adaylar.is_empty() {
            return Err("anahtarli saglayici yok".into());
        }
        let mut son_hata = String::from("model bulunamadi");
        let mut secilen: Option<(Value, String, Value)> = None;
        for (sag, model) in adaylar.iter().take(6) {
            match self.dene(sag, model, &mesajlar) {
                Ok((icerik, ham)) => {
                    secilen = Some((sag.clone(), icerik, ham));
                    break;
                }
                Err(e) => son_hata = e,
            }
        }
        let (sag, icerik, ham) = secilen.ok_or(son_hata)?;

        self.olay_ekle(thread_id, "user", &json!([{"type":"text","text": metin}]), None);
        let meta = json!({
            "model": format!(
                "{}/{}",
                sag.get("id").and_then(|v| v.as_str()).unwrap_or(""),
                ham.get("model").and_then(|v| v.as_str()).unwrap_or("")
            ),
            "usage": ham.get("usage").cloned().unwrap_or(json!({})),
        });
        self.olay_ekle(
            thread_id,
            "assistant",
            &json!([{"type":"text","text": icerik}]),
            Some(&meta),
        );
        Ok(json!({ "metin": icerik, "meta": meta }))
    }

    fn dene_akis(
        &self,
        sag: &Value,
        model: &Value,
        mesajlar: &[Value],
        kanal: &std::sync::mpsc::Sender<String>,
    ) -> Result<(String, String, Value), String> {
        let env = sag.get("keyEnv").and_then(|v| v.as_str()).unwrap_or("");
        let anahtar = self.anahtar(env);
        let base = sag
            .get("baseUrl")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim_end_matches('/');
        let native = model.get("native").and_then(|v| v.as_str()).unwrap_or("");
        let govde = json!({ "model": native, "messages": mesajlar, "stream": true });
        let kanal2 = kanal.clone();
        let rt = tokio::runtime::Runtime::new().map_err(|e| e.to_string())?;
        let sonuc = rt.block_on(async move {
            let c = reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(120))
                .build()
                .map_err(|e| e.to_string())?;
            let mut resp = c
                .post(format!("{base}/chat/completions"))
                .header("Content-Type", "application/json")
                .header("Authorization", format!("Bearer {anahtar}"))
                .json(&govde)
                .send()
                .await
                .map_err(|e| e.to_string())?;
            let durum = resp.status();
            if !durum.is_success() {
                let metin = resp.text().await.unwrap_or_default();
                let v: Value = serde_json::from_str(&metin).unwrap_or(json!({}));
                let m = v
                    .get("error")
                    .and_then(|e| e.get("message"))
                    .and_then(|x| x.as_str())
                    .or_else(|| v.get("detail").and_then(|x| x.as_str()))
                    .unwrap_or("upstream error");
                return Err(m.to_string());
            }
            let mut tam = String::new();
            let mut buf = String::new();
            let mut model_adi = String::new();
            let mut usage = json!({});
            while let Some(chunk) = resp.chunk().await.map_err(|e| e.to_string())? {
                buf.push_str(&String::from_utf8_lossy(&chunk));
                while let Some(idx) = buf.find('\n') {
                    let satir: String = buf.drain(..=idx).collect();
                    let satir = satir.trim();
                    if let Some(data) = satir.strip_prefix("data:") {
                        let data = data.trim();
                        if data == "[DONE]" {
                            continue;
                        }
                        if let Ok(v) = serde_json::from_str::<Value>(data) {
                            if let Some(m) = v.get("model").and_then(|x| x.as_str()) {
                                model_adi = m.to_string();
                            }
                            if let Some(u) = v.get("usage") {
                                if !u.is_null() {
                                    usage = u.clone();
                                }
                            }
                            if let Some(p) = v
                                .get("choices")
                                .and_then(|c| c.as_array())
                                .and_then(|a| a.first())
                                .and_then(|c| c.get("delta"))
                                .and_then(|d| d.get("content"))
                                .and_then(|x| x.as_str())
                            {
                                if !p.is_empty() {
                                    tam.push_str(p);
                                    let _ = kanal2.send(p.to_string());
                                }
                            }
                        }
                    }
                }
            }
            Ok((tam, model_adi, usage))
        })?;
        if sonuc.0.trim().is_empty() {
            return Err("bos cevap".into());
        }
        Ok(sonuc)
    }

    pub fn sohbet_akis(
        &self,
        thread_id: &str,
        metin: &str,
        kademe: &str,
        kanal: &std::sync::mpsc::Sender<String>,
    ) -> Result<Value, String> {
        let mut mesajlar = vec![json!({"role": "system", "content": self.sistem_metni()})];
        mesajlar.extend(self.gecmis(thread_id));
        mesajlar.push(json!({"role": "user", "content": metin}));

        let adaylar = self.adaylar(kademe);
        if adaylar.is_empty() {
            return Err("anahtarli saglayici yok".into());
        }
        let mut son_hata = String::from("model bulunamadi");
        let mut secilen: Option<(Value, String, String, Value)> = None;
        for (sag, model) in adaylar.iter().take(6) {
            match self.dene_akis(sag, model, &mesajlar, kanal) {
                Ok((icerik, model_adi, usage)) => {
                    secilen = Some((sag.clone(), icerik, model_adi, usage));
                    break;
                }
                Err(e) => son_hata = e,
            }
        }
        let (sag, icerik, model_adi, usage) = secilen.ok_or(son_hata)?;

        self.olay_ekle(thread_id, "user", &json!([{"type":"text","text": metin}]), None);
        let meta = json!({
            "model": format!(
                "{}/{}",
                sag.get("id").and_then(|v| v.as_str()).unwrap_or(""),
                model_adi
            ),
            "usage": usage,
        });
        self.olay_ekle(
            thread_id,
            "assistant",
            &json!([{"type":"text","text": icerik}]),
            Some(&meta),
        );
        Ok(json!({ "metin": icerik, "meta": meta }))
    }
}

pub fn json_yanit(v: &Value) -> (u16, Vec<u8>) {
    (200, v.to_string().into_bytes())
}

pub fn govde_oku(govde: &[u8]) -> Map<String, Value> {
    serde_json::from_slice::<Value>(govde)
        .ok()
        .and_then(|v| v.as_object().cloned())
        .unwrap_or_default()
}
