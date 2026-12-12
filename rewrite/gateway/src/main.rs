// sakai-gateway (Rust) - eski apps/gateway/src/index.ts + store.ts'in karsiligi
// Faz 1 iskeleti: health, models (auto), pools, tiers, purposes (oku),
// providers (guvenli liste), threads + profiles (SQLite).
// TODO (Faz 1b): /sakai/v1/calls (SSE akis), /decide, /tasks - saglayici cagrilari.

use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use rusqlite::{params, Connection};
use serde_json::{json, Map, Value};
use std::{
    collections::HashMap,
    path::{Path as StdPath, PathBuf},
    sync::{Arc, Mutex},
    time::{SystemTime, UNIX_EPOCH},
};
use tower_http::cors::CorsLayer;

mod cagri;

fn simdi_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn json_dosya_oku(yol: &StdPath) -> Value {
    std::fs::read_to_string(yol)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or(Value::Null)
}

fn dizi(v: &Value, anahtar: &str) -> Vec<Value> {
    v.get(anahtar)
        .and_then(|x| x.as_array())
        .cloned()
        .unwrap_or_default()
}

struct Uygulama {
    havuzlar: PathBuf,
    saglayicilar: Mutex<Vec<Value>>,
    modeller: Mutex<Vec<Value>>,
    araclar: Vec<Value>,
    gorevler: Vec<Value>,
    workflows: Vec<Value>,
    agents: Vec<Value>,
    swarms: Vec<Value>,
    tiers: Mutex<Value>,
    amaclar: Mutex<Value>,
    anahtarlar: Mutex<HashMap<String, String>>,
    medya_bellek: Mutex<HashMap<String, String>>,
    db: Mutex<Connection>,
}

type Ortak = Arc<Uygulama>;

fn sema_kur(db: &Connection) {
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
         CREATE TABLE IF NOT EXISTS profiles (
           id TEXT PRIMARY KEY, ad TEXT NOT NULL, notlar TEXT NOT NULL DEFAULT '',
           created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
         CREATE INDEX IF NOT EXISTS ix_events_thread ON events (thread_id, seq);
         CREATE INDEX IF NOT EXISTS ix_threads_archived ON threads (archived_at);",
    );
    // 30 gunden eski arsivleri temizle (eski TS davranisi)
    let sinir = simdi_ms() - 30 * 24 * 60 * 60 * 1000;
    let _ = db.execute(
        "DELETE FROM events WHERE thread_id IN (SELECT id FROM threads WHERE archived_at IS NOT NULL AND archived_at <= ?1)",
        params![sinir],
    );
    let _ = db.execute(
        "DELETE FROM threads WHERE archived_at IS NOT NULL AND archived_at <= ?1",
        params![sinir],
    );
}

fn thread_satir(row: &rusqlite::Row) -> rusqlite::Result<Value> {
    Ok(json!({
        "id": row.get::<_, String>(0)?,
        "title": row.get::<_, String>(1)?,
        "project": row.get::<_, String>(2)?,
        "summary": row.get::<_, String>(3)?,
        "createdAt": row.get::<_, i64>(4)?,
        "updatedAt": row.get::<_, i64>(5)?,
        "archivedAt": row.get::<_, Option<i64>>(6)?,
        "count": row.get::<_, i64>(7)?,
    }))
}

const THREAD_KOLON: &str = "t.id, t.title, t.project, t.summary, t.created_at, t.updated_at, t.archived_at, \
    (SELECT COUNT(*) FROM events e WHERE e.thread_id=t.id)";

fn thread_tek(db: &Connection, id: &str) -> Option<Value> {
    let mut stmt = db
        .prepare(&format!("SELECT {THREAD_KOLON} FROM threads t WHERE t.id=?1"))
        .ok()?;
    stmt.query_row(params![id], thread_satir).ok()
}

fn hata(kod: &str, mesaj: &str, durum: StatusCode) -> (StatusCode, Json<Value>) {
    (durum, Json(json!({"code": kod, "message": mesaj})))
}

// ---- handler'lar ----

async fn health() -> Json<Value> {
    Json(json!({"ok": true}))
}

async fn modeller_handler() -> Json<Value> {
    Json(json!({
        "object": "list",
        "data": [{"id": "auto", "object": "model", "owned_by": "sakai"}]
    }))
}

