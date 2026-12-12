// api.rs - yerel isler: DB, havuzlar, model cagrisi
use rusqlite::{params, Connection};
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;

pub struct Api {
    pub db: Mutex<Connection>,
    pub saglayicilar: Vec<Value>,
    pub modeller: Vec<Value>,
    pub amaclar: Value,
    pub anahtarlar: HashMap<String, String>,
    pub kok: Mutex<PathBuf>,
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

        Api {
            db: Mutex::new(db),
            saglayicilar,
            modeller,
            amaclar,
            anahtarlar,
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
        self.anahtarlar.get(env).cloned().unwrap_or_default()
    }

    pub fn meta(&self) -> Value {
        let anahtarli = self
            .saglayicilar
            .iter()
            .filter(|p| {
                let k = p.get("keyEnv").and_then(|v| v.as_str()).unwrap_or("");
                !self.anahtar(k).is_empty()
            })
            .count();
        json!({
            "modeller": self.modeller.len(),
            "saglayicilar": self.saglayicilar.len(),
            "anahtarli": anahtarli,
            "amaclar": self.amaclar,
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

    /// ilk anahtarli saglayicidan model sec
    fn model_sec(&self) -> Option<(Value, Value)> {
        for m in &self.modeller {
            let pid = m.get("provider").and_then(|v| v.as_str()).unwrap_or("");
            let Some(p) = self
                .saglayicilar
                .iter()
                .find(|p| p.get("id").and_then(|v| v.as_str()) == Some(pid))
            else {
                continue;
            };
            let env = p.get("keyEnv").and_then(|v| v.as_str()).unwrap_or("");
            if !self.anahtar(env).is_empty() {
                return Some((p.clone(), m.clone()));
            }
        }
        None
    }

    fn adaylar(&self) -> Vec<(Value, Value)> {
        let mut out = Vec::new();
        for m in &self.modeller {
            let pid = m.get("provider").and_then(|v| v.as_str()).unwrap_or("");
            let Some(p) = self
                .saglayicilar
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
        out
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
                .timeout(std::time::Duration::from_secs(300))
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

    pub fn sohbet(&self, thread_id: &str, metin: &str) -> Result<Value, String> {
        let mut mesajlar = self.gecmis(thread_id);
        mesajlar.push(json!({"role": "user", "content": metin}));

        let adaylar = self.adaylar();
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
