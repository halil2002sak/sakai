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
    pub medya_bellek: Mutex<HashMap<String, String>>,
    pub term_cocuk: Mutex<Option<u32>>,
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

fn msg_text(msg: &Value) -> String {
    match msg.get("content") {
        Some(Value::String(s)) => s.clone(),
        Some(Value::Array(parcalar)) => parcalar
            .iter()
            .filter_map(|p| p.get("text").and_then(|x| x.as_str()))
            .collect::<Vec<_>>()
            .join(""),
        _ => String::new(),
    }
}

fn gun_y_m_d(gun: i64) -> (i64, u32, u32) {
    // Howard Hinnant civil_from_days
    let z = gun + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    (if m <= 2 { y + 1 } else { y }, m, d)
}

fn yuzde_kodla(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(b as char),
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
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

fn dotenv_yukle() {
    let mut adaylar: Vec<PathBuf> = Vec::new();
    if let Ok(cwd) = std::env::current_dir() {
        adaylar.push(cwd.join(".env"));
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(d) = exe.parent() {
            adaylar.push(d.join(".env"));
        }
    }
    adaylar.push(havuz_klasoru().join("../.env"));
    for yol in adaylar {
        if let Ok(metin) = std::fs::read_to_string(&yol) {
            for satir in metin.lines() {
                let satir = satir.trim();
                if satir.is_empty() || satir.starts_with('#') {
                    continue;
                }
                if let Some((k, v)) = satir.split_once('=') {
                    let k = k.trim().trim_start_matches("export ").trim();
                    let v = v.trim().trim_matches('"').trim_matches('\'');
                    if !k.is_empty() && std::env::var(k).is_err() {
                        std::env::set_var(k, v);
                    }
                }
            }
        }
    }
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
        dotenv_yukle();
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
        // 30 gunden eski arsivleri temizle
        {
            let sinir = simdi() - 30 * 86400 * 1000;
            let _ = db.execute(
                "DELETE FROM events WHERE thread_id IN (SELECT id FROM threads WHERE archived_at IS NOT NULL AND archived_at <= ?1)",
                params![sinir],
            );
            let _ = db.execute(
                "DELETE FROM threads WHERE archived_at IS NOT NULL AND archived_at <= ?1",
                params![sinir],
            );
        }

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
            medya_bellek: Mutex::new(HashMap::new()),
            term_cocuk: Mutex::new(None),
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

    pub fn havuz_tur(&self, tur: &str) -> Value {
        let havuz = havuz_klasoru();
        let (dosya, anahtar) = match tur {
            "providers" => ("providers.json", "providers"),
            "models" => ("models.json", "models"),
            "purposes" => ("purposes.json", "purposes"),
            "tiers" => ("tiers.json", "tiers"),
            "tools" => ("tools.json", "tools"),
            "agents" => ("agents.json", "agents"),
            "workflows" => ("workflows.json", "workflows"),
            "swarms" => ("swarms.json", "swarms"),
            "tasks" => ("tasks.json", "tasks"),
            _ => return json!({}),
        };
        dosya_json(&havuz.join(dosya)).get(anahtar).cloned().unwrap_or(json!({}))
    }

    pub fn tiers_ozet(&self) -> Value {
        let mut ozet = dosya_json(&havuz_klasoru().join("tiers.json"));
        let modeller = self.modeller_kopya();
        let mut sayi = json!({"low": 0, "medium": 0, "high": 0});
        for m in &modeller {
            let r = m.get("ref").and_then(|v| v.as_str()).unwrap_or("");
            let kademe = self.model_kademesi(r);
            if let Some(n) = sayi.get_mut(kademe.as_str()) {
                *n = json!(n.as_i64().unwrap_or(0) + 1);
            }
        }
        if let Some(o) = ozet.as_object_mut() {
            o.insert("counts".to_string(), sayi);
        }
        ozet
    }

    pub fn thread_import(&self, govde: &Value) -> Value {
        let id = govde
            .get("id")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
        if self.thread_varmi(&id) {
            return json!({"ok": true, "id": id});
        }
        let baslik = govde.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let simdi_v = simdi();
        {
            let db = self.db.lock().unwrap();
            let _ = db.execute(
                "INSERT INTO threads (id,title,project,summary,created_at,updated_at) VALUES (?1,?2,'default','',?3,?3)",
                params![id, baslik, simdi_v],
            );
        }
        if let Some(mesajlar) = govde.get("messages").and_then(|v| v.as_array()) {
            for m in mesajlar {
                let rol = m.get("role").and_then(|v| v.as_str()).unwrap_or("user");
                let metin = match m.get("content") {
                    Some(Value::String(s)) => s.clone(),
                    Some(Value::Array(parcalar)) => parcalar
                        .iter()
                        .filter_map(|p| {
                            if p.get("type").and_then(|x| x.as_str()) == Some("text") {
                                p.get("text").and_then(|x| x.as_str())
                            } else {
                                None
                            }
                        })
                        .collect::<Vec<_>>()
                        .join(""),
                    _ => String::new(),
                };
                if !metin.is_empty() {
                    self.olay_ekle(&id, rol, &json!([{"type": "text", "text": metin}]), None);
                }
            }
        }
        json!({"ok": true, "id": id})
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

    pub fn kabuklar(&self) -> Vec<Value> {
        let mut out: Vec<Value> = Vec::new();
        let varmi = |exe: &str| {
            std::process::Command::new("where")
                .arg(exe)
                .output()
                .map(|o| o.status.success())
                .unwrap_or(false)
        };
        if varmi("pwsh") {
            out.push(json!({"id": "pwsh", "ad": "PowerShell 7"}));
        }
        out.push(json!({"id": "powershell", "ad": "Windows PowerShell"}));
        out.push(json!({"id": "cmd", "ad": "Command Prompt"}));
        if std::path::Path::new(r"C:\Program Files\Git\bin\bash.exe").exists() {
            out.push(json!({"id": "gitbash", "ad": "Git Bash"}));
        }
        if let Ok(o) = std::process::Command::new("wsl").args(["-l", "-q"]).output() {
            if o.status.success() && !String::from_utf8_lossy(&o.stdout).trim().is_empty() {
                out.push(json!({"id": "wsl", "ad": "WSL"}));
            }
        }
        out
    }

    pub fn kabuk_oturum(&self, cwd: &std::path::Path, komut: &str, kabuk: &str) -> (String, PathBuf) {
        let temiz = komut.trim_end_matches(['\r', '\n']);
        let cwd_str = cwd.to_string_lossy().replace('\'', "''");
        let (exe, arglar): (String, Vec<String>) = match kabuk {
            "cmd" => (
                "cmd".to_string(),
                vec![
                    "/Q".to_string(),
                    "/C".to_string(),
                    format!("cd /d \"{}\" & {} & echo __SAKAI_CWD__%CD%", cwd.to_string_lossy(), temiz),
                ],
            ),
            "gitbash" => {
                let unix = cwd.to_string_lossy().replace('\\', "/").replace('\'', "'\\''");
                (
                    r"C:\Program Files\Git\bin\bash.exe".to_string(),
                    vec!["-c".to_string(), format!("cd '{unix}' && {temiz}; printf '__SAKAI_CWD__%s\\n' \"$PWD\"")],
                )
            }
            "wsl" => (
                "wsl".to_string(),
                vec![
                    "-e".to_string(),
                    "bash".to_string(),
                    "-c".to_string(),
                    format!("{temiz}; printf '__SAKAI_CWD__%s\\n' \"$PWD\""),
                ],
            ),
            "pwsh" => (
                "pwsh".to_string(),
                vec![
                    "-NoLogo".to_string(),
                    "-NoProfile".to_string(),
                    "-NonInteractive".to_string(),
                    "-Command".to_string(),
                    format!("Set-Location -LiteralPath '{cwd_str}'; {temiz}; Write-Output ('__SAKAI_CWD__' + $PWD.Path)"),
                ],
            ),
            _ => (
                "powershell".to_string(),
                vec![
                    "-NoLogo".to_string(),
                    "-NoProfile".to_string(),
                    "-NonInteractive".to_string(),
                    "-Command".to_string(),
                    format!("Set-Location -LiteralPath '{cwd_str}'; {temiz}; Write-Output ('__SAKAI_CWD__' + $PWD.Path)"),
                ],
            ),
        };
        let cocuk = std::process::Command::new(&exe)
            .args(&arglar)
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::piped())
            .spawn();
        let cocuk = match cocuk {
            Ok(c) => c,
            Err(e) => return (format!("error: {e}\n"), cwd.to_path_buf()),
        };
        *self.term_cocuk.lock().unwrap() = Some(cocuk.id());
        let sonuc = cocuk.wait_with_output();
        *self.term_cocuk.lock().unwrap() = None;
        match sonuc
        {
            Ok(o) => {
                let mut s = String::from_utf8_lossy(&o.stdout).to_string();
                s.push_str(&String::from_utf8_lossy(&o.stderr));
                let mut yeni = cwd.to_path_buf();
                let mut satirlar: Vec<&str> = s.lines().collect();
                if let Some(i) = satirlar.iter().rposition(|l| l.starts_with("__SAKAI_CWD__")) {
                    let yol = satirlar[i].trim_start_matches("__SAKAI_CWD__").trim();
                    if !yol.is_empty() && kabuk != "wsl" {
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

    pub fn term_durdur(&self) {
        let pid = self.term_cocuk.lock().unwrap().take();
        if let Some(pid) = pid {
            let _ = std::process::Command::new("taskkill")
                .args(["/PID", &pid.to_string(), "/T", "/F"])
                .output();
        }
    }

    pub fn klasor_sec(&self) -> Option<String> {
        let script = "Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description = 'Choose a folder'; if ($d.ShowDialog() -eq 'OK') { Write-Output $d.SelectedPath }";
        let cikti = std::process::Command::new("powershell")
            .args(["-NoLogo", "-NoProfile", "-STA", "-Command", script])
            .output()
            .ok()?;
        let metin = String::from_utf8_lossy(&cikti.stdout).to_string();
        let yol = metin.trim();
        if yol.is_empty() {
            None
        } else {
            Some(yol.to_string())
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

    fn chat_tam(
        &self,
        sag: &Value,
        model: &Value,
        mesajlar: &[Value],
        araclar: Option<&Value>,
    ) -> Result<Value, String> {
        self.chat_tam_sure(sag, model, mesajlar, araclar, 120)
    }

    fn anthropic_cevir(mesajlar: &[Value]) -> (String, Vec<Value>) {
        let mut sistem_parcalar: Vec<String> = Vec::new();
        let mut out: Vec<Value> = Vec::new();
        for m in mesajlar {
            let rol = m.get("role").and_then(|v| v.as_str()).unwrap_or("user");
            let icerik = m.get("content").cloned().unwrap_or(Value::Null);
            if rol == "system" {
                let t = match &icerik {
                    Value::String(s) => s.clone(),
                    Value::Array(p) => p
                        .iter()
                        .filter_map(|x| x.get("text").and_then(|v| v.as_str()))
                        .collect::<Vec<_>>()
                        .join("\n"),
                    _ => String::new(),
                };
                if !t.is_empty() {
                    sistem_parcalar.push(t);
                }
                continue;
            }
            if rol == "tool" {
                let tid = m.get("tool_call_id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let metin = match &icerik {
                    Value::String(s) => s.clone(),
                    _ => icerik.to_string(),
                };
                let blok = json!({"type": "tool_result", "tool_use_id": tid, "content": metin});
                let birlesti = if let Some(son) = out.last_mut() {
                    if son.get("role").and_then(|v| v.as_str()) == Some("user") {
                        if let Some(arr) = son.get_mut("content").and_then(|v| v.as_array_mut()) {
                            arr.push(blok.clone());
                            true
                        } else {
                            false
                        }
                    } else {
                        false
                    }
                } else {
                    false
                };
                if !birlesti {
                    out.push(json!({"role": "user", "content": [blok]}));
                }
                continue;
            }
            let mut bloklar: Vec<Value> = Vec::new();
            match &icerik {
                Value::String(s) => bloklar.push(json!({"type": "text", "text": s})),
                Value::Array(parcalar) => {
                    for p in parcalar {
                        let tur = p.get("type").and_then(|v| v.as_str()).unwrap_or("");
                        match tur {
                            "text" => {
                                if let Some(s) = p.get("text").and_then(|v| v.as_str()) {
                                    bloklar.push(json!({"type": "text", "text": s}));
                                }
                            }
                            "image" | "image_url" => {
                                let url = p
                                    .get("url")
                                    .and_then(|v| v.as_str())
                                    .or_else(|| p.get("image_url").and_then(|v| v.as_str()))
                                    .or_else(|| p.get("image_url").and_then(|v| v.get("url")).and_then(|v| v.as_str()))
                                    .unwrap_or("");
                                if let Some(rest) = url.strip_prefix("data:") {
                                    if let Some((mime, data)) = rest.split_once(',') {
                                        let mt = mime.split(';').next().unwrap_or("image/png");
                                        bloklar.push(json!({"type": "image", "source": {"type": "base64", "media_type": mt, "data": data}}));
                                    }
                                } else if !url.is_empty() {
                                    bloklar.push(json!({"type": "image", "source": {"type": "url", "url": url}}));
                                }
                            }
                            _ => bloklar.push(json!({"type": "text", "text": "[media]"})),
                        }
                    }
                }
                _ => {}
            }
            if let Some(calls) = m.get("tool_calls").and_then(|v| v.as_array()) {
                for c in calls {
                    let ad = c.get("function").and_then(|f| f.get("name")).and_then(|v| v.as_str()).unwrap_or("");
                    let args: Value = c
                        .get("function")
                        .and_then(|f| f.get("arguments"))
                        .and_then(|v| v.as_str())
                        .and_then(|s| serde_json::from_str(s).ok())
                        .unwrap_or(json!({}));
                    bloklar.push(json!({
                        "type": "tool_use",
                        "id": c.get("id").and_then(|v| v.as_str()).unwrap_or(""),
                        "name": ad,
                        "input": args,
                    }));
                }
            }
            if bloklar.is_empty() {
                bloklar.push(json!({"type": "text", "text": ""}));
            }
            out.push(json!({"role": if rol == "assistant" { "assistant" } else { "user" }, "content": bloklar}));
        }
        (sistem_parcalar.join("\n\n"), out)
    }

    fn anthropic_tam(
        &self,
        sag: &Value,
        model: &Value,
        mesajlar: &[Value],
        araclar: Option<&Value>,
        sure: u64,
    ) -> Result<Value, String> {
        let env = sag.get("keyEnv").and_then(|v| v.as_str()).unwrap_or("");
        let anahtar = self.anahtar(env);
        let base = sag
            .get("baseUrl")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim_end_matches('/');
        let native = model.get("native").and_then(|v| v.as_str()).unwrap_or("");
        let (sistem, cevrilmis) = Self::anthropic_cevir(mesajlar);
        let mut govde = json!({"model": native, "max_tokens": 4096, "messages": cevrilmis});
        if !sistem.is_empty() {
            govde["system"] = json!(sistem);
        }
        if let Some(a) = araclar {
            let tools: Vec<Value> = a
                .as_array()
                .cloned()
                .unwrap_or_default()
                .iter()
                .filter_map(|t| {
                    let f = t.get("function").unwrap_or(t);
                    Some(json!({
                        "name": f.get("name")?.as_str()?,
                        "description": f.get("description").and_then(|v| v.as_str()).unwrap_or(""),
                        "input_schema": f.get("parameters").cloned().unwrap_or(json!({"type": "object", "properties": {}}))
                    }))
                })
                .collect();
            if !tools.is_empty() {
                govde["tools"] = json!(tools);
            }
        }
        let sag2 = sag.clone();
        let rt = tokio::runtime::Runtime::new().map_err(|e| e.to_string())?;
        rt.block_on(async move {
            let c = reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(sure))
                .build()
                .map_err(|e| e.to_string())?;
            let mut istek = c
                .post(format!("{base}/v1/messages"))
                .header("Content-Type", "application/json")
                .header("anthropic-version", "2023-06-01")
                .json(&govde);
            if !anahtar.is_empty() {
                istek = istek.header("x-api-key", &anahtar);
            }
            if let Some(hdrs) = sag2.get("headers").and_then(|v| v.as_object()) {
                for (k, v) in hdrs {
                    if let Some(s) = v.as_str() {
                        istek = istek.header(k.as_str(), s);
                    }
                }
            }
            let r = istek.send().await.map_err(|e| e.to_string())?;
            let durum = r.status();
            let metin = r.text().await.unwrap_or_default();
            let v: Value = serde_json::from_str(&metin).unwrap_or(json!({}));
            if !durum.is_success() {
                let m = v
                    .get("error")
                    .and_then(|e| e.get("message"))
                    .and_then(|x| x.as_str())
                    .unwrap_or("upstream error");
                return Err(m.to_string());
            }
            let mut icerik = String::new();
            let mut cagrilar: Vec<Value> = Vec::new();
            if let Some(blocks) = v.get("content").and_then(|c| c.as_array()) {
                for b in blocks {
                    match b.get("type").and_then(|x| x.as_str()) {
                        Some("text") => {
                            if let Some(t) = b.get("text").and_then(|x| x.as_str()) {
                                icerik.push_str(t);
                            }
                        }
                        Some("tool_use") => {
                            cagrilar.push(json!({
                                "id": b.get("id").and_then(|x| x.as_str()).unwrap_or(""),
                                "type": "function",
                                "function": {
                                    "name": b.get("name").and_then(|x| x.as_str()).unwrap_or(""),
                                    "arguments": b.get("input").map(|i| i.to_string()).unwrap_or_else(|| "{}".to_string())
                                }
                            }));
                        }
                        _ => {}
                    }
                }
            }
            let usage = v.get("usage").cloned().unwrap_or(json!({}));
            Ok(json!({
                "choices": [{"message": {"role": "assistant", "content": icerik, "tool_calls": cagrilar}}],
                "usage": {"input": usage.get("input_tokens").cloned().unwrap_or(json!(0)), "output": usage.get("output_tokens").cloned().unwrap_or(json!(0))},
                "model": native
            }))
        })
    }

    fn google_cevir(mesajlar: &[Value]) -> (String, Vec<Value>) {
        let mut sistem_parcalar: Vec<String> = Vec::new();
        let mut id_ad: HashMap<String, String> = HashMap::new();
        for m in mesajlar {
            if let Some(calls) = m.get("tool_calls").and_then(|v| v.as_array()) {
                for c in calls {
                    if let (Some(id), Some(ad)) = (
                        c.get("id").and_then(|v| v.as_str()),
                        c.get("function").and_then(|f| f.get("name")).and_then(|v| v.as_str()),
                    ) {
                        id_ad.insert(id.to_string(), ad.to_string());
                    }
                }
            }
        }
        let mut out: Vec<Value> = Vec::new();
        for m in mesajlar {
            let rol = m.get("role").and_then(|v| v.as_str()).unwrap_or("user");
            let icerik = m.get("content").cloned().unwrap_or(Value::Null);
            if rol == "system" {
                let t = match &icerik {
                    Value::String(s) => s.clone(),
                    Value::Array(p) => p
                        .iter()
                        .filter_map(|x| x.get("text").and_then(|v| v.as_str()))
                        .collect::<Vec<_>>()
                        .join("\n"),
                    _ => String::new(),
                };
                if !t.is_empty() {
                    sistem_parcalar.push(t);
                }
                continue;
            }
            if rol == "tool" {
                let tid = m.get("tool_call_id").and_then(|v| v.as_str()).unwrap_or("");
                let ad = id_ad.get(tid).cloned().unwrap_or_else(|| "tool".to_string());
                let metin = match &icerik {
                    Value::String(s) => s.clone(),
                    _ => icerik.to_string(),
                };
                out.push(json!({"role": "user", "parts": [{"functionResponse": {"name": ad, "response": {"result": metin}}}]}));
                continue;
            }
            let mut parts: Vec<Value> = Vec::new();
            match &icerik {
                Value::String(s) => parts.push(json!({"text": s})),
                Value::Array(parcalar) => {
                    for p in parcalar {
                        let tur = p.get("type").and_then(|v| v.as_str()).unwrap_or("");
                        match tur {
                            "text" => {
                                if let Some(s) = p.get("text").and_then(|v| v.as_str()) {
                                    parts.push(json!({"text": s}));
                                }
                            }
                            "image" | "image_url" => {
                                let url = p
                                    .get("url")
                                    .and_then(|v| v.as_str())
                                    .or_else(|| p.get("image_url").and_then(|v| v.as_str()))
                                    .or_else(|| p.get("image_url").and_then(|v| v.get("url")).and_then(|v| v.as_str()))
                                    .unwrap_or("");
                                if let Some(rest) = url.strip_prefix("data:") {
                                    if let Some((mime, data)) = rest.split_once(',') {
                                        let mt = mime.split(';').next().unwrap_or("image/png");
                                        parts.push(json!({"inlineData": {"mimeType": mt, "data": data}}));
                                    }
                                } else if !url.is_empty() {
                                    parts.push(json!({"fileData": {"fileUri": url, "mimeType": "image/png"}}));
                                }
                            }
                            _ => parts.push(json!({"text": "[media]"})),
                        }
                    }
                }
                _ => {}
            }
            if let Some(calls) = m.get("tool_calls").and_then(|v| v.as_array()) {
                for c in calls {
                    let ad = c.get("function").and_then(|f| f.get("name")).and_then(|v| v.as_str()).unwrap_or("");
                    let args: Value = c
                        .get("function")
                        .and_then(|f| f.get("arguments"))
                        .and_then(|v| v.as_str())
                        .and_then(|s| serde_json::from_str(s).ok())
                        .unwrap_or(json!({}));
                    parts.push(json!({"functionCall": {"name": ad, "args": args}}));
                }
            }
            if parts.is_empty() {
                parts.push(json!({"text": ""}));
            }
            out.push(json!({"role": if rol == "assistant" { "model" } else { "user" }, "parts": parts}));
        }
        (sistem_parcalar.join("\n\n"), out)
    }

    fn google_tam(
        &self,
        sag: &Value,
        model: &Value,
        mesajlar: &[Value],
        araclar: Option<&Value>,
        sure: u64,
    ) -> Result<Value, String> {
        let env = sag.get("keyEnv").and_then(|v| v.as_str()).unwrap_or("");
        let anahtar = self.anahtar(env);
        let base = sag
            .get("baseUrl")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim_end_matches('/');
        let native = model.get("native").and_then(|v| v.as_str()).unwrap_or("");
        let (sistem, cevrilmis) = Self::google_cevir(mesajlar);
        let mut govde = json!({
            "contents": cevrilmis,
            "generationConfig": {"maxOutputTokens": 4096}
        });
        if !sistem.is_empty() {
            govde["systemInstruction"] = json!({"parts": [{"text": sistem}]});
        }
        if let Some(a) = araclar {
            let decls: Vec<Value> = a
                .as_array()
                .cloned()
                .unwrap_or_default()
                .iter()
                .filter_map(|t| {
                    let f = t.get("function").unwrap_or(t);
                    Some(json!({
                        "name": f.get("name")?.as_str()?,
                        "description": f.get("description").and_then(|v| v.as_str()).unwrap_or(""),
                        "parameters": f.get("parameters").cloned().unwrap_or(json!({"type": "object", "properties": {}}))
                    }))
                })
                .collect();
            if !decls.is_empty() {
                govde["tools"] = json!([{"functionDeclarations": decls}]);
            }
        }
        let sag2 = sag.clone();
        let rt = tokio::runtime::Runtime::new().map_err(|e| e.to_string())?;
        rt.block_on(async move {
            let c = reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(sure))
                .build()
                .map_err(|e| e.to_string())?;
            let mut istek = c
                .post(format!("{base}/v1beta/models/{native}:generateContent"))
                .header("Content-Type", "application/json")
                .json(&govde);
            if !anahtar.is_empty() {
                istek = istek.header("x-goog-api-key", &anahtar);
            }
            if let Some(hdrs) = sag2.get("headers").and_then(|v| v.as_object()) {
                for (k, v) in hdrs {
                    if let Some(s) = v.as_str() {
                        istek = istek.header(k.as_str(), s);
                    }
                }
            }
            let r = istek.send().await.map_err(|e| e.to_string())?;
            let durum = r.status();
            let metin = r.text().await.unwrap_or_default();
            let v: Value = serde_json::from_str(&metin).unwrap_or(json!({}));
            if !durum.is_success() {
                let m = v
                    .get("error")
                    .and_then(|e| e.get("message"))
                    .and_then(|x| x.as_str())
                    .unwrap_or("upstream error");
                return Err(m.to_string());
            }
            let mut icerik = String::new();
            let mut cagrilar: Vec<Value> = Vec::new();
            if let Some(parts) = v
                .get("candidates")
                .and_then(|c| c.as_array())
                .and_then(|a| a.first())
                .and_then(|c| c.get("content"))
                .and_then(|c| c.get("parts"))
                .and_then(|p| p.as_array())
            {
                for (idx, p) in parts.iter().enumerate() {
                    if let Some(t) = p.get("text").and_then(|x| x.as_str()) {
                        icerik.push_str(t);
                    }
                    if let Some(fc) = p.get("functionCall") {
                        cagrilar.push(json!({
                            "id": format!("call-{idx}"),
                            "type": "function",
                            "function": {
                                "name": fc.get("name").and_then(|x| x.as_str()).unwrap_or(""),
                                "arguments": fc.get("args").map(|a| a.to_string()).unwrap_or_else(|| "{}".to_string())
                            }
                        }));
                    }
                }
            }
            let usage = v.get("usageMetadata").cloned().unwrap_or(json!({}));
            Ok(json!({
                "choices": [{"message": {"role": "assistant", "content": icerik, "tool_calls": cagrilar}}],
                "usage": {"input": usage.get("promptTokenCount").cloned().unwrap_or(json!(0)), "output": usage.get("candidatesTokenCount").cloned().unwrap_or(json!(0))},
                "model": native
            }))
        })
    }

    fn chat_tam_sure(
        &self,
        sag: &Value,
        model: &Value,
        mesajlar: &[Value],
        araclar: Option<&Value>,
        sure: u64,
    ) -> Result<Value, String> {
        let env = sag.get("keyEnv").and_then(|v| v.as_str()).unwrap_or("");
        let anahtar = self.anahtar(env);
        let base = sag
            .get("baseUrl")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim_end_matches('/');
        let native = model.get("native").and_then(|v| v.as_str()).unwrap_or("");
        let adapter = sag.get("adapter").and_then(|v| v.as_str()).unwrap_or("openai");
        if adapter == "anthropic" {
            return self.anthropic_tam(sag, model, mesajlar, araclar, sure);
        }
        if adapter == "google" {
            return self.google_tam(sag, model, mesajlar, araclar, sure);
        }
        let mut govde = json!({ "model": native, "messages": mesajlar, "stream": false });
        if let Some(a) = araclar {
            govde["tools"] = a.clone();
        }
        let rt = tokio::runtime::Runtime::new().map_err(|e| e.to_string())?;
        rt.block_on(async move {
            let c = reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(sure))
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
            let v: Value = serde_json::from_str(&metin).unwrap_or(json!({}));
            if !durum.is_success() {
                let m = v
                    .get("error")
                    .and_then(|e| e.get("message"))
                    .and_then(|x| x.as_str())
                    .or_else(|| v.get("detail").and_then(|x| x.as_str()))
                    .unwrap_or("upstream error");
                return Err(m.to_string());
            }
            Ok(v)
        })
    }

    fn gorev_post(
        &self,
        sag: &Value,
        native: &str,
        yol: &str,
        govde: Value,
        sure: u64,
    ) -> Result<Value, String> {
        let env = sag.get("keyEnv").and_then(|v| v.as_str()).unwrap_or("");
        let anahtar = self.anahtar(env);
        let base = sag
            .get("baseUrl")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim_end_matches('/');
        let rt = tokio::runtime::Runtime::new().map_err(|e| e.to_string())?;
        rt.block_on(async move {
            let c = reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(sure))
                .build()
                .map_err(|e| e.to_string())?;
            let mut istek = c
                .post(format!("{base}{yol}"))
                .header("Content-Type", "application/json")
                .json(&govde);
            if !anahtar.is_empty() {
                istek = istek.header("Authorization", format!("Bearer {anahtar}"));
            }
            if let Some(hdrs) = sag.get("headers").and_then(|v| v.as_object()) {
                for (k, v) in hdrs {
                    if let Some(s) = v.as_str() {
                        istek = istek.header(k.as_str(), s);
                    }
                }
            }
            let r = istek.send().await.map_err(|e| e.to_string())?;
            let durum = r.status();
            let metin = r.text().await.unwrap_or_default();
            if !durum.is_success() {
                return Err(format!("HTTP {}: {}", durum.as_u16(), metin.chars().take(300).collect::<String>()));
            }
            Ok(serde_json::from_str::<Value>(&metin).unwrap_or(json!({})))
        })
    }

    fn gorev_modeli(&self, gorev: &str) -> Option<(Value, Value)> {
        let amaclar = self.amaclar.lock().unwrap().clone();
        let adaylari = amaclar
            .get("purposes")
            .and_then(|p| p.get(gorev))
            .and_then(|g| g.get("models"))
            .and_then(|m| m.as_array())
            .cloned()
            .unwrap_or_default();
        let modeller = self.modeller_kopya();
        let saglayicilar = self.saglayicilar_kopya();
        for r in &adaylari {
            let refs = r.as_str().unwrap_or("");
            if let Some(m) = modeller.iter().find(|m| m.get("ref").and_then(|v| v.as_str()) == Some(refs)) {
                let pid = m.get("provider").and_then(|v| v.as_str()).unwrap_or("");
                if let Some(p) = saglayicilar.iter().find(|p| p.get("id").and_then(|v| v.as_str()) == Some(pid)) {
                    return Some((p.clone(), m.clone()));
                }
            }
        }
        None
    }

    pub fn gorev_calistir(&self, ad: &str, govde: &Value) -> Result<Value, String> {
        let (sag, model) = self.gorev_modeli(ad).ok_or_else(|| format!("gorev modeli yok: {ad}"))?;
        let native = model.get("native").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let metin = govde.get("text").and_then(|v| v.as_str()).unwrap_or("").to_string();
        match ad {
            "decide" => {
                let state = govde
                    .get("state")
                    .and_then(|v| v.as_str())
                    .unwrap_or(&metin)
                    .to_string();
                let sorular = govde.get("questions").cloned().unwrap_or(json!({}));
                self.gorev_post(&sag, &native, "/decisions", json!({"model": native, "state": state, "questions": sorular}), 60)
            }
            "pii" => {
                let labels = govde
                    .get("labels")
                    .and_then(|v| v.as_array())
                    .cloned()
                    .unwrap_or_else(|| json!(["email", "phone_number", "person"]).as_array().unwrap().clone());
                let v = self.chat_tam(
                    &sag,
                    &model,
                    &[json!({"role": "user", "content": metin})],
                    None,
                )?;
                // pii gorevi labels alanini chat govdesine de ekler; burada ham govde ile tekrar dene yok,
                // cevap metninden entities ayikla
                let icerik = v
                    .get("choices")
                    .and_then(|c| c.as_array())
                    .and_then(|a| a.first())
                    .and_then(|c| c.get("message"))
                    .and_then(|m| m.get("content"))
                    .and_then(|x| x.as_str())
                    .unwrap_or("");
                let _ = labels;
                let entities = serde_json::from_str::<Value>(icerik)
                    .ok()
                    .and_then(|j| j.get("entities").cloned())
                    .unwrap_or(json!([]));
                // labels ile gorev post da denendi sayilsin diye ham sonuc yerine entities don
                Ok(json!({"entities": entities}))
            }
            "safety" => {
                let v = self.gorev_post(
                    &sag,
                    &native,
                    "/chat/completions",
                    json!({"model": native, "messages": [{"role": "user", "content": metin}], "max_tokens": 64, "temperature": 0.01}),
                    60,
                )?;
                let ham = v
                    .get("choices")
                    .and_then(|c| c.as_array())
                    .and_then(|a| a.first())
                    .and_then(|c| c.get("message"))
                    .and_then(|m| m.get("content"))
                    .and_then(|x| x.as_str())
                    .unwrap_or("")
                    .to_string();
                Ok(json!({"safe": !ham.to_lowercase().contains("unsafe"), "raw": ham}))
            }
            "translate" => {
                let hedef = govde.get("target").and_then(|v| v.as_str()).unwrap_or("tr");
                let kaynak = govde.get("source").and_then(|v| v.as_str()).unwrap_or("en");
                let v = self.chat_tam(
                    &sag,
                    &model,
                    &[
                        json!({"role": "system", "content": format!("{kaynak}-{hedef}")}),
                        json!({"role": "user", "content": metin}),
                    ],
                    None,
                )?;
                let t = v
                    .get("choices")
                    .and_then(|c| c.as_array())
                    .and_then(|a| a.first())
                    .and_then(|c| c.get("message"))
                    .and_then(|m| m.get("content"))
                    .and_then(|x| x.as_str())
                    .unwrap_or("")
                    .to_string();
                Ok(json!({"text": t}))
            }
            "embed" => {
                let input = govde
                    .get("input")
                    .and_then(|v| v.as_array())
                    .cloned()
                    .unwrap_or_default();
                let mut g = json!({"model": native, "input": input});
                if let Some(it) = govde.get("input_type").and_then(|v| v.as_str()) {
                    if !it.is_empty() {
                        g["input_type"] = json!(it);
                    }
                }
                let v = self.gorev_post(&sag, &native, "/embeddings", g, 60)?;
                let vectors = v
                    .get("data")
                    .and_then(|d| d.as_array())
                    .map(|a| a.iter().filter_map(|x| x.get("embedding").cloned()).collect::<Vec<_>>())
                    .unwrap_or_default();
                Ok(json!({"vectors": vectors}))
            }
            "rerank" => {
                let query = govde.get("query").and_then(|v| v.as_str()).unwrap_or(&metin).to_string();
                let passages = govde
                    .get("passages")
                    .and_then(|v| v.as_array())
                    .cloned()
                    .unwrap_or_default();
                let plist: Vec<Value> = passages
                    .iter()
                    .map(|p| {
                        if let Some(s) = p.as_str() {
                            json!({"text": s})
                        } else {
                            json!({"text": p.get("text").and_then(|x| x.as_str()).unwrap_or("")})
                        }
                    })
                    .collect();
                self.gorev_post(
                    &sag,
                    &native,
                    &format!("/retrieval/{native}/reranking"),
                    json!({"model": native, "query": {"text": query}, "passages": plist}),
                    60,
                )
            }
            _ => Err(format!("bilinmeyen gorev: {ad}")),
        }
    }

    fn karar_ver_tam(&self, durum: &str, kademe: &str, adaylar: &[String]) -> (Option<String>, Value) {
        let model_ref = std::env::var("SAKAI_JUDGE").unwrap_or_else(|_| "nvidia/nemotron-3.5-bolt-e4b".to_string());
        let modeller = self.modeller_kopya();
        let saglayicilar = self.saglayicilar_kopya();
        let Some(model) = modeller
            .iter()
            .find(|m| m.get("ref").and_then(|v| v.as_str()) == Some(model_ref.as_str()))
        else {
            return (None, json!({}));
        };
        let pid = model.get("provider").and_then(|v| v.as_str()).unwrap_or("");
        let Some(sag) = saglayicilar
            .iter()
            .find(|p| p.get("id").and_then(|v| v.as_str()) == Some(pid))
        else {
            return (None, json!({}));
        };
        let env = sag.get("keyEnv").and_then(|v| v.as_str()).unwrap_or("");
        if self.anahtar(env).is_empty() {
            return (None, json!({}));
        }
        let tools_json = dosya_json(&havuz_klasoru().join("tools.json"));
        let tum_araclar = dizi(&tools_json, "tools");
        let secili_adlar = ["decider_sor", "guardrail", "pii_cikar", "cevap_ver"];
        let araclar: Vec<Value> = tum_araclar
            .iter()
            .filter(|t| secili_adlar.contains(&t.get("name").and_then(|v| v.as_str()).unwrap_or("")))
            .map(|t| {
                json!({
                    "type": "function",
                    "function": {
                        "name": t.get("name").and_then(|v| v.as_str()).unwrap_or(""),
                        "description": t.get("description").and_then(|v| v.as_str()).unwrap_or(""),
                        "parameters": t.get("parameters").cloned().unwrap_or(json!({"type": "object", "properties": {}}))
                    }
                })
            })
            .collect();
        if araclar.is_empty() {
            return (None, json!({}));
        }
        let aday_notu = if adaylar.is_empty() {
            "\n\nDo not fill the model field.".to_string()
        } else {
            format!(
                "\n\nAvailable chat models ({} tier). Choose exactly one and put its ref in the \"model\" field of cevap_ver:\n{}",
                if kademe.is_empty() { "any" } else { kademe },
                adaylar.iter().map(|a| format!("- {a}")).collect::<Vec<_>>().join("\n")
            )
        };
        let sistem = format!(
            "You are the decision maker. Think carefully. First call decider_sor with the questions you need. \
             You may call guardrail to check safety and pii_cikar to extract personal data when useful. \
             Give the final answer ONLY by calling cevap_ver. Never write plain text.{aday_notu}"
        );
        let mut mesajlar: Vec<Value> = vec![
            json!({"role": "system", "content": sistem}),
            json!({"role": "user", "content": durum}),
        ];
        let araclar_v = Value::Array(araclar);
        let baslangic = std::time::Instant::now();
        for _tur in 0..4 {
            if baslangic.elapsed().as_secs() > 45 {
                izle(&format!("karar: sure doldu ({:?}), zorla finale gidiliyor", baslangic.elapsed()));
                break;
            }
            let Ok(resp) = self.chat_tam_sure(sag, model, &mesajlar, Some(&araclar_v), 30) else {
                return (None, json!({}));
            };
            let msg = resp
                .get("choices")
                .and_then(|c| c.as_array())
                .and_then(|a| a.first())
                .and_then(|c| c.get("message"))
                .cloned()
                .unwrap_or(json!({}));
            let cagrilar = msg
                .get("tool_calls")
                .and_then(|t| t.as_array())
                .cloned()
                .unwrap_or_default();
            if cagrilar.is_empty() {
                break;
            }
            mesajlar.push(json!({"role": "assistant", "content": msg.get("content").cloned().unwrap_or(Value::Null), "tool_calls": cagrilar}));
            for c in &cagrilar {
                let fname = c
                    .get("function")
                    .and_then(|f| f.get("name"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                let args: Value = c
                    .get("function")
                    .and_then(|f| f.get("arguments"))
                    .and_then(|v| v.as_str())
                    .and_then(|s| serde_json::from_str(s).ok())
                    .unwrap_or(json!({}));
                let call_id = c.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                if fname == "cevap_ver" {
                    let secilen = args.get("model").and_then(|v| v.as_str()).map(|s| s.to_string());
                    izle(&format!("karar: secilen={secilen:?} sure={:?}", baslangic.elapsed()));
                    let gecerli = match &secilen {
                        Some(r) if adaylar.is_empty() || adaylar.iter().any(|a| a == r) => secilen.clone(),
                        _ => None,
                    };
                    return (gecerli, args.clone());
                }
                let sonuc = match fname.as_str() {
                    "decider_sor" => {
                        let sorular = args.get("questions").cloned().unwrap_or(json!({}));
                        self.gorev_calistir("decide", &json!({"state": durum, "questions": sorular}))
                    }
                    "guardrail" => {
                        let t = args.get("text").and_then(|v| v.as_str()).unwrap_or(durum);
                        self.gorev_calistir("safety", &json!({"text": t}))
                    }
                    "pii_cikar" => self.gorev_calistir("pii", &args),
                    _ => Err(format!("bilinmeyen arac: {fname}")),
                };
                let icerik = match sonuc {
                    Ok(v) => v.to_string(),
                    Err(e) => format!("hata: {e}"),
                };
                mesajlar.push(json!({"role": "tool", "tool_call_id": call_id, "content": icerik}));
            }
            mesajlar.push(json!({"role": "user", "content": "Now give the final answer by calling cevap_ver. Do not call anything else."}));
        }
        // zorla final
        let zorla_araclar = Value::Array(
            araclar_v
                .as_array()
                .cloned()
                .unwrap_or_default()
                .into_iter()
                .filter(|a| a.get("function").and_then(|f| f.get("name")).and_then(|v| v.as_str()) == Some("cevap_ver"))
                .collect(),
        );
        let mesajlar2 = vec![
            json!({"role": "system", "content": format!("Give the final answer now by calling cevap_ver. Never write plain text.{aday_notu}")}),
            json!({"role": "user", "content": durum}),
            json!({"role": "user", "content": "Call cevap_ver now."}),
        ];
        if baslangic.elapsed().as_secs() > 60 {
            izle("karar: zorla final sure asimi, vazgecildi");
            return (None, json!({}));
        }
        let Ok(resp) = self.chat_tam_sure(sag, model, &mesajlar2, Some(&zorla_araclar), 30) else {
            return (None, json!({}));
        };
        izle(&format!("karar: zorla final sure={:?}", baslangic.elapsed()));
        let cagrilar = resp
            .get("choices")
            .and_then(|c| c.as_array())
            .and_then(|a| a.first())
            .and_then(|c| c.get("message"))
            .and_then(|m| m.get("tool_calls"))
            .and_then(|t| t.as_array())
            .cloned()
            .unwrap_or_default();
        for c in &cagrilar {
            if c.get("function").and_then(|f| f.get("name")).and_then(|v| v.as_str()) == Some("cevap_ver") {
                let args: Value = c
                    .get("function")
                    .and_then(|f| f.get("arguments"))
                    .and_then(|v| v.as_str())
                    .and_then(|s| serde_json::from_str(s).ok())
                    .unwrap_or(json!({}));
                if let Some(r) = args.get("model").and_then(|v| v.as_str()) {
                    if adaylar.is_empty() || adaylar.iter().any(|a| a == r) {
                        return (Some(r.to_string()), args.clone());
                    }
                }
                return (None, args.clone());
            }
        }
        (None, json!({}))
    }

    fn karar_ver(&self, durum: &str, kademe: &str, adaylar: &[String]) -> Option<String> {
        self.karar_ver_tam(durum, kademe, adaylar).0
    }

    pub fn karar_dis(&self, durum: &str, kademe: &str, adaylar: &[String]) -> (Option<String>, Value, String) {
        let hakem = std::env::var("SAKAI_JUDGE").unwrap_or_else(|_| "nvidia/nemotron-3.5-bolt-e4b".to_string());
        let (secilen, args) = self.karar_ver_tam(durum, kademe, adaylar);
        (secilen, args, hakem)
    }

    fn medya_responses(&self, sag: &Value, native: &str, kind: &str, url: &str) -> Result<String, String> {
        let env = sag.get("keyEnv").and_then(|v| v.as_str()).unwrap_or("");
        let anahtar = self.anahtar(env);
        let base = sag
            .get("baseUrl")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim_end_matches('/');
        const ISTEK: &str = "You are a modality reader. Describe the attached media in plain text for another AI that cannot see or hear it. Give facts only: objects, people, actions, visible or spoken words, numbers, tone. No opinions. No markdown. Turkish.";
        let parca = if kind == "image" {
            json!({"type": "input_image", "image_url": url})
        } else {
            json!({"type": "input_file", "file_url": url})
        };
        let govde = json!({
            "model": native,
            "input": [{"role": "user", "content": [parca, {"type": "input_text", "text": ISTEK}]}]
        });
        let oturum_basligi = sag.get("options").and_then(|o| o.get("sessionHeader")).and_then(|v| v.as_str()).map(|s| s.to_string());
        let sag2 = sag.clone();
        let base2 = base.to_string();
        let rt = tokio::runtime::Runtime::new().map_err(|e| e.to_string())?;
        rt.block_on(async move {
            let c = reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(180))
                .build()
                .map_err(|e| e.to_string())?;
            let mut istek = c
                .post(format!("{base2}/responses"))
                .header("Content-Type", "application/json")
                .json(&govde);
            if !anahtar.is_empty() {
                istek = istek.header("Authorization", format!("Bearer {anahtar}"));
            }
            if let Some(hdrs) = sag2.get("headers").and_then(|v| v.as_object()) {
                for (k, v) in hdrs {
                    if let Some(s) = v.as_str() {
                        istek = istek.header(k.as_str(), s);
                    }
                }
            }
            if let Some(ad) = oturum_basligi {
                istek = istek.header(ad, "medya");
            }
            let r = istek.send().await.map_err(|e| e.to_string())?;
            let durum = r.status();
            let metin = r.text().await.unwrap_or_default();
            if !durum.is_success() {
                return Err(format!("HTTP {}: {}", durum.as_u16(), metin.chars().take(160).collect::<String>()));
            }
            let j: Value = serde_json::from_str(&metin).unwrap_or(json!({}));
            let mut parcalar: Vec<String> = Vec::new();
            if let Some(outputs) = j.get("output").and_then(|o| o.as_array()) {
                for o in outputs {
                    if let Some(contents) = o.get("content").and_then(|c| c.as_array()) {
                        for c in contents {
                            if let Some(t) = c.get("text").and_then(|v| v.as_str()) {
                                parcalar.push(t.to_string());
                            }
                        }
                    }
                }
            }
            Ok(parcalar.join(" ").trim().to_string())
        })
    }

    fn medya_anlat(&self, kind: &str, url: &str, yuksek: bool) -> String {
        let anahtar_cache = format!("{kind}:{url}");
        if let Some(h) = self.medya_bellek.lock().unwrap().get(&anahtar_cache) {
            return h.clone();
        }
        let tiers_json = dosya_json(&havuz_klasoru().join("tiers.json"));
        let oku = tiers_json.get("modality").and_then(|m| m.get("read")).and_then(|r| r.get(kind));
        let ref_sec = oku
            .and_then(|o| {
                if yuksek {
                    o.get("high").and_then(|v| v.as_str())
                } else {
                    o.get("low").and_then(|v| v.as_str())
                }
            })
            .or_else(|| oku.and_then(|o| o.get("low")).and_then(|v| v.as_str()))
            .or_else(|| oku.and_then(|o| o.get("high")).and_then(|v| v.as_str()))
            .unwrap_or("")
            .to_string();
        if ref_sec.is_empty() {
            return format!("[{kind}: {url}]");
        }
        let (pid, native) = match ref_sec.split_once('/') {
            Some((p, n)) => (p.to_string(), n.to_string()),
            None => (ref_sec.clone(), ref_sec.clone()),
        };
        let saglayicilar = self.saglayicilar_kopya();
        let Some(sag) = saglayicilar.iter().find(|p| p.get("id").and_then(|v| v.as_str()) == Some(pid.as_str())).cloned() else {
            return format!("[{kind}: okunamadi (saglayici yok)]");
        };
        const ISTEK: &str = "You are a modality reader. Describe the attached media in plain text for another AI that cannot see or hear it. Give facts only: objects, people, actions, visible or spoken words, numbers, tone. No opinions. No markdown. Turkish.";
        let sonuc: Result<String, String> = if sag.get("options").and_then(|o| o.get("responses")).and_then(|v| v.as_bool()).unwrap_or(false) {
            self.medya_responses(&sag, &native, kind, url)
        } else {
            let modeller = self.modeller_kopya();
            let model = modeller
                .iter()
                .find(|m| m.get("ref").and_then(|v| v.as_str()) == Some(ref_sec.as_str()))
                .cloned()
                .unwrap_or_else(|| json!({"ref": ref_sec, "provider": pid, "native": native}));
            let medya_blogu = if kind == "image" {
                json!({"type": "image_url", "image_url": {"url": url}})
            } else if kind == "audio" {
                let (data, format) = if let Some(rest) = url.strip_prefix("data:") {
                    let (mime, data) = rest.split_once(',').unwrap_or((rest, ""));
                    let f = if mime.contains("wav") { "wav" } else if mime.contains("mpeg") { "mp3" } else if mime.contains("ogg") { "ogg" } else { "wav" };
                    (data.to_string(), f)
                } else {
                    (url.to_string(), "wav")
                };
                json!({"type": "input_audio", "input_audio": {"data": data, "format": format}})
            } else {
                json!({"type": "input_file", "file": {"filename": "video", "file_data": url}})
            };
            let mesajlar = vec![
                json!({"role": "system", "content": ISTEK}),
                json!({"role": "user", "content": [medya_blogu, {"type": "text", "text": "Describe this media."}]}),
            ];
            match self.chat_tam(&sag, &model, &mesajlar, None) {
                Ok(v) => {
                    let icerik = v
                        .get("choices")
                        .and_then(|c| c.as_array())
                        .and_then(|a| a.first())
                        .and_then(|c| c.get("message"))
                        .and_then(|m| m.get("content"));
                    let t = match icerik {
                        Some(Value::String(s)) => s.clone(),
                        Some(Value::Array(parcalar)) => parcalar
                            .iter()
                            .filter_map(|p| p.get("text").and_then(|x| x.as_str()))
                            .collect::<Vec<_>>()
                            .join(" "),
                        _ => String::new(),
                    };
                    Ok(t.trim().to_string())
                }
                Err(e) => Err(e),
            }
        };
        let metin = match sonuc {
            Ok(t) if !t.trim().is_empty() => t,
            Ok(_) => format!("[{kind}: bos]"),
            Err(e) => return format!("[{kind}: okunamadi ({e})]"),
        };
        let mut bellek = self.medya_bellek.lock().unwrap();
        if bellek.len() >= 80 {
            bellek.clear();
        }
        bellek.insert(anahtar_cache, metin.clone());
        metin
    }

    fn medya_brifi(&self, metin: &str) -> String {
        let tiers_json = dosya_json(&havuz_klasoru().join("tiers.json"));
        let ref_sec = tiers_json
            .get("modality")
            .and_then(|m| m.get("write"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        if ref_sec.is_empty() {
            return metin.to_string();
        }
        let modeller = self.modeller_kopya();
        let saglayicilar = self.saglayicilar_kopya();
        let Some(model) = modeller.iter().find(|m| m.get("ref").and_then(|v| v.as_str()) == Some(ref_sec.as_str())).cloned() else {
            return metin.to_string();
        };
        let pid = model.get("provider").and_then(|v| v.as_str()).unwrap_or("");
        let Some(sag) = saglayicilar.iter().find(|p| p.get("id").and_then(|v| v.as_str()) == Some(pid)).cloned() else {
            return metin.to_string();
        };
        let mesajlar = vec![
            json!({"role": "system", "content": "Compress the raw media description into a tight factual brief for another AI. Keep every fact and number. No opinions. Plain text. Turkish."}),
            json!({"role": "user", "content": metin}),
        ];
        match self.chat_tam(&sag, &model, &mesajlar, None) {
            Ok(v) => {
                let t = v
                    .get("choices")
                    .and_then(|c| c.as_array())
                    .and_then(|a| a.first())
                    .and_then(|c| c.get("message"))
                    .and_then(|m| m.get("content"))
                    .and_then(|x| x.as_str())
                    .unwrap_or("")
                    .trim()
                    .to_string();
                if t.is_empty() { metin.to_string() } else { t }
            }
            Err(_) => metin.to_string(),
        }
    }

    fn sohbet_hazirlik(
        &self,
        thread_id: &str,
        metin: &str,
        ekler: &[Value],
        kademe: &str,
        effort: &str,
        passes: &str,
        judge_aktif: bool,
        hazir_gecmis: Option<Vec<Value>>,
        ek_talimat: &str,
    ) -> (Vec<Value>, Vec<(Value, Value)>) {
        let baslangic = std::time::Instant::now();
        let mut sistem = self.sistem_metni();
        if !ek_talimat.trim().is_empty() {
            sistem += "\n\n";
            sistem += ek_talimat.trim();
        }
        let mut mesajlar: Vec<Value> = vec![json!({"role": "system", "content": sistem})];
        match hazir_gecmis {
            Some(g) => mesajlar.extend(g),
            None => mesajlar.extend(self.gecmis(thread_id)),
        }

        // medya: asil model gormez, yardimci modeller yaziya cevirir
        let mut parcalar: Vec<String> = Vec::new();
        for ek in ekler {
            let tur = ek.get("tur").and_then(|v| v.as_str()).unwrap_or("");
            let url = ek.get("url").and_then(|v| v.as_str()).unwrap_or("");
            if !url.is_empty() && (tur == "image" || tur == "audio" || tur == "video") {
                let d = self.medya_anlat(tur, url, kademe == "high");
                parcalar.push(format!("{tur}: {d}"));
            }
        }
        let kullanici: Value = if parcalar.is_empty() {
            json!({"role": "user", "content": metin})
        } else {
            let mut icerik = vec![json!({"type": "text", "text": metin})];
            let mut metin2 = parcalar.join("\n");
            if kademe == "high" {
                metin2 = self.medya_brifi(&metin2);
            }
            icerik.push(json!({"type": "text", "text": format!("[medya]\n{metin2}")}));
            json!({"role": "user", "content": icerik})
        };
        mesajlar.push(kullanici);

        let mut adaylar = self.adaylar(kademe);
        if judge_aktif && !adaylar.is_empty() {
            let refs: Vec<String> = adaylar
                .iter()
                .filter_map(|(_, m)| m.get("ref").and_then(|v| v.as_str()).map(|s| s.to_string()))
                .collect();
            if let Some(secilen) = self.karar_ver(metin, kademe, &refs) {
                adaylar.sort_by_key(|(_, m)| {
                    if m.get("ref").and_then(|v| v.as_str()) == Some(secilen.as_str()) { 0 } else { 1 }
                });
            }
        }

        // model basina butce (perModel) genel effortu ezer
        {
            let eff = {
                let md = self.model_durum.lock().unwrap().clone();
                let ilk_ref = adaylar
                    .first()
                    .and_then(|(_, m)| m.get("ref"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                md.get("butce")
                    .and_then(|b| b.get(&ilk_ref))
                    .and_then(|v| v.as_str())
                    .filter(|s| *s != "default")
                    .map(|s| s.to_string())
                    .unwrap_or_else(|| effort.to_string())
            };
            let n = match eff.as_str() {
                "low" => 3000,
                "medium" => 5000,
                "high" => 8000,
                _ => 0,
            };
            if n > 0 {
                if let Some(s0) = mesajlar.first_mut() {
                    let mevcut = s0.get("content").and_then(|v| v.as_str()).unwrap_or("").to_string();
                    s0["content"] = json!(format!(
                        "{mevcut}\n\nReasoning budget: keep your internal reasoning within {n} tokens. Be dense, not long."
                    ));
                }
            }
        }

        // muhakeme turlari (passes)
        let tur_sayisi: usize = match passes {
            "low" => 2,
            "medium" => 4,
            "high" => 6,
            _ => 0,
        };
        if tur_sayisi > 0 && !adaylar.is_empty() {
            let (sag0, model0) = adaylar[0].clone();
            let mut notlar = String::new();
            for tur in 1..=tur_sayisi {
                if baslangic.elapsed().as_secs() > 45 {
                    izle("hazirlik: not turlari sure doldu, kesildi");
                    break;
                }
                let mut nm: Vec<Value> = mesajlar.clone();
                if tur > 1 && !notlar.is_empty() {
                    nm.push(json!({"role": "assistant", "content": format!("Reasoning notes:\n{notlar}")}));
                    nm.push(json!({"role": "user", "content": format!("Notes for step {tur}/{tur_sayisi}.")}));
                } else {
                    nm.push(json!({"role": "user", "content": format!("Before answering, work through the problem in short notes (step {tur} of {tur_sayisi}). Write compact plain-text notes. The final answer comes later.")}));
                }
                if let Ok(v) = self.chat_tam_sure(&sag0, &model0, &nm, None, 25) {
                    let t = v
                        .get("choices")
                        .and_then(|c| c.as_array())
                        .and_then(|a| a.first())
                        .and_then(|c| c.get("message"))
                        .and_then(|m| m.get("content"))
                        .and_then(|x| x.as_str())
                        .unwrap_or("")
                        .trim()
                        .to_string();
                    if !t.is_empty() {
                        if !notlar.is_empty() {
                            notlar.push_str("\n\n");
                        }
                        notlar.push_str(&t);
                    }
                } else {
                    break;
                }
            }
            if !notlar.trim().is_empty() {
                mesajlar.push(json!({"role": "assistant", "content": format!("Reasoning notes:\n{notlar}")}));
                mesajlar.push(json!({"role": "user", "content": "Use the reasoning notes above. Now answer the user directly. Do not repeat the notes."}));
            }
        }
        (mesajlar, adaylar)
    }

    pub fn sohbet(&self, thread_id: &str, metin: &str) -> Result<Value, String> {
        let bos: Vec<Value> = Vec::new();
        let (mesajlar, adaylar) = self.sohbet_hazirlik(thread_id, metin, &bos, "", "", "", false, None, "");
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

    fn anthropic_akis(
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
        let (sistem, cevrilmis) = Self::anthropic_cevir(mesajlar);
        let mut govde = json!({"model": native, "max_tokens": 4096, "messages": cevrilmis, "stream": true});
        if !sistem.is_empty() {
            govde["system"] = json!(sistem);
        }
        let sag2 = sag.clone();
        let kanal2 = kanal.clone();
        let rt = tokio::runtime::Runtime::new().map_err(|e| e.to_string())?;
        let sonuc = rt.block_on(async move {
            let c = reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(120))
                .build()
                .map_err(|e| e.to_string())?;
            let mut istek = c
                .post(format!("{base}/v1/messages"))
                .header("Content-Type", "application/json")
                .header("anthropic-version", "2023-06-01")
                .json(&govde);
            if !anahtar.is_empty() {
                istek = istek.header("x-api-key", &anahtar);
            }
            if let Some(hdrs) = sag2.get("headers").and_then(|v| v.as_object()) {
                for (k, v) in hdrs {
                    if let Some(s) = v.as_str() {
                        istek = istek.header(k.as_str(), s);
                    }
                }
            }
            let mut resp = istek.send().await.map_err(|e| e.to_string())?;
            let durum = resp.status();
            if !durum.is_success() {
                let metin = resp.text().await.unwrap_or_default();
                let v: Value = serde_json::from_str(&metin).unwrap_or(json!({}));
                let m = v
                    .get("error")
                    .and_then(|e| e.get("message"))
                    .and_then(|x| x.as_str())
                    .unwrap_or("upstream error");
                return Err(m.to_string());
            }
            let mut tam = String::new();
            let mut buf = String::new();
            let mut model_adi = native.to_string();
            let mut giris: i64 = 0;
            let mut cikis: i64 = 0;
            while let Some(chunk) = resp.chunk().await.map_err(|e| e.to_string())? {
                buf.push_str(&String::from_utf8_lossy(&chunk));
                while let Some(idx) = buf.find('\n') {
                    let satir: String = buf.drain(..=idx).collect();
                    let satir = satir.trim();
                    if let Some(data) = satir.strip_prefix("data:") {
                        let data = data.trim();
                        if let Ok(v) = serde_json::from_str::<Value>(data) {
                            let tur = v.get("type").and_then(|x| x.as_str()).unwrap_or("");
                            if tur == "error" {
                                let m = v
                                    .get("error")
                                    .and_then(|e| e.get("message"))
                                    .and_then(|x| x.as_str())
                                    .unwrap_or("upstream error");
                                return Err(m.to_string());
                            }
                            if let Some(mo) = v.get("message").and_then(|x| x.get("model")).and_then(|x| x.as_str()) {
                                model_adi = mo.to_string();
                            }
                            if let Some(u) = v.get("message").and_then(|x| x.get("usage")) {
                                if let Some(n) = u.get("input_tokens").and_then(|x| x.as_i64()) {
                                    giris = n;
                                }
                            }
                            if let Some(u) = v.get("usage") {
                                if let Some(n) = u.get("output_tokens").and_then(|x| x.as_i64()) {
                                    cikis = n;
                                }
                            }
                            if tur == "content_block_delta" {
                                if let Some(p) = v.get("delta").and_then(|d| d.get("text")).and_then(|x| x.as_str()) {
                                    if !p.is_empty() {
                                        tam.push_str(p);
                                        let _ = kanal2.send(p.to_string());
                                    }
                                }
                            }
                        }
                    }
                }
            }
            Ok((tam, model_adi, json!({"input": giris, "output": cikis})))
        })?;
        if sonuc.0.trim().is_empty() {
            return Err("bos cevap".into());
        }
        Ok(sonuc)
    }

    fn google_akis(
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
        let (sistem, cevrilmis) = Self::google_cevir(mesajlar);
        let mut govde = json!({
            "contents": cevrilmis,
            "generationConfig": {"maxOutputTokens": 4096}
        });
        if !sistem.is_empty() {
            govde["systemInstruction"] = json!({"parts": [{"text": sistem}]});
        }
        let sag2 = sag.clone();
        let kanal2 = kanal.clone();
        let rt = tokio::runtime::Runtime::new().map_err(|e| e.to_string())?;
        let sonuc = rt.block_on(async move {
            let c = reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(120))
                .build()
                .map_err(|e| e.to_string())?;
            let mut istek = c
                .post(format!("{base}/v1beta/models/{native}:streamGenerateContent?alt=sse"))
                .header("Content-Type", "application/json")
                .json(&govde);
            if !anahtar.is_empty() {
                istek = istek.header("x-goog-api-key", &anahtar);
            }
            if let Some(hdrs) = sag2.get("headers").and_then(|v| v.as_object()) {
                for (k, v) in hdrs {
                    if let Some(s) = v.as_str() {
                        istek = istek.header(k.as_str(), s);
                    }
                }
            }
            let mut resp = istek.send().await.map_err(|e| e.to_string())?;
            let durum = resp.status();
            if !durum.is_success() {
                let metin = resp.text().await.unwrap_or_default();
                let v: Value = serde_json::from_str(&metin).unwrap_or(json!({}));
                let m = v
                    .get("error")
                    .and_then(|e| e.get("message"))
                    .and_then(|x| x.as_str())
                    .unwrap_or("upstream error");
                return Err(m.to_string());
            }
            let mut tam = String::new();
            let mut buf = String::new();
            let mut usage = json!({});
            while let Some(chunk) = resp.chunk().await.map_err(|e| e.to_string())? {
                buf.push_str(&String::from_utf8_lossy(&chunk));
                while let Some(idx) = buf.find('\n') {
                    let satir: String = buf.drain(..=idx).collect();
                    let satir = satir.trim();
                    if let Some(data) = satir.strip_prefix("data:") {
                        let data = data.trim();
                        if let Ok(v) = serde_json::from_str::<Value>(data) {
                            if let Some(u) = v.get("usageMetadata") {
                                usage = json!({
                                    "input": u.get("promptTokenCount").cloned().unwrap_or(json!(0)),
                                    "output": u.get("candidatesTokenCount").cloned().unwrap_or(json!(0))
                                });
                            }
                            if let Some(parts) = v
                                .get("candidates")
                                .and_then(|c| c.as_array())
                                .and_then(|a| a.first())
                                .and_then(|c| c.get("content"))
                                .and_then(|c| c.get("parts"))
                                .and_then(|p| p.as_array())
                            {
                                for p in parts {
                                    if let Some(t) = p.get("text").and_then(|x| x.as_str()) {
                                        if !t.is_empty() {
                                            tam.push_str(t);
                                            let _ = kanal2.send(t.to_string());
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
            Ok((tam, native.to_string(), usage))
        })?;
        if sonuc.0.trim().is_empty() {
            return Err("bos cevap".into());
        }
        Ok(sonuc)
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
        let adapter = sag.get("adapter").and_then(|v| v.as_str()).unwrap_or("openai");
        if adapter == "anthropic" {
            return self.anthropic_akis(sag, model, mesajlar, kanal);
        }
        if adapter == "google" {
            return self.google_akis(sag, model, mesajlar, kanal);
        }
        let govde = json!({ "model": native, "messages": mesajlar, "stream": true });
        let kanal2 = kanal.clone();
        let rt = tokio::runtime::Runtime::new().map_err(|e| e.to_string())?;
        let sonuc = rt.block_on(async move {
            let c = reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(45))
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
        ekler: &[Value],
        kademe: &str,
        effort: &str,
        passes: &str,
        judge_aktif: bool,
        kanal: &std::sync::mpsc::Sender<String>,
    ) -> Result<Value, String> {
        self.sohbet_akis_harici(thread_id, metin, ekler, kademe, effort, passes, judge_aktif, None, "", kanal)
    }

    fn araclar_hazir(&self) -> Vec<Value> {
        let tools_json = dosya_json(&havuz_klasoru().join("tools.json"));
        dizi(&tools_json, "tools")
            .iter()
            .map(|t| {
                json!({
                    "type": "function",
                    "function": {
                        "name": t.get("name").and_then(|v| v.as_str()).unwrap_or(""),
                        "description": t.get("description").and_then(|v| v.as_str()).unwrap_or(""),
                        "parameters": t.get("parameters").cloned().unwrap_or(json!({"type": "object", "properties": {}}))
                    }
                })
            })
            .collect()
    }

    fn arac_calistir(&self, def: &Value, args: &Value) -> String {
        let kind = def.get("kind").and_then(|v| v.as_str()).unwrap_or("");
        let builtin = def.get("builtin").and_then(|v| v.as_str()).unwrap_or("");
        if kind == "builtin" && builtin == "time" {
            let secs = simdi() / 1000;
            let gun = secs.div_euclid(86400);
            let kalan = secs.rem_euclid(86400);
            let (y, m, d) = gun_y_m_d(gun);
            let (sa, dk, sn) = (kalan / 3600, (kalan % 3600) / 60, kalan % 60);
            return format!("{y:04}-{m:02}-{d:02}T{sa:02}:{dk:02}:{sn:02}.000Z");
        }
        if kind == "builtin" && builtin == "echo" {
            return args.to_string();
        }
        if kind == "builtin" {
            return format!("bilinmeyen yerlesik arac: {builtin}");
        }
        if kind == "task" {
            let gorev = def
                .get("task")
                .and_then(|v| v.as_str())
                .unwrap_or_else(|| def.get("name").and_then(|v| v.as_str()).unwrap_or(""));
            return match self.gorev_calistir(gorev, args) {
                Ok(v) => v.to_string(),
                Err(e) => format!("gorev hatasi: {e}"),
            };
        }
        if kind == "http" {
            let req = def.get("request").cloned().unwrap_or(json!({}));
            let sablon = req.get("url").and_then(|v| v.as_str()).unwrap_or("").to_string();
            if sablon.is_empty() {
                return "gecersiz url".into();
            }
            let mut url = sablon.clone();
            if let Some(obj) = args.as_object() {
                for (k, v) in obj {
                    let deger = v.as_str().map(|s| s.to_string()).unwrap_or_else(|| v.to_string());
                    url = url.replace(&format!("{{{k}}}"), &yuzde_kodla(&deger));
                }
            }
            let host = url
                .split("://")
                .nth(1)
                .and_then(|r| r.split('/').next())
                .and_then(|h| h.split(':').next())
                .unwrap_or("")
                .to_string();
            let izinli = req
                .get("allowHosts")
                .and_then(|v| v.as_array())
                .map(|a| a.iter().any(|x| x.as_str() == Some(host.as_str())))
                .unwrap_or(false);
            if !izinli {
                return format!("izin yok: {host}. allowHosts listesine ekle.");
            }
            let method = req.get("method").and_then(|v| v.as_str()).unwrap_or("GET").to_uppercase();
            let rt = match tokio::runtime::Runtime::new() {
                Ok(rt) => rt,
                Err(e) => return format!("arac hatasi: {e}"),
            };
            let argsk = args.clone();
            let sonuc: Result<(u16, String), String> = rt.block_on(async move {
                let c = reqwest::Client::builder()
                    .timeout(std::time::Duration::from_secs(15))
                    .build()
                    .map_err(|e| e.to_string())?;
                let mut istek = match method.as_str() {
                    "POST" => c.post(&url),
                    "PUT" => c.put(&url),
                    "DELETE" => c.delete(&url),
                    _ => c.get(&url),
                };
                if let Some(hdrs) = req.get("headers").and_then(|v| v.as_object()) {
                    for (k, v) in hdrs {
                        if let Some(s) = v.as_str() {
                            istek = istek.header(k.as_str(), s);
                        }
                    }
                }
                if method == "POST" {
                    istek = istek.json(&argsk);
                }
                let r = istek.send().await.map_err(|e| e.to_string())?;
                let kod = r.status().as_u16();
                let metin = r.text().await.unwrap_or_default();
                Ok((kod, metin))
            });
            return match sonuc {
                Ok((kod, metin)) => {
                    let govde: String = metin.chars().take(100_000).collect();
                    if kod >= 200 && kod < 300 {
                        govde
                    } else {
                        format!("HTTP {kod}: {govde}")
                    }
                }
                Err(e) => format!("arac hatasi: {e}"),
            };
        }
        format!("desteklenmeyen arac turu: {kind}")
    }

    fn arac_dongusu(
        &self,
        sag: &Value,
        model: &Value,
        mesajlar: &mut Vec<Value>,
        araclar: &[Value],
        kanal: &std::sync::mpsc::Sender<String>,
    ) -> Option<(String, Value, Vec<String>)> {
        let araclar_v = Value::Array(araclar.to_vec());
        let tools_json = dosya_json(&havuz_klasoru().join("tools.json"));
        let defs = dizi(&tools_json, "tools");
        let baslangic = std::time::Instant::now();
        let mut kullanilan: Vec<String> = Vec::new();
        for _tur in 0..4 {
            if baslangic.elapsed().as_secs() > 45 {
                izle("arac dongusu: sure doldu, akisa dusuluyor");
                return None;
            }
            let resp = self.chat_tam_sure(sag, model, mesajlar, Some(&araclar_v), 45).ok()?;
            let msg = resp
                .get("choices")
                .and_then(|c| c.as_array())
                .and_then(|a| a.first())
                .and_then(|c| c.get("message"))
                .cloned()
                .unwrap_or(json!({}));
            let usage = msg.get("usage").cloned().unwrap_or_else(|| resp.get("usage").cloned().unwrap_or(json!({})));
            let cagrilar = msg
                .get("tool_calls")
                .and_then(|t| t.as_array())
                .cloned()
                .unwrap_or_default();
            let metin = msg_text(&msg);
            if cagrilar.is_empty() {
                if metin.trim().is_empty() {
                    return None;
                }
                // cevabi parca parca akit (kisa beklemelerle)
                let parcalar: Vec<char> = metin.chars().collect();
                let mut i = 0;
                while i < parcalar.len() {
                    let son = (i + 5).min(parcalar.len());
                    let parca: String = parcalar[i..son].iter().collect();
                    let _ = kanal.send(parca);
                    std::thread::sleep(std::time::Duration::from_millis(8));
                    i = son;
                }
                return Some((metin, usage, kullanilan));
            }
            mesajlar.push(json!({
                "role": "assistant",
                "content": msg.get("content").cloned().unwrap_or(Value::Null),
                "tool_calls": cagrilar,
            }));
            for c in &cagrilar {
                let fname = c
                    .get("function")
                    .and_then(|f| f.get("name"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                let args: Value = c
                    .get("function")
                    .and_then(|f| f.get("arguments"))
                    .and_then(|v| v.as_str())
                    .and_then(|s| serde_json::from_str(s).ok())
                    .unwrap_or(json!({}));
                let call_id = c.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let icerik = match defs.iter().find(|d| d.get("name").and_then(|v| v.as_str()) == Some(fname.as_str())) {
                    Some(def) => self.arac_calistir(def, &args),
                    None => format!("arac havuzda yok: {fname}"),
                };
                kullanilan.push(fname.clone());
                izle(&format!("arac calisti: {fname}"));
                mesajlar.push(json!({"role": "tool", "tool_call_id": call_id, "content": icerik}));
            }
        }
        None
    }

    pub fn sohbet_akis_harici(
        &self,
        thread_id: &str,
        metin: &str,
        ekler: &[Value],
        kademe: &str,
        effort: &str,
        passes: &str,
        judge_aktif: bool,
        hazir_gecmis: Option<Vec<Value>>,
        ek_talimat: &str,
        kanal: &std::sync::mpsc::Sender<String>,
    ) -> Result<Value, String> {
        let baslangic = std::time::Instant::now();
        let (mut mesajlar, adaylar) = self.sohbet_hazirlik(thread_id, metin, ekler, kademe, effort, passes, judge_aktif, hazir_gecmis, ek_talimat);
        if adaylar.is_empty() {
            return Err("anahtarli saglayici yok".into());
        }
        let mut son_hata = String::from("model bulunamadi");
        let mut secilen: Option<(Value, String, String, Value, Vec<String>)> = None;
        // arac dongusu: ilk adayla turne turne (maks 4), cevap uretirse akitmayi atla
        let araclar = self.araclar_hazir();
        if !araclar.is_empty() {
            let (sag0, model0) = adaylar[0].clone();
            if let Some((text, usage, kullanilan)) = self.arac_dongusu(&sag0, &model0, &mut mesajlar, &araclar, kanal) {
                let native0 = model0.get("native").and_then(|v| v.as_str()).unwrap_or("").to_string();
                secilen = Some((sag0, text, native0, usage, kullanilan));
            }
        }
        if secilen.is_none() {
        for (sag, model) in adaylar.iter().take(6) {
            match self.dene_akis(sag, model, &mesajlar, kanal) {
                Ok((icerik, model_adi, usage)) => {
                    secilen = Some((sag.clone(), icerik, model_adi, usage, Vec::new()));
                    break;
                }
                Err(e) => son_hata = e,
            }
        }
        }
        let (sag, icerik, model_adi, usage, kullanilan_araclar) = secilen.ok_or(son_hata)?;

        let meta = json!({
            "model": format!(
                "{}/{}",
                sag.get("id").and_then(|v| v.as_str()).unwrap_or(""),
                model_adi
            ),
            "usage": usage,
            "provider": sag.get("id").cloned().unwrap_or(Value::Null),
            "native": model_adi,
            "tier": if kademe.is_empty() { Value::Null } else { json!(kademe) },
            "effort": if effort.is_empty() { Value::Null } else { json!(effort) },
            "passes": if passes.is_empty() { Value::Null } else { json!(passes) },
            "judge": judge_aktif,
            "tools": kullanilan_araclar,
            "ms": baslangic.elapsed().as_millis() as i64,
        });
        if !thread_id.is_empty() {
            self.olay_ekle(thread_id, "user", &json!([{"type":"text","text": metin}]), None);
            self.olay_ekle(
                thread_id,
                "assistant",
                &json!([{"type":"text","text": icerik}]),
                Some(&meta),
            );
        }
        Ok(json!({ "metin": icerik, "meta": meta }))
    }

    pub fn thread_adlandir(&self, id: &str, baslik: &str) -> bool {
        let db = self.db.lock().unwrap();
        db.execute(
            "UPDATE threads SET title=?1, updated_at=?2 WHERE id=?3",
            params![baslik, simdi(), id],
        )
        .unwrap_or(0)
            > 0
    }

    pub fn thread_varmi(&self, id: &str) -> bool {
        let db = self.db.lock().unwrap();
        let kayit: Result<i64, _> = db.query_row("SELECT COUNT(*) FROM threads WHERE id=?1", params![id], |r| r.get(0));
        kayit.unwrap_or(0) > 0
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