async fn havuz_liste(State(u): State<Ortak>, Path(tur): Path<String>) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let v = match tur.as_str() {
        "providers" => u.saglayicilar.lock().unwrap().clone(),
        "models" => u.modeller.lock().unwrap().clone(),
        "tools" => u.araclar.clone(),
        "tasks" => u.gorevler.clone(),
        "workflows" => u.workflows.clone(),
        "agents" => u.agents.clone(),
        "swarms" => u.swarms.clone(),
        _ => return Err(hata("not_found", &format!("havuz yok: {tur}"), StatusCode::NOT_FOUND)),
    };
    let sayi = v.len();
    Ok(Json(json!({"type": tur, "count": sayi, "items": v})))
}

async fn havuz_tek(
    State(u): State<Ortak>,
    Path((tur, id)): Path<(String, String)>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let liste_owned: Vec<Value> = match tur.as_str() {
        "providers" => u.saglayicilar.lock().unwrap().clone(),
        "models" => u.modeller.lock().unwrap().clone(),
        "tools" => u.araclar.clone(),
        "tasks" => u.gorevler.clone(),
        "workflows" => u.workflows.clone(),
        "agents" => u.agents.clone(),
        "swarms" => u.swarms.clone(),
        _ => return Err(hata("not_found", &format!("havuz yok: {tur}"), StatusCode::NOT_FOUND)),
    };
    let liste = &liste_owned;
    let id = urldecode(&id);
    for x in liste {
        if x.get("id").and_then(|v| v.as_str()) == Some(id.as_str())
            || x.get("ref").and_then(|v| v.as_str()) == Some(id.as_str())
            || x.get("name").and_then(|v| v.as_str()) == Some(id.as_str())
        {
            return Ok(Json(x.clone()));
        }
    }
    Err(hata("not_found", &format!("kayit yok: {tur}/{id}"), StatusCode::NOT_FOUND))
}

fn urldecode(s: &str) -> String {
    // axum Path zaten cozer; yalniz + ve %XX kaldiysa basit coz.
    let mut out = String::with_capacity(s.len());
    let b = s.as_bytes();
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'+' {
            out.push(' ');
            i += 1;
        } else if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(n) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(n as char);
                i += 3;
            } else {
                out.push(b[i] as char);
                i += 1;
            }
        } else {
            out.push(b[i] as char);
            i += 1;
        }
    }
    out
}

async fn tierlar(State(u): State<Ortak>) -> Json<Value> {
    let modeller_kilit = u.modeller.lock().unwrap();
    let mut sayi = Map::new();
    for lv in ["low", "medium", "high"] {
        let n = modeller_kilit
            .iter()
            .filter(|m| m.get("tier").and_then(|v| v.as_str()) == Some(lv))
            .count();
        sayi.insert(lv.to_string(), json!(n));
    }
    let tiers_klon = u.tiers.lock().unwrap().clone();
    let mut temel = if tiers_klon.is_null() {
        json!({"tiers": {}})
    } else {
        tiers_klon
    };
    if let Some(o) = temel.as_object_mut() {
        o.insert("counts".to_string(), Value::Object(sayi));
    }
    Json(temel)
}

async fn amaclar_oku(State(u): State<Ortak>) -> Json<Value> {
    let amac = u.amaclar.lock().unwrap().clone();
    let mut o = amac.as_object().cloned().unwrap_or_default();
    o.insert(
        "available".to_string(),
        Value::Array(
            u.modeller.lock().unwrap().iter()
                .filter_map(|m| m.get("ref").and_then(|v| v.as_str()).map(|s| json!(s)))
                .collect(),
        ),
    );
    Json(Value::Object(o))
}

async fn saglayicilar_handler(State(u): State<Ortak>) -> Json<Value> {
    let sag_kilit = u.saglayicilar.lock().unwrap();
    let mod_kilit = u.modeller.lock().unwrap();
    let ana_kilit = u.anahtarlar.lock().unwrap();
    let items: Vec<Value> = sag_kilit
        .iter()
        .map(|p| {
            let id = p.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let key_env = p.get("keyEnv").and_then(|v| v.as_str()).unwrap_or("");
            let has_key = std::env::var(key_env).is_ok() || ana_kilit.contains_key(key_env);
            let n = mod_kilit
                .iter()
                .filter(|m| m.get("provider").and_then(|v| v.as_str()) == Some(id))
                .count();
            json!({
                "id": id,
                "adapter": p.get("adapter").cloned().unwrap_or(Value::Null),
                "baseUrl": p.get("baseUrl").cloned().unwrap_or(Value::Null),
                "keyEnv": key_env,
                "builtin": id == "nvidia" || id == "go",
                "hasKey": has_key,
                "models": n,
            })
        })
        .collect();
    let sayi = items.len();
    Json(json!({"count": sayi, "items": items}))
}

async fn thread_liste(
    State(u): State<Ortak>,
    Query(q): Query<HashMap<String, String>>,
) -> Json<Value> {
    let arsiv = q.get("archived").map(|s| s == "1").unwrap_or(false);
    let kosul = if arsiv {
        "t.archived_at IS NOT NULL"
    } else {
        "t.archived_at IS NULL"
    };
    let db = u.db.lock().unwrap();
    let mut stmt = db
        .prepare(&format!(
            "SELECT {THREAD_KOLON} FROM threads t WHERE {kosul} ORDER BY t.updated_at DESC"
        ))
        .unwrap();
    let satirlar: Vec<Value> = stmt
        .query_map([], thread_satir)
        .map(|r| r.filter_map(|x| x.ok()).collect())
        .unwrap_or_default();
    let sayi = satirlar.len();
    Json(json!({"count": sayi, "items": satirlar}))
}

async fn thread_olustur(
    State(u): State<Ortak>,
    Json(govde): Json<Value>,
) -> Json<Value> {
    let title: String = govde.get("title").and_then(|v| v.as_str()).unwrap_or("").chars().take(80).collect();
    let project = govde.get("project").and_then(|v| v.as_str()).unwrap_or("default");
    let id = uuid::Uuid::new_v4().to_string();
    let now = simdi_ms();
    {
        let db = u.db.lock().unwrap();
        let _ = db.execute(
            "INSERT INTO threads (id,title,project,summary,created_at,updated_at) VALUES (?1,?2,?3,'',?4,?4)",
            params![id, title, project, now],
        );
    }
    let db = u.db.lock().unwrap();
    Json(thread_tek(&db, &id).unwrap_or(json!({"id": id})))
}

async fn thread_get(
    State(u): State<Ortak>,
    Path(id): Path<String>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let id = urldecode(&id);
    let db = u.db.lock().unwrap();
    let thread = match thread_tek(&db, &id) {
        Some(t) => t,
        None => return Err(hata("not_found", "thread yok", StatusCode::NOT_FOUND)),
    };
    let mut stmt = db
        .prepare(
            "SELECT id,seq,role,kind,content,meta,created_at FROM events WHERE thread_id=?1 ORDER BY seq",
        )
        .unwrap();
    let olaylar: Vec<Value> = stmt
        .query_map(params![id], |row| {
            let meta_s: Option<String> = row.get(5)?;
            let mut o = json!({
                "id": row.get::<_, String>(0)?,
                "seq": row.get::<_, i64>(1)?,
                "role": row.get::<_, String>(2)?,
                "kind": row.get::<_, String>(3)?,
                "content": serde_json::from_str::<Value>(&row.get::<_, String>(4)?).unwrap_or(Value::Null),
                "createdAt": row.get::<_, i64>(6)?,
            });
            if let Some(m) = meta_s {
                if let Ok(mv) = serde_json::from_str::<Value>(&m) {
                    o.as_object_mut().unwrap().insert("meta".into(), mv);
                }
            }
            Ok(o)
        })
        .map(|r| r.filter_map(|x| x.ok()).collect())
        .unwrap_or_default();
    Ok(Json(json!({"thread": thread, "events": olaylar})))
}

async fn thread_sil(
    State(u): State<Ortak>,
    Path(id): Path<String>,
    Query(q): Query<HashMap<String, String>>,
) -> Json<Value> {
    let id = urldecode(&id);
    let kalici = q.get("kalici").map(|s| s == "1").unwrap_or(false);
    let db = u.db.lock().unwrap();
    let ok = if kalici {
        let _ = db.execute("DELETE FROM events WHERE thread_id=?1", params![id]);
        db.execute("DELETE FROM threads WHERE id=?1", params![id]).unwrap_or(0) > 0
    } else {
        db.execute(
            "UPDATE threads SET archived_at=?1 WHERE id=?2 AND archived_at IS NULL",
            params![simdi_ms(), id],
        )
        .unwrap_or(0)
            > 0
    };
    Json(json!({"ok": ok}))
}

async fn thread_geri_al(State(u): State<Ortak>, Path(id): Path<String>) -> Json<Value> {
    let id = urldecode(&id);
    let db = u.db.lock().unwrap();
    let ok = db.execute(
        "UPDATE threads SET archived_at=NULL WHERE id=?1 AND archived_at IS NOT NULL",
        params![id],
    )
    .unwrap_or(0)
        > 0;
    Json(json!({"ok": ok}))
}

async fn thread_adlandir(
    State(u): State<Ortak>,
    Path(id): Path<String>,
    Json(govde): Json<Value>,
) -> Result<Json<Value>, (StatusCode, Json<Value>)> {
    let title: String = govde.get("title").and_then(|v| v.as_str()).unwrap_or("").chars().take(80).collect();
    let db = u.db.lock().unwrap();
    let ok = db
        .execute(
            "UPDATE threads SET title=?1 WHERE id=?2",
            params![title, urldecode(&id)],
        )
        .unwrap_or(0)
        > 0;
    if ok {
        Ok(Json(json!({"ok": true})))
    } else {
        Err(hata("not_found", "thread yok", StatusCode::NOT_FOUND))
    }
}

async fn profiller(State(u): State<Ortak>) -> Json<Value> {
    let db = u.db.lock().unwrap();
    let mut stmt = db
        .prepare("SELECT id,ad,notlar,updated_at FROM profiles ORDER BY updated_at DESC")
        .unwrap();
    let satirlar: Vec<Value> = stmt
        .query_map([], |row| {
            Ok(json!({
                "id": row.get::<_, String>(0)?,
                "ad": row.get::<_, String>(1)?,
                "not": row.get::<_, String>(2)?,
                "updatedAt": row.get::<_, i64>(3)?,
            }))
        })
        .map(|r| r.filter_map(|x| x.ok()).collect())
        .unwrap_or_default();
    let sayi = satirlar.len();
    Json(json!({"count": sayi, "items": satirlar}))
}

async fn henuz_yok() -> (StatusCode, Json<Value>) {
    hata(
        "not_implemented",
        "bu yol Faz 1b'de gelecek (calls/decide/tasks)",
        StatusCode::NOT_IMPLEMENTED,
    )
}

#[tokio::main]
async fn main() {
    let port: u16 = std::env::var("PORT").ok().and_then(|s| s.parse().ok()).unwrap_or(8520);
    let havuzlar = PathBuf::from(std::env::var("SAKAI_POOLS").unwrap_or_else(|_| "pools".into()));
    let veri_yolu = std::env::var("SAKAI_DATA").unwrap_or_else(|_| "data/sakai.db".into());
    if let Some(ust) = StdPath::new(&veri_yolu).parent() {
        let _ = std::fs::create_dir_all(ust);
    }

    let saglayicilar = dizi(&json_dosya_oku(&havuzlar.join("providers.json")), "providers");
    let ham_modeller = dizi(&json_dosya_oku(&havuzlar.join("models.json")), "models");
    let tiers = json_dosya_oku(&havuzlar.join("tiers.json"));

    // tier eslemesi: eski TS davranisi (models.json ref -> tiers.tiers.<lv>.models)
    let mut tier_of: HashMap<String, String> = HashMap::new();
    if let Some(t) = tiers.get("tiers").and_then(|v| v.as_object()) {
        for (lv, grup) in t {
            if let Some(arr) = grup.get("models").and_then(|v| v.as_array()) {
                for r in arr {
                    if let Some(r) = r.as_str() {
                        tier_of.insert(r.to_string(), lv.clone());
                    }
                }
            }
        }
    }
    let modeller: Vec<Value> = ham_modeller
        .into_iter()
        .map(|m| {
            let mut m = m;
            if m.get("tier").is_none() || m.get("tier") == Some(&Value::Null) {
                if let Some(r) = m.get("ref").and_then(|v| v.as_str()).map(|s| s.to_string()) {
                    if let Some(lv) = tier_of.get(&r) {
                        m.as_object_mut()
                            .unwrap()
                            .insert("tier".into(), json!(lv));
                    }
                }
            }
            m
        })
        .collect();

    // .env yukle (Bun otomatik yuklerdi): cwd + havuzun ustu + exe'nin ustleri
    {
        let mut adaylar: Vec<PathBuf> = vec![
            PathBuf::from(".env"),
            havuzlar.parent().map(|p| p.join(".env")).unwrap_or_else(|| PathBuf::from(".env")),
        ];
        if let Ok(exe) = std::env::current_exe() {
            let mut ust = exe.parent().map(|p| p.to_path_buf());
            for _ in 0..4 {
                if let Some(d) = ust {
                    adaylar.push(d.join(".env"));
                    ust = d.parent().map(|p| p.to_path_buf());
                }
            }
        }
        for yol in adaylar {
            if let Ok(icerik) = std::fs::read_to_string(&yol) {
                for satir in icerik.lines() {
                    let satir = satir.trim();
                    if satir.is_empty() || satir.starts_with('#') { continue; }
                    if let Some((k, v)) = satir.split_once('=') {
                        let k = k.trim().trim_start_matches("export ").trim();
                        let mut v = v.trim().to_string();
                        if v.len() >= 2 && ((v.starts_with('"') && v.ends_with('"')) || (v.starts_with('\'') && v.ends_with('\''))) {
                            v = v[1..v.len() - 1].to_string();
                        }
                        if !k.is_empty() && std::env::var(k).is_err() {
                            std::env::set_var(k, v);
                        }
                    }
                }
            }
        }
    }

    let anahtarlar: HashMap<String, String> = json_dosya_oku(&havuzlar.join("keys.json"))
        .get("keys")
        .and_then(|v| v.as_object())
        .map(|o| {
            o.iter()
                .filter_map(|(k, v)| v.as_str().map(|s| (k.clone(), s.to_string())))
                .collect()
        })
        .unwrap_or_default();

    let db = Connection::open(&veri_yolu).expect("veritabani acilamadi");
    sema_kur(&db);

    let uygulama = Uygulama {
        araclar: dizi(&json_dosya_oku(&havuzlar.join("tools.json")), "tools"),
        gorevler: dizi(&json_dosya_oku(&havuzlar.join("tasks.json")), "tasks"),
        workflows: dizi(&json_dosya_oku(&havuzlar.join("workflows.json")), "workflows"),
        agents: dizi(&json_dosya_oku(&havuzlar.join("agents.json")), "agents"),
        swarms: dizi(&json_dosya_oku(&havuzlar.join("swarms.json")), "swarms"),
        amaclar: Mutex::new(json_dosya_oku(&havuzlar.join("purposes.json"))),
        havuzlar: havuzlar.clone(),
        saglayicilar: Mutex::new(saglayicilar),
        modeller: Mutex::new({
            let n = modeller.len();
            println!("havuz: {} | model: {n}", havuzlar.display());
            modeller
        }),
        tiers: Mutex::new(tiers),
        anahtarlar: Mutex::new(anahtarlar),
        medya_bellek: Mutex::new(HashMap::new()),
        db: Mutex::new(db),
    };
    let ortak: Ortak = Arc::new(uygulama);

    let app = Router::new()
        .route("/health", get(health))
        .route("/sakai/v1/models", get(modeller_handler))
        .route("/sakai/v1/calls", post(cagri::cagri))
        .route("/sakai/v1/decide", post(cagri::karar_handler))
        .route("/sakai/v1/tiers", get(tierlar))
        .route("/sakai/v1/purposes", get(amaclar_oku).post(cagri::amaclar_kaydet))
        .route("/sakai/v1/providers", get(saglayicilar_handler).post(cagri::saglayici_kaydet))
        .route("/sakai/v1/providers/test", post(cagri::saglayici_test))
        .route("/sakai/v1/providers/{id}/test", post(cagri::saglayici_test_id))
        .route("/sakai/v1/providers/{id}", axum::routing::delete(cagri::saglayici_sil))
        .route("/sakai/v1/pools/{tur}", get(havuz_liste))
        .route("/sakai/v1/pools/{tur}/{id}", get(havuz_tek))
        .route("/sakai/v1/profiles", get(profiller).post(cagri::profil_kaydet))
        .route("/sakai/v1/profiles/{id}", axum::routing::delete(cagri::profil_sil))
        .route("/sakai/v1/threads", get(thread_liste).post(thread_olustur))
        .route("/sakai/v1/threads/import", post(cagri::thread_ice_aktar))
        .route("/sakai/v1/threads/{id}", get(thread_get).patch(thread_adlandir).delete(thread_sil))
        .route("/sakai/v1/threads/{id}/restore", post(thread_geri_al))
        .route("/sakai/v1/tasks/{ad}", post(cagri::gorev_handler))
        .layer(CorsLayer::permissive())
        .with_state(ortak);

    let adres = format!("127.0.0.1:{port}");
    let dinle = tokio::net::TcpListener::bind(&adres).await.expect("port acilamadi");
    println!("sakai dinliyor: http://{adres}");
    axum::serve(dinle, app).await.expect("sunucu durdu");
}
