// cagri.rs - eski pipeline + adapter-openai + tasks + tools + gateway cagri mantigi (Rust)
// Notlar:
// - Su an yalniz "openai" adaptoru (pools'taki nvidia + go ikisi de openai).
//   anthropic/google adaptorleri Faz 1c'de gelecek.
// - Medya modalite yardimcilari (tiers.modality) Faz 1c'de gelecek; medya bloklari
//   simdilik dogrudan modele gider.

use axum::{
    body::Body,
    extract::{Path, State},
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use bytes::Bytes;
use futures_util::{StreamExt, TryStreamExt};
use rusqlite::{params, Connection};
use serde_json::{json, Map, Value};
use std::{collections::{HashMap, HashSet}, time::Duration};

use crate::{simdi_ms, Ortak, Uygulama};

// ---------- hata ----------

#[derive(Debug, Clone)]
pub struct Hata {
    pub code: String,
    pub message: String,
    pub provider: Option<String>,
}

impl Hata {
    fn yeni(code: &str, message: impl Into<String>) -> Self {
        Self { code: code.into(), message: message.into(), provider: None }
    }
    fn saglayicili(code: &str, message: impl Into<String>, provider: &str) -> Self {
        Self { code: code.into(), message: message.into(), provider: Some(provider.into()) }
    }
    fn json(&self) -> Value {
        let mut o = json!({"code": self.code, "message": self.message});
        if let Some(p) = &self.provider {
            o.as_object_mut().unwrap().insert("provider".into(), json!(p));
        }
        o
    }
}

type Sonuc<T> = Result<T, Hata>;

// ---------- kucuk yardimcilar ----------

fn s(v: &Value) -> String { v.as_str().unwrap_or("").to_string() }
fn arr(v: &Value) -> Vec<Value> {
    v.as_array().cloned().unwrap_or_default()
}
fn num(v: &Value) -> i64 { v.as_i64().or_else(|| v.as_f64().map(|f| f as i64)).unwrap_or(0) }

fn modeller(u: &Uygulama) -> Vec<Value> { u.modeller.lock().unwrap().clone() }
fn saglayicilar(u: &Uygulama) -> Vec<Value> { u.saglayicilar.lock().unwrap().clone() }

fn anahtar_bul(u: &Uygulama, key_env: &str) -> String {
    if let Ok(v) = std::env::var(key_env) {
        if !v.is_empty() { return v; }
    }
    u.anahtarlar.lock().unwrap().get(key_env).cloned().unwrap_or_default()
}

fn metin_birlestir(content: &[Value]) -> String {
    content.iter()
        .filter(|b| b.get("type").and_then(|v| v.as_str()) == Some("text"))
        .map(|b| s(b.get("text").unwrap_or(&Value::Null)))
        .collect()
}

fn tool_calls_of(content: &[Value]) -> Vec<Value> {
    content.iter().filter(|b| b.get("type").and_then(|v| v.as_str()) == Some("toolCall")).cloned().collect()
}

fn think_temizle(metin: &str) -> String {
    // <think...>...</think> bloklarini ve artik etiketleri sok (TS regex karsiligi)
    fn bul(hay: &[u8], needle: &[u8], from: usize) -> Option<usize> {
        if needle.len() > hay.len() || from > hay.len() - needle.len() { return None; }
        (from..=hay.len() - needle.len()).find(|&i| hay[i..i + needle.len()].eq_ignore_ascii_case(needle))
    }
    let b = metin.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if let Some(j) = bul(b, b"<think", i) {
            out.extend_from_slice(&b[i..j]);
            // acilis etiketinin sonunu bul
            let mut k = j;
            while k < b.len() && b[k] != b'>' { k += 1; }
            if k >= b.len() { break; }
            match bul(b, b"</think", k + 1) {
                Some(c) => {
                    let mut d = c;
                    while d < b.len() && b[d] != b'>' { d += 1; }
                    i = if d < b.len() { d + 1 } else { b.len() };
                }
                None => { i = b.len(); }
            }
        } else {
            out.extend_from_slice(&b[i..]);
            break;
        }
    }
    // artik etiketler
    let mut t = String::from_utf8_lossy(&out).into_owned();
    loop {
        let lb = t.to_lowercase();
        if let Some(j) = lb.find("<think") {
            if let Some(k) = t[j..].find('>') { t.replace_range(j..j + k + 1, ""); continue; }
        }
        if let Some(j) = lb.find("</think") {
            if let Some(k) = t[j..].find('>') { t.replace_range(j..j + k + 1, ""); continue; }
        }
        break;
    }
    t.trim().to_string()
}

fn url_birles(base: &str, yol: &str) -> String {
    let b = base.trim_end_matches('/');
    if yol.starts_with('/') { format!("{b}{yol}") } else { format!("{b}/{yol}") }
}

fn data_url(url: &str) -> Option<(String, String)> {
    if !url.starts_with("data:") { return None; }
    let virgul = url.find(',')?;
    let head = &url[..virgul];
    let media = head.split(';').next().unwrap_or("application/octet-stream");
    let mt = media.split(':').nth(1).unwrap_or("application/octet-stream");
    Some((mt.to_string(), url[virgul + 1..].to_string()))
}

fn yuzde_kodla(t: &str) -> String {
    let mut o = String::new();
    for b in t.bytes() {
        let c = b as char;
        if c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | '!' | '~' | '*' | '\'' | '(' | ')') {
            o.push(c);
        } else {
            o.push_str(&format!("%{b:02X}"));
        }
    }
    o
}

fn iso_zaman(ms: i64) -> String {
    let sn = ms.div_euclid(1000);
    let gun = sn.div_euclid(86400);
    let kalan = sn.rem_euclid(86400);
    let (sa, dk, s2) = (kalan / 3600, (kalan % 3600) / 60, kalan % 60);
    // Howard Hinnant civil_from_days
    let z = gun + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = (z - era * 146097) as i64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let yy = if m <= 2 { y + 1 } else { y };
    format!("{yy:04}-{m:02}-{d:02}T{sa:02}:{dk:02}:{s2:02}.{:03}Z", ms.rem_euclid(1000))
}

// ---------- dogrulama + secim ----------

const BLOK_TURLERI: [&str; 6] = ["text", "image", "audio", "video", "file", "toolCall"];

fn dogrula(req: &Value) -> Option<Hata> {
    if s(req.get("version").unwrap_or(&Value::Null)) != "v1" {
        return Some(Hata::yeni("bad_request", "version v1 olmali"));
    }
    let msjlar = match req.get("messages").and_then(|v| v.as_array()) {
        Some(a) if !a.is_empty() => a.clone(),
        _ => return Some(Hata::yeni("bad_request", "messages bos olamaz")),
    };
    for m in &msjlar {
        let content = match m.get("content").and_then(|v| v.as_array()) {
            Some(c) => c,
            None => return Some(Hata::yeni("bad_request", "content dizi olmali")),
        };
        let rol = s(m.get("role").unwrap_or(&Value::Null));
        if rol == "tool" && s(m.get("callId").unwrap_or(&Value::Null)).is_empty() {
            return Some(Hata::yeni("bad_request", "tool mesaji callId ister"));
        }
        for b in content {
            let t = s(b.get("type").unwrap_or(&Value::Null));
            if !BLOK_TURLERI.contains(&t.as_str()) {
                return Some(Hata::yeni("bad_request", format!("bilinmeyen blok: {t}")));
            }
            if t == "toolCall" && rol != "assistant" {
                return Some(Hata::yeni("bad_request", "toolCall yalniz assistant icinde olur"));
            }
        }
    }
    None
}

#[derive(Clone)]
struct Secim {
    provider_id: String,
    adapter: String,
    base_url: String,
    key_env: String,
    headers: Map<String, Value>,
    options: Map<String, Value>,
    alias: String,
    native: String,
    caps: Vec<String>,
    tags: Vec<String>,
    tier: Option<String>,
    limits: Value,
}

fn caps_of(m: &Value) -> Vec<String> {
    arr(m.get("caps").unwrap_or(&Value::Null)).iter().map(|v| s(v)).collect()
}
fn tags_of(m: &Value) -> Vec<String> {
    arr(m.get("tags").unwrap_or(&Value::Null)).iter().map(|v| s(v)).collect()
}

fn secim_olustur(u: &Uygulama, model: &Value) -> Option<Secim> {
    let pid = s(model.get("provider").unwrap_or(&Value::Null));
    let sag = saglayicilar(u).into_iter().find(|p| s(p.get("id").unwrap_or(&Value::Null)) == pid)?;
    Some(Secim {
        provider_id: pid,
        adapter: s(sag.get("adapter").unwrap_or(&Value::Null)),
        base_url: s(sag.get("baseUrl").unwrap_or(&Value::Null)),
        key_env: s(sag.get("keyEnv").unwrap_or(&Value::Null)),
        headers: sag.get("headers").and_then(|v| v.as_object()).cloned().unwrap_or_default(),
        options: sag.get("options").and_then(|v| v.as_object()).cloned().unwrap_or_default(),
        alias: s(model.get("ref").unwrap_or(&Value::Null)),
        native: s(model.get("native").unwrap_or(&Value::Null)),
        caps: caps_of(model),
        tags: tags_of(model),
        tier: model.get("tier").and_then(|v| v.as_str()).map(|x| x.to_string()),
        limits: model.get("limits").cloned().unwrap_or(Value::Null),
    })
}

fn etiket_of(req: &Value) -> String {
    let mut metin = String::new();
    if let Some(msjlar) = req.get("messages").and_then(|v| v.as_array()) {
        for m in msjlar {
            if let Some(content) = m.get("content").and_then(|v| v.as_array()) {
                for b in content {
                    let t = s(b.get("type").unwrap_or(&Value::Null));
                    if t == "text" {
                        metin.push_str(&s(b.get("text").unwrap_or(&Value::Null)));
                        metin.push('\n');
                    } else if t != "toolCall" {
                        return "vision".into();
                    }
                }
            }
        }
    }
    if req.get("tools").and_then(|v| v.as_array()).map(|a| !a.is_empty()).unwrap_or(false) {
        return "tools".into();
    }
    let kucuk = metin.to_lowercase();
    const CODE_WORDS: [&str; 6] = ["```", " kod", "fonksiyon", "function", "script", "hata"];
    const HEAVY_WORDS: [&str; 5] = ["mimari", "analiz", "refactor", "plan", "tasarim"];
    if CODE_WORDS.iter().any(|w| kucuk.contains(w)) || kucuk.contains("bug") || kucuk.contains("class") {
        return "code".into();
    }
    if metin.len() > 6000 { return "long".into(); }
    if HEAVY_WORDS.iter().any(|w| kucuk.contains(w)) || kucuk.contains("optimiz") {
        return "strong".into();
    }
    "fast".into()
}

fn hedef_sec(u: &Uygulama, req: &Value) -> Sonuc<Secim> {
    let ad = s(req.get("target").unwrap_or(&Value::Null));
    let ad = if ad.is_empty() { "auto".to_string() } else { ad };
    let tum_modeller = modeller(u);
    if ad != "auto" {
        if let Some(m) = tum_modeller.iter().find(|m| s(m.get("ref").unwrap_or(&Value::Null)) == ad) {
            if let Some(sec) = secim_olustur(u, m) { return Ok(sec); }
        }
        return Err(Hata::yeni("not_found", format!("hedef yok: {ad}")));
    }
    // auto: pick
    let mut need: Vec<String> = vec!["text".into()];
    if req.get("stream").and_then(|v| v.as_bool()) == Some(true) { need.push("stream".into()); }
    if req.get("tools").and_then(|v| v.as_array()).map(|a| !a.is_empty()).unwrap_or(false) { need.push("tools".into()); }
    if let Some(msjlar) = req.get("messages").and_then(|v| v.as_array()) {
        for m in msjlar {
            if let Some(content) = m.get("content").and_then(|v| v.as_array()) {
                for b in content {
                    let t = s(b.get("type").unwrap_or(&Value::Null));
                    if t != "text" && t != "toolCall" && !need.contains(&t) { need.push(t); }
                }
            }
        }
    }
    let reasoning = req.get("reasoning").cloned().unwrap_or(Value::Null);
    let enabled: Vec<String> = arr(reasoning.get("enabled").unwrap_or(&Value::Null)).iter().map(|v| s(v)).collect();
    let tier_istek = reasoning.get("tier").and_then(|v| v.as_str()).map(|x| x.to_string());

    let mut uygun: Vec<Value> = tum_modeller.into_iter().filter(|m| {
        let caps = caps_of(m);
        need.iter().all(|c| caps.contains(c))
            && (enabled.is_empty() || enabled.contains(&s(m.get("ref").unwrap_or(&Value::Null))))
    }).collect();
    if uygun.is_empty() {
        return Err(Hata::yeni("unsupported", format!("bu istek icin model yok: {}", need.join(", "))));
    }
    if let Some(tier) = &tier_istek {
        if tier != "auto" {
            let grup: Vec<Value> = uygun.iter().filter(|m| m.get("tier").and_then(|v| v.as_str()) == Some(tier.as_str())).cloned().collect();
            if !grup.is_empty() {
                uygun = grup;
            } else if uygun.iter().any(|m| m.get("tier").is_some()) {
                return Err(Hata::yeni("unsupported", format!("bu siklette acik model yok: {tier}")));
            }
        }
    }
    let ilk_tag = etiket_of(req);
    for t in [ilk_tag, "strong".into(), "long".into(), "fast".into()] {
        if let Some(m) = uygun.iter().find(|m| tags_of(m).contains(&t)) {
            if let Some(sec) = secim_olustur(u, m) { return Ok(sec); }
        }
    }
    let m = uygun.into_iter().next().unwrap();
    secim_olustur(u, &m).ok_or_else(|| Hata::yeni("internal", "hedef saglayici yok"))
}

// ---------- OpenAI adaptoru ----------

fn media_style(sec: &Secim) -> (Option<String>, Option<String>) {
    let media = sec.options.get("media").and_then(|v| v.as_object());
    let al = |k: &str| media.and_then(|m| m.get(k)).and_then(|v| v.as_str()).filter(|x| !x.is_empty()).map(|x| x.to_string());
    (al("audio"), al("video"))
}

fn supports_openai(req: &Value, sec: &Secim) -> Option<Hata> {
    let (audio_stil, video_stil) = media_style(sec);
    let mut need: Vec<String> = vec!["text".into()];
    if req.get("stream").and_then(|v| v.as_bool()) == Some(true) { need.push("stream".into()); }
    if req.get("tools").and_then(|v| v.as_array()).map(|a| !a.is_empty()).unwrap_or(false) { need.push("tools".into()); }
    if let Some(msjlar) = req.get("messages").and_then(|v| v.as_array()) {
        for m in msjlar {
            if let Some(content) = m.get("content").and_then(|v| v.as_array()) {
                for b in content {
                    match s(b.get("type").unwrap_or(&Value::Null)).as_str() {
                        "image" => need.push("image".into()),
                        "audio" => {
                            let url = s(b.get("url").unwrap_or(&Value::Null));
                            if audio_stil.is_none() && data_url(&url).is_none() {
                                return Some(Hata::yeni("unsupported", "openai url ses almaz, base64 gerekir"));
                            }
                            need.push("audio".into());
                        }
                        "video" => {
                            if video_stil.is_none() {
                                return Some(Hata::yeni("unsupported", "bu saglayici video almaz"));
                            }
                            need.push("video".into());
                        }
                        "file" => return Some(Hata::yeni("unsupported", "openai chat dosya almaz")),
                        _ => {}
                    }
                }
            }
        }
    }
    if let Some(eksik) = need.iter().find(|c| !sec.caps.contains(c)) {
        return Some(Hata::yeni("unsupported", format!("model yetmez: {eksik}")));
    }
    None
}

fn blok_icerik(blocks: &[Value], sec: &Secim) -> Value {
    let (audio_stil, video_stil) = media_style(sec);
    if blocks.iter().all(|b| s(b.get("type").unwrap_or(&Value::Null)) == "text") {
        return json!(metin_birlestir(blocks));
    }
    let mut out: Vec<Value> = Vec::new();
    for b in blocks {
        match s(b.get("type").unwrap_or(&Value::Null)).as_str() {
            "text" => out.push(json!({"type": "text", "text": s(b.get("text").unwrap_or(&Value::Null))})),
            "image" => out.push(json!({"type": "image_url", "image_url": {"url": s(b.get("url").unwrap_or(&Value::Null))}})),
            "audio" => {
                let url = s(b.get("url").unwrap_or(&Value::Null));
                if let Some(dir) = &audio_stil {
                    out.push(json!({"type": dir, dir: {"url": url}}));
                } else if let Some((mt, data)) = data_url(&url) {
                    let fmt = mt.split('/').nth(1).unwrap_or("wav").trim_start_matches("x-").to_string();
                    out.push(json!({"type": "input_audio", "input_audio": {"data": data, "format": fmt}}));
                }
            }
            "video" => {
                if let Some(dir) = &video_stil {
                    out.push(json!({"type": dir, dir: {"url": s(b.get("url").unwrap_or(&Value::Null))}}));
                }
            }
            _ => {}
        }
    }
    Value::Array(out)
}

fn openai_mesajlar(req: &Value, sec: &Secim) -> Vec<Value> {
    let mut out: Vec<Value> = Vec::new();
    let instr = s(req.get("instructions").unwrap_or(&Value::Null));
    if !instr.is_empty() {
        out.push(json!({"role": "system", "content": instr}));
    }
    if let Some(msjlar) = req.get("messages").and_then(|v| v.as_array()) {
        for m in msjlar {
            let rol = s(m.get("role").unwrap_or(&Value::Null));
            let content = arr(m.get("content").unwrap_or(&Value::Null)).clone();
            if rol == "tool" {
                out.push(json!({
                    "role": "tool",
                    "tool_call_id": s(m.get("callId").unwrap_or(&Value::Null)),
                    "content": metin_birlestir(&content),
                }));
                continue;
            }
            if rol == "assistant" {
                let calls = tool_calls_of(&content);
                let body = metin_birlestir(&content);
                let mut msg = json!({
                    "role": "assistant",
                    "content": if !body.is_empty() || calls.is_empty() { json!(body) } else { Value::Null },
                });
                if !calls.is_empty() {
                    msg.as_object_mut().unwrap().insert("tool_calls".into(), Value::Array(calls.iter().map(|c| {
                        json!({
                            "id": s(c.get("id").unwrap_or(&Value::Null)),
                            "type": "function",
                            "function": {
                                "name": s(c.get("name").unwrap_or(&Value::Null)),
                                "arguments": c.get("args").cloned().unwrap_or(json!({})).to_string(),
                            },
                        })
                    }).collect()));
                }
                out.push(msg);
                continue;
            }
            out.push(json!({"role": "user", "content": blok_icerik(&content, sec)}));
        }
    }
    out
}

fn openai_build(req: &Value, sec: &Secim, session: &str, anahtar: &str) -> (String, Vec<(String, String)>, Value) {
    let mut body = Map::new();
    body.insert("model".into(), json!(sec.native));
    body.insert("messages".into(), Value::Array(openai_mesajlar(req, sec)));
    if let Some(p) = req.get("params") {
        if let Some(v) = p.get("temperature") { body.insert("temperature".into(), v.clone()); }
        if let Some(v) = p.get("topP") { body.insert("top_p".into(), v.clone()); }
        let max_out = p.get("maxOutput").cloned().or_else(|| sec.limits.get("output").cloned());
        if let Some(v) = max_out { body.insert("max_tokens".into(), v); }
        if let Some(v) = p.get("stop") {
            if v.as_array().map(|a| !a.is_empty()).unwrap_or(false) { body.insert("stop".into(), v.clone()); }
        }
        if let Some(v) = p.get("seed") { body.insert("seed".into(), v.clone()); }
    }
    if req.get("stream").and_then(|v| v.as_bool()) == Some(true) {
        body.insert("stream".into(), json!(true));
    }
    if let Some(tools) = req.get("tools").and_then(|v| v.as_array()) {
        if !tools.is_empty() {
            body.insert("tools".into(), Value::Array(tools.iter().map(|t| json!({
                "type": "function",
                "function": {
                    "name": s(t.get("name").unwrap_or(&Value::Null)),
                    "description": s(t.get("description").unwrap_or(&Value::Null)),
                    "parameters": t.get("parameters").cloned().unwrap_or(json!({})),
                },
            })).collect()));
        }
    }
    if let Some(tc) = req.get("toolChoice") {
        if !tc.is_null() {
            let v = if tc.as_str() == Some("auto") || tc.as_str() == Some("none") {
                tc.clone()
            } else {
                json!({"type": "function", "function": {"name": s(tc.get("name").unwrap_or(&Value::Null))}})
            };
            body.insert("tool_choice".into(), v);
        }
    }
    let mut headers: Vec<(String, String)> = vec![
        ("Content-Type".into(), "application/json".into()),
        ("Authorization".into(), format!("Bearer {anahtar}")),
    ];
    for (k, v) in &sec.headers {
        if let Some(vs) = v.as_str() { headers.push((k.clone(), vs.to_string())); }
    }
    let session_header = sec.options.get("sessionHeader").and_then(|v| v.as_str()).unwrap_or("").to_string();
    if !session_header.is_empty() && !session.is_empty() {
        headers.push((session_header, session.to_string()));
    }
    (url_birles(&sec.base_url, "/chat/completions"), headers, Value::Object(body))
}

fn map_finish(v: &str) -> String {
    match v {
        "length" => "length".into(),
        "tool_calls" | "function_call" => "tool".into(),
        "content_filter" => "content_filter".into(),
        _ => "stop".into(),
    }
}

fn openai_parse(raw: &Value, sec: &Secim) -> Value {
    let choice = arr(raw.get("choices").unwrap_or(&Value::Null)).first().cloned().unwrap_or(Value::Null);
    let msg = choice.get("message").cloned().unwrap_or(Value::Null);
    let mut content: Vec<Value> = Vec::new();
    let body = s(msg.get("content").unwrap_or(&Value::Null));
    if !body.is_empty() { content.push(json!({"type": "text", "text": body})); }
    for tc in arr(msg.get("tool_calls").unwrap_or(&Value::Null)) {
        let f = tc.get("function").cloned().unwrap_or(Value::Null);
        let args_s = s(f.get("arguments").unwrap_or(&Value::Null));
        let args: Value = serde_json::from_str(&args_s).unwrap_or(json!({}));
        content.push(json!({
            "type": "toolCall",
            "id": s(tc.get("id").unwrap_or(&Value::Null)),
            "name": s(f.get("name").unwrap_or(&Value::Null)),
            "args": args,
        }));
    }
    let usage = raw.get("usage").cloned().unwrap_or(Value::Null);
    json!({
        "id": s(raw.get("id").unwrap_or(&Value::Null)),
        "provider": sec.provider_id,
        "native": sec.native,
        "content": content,
        "finish": map_finish(&s(choice.get("finish_reason").unwrap_or(&Value::Null))),
        "usage": {"input": num(usage.get("prompt_tokens").unwrap_or(&Value::Null)), "output": num(usage.get("completion_tokens").unwrap_or(&Value::Null))},
    })
}

fn openai_hata(status: u16, body: &Value, provider: &str) -> Hata {
    let inner = body.get("error").cloned().unwrap_or(Value::Null);
    let mut mesaj = s(inner.get("message").unwrap_or(&Value::Null));
    if mesaj.is_empty() { mesaj = s(body.get("message").unwrap_or(&Value::Null)); }
    if mesaj.is_empty() { mesaj = format!("HTTP {status}"); }
    let code = match status {
        400 | 422 => "bad_request",
        401 | 403 => "auth",
        404 => "not_found",
        408 | 504 => "timeout",
        429 => "rate",
        _ => "upstream",
    };
    Hata::saglayicili(code, mesaj, provider)
}

// akis durumu
struct AkisDurum {
    finish: Option<String>,
    usage_in: i64,
    usage_out: i64,
    tools: HashMap<i64, (String, String)>,
    blocks: HashMap<i64, String>,
    ended: bool,
}

impl AkisDurum {
    fn yeni() -> Self { Self { finish: None, usage_in: 0, usage_out: 0, tools: HashMap::new(), blocks: HashMap::new(), ended: false } }
}

fn akis_kapat(d: &mut AkisDurum) -> Vec<Value> {
    if d.ended { return vec![]; }
    d.ended = true;
    let mut out: Vec<Value> = Vec::new();
    let mut idx: Vec<i64> = d.tools.keys().cloned().collect();
    idx.sort();
    for i in idx {
        out.push(json!({"type": "tool", "phase": "end", "index": i}));
    }
    out.push(json!({
        "type": "done",
        "finish": d.finish.clone().unwrap_or_else(|| "stop".into()),
        "usage": {"input": d.usage_in, "output": d.usage_out},
    }));
    out
}

fn openai_parse_event(line: &str, d: &mut AkisDurum) -> Vec<Value> {
    let t = line.trim();
    if t.is_empty() || t.starts_with(':') { return vec![]; }
    let data = if let Some(rest) = t.strip_prefix("data:") { rest.trim() } else { t };
    if data == "[DONE]" { return akis_kapat(d); }
    let raw: Value = match serde_json::from_str(data) { Ok(v) => v, Err(_) => return vec![] };
    let mut out: Vec<Value> = Vec::new();
    let choice = arr(raw.get("choices").unwrap_or(&Value::Null)).first().cloned().unwrap_or(Value::Null);
    let delta = choice.get("delta").cloned().unwrap_or(Value::Null);
    let piece = s(delta.get("content").unwrap_or(&Value::Null));
    if !piece.is_empty() { out.push(json!({"type": "text", "text": piece})); }
    for tc in arr(delta.get("tool_calls").unwrap_or(&Value::Null)) {
        let index = num(tc.get("index").unwrap_or(&Value::Null));
        let f = tc.get("function").cloned().unwrap_or(Value::Null);
        let id = s(tc.get("id").unwrap_or(&Value::Null));
        let name = s(f.get("name").unwrap_or(&Value::Null));
        let mut slot_var = d.tools.contains_key(&index);
        if !slot_var && (!id.is_empty() || !name.is_empty()) {
            d.tools.insert(index, (id.clone(), name.clone()));
            slot_var = true;
            out.push(json!({"type": "tool", "phase": "start", "index": index, "id": id, "name": name}));
        }
        let chunk = s(f.get("arguments").unwrap_or(&Value::Null));
        if !chunk.is_empty() && slot_var {
            out.push(json!({"type": "tool", "phase": "args", "index": index, "text": chunk}));
        }
    }
    if let Some(fin) = choice.get("finish_reason").and_then(|v| v.as_str()) {
        if !fin.is_empty() { d.finish = Some(map_finish(fin)); }
    }
    let usage = raw.get("usage").cloned().unwrap_or(Value::Null);
    if usage.get("prompt_tokens").is_some() {
        d.usage_in = num(usage.get("prompt_tokens").unwrap_or(&Value::Null));
        d.usage_out = num(usage.get("completion_tokens").unwrap_or(&Value::Null));
    }
    out
}

// ---------- coklu adaptor (openai / anthropic / google) ----------

fn adapter_build(req: &Value, sec: &Secim, session: &str, anahtar: &str) -> (String, Vec<(String, String)>, Value) {
    match sec.adapter.as_str() {
        "anthropic" => anthropic_build(req, sec, anahtar),
        "google" => google_build(req, sec, anahtar),
        _ => openai_build(req, sec, session, anahtar),
    }
}

fn adapter_parse(raw: &Value, sec: &Secim) -> Value {
    match sec.adapter.as_str() {
        "anthropic" => anthropic_parse(raw, sec),
        "google" => google_parse(raw, sec),
        _ => openai_parse(raw, sec),
    }
}

fn adapter_hata(status: u16, body: &Value, sec: &Secim) -> Hata {
    match sec.adapter.as_str() {
        "anthropic" => anthropic_hata(status, body, &sec.provider_id),
        "google" => google_hata(status, body, &sec.provider_id),
        _ => openai_hata(status, body, &sec.provider_id),
    }
}

fn adapter_supports(req: &Value, sec: &Secim) -> Option<Hata> {
    match sec.adapter.as_str() {
        "anthropic" => anthropic_supports(req, sec),
        "google" => google_supports(req, sec),
        _ => openai_supports_yedek(req, sec),
    }
}

fn openai_supports_yedek(req: &Value, sec: &Secim) -> Option<Hata> { supports_openai(req, sec) }

fn adapter_parse_event(line: &str, sec: &Secim, d: &mut AkisDurum) -> Vec<Value> {
    match sec.adapter.as_str() {
        "anthropic" => anthropic_parse_event(line, d),
        "google" => google_parse_event(line, d),
        _ => openai_parse_event(line, d),
    }
}

// --- anthropic ---

fn anthropic_blocks(blocks: &[Value]) -> Vec<Value> {
    let mut out: Vec<Value> = Vec::new();
    for b in blocks {
        match s(b.get("type").unwrap_or(&Value::Null)).as_str() {
            "text" => out.push(json!({"type": "text", "text": s(b.get("text").unwrap_or(&Value::Null))})),
            "image" => {
                let url = s(b.get("url").unwrap_or(&Value::Null));
                if url.starts_with("data:") {
                    if let Some(virgul) = url.find(',') {
                        let head = &url[..virgul];
                        let mt = head.split(';').next().and_then(|h| h.split(':').nth(1)).unwrap_or("image/jpeg");
                        out.push(json!({"type": "image", "source": {"type": "base64", "media_type": mt, "data": &url[virgul + 1..]}}));
                    } else {
                        out.push(json!({"type": "image", "source": {"type": "url", "url": url}}));
                    }
                } else {
                    out.push(json!({"type": "image", "source": {"type": "url", "url": url}}));
                }
            }
            _ => {}
        }
    }
    out
}

fn anthropic_build(req: &Value, sec: &Secim, anahtar: &str) -> (String, Vec<(String, String)>, Value) {
    fn push_fn(list: &mut Vec<Value>, role: &str, blocks: Vec<Value>) {
        if blocks.is_empty() { return; }
        if let Some(last) = list.last_mut() {
            if last.get("role").and_then(|v| v.as_str()) == Some(role) {
                if let Some(c) = last.get_mut("content").and_then(|v| v.as_array_mut()) {
                    c.extend(blocks);
                    return;
                }
            }
        }
        list.push(json!({"role": role, "content": blocks}));
    }
    let mut messages: Vec<Value> = Vec::new();
    if let Some(msjlar) = req.get("messages").and_then(|v| v.as_array()) {
        for m in msjlar {
            let rol = s(m.get("role").unwrap_or(&Value::Null));
            let content = arr(m.get("content").unwrap_or(&Value::Null));
            if rol == "tool" {
                push_fn(&mut messages, "user", vec![json!({
                    "type": "tool_result",
                    "tool_use_id": s(m.get("callId").unwrap_or(&Value::Null)),
                    "content": metin_birlestir(&content),
                })]);
            } else if rol == "assistant" {
                let mut blocks = anthropic_blocks(&content);
                for c in tool_calls_of(&content) {
                    let args = c.get("args").filter(|v| v.is_object()).cloned().unwrap_or(json!({}));
                    blocks.push(json!({
                        "type": "tool_use",
                        "id": s(c.get("id").unwrap_or(&Value::Null)),
                        "name": s(c.get("name").unwrap_or(&Value::Null)),
                        "input": args,
                    }));
                }
                push_fn(&mut messages, "assistant", blocks);
            } else {
                push_fn(&mut messages, "user", anthropic_blocks(&content));
            }
        }
    }
    let p = req.get("params").cloned().unwrap_or(Value::Null);
    let max_tokens = p.get("maxOutput").cloned()
        .or_else(|| sec.limits.get("output").cloned())
        .unwrap_or(json!(4096));
    let mut body = json!({"model": sec.native, "max_tokens": max_tokens, "messages": messages});
    let instr = s(req.get("instructions").unwrap_or(&Value::Null));
    if !instr.is_empty() { body.as_object_mut().unwrap().insert("system".into(), json!(instr)); }
    if req.get("stream").and_then(|v| v.as_bool()) == Some(true) {
        body.as_object_mut().unwrap().insert("stream".into(), json!(true));
    }
    if let Some(tools) = req.get("tools").and_then(|v| v.as_array()) {
        if !tools.is_empty() {
            body.as_object_mut().unwrap().insert("tools".into(), Value::Array(tools.iter().map(|t| json!({
                "name": s(t.get("name").unwrap_or(&Value::Null)),
                "description": s(t.get("description").unwrap_or(&Value::Null)),
                "input_schema": t.get("parameters").cloned().unwrap_or(json!({})),
            })).collect()));
        }
    }
    if let Some(tc) = req.get("toolChoice") {
        if !tc.is_null() {
            let v = match tc.as_str() {
                Some("auto") => json!({"type": "auto"}),
                Some("none") => json!({"type": "none"}),
                _ => json!({"type": "tool", "name": s(tc.get("name").unwrap_or(&Value::Null))}),
            };
            body.as_object_mut().unwrap().insert("tool_choice".into(), v);
        }
    }
    if let Some(v) = p.get("temperature") { body.as_object_mut().unwrap().insert("temperature".into(), v.clone()); }
    if let Some(v) = p.get("topP") { body.as_object_mut().unwrap().insert("top_p".into(), v.clone()); }
    if let Some(v) = p.get("stop") {
        if v.as_array().map(|a| !a.is_empty()).unwrap_or(false) {
            body.as_object_mut().unwrap().insert("stop_sequences".into(), v.clone());
        }
    }
    let mut headers: Vec<(String, String)> = vec![
        ("Content-Type".into(), "application/json".into()),
        ("x-api-key".into(), anahtar.to_string()),
        ("anthropic-version".into(), "2023-06-01".into()),
    ];
    for (k, v) in &sec.headers {
        if let Some(vs) = v.as_str() { headers.push((k.clone(), vs.to_string())); }
    }
    (url_birles(&sec.base_url, "/messages"), headers, body)
}

fn anthropic_parse(raw: &Value, sec: &Secim) -> Value {
    let mut content: Vec<Value> = Vec::new();
    for item in arr(raw.get("content").unwrap_or(&Value::Null)) {
        let t = s(item.get("type").unwrap_or(&Value::Null));
        if t == "text" {
            let tx = s(item.get("text").unwrap_or(&Value::Null));
            if !tx.is_empty() { content.push(json!({"type": "text", "text": tx})); }
        } else if t == "tool_use" {
            let args = item.get("input").filter(|v| v.is_object()).cloned().unwrap_or(json!({}));
            content.push(json!({
                "type": "toolCall",
                "id": s(item.get("id").unwrap_or(&Value::Null)),
                "name": s(item.get("name").unwrap_or(&Value::Null)),
                "args": args,
            }));
        }
    }
    let usage = raw.get("usage").cloned().unwrap_or(Value::Null);
    json!({
        "id": s(raw.get("id").unwrap_or(&Value::Null)),
        "provider": sec.provider_id,
        "native": sec.native,
        "content": content,
        "finish": match s(raw.get("stop_reason").unwrap_or(&Value::Null)).as_str() {
            "max_tokens" => "length",
            "tool_use" => "tool",
            _ => "stop",
        },
        "usage": {"input": num(usage.get("input_tokens").unwrap_or(&Value::Null)), "output": num(usage.get("output_tokens").unwrap_or(&Value::Null))},
    })
}

fn anthropic_parse_event(line: &str, d: &mut AkisDurum) -> Vec<Value> {
    let t = line.trim();
    if !t.starts_with("data:") { return vec![]; }
    let data = t[5..].trim();
    if data.is_empty() || data == "[DONE]" { return vec![]; }
    let raw: Value = match serde_json::from_str(data) { Ok(v) => v, Err(_) => return vec![] };
    let typ = s(raw.get("type").unwrap_or(&Value::Null));
    let mut out: Vec<Value> = Vec::new();
    match typ.as_str() {
        "message_start" => {
            let usage = raw.get("message").and_then(|m| m.get("usage")).cloned().unwrap_or(Value::Null);
            d.usage_in = num(usage.get("input_tokens").unwrap_or(&Value::Null));
            d.usage_out = num(usage.get("output_tokens").unwrap_or(&Value::Null));
        }
        "content_block_start" => {
            let index = num(raw.get("index").unwrap_or(&Value::Null));
            let block = raw.get("content_block").cloned().unwrap_or(Value::Null);
            if s(block.get("type").unwrap_or(&Value::Null)) == "tool_use" {
                let id = s(block.get("id").unwrap_or(&Value::Null));
                let name = s(block.get("name").unwrap_or(&Value::Null));
                d.blocks.insert(index, "tool".into());
                d.tools.insert(index, (id.clone(), name.clone()));
                out.push(json!({"type": "tool", "phase": "start", "index": index, "id": id, "name": name}));
            } else {
                d.blocks.insert(index, "text".into());
            }
        }
        "content_block_delta" => {
            let index = num(raw.get("index").unwrap_or(&Value::Null));
            let delta = raw.get("delta").cloned().unwrap_or(Value::Null);
            match s(delta.get("type").unwrap_or(&Value::Null)).as_str() {
                "text_delta" => out.push(json!({"type": "text", "text": s(delta.get("text").unwrap_or(&Value::Null))})),
                "input_json_delta" => {
                    let chunk = s(delta.get("partial_json").unwrap_or(&Value::Null));
                    out.push(json!({"type": "tool", "phase": "args", "index": index, "text": chunk}));
                }
                _ => {}
            }
        }
        "content_block_stop" => {
            let index = num(raw.get("index").unwrap_or(&Value::Null));
            if d.blocks.get(&index).map(|x| x.as_str()) == Some("tool") {
                out.push(json!({"type": "tool", "phase": "end", "index": index}));
            }
        }
        "message_delta" => {
            let delta = raw.get("delta").cloned().unwrap_or(Value::Null);
            if let Some(sr) = delta.get("stop_reason").and_then(|v| v.as_str()) {
                d.finish = Some(match sr { "max_tokens" => "length".into(), "tool_use" => "tool".into(), _ => "stop".into() });
            }
            let usage = raw.get("usage").cloned().unwrap_or(Value::Null);
            if usage.get("output_tokens").is_some() {
                d.usage_out = num(usage.get("output_tokens").unwrap_or(&Value::Null));
            }
        }
        "message_stop" => {
            if !d.ended {
                d.ended = true;
                out.push(json!({
                    "type": "done",
                    "finish": d.finish.clone().unwrap_or_else(|| "stop".into()),
                    "usage": {"input": d.usage_in, "output": d.usage_out},
                }));
            }
        }
        "error" => {
            d.ended = true;
            let mesaj = raw.get("error").and_then(|e| e.get("message")).and_then(|v| v.as_str()).unwrap_or("anthropic error");
            out.push(json!({"type": "error", "error": {"code": "upstream", "message": mesaj}}));
        }
        _ => {}
    }
    out
}

fn anthropic_hata(status: u16, body: &Value, provider: &str) -> Hata {
    let mesaj = body.get("error").and_then(|e| e.get("message")).and_then(|v| v.as_str())
        .map(|x| x.to_string()).unwrap_or_else(|| format!("HTTP {status}"));
    let code = match status {
        400 | 413 => "bad_request",
        401 | 403 => "auth",
        404 => "not_found",
        429 | 529 => "rate",
        504 => "timeout",
        _ => "upstream",
    };
    Hata::saglayicili(code, mesaj, provider)
}

fn anthropic_supports(req: &Value, sec: &Secim) -> Option<Hata> {
    let mut need: Vec<String> = vec!["text".into()];
    if req.get("stream").and_then(|v| v.as_bool()) == Some(true) { need.push("stream".into()); }
    if req.get("tools").and_then(|v| v.as_array()).map(|a| !a.is_empty()).unwrap_or(false) { need.push("tools".into()); }
    if let Some(msjlar) = req.get("messages").and_then(|v| v.as_array()) {
        for m in msjlar {
            if let Some(content) = m.get("content").and_then(|v| v.as_array()) {
                for b in content {
                    match s(b.get("type").unwrap_or(&Value::Null)).as_str() {
                        "audio" | "video" | "file" => return Some(Hata::yeni("unsupported", "anthropic ses/video/dosya almaz")),
                        "image" => need.push("image".into()),
                        _ => {}
                    }
                }
            }
        }
    }
    if let Some(eksik) = need.iter().find(|c| !sec.caps.contains(c)) {
        return Some(Hata::yeni("unsupported", format!("model yetmez: {eksik}")));
    }
    None
}

// --- google ---

fn google_clean(v: &Value) -> Value {
    match v {
        Value::Array(a) => Value::Array(a.iter().map(google_clean).collect()),
        Value::Object(o) => {
            if o.contains_key("$ref") { return json!({"type": "object"}); }
            const DROP: [&str; 7] = ["$schema", "$id", "additionalProperties", "definitions", "$defs", "examples", "default"];
            let mut out = Map::new();
            for (k, val) in o {
                if DROP.contains(&k.as_str()) { continue; }
                out.insert(k.clone(), google_clean(val));
            }
            Value::Object(out)
        }
        _ => v.clone(),
    }
}

fn google_parts(blocks: &[Value]) -> Vec<Value> {
    let mut out: Vec<Value> = Vec::new();
    for b in blocks {
        let t = s(b.get("type").unwrap_or(&Value::Null));
        if t == "text" {
            out.push(json!({"text": s(b.get("text").unwrap_or(&Value::Null))}));
            continue;
        }
        if t == "toolCall" { continue; }
        let url = s(b.get("url").unwrap_or(&Value::Null));
        if let Some((mt, data)) = data_url(&url) {
            let mime = if t == "image" && mt.is_empty() { "image/jpeg".to_string() } else { mt };
            out.push(json!({"inline_data": {"mime_type": mime, "data": data}}));
        }
    }
    out
}

fn google_build(req: &Value, sec: &Secim, anahtar: &str) -> (String, Vec<(String, String)>, Value) {
    fn push_fn(list: &mut Vec<Value>, role: &str, parts: Vec<Value>) {
        if parts.is_empty() { return; }
        if let Some(last) = list.last_mut() {
            if last.get("role").and_then(|v| v.as_str()) == Some(role) {
                if let Some(p) = last.get_mut("parts").and_then(|v| v.as_array_mut()) {
                    p.extend(parts);
                    return;
                }
            }
        }
        list.push(json!({"role": role, "parts": parts}));
    }
    // id -> name haritasi (assistant toolCall'lari)
    let mut name_map: HashMap<String, String> = HashMap::new();
    if let Some(msjlar) = req.get("messages").and_then(|v| v.as_array()) {
        for m in msjlar {
            if s(m.get("role").unwrap_or(&Value::Null)) != "assistant" { continue; }
            for c in tool_calls_of(&arr(m.get("content").unwrap_or(&Value::Null))) {
                name_map.insert(s(c.get("id").unwrap_or(&Value::Null)), s(c.get("name").unwrap_or(&Value::Null)));
            }
        }
    }
    let mut contents: Vec<Value> = Vec::new();
    if let Some(msjlar) = req.get("messages").and_then(|v| v.as_array()) {
        for m in msjlar {
            let rol = s(m.get("role").unwrap_or(&Value::Null));
            let content = arr(m.get("content").unwrap_or(&Value::Null));
            if rol == "tool" {
                let cid = s(m.get("callId").unwrap_or(&Value::Null));
                let name = name_map.get(&cid).cloned().unwrap_or_else(|| "function".into());
                push_fn(&mut contents, "user", vec![json!({
                    "functionResponse": {"name": name, "response": {"result": metin_birlestir(&content)}},
                })]);
            } else if rol == "assistant" {
                let mut parts = google_parts(&content);
                for c in tool_calls_of(&content) {
                    let args = c.get("args").cloned().unwrap_or(json!({}));
                    parts.push(json!({"functionCall": {"name": s(c.get("name").unwrap_or(&Value::Null)), "args": args}}));
                }
                push_fn(&mut contents, "model", parts);
            } else {
                push_fn(&mut contents, "user", google_parts(&content));
            }
        }
    }
    let stream = req.get("stream").and_then(|v| v.as_bool()) == Some(true);
    let suffix = if stream { "streamGenerateContent?alt=sse" } else { "generateContent" };
    let mut body = json!({"contents": contents});
    let instr = s(req.get("instructions").unwrap_or(&Value::Null));
    if !instr.is_empty() {
        body.as_object_mut().unwrap().insert("systemInstruction".into(), json!({"parts": [{"text": instr}]}));
    }
    if let Some(tools) = req.get("tools").and_then(|v| v.as_array()) {
        if !tools.is_empty() {
            let decls: Vec<Value> = tools.iter().map(|t| json!({
                "name": s(t.get("name").unwrap_or(&Value::Null)),
                "description": s(t.get("description").unwrap_or(&Value::Null)),
                "parameters": google_clean(t.get("parameters").unwrap_or(&Value::Null)),
            })).collect();
            body.as_object_mut().unwrap().insert("tools".into(), json!([{"functionDeclarations": decls}]));
        }
    }
    if let Some(tc) = req.get("toolChoice") {
        if !tc.is_null() {
            let v = match tc.as_str() {
                Some("none") => json!({"functionCallingConfig": {"mode": "NONE"}}),
                Some("auto") => json!({"functionCallingConfig": {"mode": "AUTO"}}),
                _ => json!({"functionCallingConfig": {"mode": "ANY", "allowedFunctionNames": [s(tc.get("name").unwrap_or(&Value::Null))]}}),
            };
            body.as_object_mut().unwrap().insert("toolConfig".into(), v);
        }
    }
    let p = req.get("params").cloned().unwrap_or(Value::Null);
    let mut gen = Map::new();
    if let Some(v) = p.get("temperature") { gen.insert("temperature".into(), v.clone()); }
    if let Some(v) = p.get("topP") { gen.insert("topP".into(), v.clone()); }
    let max_out = p.get("maxOutput").cloned().or_else(|| sec.limits.get("output").cloned());
    if let Some(v) = max_out { gen.insert("maxOutputTokens".into(), v); }
    if let Some(v) = p.get("stop") {
        if v.as_array().map(|a| !a.is_empty()).unwrap_or(false) { gen.insert("stopSequences".into(), v.clone()); }
    }
    if let Some(v) = p.get("seed") { gen.insert("seed".into(), v.clone()); }
    if !gen.is_empty() { body.as_object_mut().unwrap().insert("generationConfig".into(), Value::Object(gen)); }
    let url = format!("{}/models/{}:{}", sec.base_url.trim_end_matches('/'), yuzde_kodla(&sec.native), suffix);
    let mut headers: Vec<(String, String)> = vec![
        ("Content-Type".into(), "application/json".into()),
        ("x-goog-api-key".into(), anahtar.to_string()),
    ];
    for (k, v) in &sec.headers {
        if let Some(vs) = v.as_str() { headers.push((k.clone(), vs.to_string())); }
    }
    (url, headers, body)
}

fn google_parse(raw: &Value, sec: &Secim) -> Value {
    let cand = arr(raw.get("candidates").unwrap_or(&Value::Null)).first().cloned().unwrap_or(Value::Null);
    let mut content: Vec<Value> = Vec::new();
    let mut index = 0usize;
    let parts = cand.get("content").and_then(|c| c.get("parts")).cloned().unwrap_or(Value::Null);
    for item in arr(&parts) {
        let tx = item.get("text").and_then(|v| v.as_str()).unwrap_or("");
        if !tx.is_empty() {
            content.push(json!({"type": "text", "text": tx}));
        } else if let Some(fc) = item.get("functionCall") {
            content.push(json!({
                "type": "toolCall",
                "id": format!("call_{index}"),
                "name": s(fc.get("name").unwrap_or(&Value::Null)),
                "args": fc.get("args").cloned().unwrap_or(json!({})),
            }));
            index += 1;
        }
    }
    let usage = raw.get("usageMetadata").cloned().unwrap_or(Value::Null);
    json!({
        "id": s(raw.get("responseId").unwrap_or(&Value::Null)),
        "provider": sec.provider_id,
        "native": sec.native,
        "content": content,
        "finish": match s(cand.get("finishReason").unwrap_or(&Value::Null)).as_str() {
            "MAX_TOKENS" => "length",
            "SAFETY" | "RECITATION" | "BLOCKLIST" => "content_filter",
            _ => "stop",
        },
        "usage": {"input": num(usage.get("promptTokenCount").unwrap_or(&Value::Null)), "output": num(usage.get("candidatesTokenCount").unwrap_or(&Value::Null))},
    })
}

fn google_parse_event(line: &str, d: &mut AkisDurum) -> Vec<Value> {
    let t = line.trim();
    if !t.starts_with("data:") { return vec![]; }
    let data = t[5..].trim();
    if data.is_empty() || data == "[DONE]" { return vec![]; }
    let raw: Value = match serde_json::from_str(data) { Ok(v) => v, Err(_) => return vec![] };
    let cand = arr(raw.get("candidates").unwrap_or(&Value::Null)).first().cloned().unwrap_or(Value::Null);
    let mut out: Vec<Value> = Vec::new();
    let parts = cand.get("content").and_then(|c| c.get("parts")).cloned().unwrap_or(Value::Null);
    for item in arr(&parts) {
        let tx = item.get("text").and_then(|v| v.as_str()).unwrap_or("");
        if !tx.is_empty() {
            out.push(json!({"type": "text", "text": tx}));
        } else if let Some(fc) = item.get("functionCall") {
            let index = d.tools.len() as i64;
            let id = format!("call_{index}");
            let name = s(fc.get("name").unwrap_or(&Value::Null));
            d.tools.insert(index, (id.clone(), name.clone()));
            out.push(json!({"type": "tool", "phase": "start", "index": index, "id": id, "name": name}));
            let args = fc.get("args").cloned().unwrap_or(json!({}));
            out.push(json!({"type": "tool", "phase": "args", "index": index, "text": args.to_string()}));
            out.push(json!({"type": "tool", "phase": "end", "index": index}));
        }
    }
    if let Some(fr) = cand.get("finishReason").and_then(|v| v.as_str()) {
        if !fr.is_empty() {
            d.finish = Some(match fr {
                "MAX_TOKENS" => "length".into(),
                "SAFETY" | "RECITATION" | "BLOCKLIST" => "content_filter".into(),
                _ => "stop".into(),
            });
        }
    }
    let usage = raw.get("usageMetadata").cloned().unwrap_or(Value::Null);
    if usage.get("promptTokenCount").is_some() {
        d.usage_in = num(usage.get("promptTokenCount").unwrap_or(&Value::Null));
        d.usage_out = num(usage.get("candidatesTokenCount").unwrap_or(&Value::Null));
    }
    out
}

fn google_hata(status: u16, body: &Value, provider: &str) -> Hata {
    let mesaj = body.get("error").and_then(|e| e.get("message")).and_then(|v| v.as_str())
        .map(|x| x.to_string()).unwrap_or_else(|| format!("HTTP {status}"));
    let code = match status {
        400 | 422 => "bad_request",
        401 | 403 => "auth",
        404 => "not_found",
        429 => "rate",
        504 => "timeout",
        _ => "upstream",
    };
    Hata::saglayicili(code, mesaj, provider)
}

fn google_supports(req: &Value, sec: &Secim) -> Option<Hata> {
    let mut need: Vec<String> = vec!["text".into()];
    if req.get("stream").and_then(|v| v.as_bool()) == Some(true) { need.push("stream".into()); }
    if req.get("tools").and_then(|v| v.as_array()).map(|a| !a.is_empty()).unwrap_or(false) { need.push("tools".into()); }
    if let Some(msjlar) = req.get("messages").and_then(|v| v.as_array()) {
        for m in msjlar {
            if let Some(content) = m.get("content").and_then(|v| v.as_array()) {
                for b in content {
                    let t = s(b.get("type").unwrap_or(&Value::Null));
                    if t == "text" || t == "toolCall" { continue; }
                    let url = s(b.get("url").unwrap_or(&Value::Null));
                    let Some((_mt, data)) = data_url(&url) else {
                        return Some(Hata::yeni("unsupported", format!("google url {t} almaz, base64 gerekir")));
                    };
                    let bayt = data.len() * 3 / 4;
                    if bayt > 20 * 1024 * 1024 {
                        return Some(Hata::yeni("unsupported", format!("medya cok buyuk: {t} {} bayt siniri", 20 * 1024 * 1024)));
                    }
                    need.push(t);
                }
            }
        }
    }
    if let Some(eksik) = need.iter().find(|c| !sec.caps.contains(c)) {
        return Some(Hata::yeni("unsupported", format!("model yetmez: {eksik}")));
    }
    None
}

// ---------- HTTP ----------

fn istemci() -> reqwest::Client {
    reqwest::Client::builder().timeout(Duration::from_secs(300)).build().unwrap_or_default()
}
fn istemci_sure(sn: u64) -> reqwest::Client {
    reqwest::Client::builder().timeout(Duration::from_secs(sn)).build().unwrap_or_default()
}

async fn govde_json_yaniti(resp: reqwest::Response) -> Value {
    resp.json::<Value>().await.unwrap_or(json!({}))
}

async fn tek_cagri(u: &Uygulama, sec: &Secim, req: &Value) -> Sonuc<Value> {
    let session = {
        let x = s(req.get("session").unwrap_or(&Value::Null));
        if x.is_empty() { "default".into() } else { x }
    };
    let anahtar = anahtar_bul(u, &sec.key_env);
    let (url, headers, body) = adapter_build(req, sec, &session, &anahtar);
    let mut r = istemci().post(&url).json(&body);
    for (k, v) in headers { r = r.header(k, v); }
    let resp = r.send().await.map_err(|e| {
        if e.is_timeout() { Hata::saglayicili("timeout", "sure asildi", &sec.provider_id) }
        else { Hata::saglayicili("upstream", e.to_string(), &sec.provider_id) }
    })?;
    let status = resp.status().as_u16();
    if status < 200 || status >= 300 {
        let j = govde_json_yaniti(resp).await;
        return Err(adapter_hata(status, &j, sec));
    }
    let j = govde_json_yaniti(resp).await;
    Ok(adapter_parse(&j, sec))
}

// ---------- gorevler (tasks) ----------

fn gorev_modeli(u: &Uygulama, ad: &str) -> Option<(String, String)> {
    let amac = u.amaclar.lock().unwrap().clone();
    let refs = arr(amac.get("purposes").and_then(|p| p.get(ad)).and_then(|x| x.get("models")).unwrap_or(&Value::Null))  .clone();
    let ilk = refs.first().and_then(|v| v.as_str())?.to_string();
    let (pid, model) = ref_ayir(&ilk)?;
    if !saglayicilar(u).iter().any(|p| s(p.get("id").unwrap_or(&Value::Null)) == pid) { return None; }
    Some((pid, model))
}

fn ref_ayir(refs: &str) -> Option<(String, String)> {
    let i = refs.find('/')?;
    if i == 0 || i == refs.len() - 1 { return None; }
    Some((refs[..i].to_string(), refs[i + 1..].to_string()))
}

async fn gorev_post(base: &str, key: &str, headers_json: &Map<String, Value>, yol: &str, govde: &Value) -> Result<Value, String> {
    let url = format!("{}{}", base.trim_end_matches('/'), yol);
    let mut r = istemci_sure(60).post(&url)
        .header("Content-Type", "application/json")
        .header("Authorization", format!("Bearer {key}"))
        .json(govde);
    for (k, v) in headers_json {
        if let Some(vs) = v.as_str() { r = r.header(k, vs); }
    }
    let resp = r.send().await.map_err(|e| e.to_string())?;
    let status = resp.status().as_u16();
    let text = resp.text().await.unwrap_or_default();
    if !(200..300).contains(&status) {
        return Err(format!("HTTP {status}: {}", &text.chars().take(300).collect::<String>()));
    }
    Ok(serde_json::from_str(&text).unwrap_or(json!({})))
}

fn ilk_mesaj(cevap: &Value) -> Value {
    arr(cevap.get("choices").unwrap_or(&Value::Null)).first()
        .and_then(|c| c.get("message")).cloned().unwrap_or(Value::Null)
}

pub async fn gorev_calistir(u: &Uygulama, ad: &str, args: &Value, state: Option<&str>) -> Result<Value, String> {
    let def = u.gorevler.iter().find(|t| s(t.get("name").unwrap_or(&Value::Null)) == ad)
        .ok_or_else(|| format!("gorev yok: {ad}"))?.clone();
    let kind = s(def.get("kind").unwrap_or(&Value::Null));
    let def_provider = s(def.get("provider").unwrap_or(&Value::Null));
    let (provider_id, model) = gorev_modeli(u, ad).unwrap_or_else(|| {
        (def_provider.clone(), s(def.get("model").unwrap_or(&Value::Null)))
    });
    let sag = saglayicilar(u).into_iter().find(|p| s(p.get("id").unwrap_or(&Value::Null)) == provider_id)
        .ok_or_else(|| format!("saglayici yok: {provider_id}"))?;
    let key_env = s(sag.get("keyEnv").unwrap_or(&Value::Null));
    let anahtar = anahtar_bul(u, &key_env);
    if anahtar.is_empty() { return Err(format!("anahtar yok: {key_env}")); }
    let sag_headers = sag.get("headers").and_then(|v| v.as_object()).cloned().unwrap_or_default();
    let ozel_host = if provider_id == def_provider {
        def.get("options").and_then(|o| o.get("baseUrl")).and_then(|v| v.as_str()).map(|x| x.to_string())
    } else { None };
    let base = ozel_host.unwrap_or_else(|| s(sag.get("baseUrl").unwrap_or(&Value::Null)));
    let govde = args.as_object().cloned().unwrap_or_default();

    match kind.as_str() {
        "decisions" => {
            let state_t = if let Some(x) = govde.get("state").and_then(|v| v.as_str()) { x.to_string() }
                else { state.unwrap_or("").to_string() };
            let sorular = govde.get("questions").cloned().unwrap_or(json!({}));
            gorev_post(&base, &anahtar, &sag_headers, "/decisions", &json!({"model": model, "state": state_t, "questions": sorular})).await
        }
        "pii" => {
            let metin = s(govde.get("text").unwrap_or(&Value::Null));
            let labels: Vec<Value> = if govde.get("labels").and_then(|v| v.as_array()).map(|a| !a.is_empty()).unwrap_or(false) {
                arr(govde.get("labels").unwrap()).clone()
            } else {
                def.get("options").and_then(|o| o.get("labels")).map(|v| arr(v)).unwrap_or_else(|| json!(["email", "phone_number", "person"]).as_array().cloned().unwrap())
            };
            let j = gorev_post(&base, &anahtar, &sag_headers, "/chat/completions", &json!({
                "model": model, "messages": [{"role": "user", "content": metin}], "labels": labels
            })).await?;
            let icerik = s(ilk_mesaj(&j).get("content").unwrap_or(&Value::Null));
            let entities = serde_json::from_str::<Value>(&icerik).ok()
                .and_then(|v| v.get("entities").cloned()).unwrap_or(json!([]));
            Ok(json!({"entities": entities}))
        }
        "safety" => {
            let metin = s(govde.get("text").unwrap_or(&Value::Null));
            let j = gorev_post(&base, &anahtar, &sag_headers, "/chat/completions", &json!({
                "model": model, "messages": [{"role": "user", "content": metin}], "max_tokens": 64, "temperature": 0.01
            })).await?;
            let raw = s(ilk_mesaj(&j).get("content").unwrap_or(&Value::Null));
            Ok(json!({"safe": !raw.to_lowercase().contains("unsafe"), "raw": raw}))
        }
        "translate" => {
            let metin = s(govde.get("text").unwrap_or(&Value::Null));
            let hedef = { let x = s(govde.get("target").unwrap_or(&Value::Null)); if x.is_empty() { "tr".into() } else { x } };
            let kaynak = { let x = s(govde.get("source").unwrap_or(&Value::Null)); if x.is_empty() { "en".into() } else { x } };
            let j = gorev_post(&base, &anahtar, &sag_headers, "/chat/completions", &json!({
                "model": model,
                "messages": [{"role": "system", "content": format!("{kaynak}-{hedef}")}, {"role": "user", "content": metin}],
                "temperature": 0, "max_tokens": 1024,
            })).await?;
            Ok(json!({"text": s(ilk_mesaj(&j).get("content").unwrap_or(&Value::Null))}))
        }
        "embed" => {
            let input: Vec<Value> = arr(govde.get("input").unwrap_or(&Value::Null)).clone();
            let input_type = {
                let x = s(govde.get("input_type").unwrap_or(govde.get("inputType").unwrap_or(&Value::Null)));
                if !x.is_empty() { x } else { def.get("options").and_then(|o| o.get("inputType")).and_then(|v| v.as_str()).unwrap_or("").to_string() }
            };
            let mut gov = json!({"model": model, "input": input});
            if !input_type.is_empty() { gov.as_object_mut().unwrap().insert("input_type".into(), json!(input_type)); }
            let j = gorev_post(&base, &anahtar, &sag_headers, "/embeddings", &gov).await?;
            let vectors: Vec<Value> = arr(j.get("data").unwrap_or(&Value::Null)).iter()
                .map(|d| d.get("embedding").cloned().unwrap_or(Value::Null)).collect();
            Ok(json!({"vectors": vectors}))
        }
        "rerank" => {
            let query = if govde.get("query").is_some() { s(govde.get("query").unwrap()) } else { s(govde.get("text").unwrap_or(&Value::Null)) };
            let passages: Vec<Value> = arr(govde.get("passages").unwrap_or(&Value::Null)).iter().map(|p| {
                let t = if p.as_str().is_some() { s(p) } else { s(p.get("text").unwrap_or(&Value::Null)) };
                json!({"text": t})
            }).collect();
            gorev_post(&base, &anahtar, &sag_headers, &format!("/retrieval/{model}/reranking"), &json!({
                "model": model, "query": {"text": query}, "passages": passages
            })).await
        }
        _ => Err(format!("bilinmeyen gorev: {kind}")),
    }
}

// ---------- araclar ----------

async fn arac_calistir(u: &Uygulama, def: &Value, args: &Value, state: Option<&str>) -> (String, bool) {
    let args_o = args.as_object().cloned().unwrap_or_default();
    let kind = s(def.get("kind").unwrap_or(&Value::Null));
    if kind == "builtin" {
        return match s(def.get("builtin").unwrap_or(&Value::Null)).as_str() {
            "time" => (iso_zaman(simdi_ms()), false),
            "echo" => (Value::Object(args_o).to_string(), false),
            diger => (format!("bilinmeyen yerlesik arac: {diger}"), true),
        };
    }
    if kind != "http" {
        return (format!("desteklenmeyen arac turu: {kind}"), true);
    }
    let request = def.get("request").cloned().unwrap_or(Value::Null);
    let sablon = s(request.get("url").unwrap_or(&Value::Null));
    // {k} doldur
    let mut url = String::new();
    let mut kaldi = sablon.as_str();
    while let Some(a) = kaldi.find('{') {
        url.push_str(&kaldi[..a]);
        let sonra = &kaldi[a + 1..];
        if let Some(b) = sonra.find('}') {
            let k = &sonra[..b];
            let deger = args_o.get(k).map(|v| if let Some(x) = v.as_str() { x.to_string() } else { v.to_string() }).unwrap_or_default();
            url.push_str(&yuzde_kodla(&deger));
            kaldi = &sonra[b + 1..];
        } else { url.push_str(&kaldi[a..]); kaldi = ""; }
    }
    url.push_str(kaldi);

    let parsed = match reqwest::Url::parse(&url) { Ok(x) => x, Err(_) => return ("gecersiz url".into(), true) };
    let allow: Vec<String> = arr(request.get("allowHosts").unwrap_or(&Value::Null)).iter().map(|v| s(v)).collect();
    let host = parsed.host_str().unwrap_or("").to_string();
    let protokol_ok = matches!(parsed.scheme(), "http" | "https");
    if !protokol_ok || !allow.contains(&host) {
        return (format!("izin yok: {host}. allowHosts listesine ekle."), true);
    }
    let method = { let x = s(request.get("method").unwrap_or(&Value::Null)); if x.is_empty() { "GET".into() } else { x } };
    let c = istemci_sure(15);
    let mut r = if method == "POST" { c.post(parsed.clone()) } else { c.get(parsed.clone()) };
    if let Some(hs) = request.get("headers").and_then(|v| v.as_object()) {
        for (k, v) in hs { if let Some(vs) = v.as_str() { r = r.header(k, vs); } }
    }
    if method == "POST" {
        r = r.header("Content-Type", "application/json").body(Value::Object(args_o).to_string());
    }
    match r.send().await {
        Ok(resp) => {
            let status = resp.status().as_u16();
            let govde = resp.text().await.unwrap_or_default();
            let govde: String = govde.chars().take(100_000).collect();
            if !(200..300).contains(&status) {
                (format!("HTTP {status}: {govde}"), true)
            } else { (govde, false) }
        }
        Err(e) => (format!("arac hatasi: {e}"), true),
    }
}

// ---------- tek seferlik calistirma (runOnce) ----------

fn effort_tokens(level: Option<&str>) -> Option<i64> {
    match level { Some("low") => Some(3000), Some("medium") => Some(5000), Some("high") => Some(8000), _ => None }
}
fn rounds_of(req: &Value) -> i64 {
    match req.get("reasoning").and_then(|r| r.get("rounds")).and_then(|v| v.as_str()) {
        Some("low") => 2, Some("medium") => 4, Some("high") => 6, _ => 0,
    }
}
fn butce_notu(req: &Value, alias: &str) -> String {
    let r = req.get("reasoning").cloned().unwrap_or(Value::Null);
    let lv = r.get("perModel").and_then(|p| p.get(alias)).and_then(|v| v.as_str())
        .map(|x| x.to_string())
        .or_else(|| r.get("effort").and_then(|v| v.as_str()).map(|x| x.to_string()));
    match effort_tokens(lv.as_deref()) {
        Some(n) => format!("\n\nReasoning budget: keep your internal reasoning within {n} tokens. Be dense, not long."),
        None => String::new(),
    }
}

fn hazirla(u: &Uygulama, req: &Value) -> Sonuc<Secim> {
    if let Some(h) = dogrula(req) { return Err(h); }
    let sec = hedef_sec(u, req)?;
    if !["openai", "anthropic", "google"].contains(&sec.adapter.as_str()) {
        return Err(Hata::saglayicili("unsupported", format!("bilinmeyen adaptor: {}", sec.adapter), &sec.provider_id));
    }
    if let Some(h) = adapter_supports(req, &sec) { return Err(h); }
    if anahtar_bul(u, &sec.key_env).is_empty() {
        return Err(Hata::saglayicili("auth", format!("anahtar yok: {}", sec.key_env), &sec.provider_id));
    }
    Ok(sec)
}

async fn run_once(u: &Uygulama, req: &Value, stop_tool: Option<&str>, task_state: Option<&str>) -> Sonuc<Value> {
    let sec = hazirla(u, req)?;
    let mut mesajlar: Vec<Value> = arr(req.get("messages").unwrap_or(&Value::Null)).clone();
    let mut ek_in: i64 = 0;
    let mut ek_out: i64 = 0;

    // yapay muhakeme turlari
    let tur_sayisi = rounds_of(req);
    if tur_sayisi > 0 {
        let r = req.get("reasoning").cloned().unwrap_or(Value::Null);
        let lv = r.get("perModel").and_then(|p| p.get(&sec.alias)).and_then(|v| v.as_str()).map(|x| x.to_string())
            .or_else(|| r.get("effort").and_then(|v| v.as_str()).map(|x| x.to_string()));
        let butce = effort_tokens(lv.as_deref());
        let mut notlar = String::new();
        for tur in 1..=tur_sayisi {
            let mut istek = req.clone();
            let ins = format!("{}{}{}",
                s(req.get("instructions").unwrap_or(&Value::Null)),
                butce_notu(req, &sec.alias),
                format!("\n\nBefore answering, work through the problem in short notes (step {tur} of {tur_sayisi}). Write compact plain-text notes{}, The final answer comes later.",
                    butce.map(|b| format!(", stay under {b} tokens")).unwrap_or_default()));
            istek.as_object_mut().unwrap().insert("instructions".into(), json!(ins));
            istek.as_object_mut().unwrap().insert("stream".into(), json!(false));
            istek.as_object_mut().unwrap().remove("tools");
            istek.as_object_mut().unwrap().remove("toolChoice");
            let mut m2 = arr(req.get("messages").unwrap_or(&Value::Null)).clone();
            if !notlar.is_empty() {
                m2.push(json!({"role": "assistant", "content": [{"type": "text", "text": notlar.clone()}]}));
                m2.push(json!({"role": "user", "content": [{"type": "text", "text": format!("Notes for step {tur}/{tur_sayisi}.")}]}));
            } else {
                m2.push(json!({"role": "user", "content": [{"type": "text", "text": format!("Notes for step 1/{tur_sayisi}.")}]}));
            }
            istek.as_object_mut().unwrap().insert("messages".into(), Value::Array(m2));
            let out = tek_cagri(u, &sec, &istek).await?;
            ek_in += num(out.get("usage").and_then(|x| x.get("input")).unwrap_or(&Value::Null));
            ek_out += num(out.get("usage").and_then(|x| x.get("output")).unwrap_or(&Value::Null));
            let metin = metin_birlestir(&arr(out.get("content").unwrap_or(&Value::Null)));
            if !notlar.is_empty() { notlar.push_str("\n\n"); }
            notlar.push_str(&metin);
        }
        if !notlar.trim().is_empty() {
            mesajlar = arr(req.get("messages").unwrap_or(&Value::Null)).clone();
            mesajlar.push(json!({"role": "assistant", "content": [{"type": "text", "text": format!("Reasoning notes:\n{notlar}")}]}));
            mesajlar.push(json!({"role": "user", "content": [{"type": "text", "text": "Use the reasoning notes above. Now answer the user directly. Do not repeat the notes."}]}));
        }
    }

    let araclar_req: Vec<Value> = arr(req.get("tools").unwrap_or(&Value::Null)).clone();
    let havuz = u.araclar.clone();
    let mut sonuc: Option<Value> = None;

    for tur in 0..4 {
        let mut istek = req.clone();
        istek.as_object_mut().unwrap().insert("stream".into(), json!(false));
        istek.as_object_mut().unwrap().insert("instructions".into(),
            json!(format!("{}{}", s(req.get("instructions").unwrap_or(&Value::Null)), butce_notu(req, &sec.alias))));
        istek.as_object_mut().unwrap().insert("messages".into(), Value::Array(mesajlar.clone()));
        if araclar_req.is_empty() { istek.as_object_mut().unwrap().remove("tools"); }
        let r = tek_cagri(u, &sec, &istek).await?;
        // think temizle + usage topla
        let mut r_temiz = r.clone();
        let temiz_content: Vec<Value> = arr(r.get("content").unwrap_or(&Value::Null)).iter().filter_map(|b| {
            if s(b.get("type").unwrap_or(&Value::Null)) != "text" { return Some(b.clone()); }
            let t = think_temizle(&s(b.get("text").unwrap_or(&Value::Null)));
            if t.is_empty() { None } else { Some(json!({"type": "text", "text": t})) }
        }).collect();
        r_temiz.as_object_mut().unwrap().insert("content".into(), Value::Array(temiz_content.clone()));
        let usage_mut = r_temiz.get_mut("usage").and_then(|v| v.as_object_mut());
        if let Some(uo) = usage_mut {
            let i0 = uo.get("input").map(|v| num(v)).unwrap_or(0) + ek_in;
            let o0 = uo.get("output").map(|v| num(v)).unwrap_or(0) + ek_out;
            uo.insert("input".into(), json!(i0));
            uo.insert("output".into(), json!(o0));
        }
        sonuc = Some(r_temiz.clone());
        let cagrilar = tool_calls_of(&temiz_content);
        if cagrilar.is_empty() { return Ok(r_temiz); }
        if let Some(st) = stop_tool {
            if cagrilar.iter().any(|c| s(c.get("name").unwrap_or(&Value::Null)) == st) { return Ok(r_temiz); }
        }
        if tur == 3 { return Ok(r_temiz); }

        mesajlar.push(json!({"role": "assistant", "content": temiz_content.clone()}));
        for c in &cagrilar {
            let ad = s(c.get("name").unwrap_or(&Value::Null));
            let cid = s(c.get("id").unwrap_or(&Value::Null));
            let cargs = c.get("args").cloned().unwrap_or(json!({}));
            let def = havuz.iter().find(|t| s(t.get("name").unwrap_or(&Value::Null)) == ad).cloned();
            let (icerik, _hata_mi) = match &def {
                Some(d) if s(d.get("kind").unwrap_or(&Value::Null)) == "task" => {
                    let gorev_ad = { let x = s(d.get("task").unwrap_or(&Value::Null)); if x.is_empty() { ad.clone() } else { x } };
                    match gorev_calistir(u, &gorev_ad, &cargs, task_state).await {
                        Ok(v) => (v.to_string(), false),
                        Err(e) => (format!("gorev hatasi: {e}"), true),
                    }
                }
                Some(d) => arac_calistir(u, d, &cargs, task_state).await,
                None => (format!("arac havuzda yok: {ad}"), true),
            };
            mesajlar.push(json!({
                "role": "tool", "callId": cid,
                "content": [{"type": "text", "text": icerik}],
            }));
        }
        if let Some(st) = stop_tool {
            mesajlar.push(json!({"role": "user", "content": [{"type": "text", "text": format!("Now give the final answer by calling {st}. Do not call anything else.")}]}));
        }
    }
    Ok(sonuc.unwrap_or(json!({})))
}

// ---------- karar (decide) ----------

const KARAR_ARACLARI: [&str; 4] = ["decider_sor", "guardrail", "pii_cikar", "cevap_ver"];

pub async fn karar_ver(u: &Uygulama, state: &str, tier: Option<&str>, adaylar: Vec<String>) -> Sonuc<Value> {
    let model_ref = std::env::var("SAKAI_JUDGE").unwrap_or_else(|_| "nvidia/nemotron-3.5-bolt-e4b".into());
    let adaylar: Vec<String> = {
        let mut v: Vec<String> = Vec::new();
        for a in adaylar { if !a.is_empty() && !v.contains(&a) { v.push(a); } }
        v
    };
    let araclar: Vec<Value> = u.araclar.iter()
        .filter(|t| KARAR_ARACLARI.contains(&s(t.get("name").unwrap_or(&Value::Null)).as_str()))
        .map(|t| json!({
            "name": s(t.get("name").unwrap_or(&Value::Null)),
            "description": s(t.get("description").unwrap_or(&Value::Null)),
            "parameters": t.get("parameters").cloned().unwrap_or(json!({})),
        })).collect();
    if araclar.is_empty() {
        return Err(Hata::yeni("internal", "karar araclari eksik (pools/tools.json)"));
    }
    let aday_notu = if !adaylar.is_empty() {
        format!("\n\nAvailable chat models ({} tier). Choose exactly one and put its ref in the \"model\" field of cevap_ver:\n{}",
            tier.unwrap_or("any"), adaylar.iter().map(|a| format!("- {a}")).collect::<Vec<_>>().join("\n"))
    } else {
        "\n\nDo not fill the model field.".into()
    };
    let sistem = format!(
        "You are the decision maker. Think carefully. First call decider_sor with the questions you need. You may call guardrail to check safety and pii_cikar to extract personal data when useful. Give the final answer ONLY by calling cevap_ver. Never write plain text.{aday_notu}"
    );
    let istek = json!({
        "version": "v1",
        "target": model_ref,
        "stream": false,
        "instructions": sistem,
        "messages": [{"role": "user", "content": [{"type": "text", "text": state}]}],
        "tools": araclar,
    });
    let sonuc = run_once(u, &istek, Some("cevap_ver"), Some(state)).await?;
    let bul = |v: &Value| tool_calls_of(&arr(v.get("content").unwrap_or(&Value::Null)))
        .into_iter().find(|c| s(c.get("name").unwrap_or(&Value::Null)) == "cevap_ver");

    if let Some(cevap) = bul(&sonuc) {
        return Ok(karar_sonucu(&sonuc, &cevap, &adaylar));
    }
    // bir kez zorla
    let sadece_cevap: Vec<Value> = araclar.iter().filter(|t| s(t.get("name").unwrap_or(&Value::Null)) == "cevap_ver").cloned().collect();
    let zorla_istek = json!({
        "version": "v1",
        "target": model_ref,
        "stream": false,
        "instructions": format!("Give the final answer now by calling cevap_ver. Never write plain text.{aday_notu}"),
        "messages": [
            {"role": "user", "content": [{"type": "text", "text": state}]},
            {"role": "assistant", "content": sonuc.get("content").cloned().unwrap_or(json!([]))},
            {"role": "user", "content": [{"type": "text", "text": "Call cevap_ver now."}]},
        ],
        "tools": sadece_cevap,
    });
    let zorla = run_once(u, &zorla_istek, Some("cevap_ver"), Some(state)).await?;
    match bul(&zorla) {
        Some(cevap) => Ok(karar_sonucu(&zorla, &cevap, &adaylar)),
        None => Ok(json!({
            "hakem": format!("{}/{}", s(zorla.get("provider").unwrap_or(&Value::Null)), s(zorla.get("native").unwrap_or(&Value::Null))),
            "karar": Value::Null,
            "icerik": zorla.get("content").cloned().unwrap_or(json!([])),
        })),
    }
}

fn karar_sonucu(sonuc: &Value, cevap: &Value, adaylar: &[String]) -> Value {
    let karar = cevap.get("args").cloned().unwrap_or(json!({}));
    let ham = karar.get("model").and_then(|v| v.as_str()).map(|x| x.to_string());
    let mut o = json!({
        "hakem": format!("{}/{}", s(sonuc.get("provider").unwrap_or(&Value::Null)), s(sonuc.get("native").unwrap_or(&Value::Null))),
        "karar": karar,
    });
    if let Some(ham) = ham {
        if adaylar.is_empty() || adaylar.contains(&ham) {
            o.as_object_mut().unwrap().insert("secilen".into(), json!(ham));
        }
    }
    o
}

// ---------- DB olay kaydi ----------

fn baslik_yap(ham: &str) -> String {
    // ```...``` bloklarini at, satir basi isaretleri temizle, selamlari dusur
    let mut t = String::new();
    let mut kaldi = ham;
    loop {
        if let Some(a) = kaldi.find("```") {
            t.push_str(&kaldi[..a]);
            let sonra = &kaldi[a + 3..];
            match sonra.find("```") {
                Some(b) => kaldi = &sonra[b + 3..],
                None => { kaldi = ""; break; }
            }
        } else {
            t.push_str(kaldi);
            break;
        }
    }
    let mut t = t.trim_start_matches(|c: char| c.is_whitespace() || matches!(c, '-' | '*' | '•' | '>' | '0'..='9' | '.')).to_string();
    // satir basi "-" vb tekrar (sayi sonrasi nokta gibi)
    while let Some(rest) = t.strip_prefix("- ").or_else(|| t.strip_prefix("* ")).or_else(|| t.strip_prefix("> ")) {
        t = rest.trim_start().to_string();
    }
    let alt = t.to_lowercase();
    for selam in ["merhaba", "selam", "hey", "hi", "hello", "gunaydin", "günaydın", "iyi aksamlar", "iyi akşamlar"] {
        if alt.starts_with(selam) {
            let sonra = &t[selam.len()..];
            let sonra = sonra.trim_start_matches(|c: char| matches!(c, ',' | '!' | '.' | ' '));
            if !sonra.is_empty() { t = sonra.to_string(); }
            break;
        }
    }
    let t: String = t.split_whitespace().collect::<Vec<_>>().join(" ");
    if t.trim().is_empty() { return String::new(); }
    let mut baslik = t.chars().take(48).collect::<String>();
    if t.chars().count() > 48 {
        match baslik.rfind(' ') {
            Some(i) if i > 24 => baslik.truncate(i),
            _ => {}
        }
        baslik.push('…');
        baslik = baslik.trim_end().to_string();
    }
    let mut cs = baslik.chars();
    match cs.next() {
        Some(f) => f.to_uppercase().collect::<String>() + cs.as_str(),
        None => baslik,
    }
}

fn ozet_yap(ham: &str) -> String {
    let mut t = String::new();
    let mut kaldi = ham;
    loop {
        if let Some(a) = kaldi.find("```") {
            t.push_str(&kaldi[..a]);
            let sonra = &kaldi[a + 3..];
            match sonra.find("```") { Some(b) => kaldi = &sonra[b + 3..], None => { kaldi = ""; break; } }
        } else { t.push_str(kaldi); break; }
    }
    let t: String = t.split("`").collect::<Vec<_>>().join("");
    let t: String = t.chars().filter(|c| !matches!(c, '#' | '*' | '_' | '>' | '~' | '-')).collect();
    let mut t: String = t.split_whitespace().collect::<Vec<_>>().join(" ");
    if t.chars().count() > 150 {
        let kes: String = t.chars().take(150).collect();
        let mut nokta: Option<usize> = None;
        for isaret in ['.', '!', '?'] {
            if let Some(i) = kes.rfind(isaret) {
                // son noktayi bul (her isaret icin sonuncusu, en ilerisi kazanir)
                let byte_i = kes.char_indices().nth(i).map(|(b, _)| b).unwrap_or(kes.len());
                if nokta.map(|n| byte_i > n).unwrap_or(true) { nokta = Some(byte_i); }
            }
        }
        match nokta {
            Some(i) if i > 80 => { t.truncate(i + 1); }
            _ => {
                let mut k = kes.clone();
                if let Some(i) = k.rfind(' ') { k.truncate(i); }
                t = format!("{k}…");
            }
        }
    }
    t
}

pub fn olay_ekle(db: &Connection, thread_id: &str, role: &str, kind: &str, content: &Value, meta: Option<&Value>) -> String {
    let now = simdi_ms();
    let n: i64 = db.query_row(
        "SELECT COALESCE(MAX(seq),0) FROM events WHERE thread_id=?1", params![thread_id], |r| r.get(0)).unwrap_or(0);
    let id = uuid::Uuid::new_v4().to_string();
    let meta_s = meta.map(|m| m.to_string());
    let _ = db.execute(
        "INSERT INTO events (id,thread_id,seq,role,kind,content,meta,created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8)",
        params![id, thread_id, n + 1, role, kind, content.to_string(), meta_s, now],
    );
    let _ = db.execute("UPDATE threads SET updated_at=?1 WHERE id=?2", params![now, thread_id]);

    let content_arr = arr(content).clone();
    let metin = metin_birlestir(&content_arr);
    if role == "user" {
        let aday = baslik_yap(&metin);
        if !aday.is_empty() {
            let durum: Option<(String, i64)> = db.query_row(
                "SELECT title, (SELECT COUNT(*) FROM events WHERE thread_id=?1 AND role='user') FROM threads WHERE id=?1",
                params![thread_id], |r| Ok((r.get(0)?, r.get(1)?))).ok();
            if let Some((title, sayi)) = durum {
                if title.is_empty() || (sayi <= 3 && aday.len() > title.len() + 4) {
                    let _ = db.execute("UPDATE threads SET title=?1 WHERE id=?2", params![aday, thread_id]);
                }
            }
        }
    }
    if role == "assistant" {
        let ozet_var: Option<String> = db.query_row(
            "SELECT summary FROM threads WHERE id=?1", params![thread_id], |r| r.get(0)).ok();
        if let Some(ozet) = ozet_var {
            if ozet.is_empty() {
                let o = ozet_yap(&metin);
                if !o.is_empty() {
                    let _ = db.execute("UPDATE threads SET summary=?1 WHERE id=?2", params![o, thread_id]);
                }
            }
        }
    }
    id
}

pub fn son_cevap_sil(db: &Connection, thread_id: &str) {
    let id: Option<String> = db.query_row(
        "SELECT id FROM events WHERE thread_id=?1 AND role='assistant' ORDER BY seq DESC LIMIT 1",
        params![thread_id], |r| r.get(0)).ok();
    if let Some(id) = id {
        let _ = db.execute("DELETE FROM events WHERE id=?1", params![id]);
    }
}

fn thread_var(db: &Connection, id: &str) -> bool {
    db.query_row("SELECT 1 FROM threads WHERE id=?1", params![id], |_| Ok(())).ok().is_some()
}

fn son_kullanici_metni(req: &Value) -> String {
    if let Some(msjlar) = req.get("messages").and_then(|v| v.as_array()) {
        for m in msjlar.iter().rev() {
            if s(m.get("role").unwrap_or(&Value::Null)) != "user" { continue; }
            let texts: Vec<String> = arr(m.get("content").unwrap_or(&Value::Null)).iter()
                .filter(|b| s(b.get("type").unwrap_or(&Value::Null)) == "text")
                .map(|b| s(b.get("text").unwrap_or(&Value::Null))).collect();
            return texts.join("\n");
        }
    }
    String::new()
}

fn tarif(model: &str, req: &Value, t0: i64, tools: &[String], usage: &Value, finish: &str) -> Value {
    let r = req.get("reasoning").cloned().unwrap_or(Value::Null);
    let al = |k: &str| r.get(k).cloned().unwrap_or(Value::Null);
    json!({
        "model": model,
        "tier": al("tier"),
        "effort": al("effort"),
        "passes": al("rounds"),
        "judge": r.get("judge").and_then(|v| v.as_bool()).unwrap_or(false),
        "tools": tools,
        "usage": usage,
        "finish": finish,
        "ms": simdi_ms() - t0,
    })
}

fn chat_sinirla(u: &Uygulama, mevcut_enabled: Option<Vec<String>>) -> Option<Vec<String>> {
    let amac = u.amaclar.lock().unwrap().clone();
    let istenen: Vec<String> = arr(amac.get("purposes").and_then(|p| p.get("chat")).and_then(|x| x.get("models")).unwrap_or(&Value::Null))
        .iter().map(|v| s(v)).collect();
    if istenen.is_empty() { return None; }
    let mevcut: HashSet<String> = modeller(u).iter().map(|m| s(m.get("ref").unwrap_or(&Value::Null))).collect();
    let aday: Vec<String> = istenen.into_iter().filter(|r| mevcut.contains(r)).collect();
    if aday.is_empty() { return None; }
    match mevcut_enabled {
        None => Some(aday),
        Some(en) if en.is_empty() => Some(aday),
        Some(en) => Some(en.into_iter().filter(|r| aday.contains(r)).collect()),
    }
}


// ---------- modalite: gorme/duyma yardimcilari ----------

const MEDYA_ISTEM: &str = "You are a modality reader. Describe the attached media in plain text for another AI that cannot see or hear it. Give facts only: objects, people, actions, visible or spoken words, numbers, tone. No opinions. No markdown. Turkish.";

async fn medya_responses(u: &Uygulama, refs: &str, kind: &str, url: &str) -> Result<String, String> {
    let (pid, native) = ref_ayir(refs).ok_or_else(|| format!("gecersiz ref: {refs}"))?;
    let sag = saglayicilar(u).into_iter().find(|p| s(p.get("id").unwrap_or(&Value::Null)) == pid)
        .ok_or_else(|| format!("saglayici yok: {pid}"))?;
    let anahtar = anahtar_bul(u, &s(sag.get("keyEnv").unwrap_or(&Value::Null)));
    if anahtar.is_empty() { return Err("anahtar yok".into()); }
    let mut icerik: Vec<Value> = if kind == "image" {
        vec![json!({"type": "input_image", "image_url": url})]
    } else {
        vec![json!({"type": "input_file", "file_url": url})]
    };
    icerik.push(json!({"type": "input_text", "text": MEDYA_ISTEM}));
    let base = s(sag.get("baseUrl").unwrap_or(&Value::Null)).trim_end_matches('/').to_string();
    let mut r = istemci_sure(180).post(format!("{base}/responses"))
        .header("Content-Type", "application/json")
        .header("Authorization", format!("Bearer {anahtar}"))
        .json(&json!({"model": native, "input": [{"role": "user", "content": icerik}]}));
    if let Some(hs) = sag.get("headers").and_then(|v| v.as_object()) {
        for (k, v) in hs { if let Some(vs) = v.as_str() { r = r.header(k, vs); } }
    }
    let session_header = sag.get("options").and_then(|o| o.get("sessionHeader")).and_then(|v| v.as_str()).unwrap_or("");
    if !session_header.is_empty() {
        r = r.header(session_header, "medya");
    }
    let resp = r.send().await.map_err(|e| e.to_string())?;
    let status = resp.status().as_u16();
    let j: Value = resp.json().await.unwrap_or(json!({}));
    if !(200..300).contains(&status) {
        let hata = j.get("error").cloned().unwrap_or(Value::Null).to_string();
        return Err(format!("HTTP {status}: {}", hata.chars().take(160).collect::<String>()));
    }
    let mut parca: Vec<String> = Vec::new();
    for o in arr(j.get("output").unwrap_or(&Value::Null)) {
        for c in arr(o.get("content").unwrap_or(&Value::Null)) {
            if let Some(tx) = c.get("text").and_then(|v| v.as_str()) { parca.push(tx.to_string()); }
        }
    }
    Ok(parca.join(" ").trim().to_string())
}

async fn medya_anlat(u: &Uygulama, kind: &str, url: &str, level: &str) -> String {
    let anahtar = format!("{kind}:{url}");
    if let Some(hazir) = u.medya_bellek.lock().unwrap().get(&anahtar).cloned() {
        return hazir;
    }
    let tiers_klon = u.tiers.lock().unwrap().clone();
    let oku = tiers_klon.get("modality").and_then(|m| m.get("read")).and_then(|r| r.get(kind)).cloned().unwrap_or(Value::Null);
    let refs = {
        let dusuk = oku.get("low").and_then(|v| v.as_str());
        let yuksek = oku.get("high").and_then(|v| v.as_str());
        if level == "high" { yuksek.or(dusuk).or(yuksek) } else { dusuk.or(yuksek) }
            .map(|x| x.to_string())
    };
    let Some(refs) = refs else {
        return format!("[{kind}: {url}]");
    };
    let sonuc: Result<String, String> = async {
        let pid = refs.split('/').next().unwrap_or("");
        let sag = saglayicilar(u).into_iter().find(|p| s(p.get("id").unwrap_or(&Value::Null)) == pid);
        let responses_mu = sag.as_ref()
            .and_then(|x| x.get("options"))
            .and_then(|o| o.get("responses"))
            .and_then(|v| v.as_bool()) == Some(true);
        if responses_mu {
            let t = medya_responses(u, &refs, kind, url).await?;
            if t.is_empty() { Ok(format!("[{kind}: bos]")) } else { Ok(t) }
        } else {
            let istek = json!({
                "version": "v1",
                "target": refs,
                "stream": false,
                "reasoning": {"modality": false},
                "instructions": MEDYA_ISTEM,
                "messages": [{"role": "user", "content": [
                    {"type": kind, "url": url},
                    {"type": "text", "text": "Describe this media."},
                ]}],
            });
            let out = run_once(u, &istek, None, None).await.map_err(|e| e.message)?;
            let t = metin_birlestir(&arr(out.get("content").unwrap_or(&Value::Null)));
            if t.is_empty() { Ok(format!("[{kind}: bos]")) } else { Ok(t) }
        }
    }.await;
    match sonuc {
        Ok(t) => {
            let mut bellek = u.medya_bellek.lock().unwrap();
            if bellek.len() >= 80 { bellek.clear(); }
            bellek.insert(anahtar, t.clone());
            t
        }
        Err(e) => format!("[{kind}: okunamadi ({e})]"),
    }
}

async fn medya_brifi(u: &Uygulama, metin: &str) -> String {
    let tiers_klon = u.tiers.lock().unwrap().clone();
    let Some(refs) = tiers_klon.get("modality").and_then(|m| m.get("write")).and_then(|v| v.as_str()).map(|x| x.to_string()) else {
        return metin.to_string();
    };
    let istek = json!({
        "version": "v1",
        "target": refs,
        "stream": false,
        "reasoning": {"modality": false},
        "instructions": "Compress the raw media description into a tight factual brief for another AI. Keep every fact and number. No opinions. Plain text. Turkish.",
        "messages": [{"role": "user", "content": [{"type": "text", "text": metin}]}],
    });
    match run_once(u, &istek, None, None).await {
        Ok(out) => {
            let t = metin_birlestir(&arr(out.get("content").unwrap_or(&Value::Null)));
            if t.is_empty() { metin.to_string() } else { t }
        }
        Err(_) => metin.to_string(),
    }
}

async fn modalite(u: &Uygulama, istek: &mut Value) {
    if istek.get("reasoning").and_then(|r| r.get("modality")).and_then(|v| v.as_bool()) == Some(false) {
        return;
    }
    let secilen_tier = istek.get("reasoning").and_then(|r| r.get("tier")).and_then(|v| v.as_str()).unwrap_or("").to_string();
    let level = if ["low", "medium", "high"].contains(&secilen_tier.as_str()) { secilen_tier.as_str() } else { "medium" }.to_string();
    let mut degisti = false;
    let mut parcalar: Vec<String> = Vec::new();
    let Some(msjlar) = istek.get_mut("messages").and_then(|v| v.as_array_mut()) else { return; };
    // once tum medya bloklarini topla (bellek kilidi tutmadan await)
    let mut isler: Vec<(usize, String, String)> = Vec::new(); // (mesaj idx, kind, url)
    for (i, m) in msjlar.iter().enumerate() {
        if s(m.get("role").unwrap_or(&Value::Null)) != "user" { continue; }
        for b in arr(m.get("content").unwrap_or(&Value::Null)) {
            let t = s(b.get("type").unwrap_or(&Value::Null));
            if ["image", "audio", "video"].contains(&t.as_str()) {
                isler.push((i, t, s(b.get("url").unwrap_or(&Value::Null))));
            }
        }
    }
    if isler.is_empty() { return; }
    let mut anlatilanlar: HashMap<String, String> = HashMap::new();
    for (_i, kind, url) in &isler {
        let key = format!("{kind}:{url}");
        if !anlatilanlar.contains_key(&key) {
            let d = medya_anlat(u, kind, url, &level).await;
            anlatilanlar.insert(key, d);
        }
    }
    // mesajlari yeniden kur: medya bloklarini cikar
    for m in msjlar.iter_mut() {
        if s(m.get("role").unwrap_or(&Value::Null)) != "user" { continue; }
        if let Some(content) = m.get_mut("content").and_then(|v| v.as_array_mut()) {
            let onceki_boy = content.len();
            content.retain(|b| {
                let t = s(b.get("type").unwrap_or(&Value::Null));
                !["image", "audio", "video"].contains(&t.as_str())
            });
            if content.len() != onceki_boy { degisti = true; }
        }
    }
    if !degisti { return; }
    for (_i, kind, url) in &isler {
        let d = anlatilanlar.get(&format!("{kind}:{url}")).cloned().unwrap_or_default();
        parcalar.push(format!("{kind}: {d}"));
    }
    let mut metin = parcalar.join("\n");
    if level == "high" {
        metin = medya_brifi(u, &metin).await;
    }
    let not = format!("[medya]\n{metin}");
    if let Some(msjlar2) = istek.get_mut("messages").and_then(|v| v.as_array_mut()) {
        for m in msjlar2.iter_mut().rev() {
            if s(m.get("role").unwrap_or(&Value::Null)) == "user" {
                if let Some(content) = m.get_mut("content").and_then(|v| v.as_array_mut()) {
                    content.push(json!({"type": "text", "text": not}));
                }
                break;
            }
        }
    }
}

// ---------- HTTP handler'lari ----------

fn json_yanit(body: Value, status: StatusCode) -> Response {
    (status, Json(body)).into_response()
}

fn sse_yanit(stream_chunks: Vec<String>) -> Response {
    let stream = futures_util::stream::iter(stream_chunks.into_iter().map(|c| Ok::<Bytes, std::io::Error>(Bytes::from(c))));
    let mut headers = HeaderMap::new();
    headers.insert(header::CONTENT_TYPE, "text/event-stream; charset=utf-8".parse().unwrap());
    (StatusCode::OK, headers, Body::from_stream(stream)).into_response()
}

fn sse_olay(v: &Value) -> String { format!("data: {}\n\n", v.to_string()) }

pub async fn cagri(State(u): State<Ortak>, Json(body): Json<Value>) -> Response {
    if !body.is_object() {
        return json_yanit(json!({"code": "bad_request", "message": "govde json degil"}), StatusCode::BAD_REQUEST);
    }
    let mut istek = body.clone();
    // amac havuzu: chat sinirla
    {
        let enabled_mevcut = istek.get("reasoning").and_then(|r| r.get("enabled"))
            .and_then(|v| v.as_array()).map(|a| a.iter().map(|x| s(x)).collect::<Vec<_>>());
        if let Some(sinir) = chat_sinirla(&u, enabled_mevcut) {
            let obj = istek.as_object_mut().unwrap();
            let r = obj.entry("reasoning".to_string()).or_insert_with(|| json!({}));
            if !r.is_object() { *r = json!({}); }
            r.as_object_mut().unwrap().insert("enabled".into(), Value::Array(sinir.iter().map(|x| json!(x)).collect()));
        }
    }

    modalite(&u, &mut istek).await;

    // judge secimi (TS'de medya ile paralel; burada sirayla, sonuc ayni)
    let hedef_auto = { let t = s(istek.get("target").unwrap_or(&Value::Null)); t.is_empty() || t == "auto" };
    let judge_istek = istek.get("reasoning").and_then(|r| r.get("judge")).and_then(|v| v.as_bool()).unwrap_or(false);
    if hedef_auto && judge_arts(&istek, judge_istek) {
        let r = istek.get("reasoning").cloned().unwrap_or(Value::Null);
        let tier = r.get("tier").and_then(|v| v.as_str()).map(|x| x.to_string());
        let enabled: Vec<String> = arr(r.get("enabled").unwrap_or(&Value::Null)).iter().map(|v| s(v)).collect();
        let adaylar: Vec<String> = modeller(&u).iter()
            .filter(|m| {
                let mt = m.get("tier").and_then(|v| v.as_str());
                (!tier.is_some() || tier.as_deref() == Some("auto") || mt == tier.as_deref())
                    && (enabled.is_empty() || enabled.contains(&s(m.get("ref").unwrap_or(&Value::Null))))
            })
            .map(|m| s(m.get("ref").unwrap_or(&Value::Null))).collect();
        let state_metin = son_kullanici_metni(&istek);
        if let Ok(karar) = karar_ver(&u, &state_metin, tier.as_deref(), adaylar).await {
            if let Some(secilen) = karar.get("secilen").and_then(|v| v.as_str()) {
                istek.as_object_mut().unwrap().insert("target".into(), json!(secilen));
            }
        }
    }

    // guvenlik kapisi (istege bagli)
    if std::env::var("SAKAI_SAFETY").ok().as_deref() == Some("1") {
        let metin = son_kullanici_metni(&istek);
        if !metin.trim().is_empty() {
            if let Some(def) = u.gorevler.iter().find(|t| s(t.get("kind").unwrap_or(&Value::Null)) == "safety").cloned() {
                let ad = s(def.get("name").unwrap_or(&Value::Null));
                if let Ok(sonuc) = gorev_calistir(&u, &ad, &json!({"text": metin}), None).await {
                    if sonuc.get("safe").and_then(|v| v.as_bool()) == Some(false) {
                        return json_yanit(json!({"code": "bad_request", "message": "icerik guvenlik kontrolunden gecmedi"}), StatusCode::UNPROCESSABLE_ENTITY);
                    }
                }
            }
        }
    }

    let t0 = simdi_ms();
    let thread_id: Option<String> = {
        let db = u.db.lock().unwrap();
        body.get("threadId").and_then(|v| v.as_str()).filter(|id| thread_var(&db, id)).map(|x| x.to_string())
    };
    let regen = body.get("regen").and_then(|v| v.as_bool()).unwrap_or(false);
    if let Some(tid) = &thread_id {
        let kullanici = son_kullanici_metni(&istek);
        if !kullanici.trim().is_empty() && !regen {
            let db = u.db.lock().unwrap();
            olay_ekle(&db, tid, "user", "message", &json!([{"type": "text", "text": kullanici}]), None);
        }
    }

    let stream_istek = istek.get("stream").and_then(|v| v.as_bool()).unwrap_or(false);
    if !stream_istek {
        return match run_once(&u, &istek, None, None).await {
            Ok(cevap) => {
                if let Some(tid) = &thread_id {
                    let db = u.db.lock().unwrap();
                    if regen { son_cevap_sil(&db, tid); }
                    let metin_blogu: Vec<Value> = arr(cevap.get("content").unwrap_or(&Value::Null)).iter()
                        .filter(|b| s(b.get("type").unwrap_or(&Value::Null)) == "text").cloned().collect();
                    if !metin_blogu.is_empty() {
                        let model = format!("{}/{}", s(cevap.get("provider").unwrap_or(&Value::Null)), s(cevap.get("native").unwrap_or(&Value::Null)));
                        let usage_deger = cevap.get("usage").cloned().unwrap_or(json!({}));
                        let meta = tarif(&model, &istek, t0, &[], &usage_deger, &s(cevap.get("finish").unwrap_or(&Value::Null)));
                        olay_ekle(&db, tid, "assistant", "answer", &Value::Array(metin_blogu), Some(&meta));
                    }
                }
                json_yanit(cevap, StatusCode::OK)
            }
            Err(e) => json_yanit(e.json(), StatusCode::BAD_REQUEST),
        };
    }

    // akis
    let toplu = !u.araclar.is_empty() || rounds_of(&istek) > 0;
    if toplu {
        return match run_once(&u, &istek, None, None).await {
            Ok(cevap) => {
                let provider = s(cevap.get("provider").unwrap_or(&Value::Null));
                let native = s(cevap.get("native").unwrap_or(&Value::Null));
                let metin = metin_birlestir(&arr(cevap.get("content").unwrap_or(&Value::Null)));
                let tools_ad: Vec<String> = tool_calls_of(&arr(cevap.get("content").unwrap_or(&Value::Null)))
                    .iter().map(|c| s(c.get("name").unwrap_or(&Value::Null))).collect();
                let model = if !provider.is_empty() && !native.is_empty() { format!("{provider}/{native}") } else { "auto".into() };
                let usage = cevap.get("usage").cloned().unwrap_or(json!({}));
                let finish = s(cevap.get("finish").unwrap_or(&Value::Null));
                let meta = tarif(&model, &istek, t0, &tools_ad, &usage, &finish);
                if let Some(tid) = &thread_id {
                    let db = u.db.lock().unwrap();
                    if regen { son_cevap_sil(&db, tid); }
                    let content = if metin.is_empty() { json!([]) } else { json!([{"type": "text", "text": metin}]) };
                    olay_ekle(&db, tid, "assistant", "answer", &content, Some(&meta));
                }
                let mut parcalar: Vec<String> = Vec::new();
                parcalar.push(sse_olay(&json!({"type": "start", "id": s(cevap.get("id").unwrap_or(&Value::Null)), "provider": provider, "native": native})));
                if !metin.is_empty() { parcalar.push(sse_olay(&json!({"type": "text", "text": metin}))); }
                parcalar.push(sse_olay(&json!({"type": "done", "finish": finish, "usage": usage, "meta": meta})));
                sse_yanit(parcalar)
            }
            Err(e) => sse_yanit(vec![sse_olay(&json!({"type": "error", "error": e.json()}))]),
        };
    }

    // gercek akis (arac havuzu bosken): arka planda uret, kanal ile gonder
    let (tx, rx) = tokio::sync::mpsc::unbounded_channel::<String>();
    let u2 = u.clone();
    let istek2 = istek.clone();
    let thread_id2 = thread_id.clone();
    tokio::spawn(async move {
        match hazirla(&u2, &istek2) {
            Err(e) => { let _ = tx.send(sse_olay(&json!({"type": "error", "error": e.json()}))); }
            Ok(sec) => {
                let session = { let x = s(istek2.get("session").unwrap_or(&Value::Null)); if x.is_empty() { "default".into() } else { x } };
                let anahtar = anahtar_bul(&u2, &sec.key_env);
                let mut istek_stream = istek2.clone();
                istek_stream.as_object_mut().unwrap().insert("stream".into(), json!(true));
                let (url, headers, body) = adapter_build(&istek_stream, &sec, &session, &anahtar);
                let mut r = istemci().post(&url).json(&body);
                for (k, v) in headers { r = r.header(k, v); }
                match r.send().await {
                    Err(e) => {
                        let h = if e.is_timeout() { Hata::saglayicili("timeout", "sure asildi", &sec.provider_id) } else { Hata::saglayicili("upstream", e.to_string(), &sec.provider_id) };
                        let _ = tx.send(sse_olay(&json!({"type": "error", "error": h.json()})));
                    }
                    Ok(resp) if !(200..300).contains(&(resp.status().as_u16())) => {
                        let status = resp.status().as_u16();
                        let j = govde_json_yaniti(resp).await;
                        let h = adapter_hata(status, &j, &sec);
                        let _ = tx.send(sse_olay(&json!({"type": "error", "error": h.json()})));
                    }
                    Ok(resp) => {
                        let mut durum = AkisDurum::yeni();
                        let _ = tx.send(sse_olay(&json!({"type": "start", "id": session, "provider": sec.provider_id, "native": sec.native})));
                        let mut metin = String::new();
                        let mut tool_adlari: Vec<String> = Vec::new();
                        let mut buf: Vec<u8> = Vec::new();
                        let mut stream = resp.bytes_stream();
                        let model = format!("{}/{}", sec.provider_id, sec.native);
                        while let Ok(Some(chunk)) = stream.try_next().await {
                            buf.extend_from_slice(&chunk);
                            while let Some(pos) = buf.iter().position(|b| *b == b'\n') {
                                let line_bytes: Vec<u8> = buf.drain(..=pos).collect();
                                let line = String::from_utf8_lossy(&line_bytes).trim_end_matches(['\r', '\n']).to_string();
                                for ev in adapter_parse_event(&line, &sec, &mut durum) {
                                    if ev.get("type").and_then(|v| v.as_str()) == Some("text") {
                                        metin.push_str(&s(ev.get("text").unwrap_or(&Value::Null)));
                                    }
                                    if ev.get("type").and_then(|v| v.as_str()) == Some("tool")
                                        && ev.get("phase").and_then(|v| v.as_str()) == Some("start") {
                                        let ad = s(ev.get("name").unwrap_or(&Value::Null));
                                        if !tool_adlari.contains(&ad) { tool_adlari.push(ad); }
                                    }
                                    if ev.get("type").and_then(|v| v.as_str()) == Some("done") {
                                        let usage = ev.get("usage").cloned().unwrap_or(json!({}));
                                        let finish = s(ev.get("finish").unwrap_or(&Value::Null));
                                        let meta = tarif(&model, &istek2, t0, &tool_adlari, &usage, &finish);
                                        if let Some(tid) = &thread_id2 {
                                            let db = u2.db.lock().unwrap();
                                            if regen { son_cevap_sil(&db, tid); }
                                            let content = if metin.is_empty() { json!([]) } else { json!([{"type": "text", "text": metin.clone()}]) };
                                            olay_ekle(&db, tid, "assistant", "answer", &content, Some(&meta));
                                        }
                                        let mut ev2 = ev.clone();
                                        ev2.as_object_mut().unwrap().insert("meta".into(), meta);
                                        let _ = tx.send(sse_olay(&ev2));
                                    } else {
                                        let _ = tx.send(sse_olay(&ev));
                                    }
                                }
                            }
                        }
                        if !buf.is_empty() {
                            let line = String::from_utf8_lossy(&buf).trim_end_matches(['\r', '\n']).to_string();
                            for ev in adapter_parse_event(&line, &sec, &mut durum) {
                                let _ = tx.send(sse_olay(&ev));
                            }
                        }
                        if !durum.ended {
                            let usage = json!({"input": durum.usage_in, "output": durum.usage_out});
                            let finish = durum.finish.clone().unwrap_or_else(|| "stop".into());
                            let meta = tarif(&model, &istek2, t0, &tool_adlari, &usage, &finish);
                            if let Some(tid) = &thread_id2 {
                                let db = u2.db.lock().unwrap();
                                if regen { son_cevap_sil(&db, tid); }
                                let content = if metin.is_empty() { json!([]) } else { json!([{"type": "text", "text": metin}] ) };
                                olay_ekle(&db, tid, "assistant", "answer", &content, Some(&meta));
                            }
                            let _ = tx.send(sse_olay(&json!({"type": "done", "finish": finish, "usage": usage, "meta": meta})));
                        }
                    }
                }
            }
        }
    });
    let stream = futures_util::stream::unfold(rx, |mut rx| async move {
        rx.recv().await.map(|v| (Ok::<Bytes, std::io::Error>(Bytes::from(v)), rx))
    });
    let mut headers = HeaderMap::new();
    headers.insert(header::CONTENT_TYPE, "text/event-stream; charset=utf-8".parse().unwrap());
    (StatusCode::OK, headers, Body::from_stream(stream)).into_response()
}

fn judge_arts(_istek: &Value, judge: bool) -> bool { judge }

pub async fn gorev_handler(State(u): State<Ortak>, Path(ad): Path<String>, Json(body): Json<Value>) -> Response {
    let ad = ad;
    if !u.gorevler.iter().any(|t| s(t.get("name").unwrap_or(&Value::Null)) == ad) {
        return json_yanit(json!({"code": "not_found", "message": format!("gorev yok: {ad}")}), StatusCode::NOT_FOUND);
    }
    match gorev_calistir(&u, &ad, &body, None).await {
        Ok(v) => json_yanit(v, StatusCode::OK),
        Err(e) => json_yanit(json!({"code": "upstream", "message": e}), StatusCode::BAD_GATEWAY),
    }
}

pub async fn karar_handler(State(u): State<Ortak>, Json(body): Json<Value>) -> Response {
    let state_t = {
        let x = s(body.get("state").unwrap_or(&Value::Null));
        let x = if x.is_empty() { s(body.get("text").unwrap_or(&Value::Null)) } else { x };
        x.trim().to_string()
    };
    if state_t.is_empty() {
        return json_yanit(json!({"code": "bad_request", "message": "state gerekli"}), StatusCode::BAD_REQUEST);
    }
    let tier = body.get("tier").and_then(|v| v.as_str())
        .filter(|t| ["low", "medium", "high", "auto"].contains(t)).map(|x| x.to_string());
    let verilen: Vec<String> = arr(body.get("adaylar").unwrap_or(&Value::Null)).iter().map(|v| s(v)).collect();
    let adaylar = if !verilen.is_empty() {
        verilen
    } else {
        modeller(&u).iter()
            .filter(|m| tier.is_none() || tier.as_deref() == Some("auto") || m.get("tier").and_then(|v| v.as_str()) == tier.as_deref())
            .map(|m| s(m.get("ref").unwrap_or(&Value::Null))).collect()
    };
    match karar_ver(&u, &state_t, tier.as_deref(), adaylar).await {
        Ok(mut sonuc) => {
            let mut o = json!({"model": sonuc.get("hakem").cloned().unwrap_or(Value::Null), "tier": tier});
            if let Some(so) = sonuc.as_object_mut() {
                for (k, v) in so.clone() { o.as_object_mut().unwrap().insert(k, v); }
            }
            json_yanit(o, StatusCode::OK)
        }
        Err(e) => json_yanit(e.json(), StatusCode::BAD_REQUEST),
    }
}

// ---------- saglayici ekle/sil/test + tarama ----------

const ATLA: [&str; 24] = ["embed", "embedding", "decision", "rerank", "moderation", "guard", "parse", "ocr", "asr", "tts", "transcri", "whisper", "parakeet", "detector", "calibration", "protein", "molecule", "fold", "pose", "segmentation", "nmt", "translate", "safety", "embedding"];

const NVIDIA_ALLOW: [&str; 15] = [
    "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning", "nvidia/nemotron-3-ultra-550b-a55b",
    "nvidia/nemotron-3.5-lightning-30b-a3b", "nvidia/nemotron-3.5-super-vl-120b-a12b",
    "nvidia/nemotron-3.5-bolt-e4b", "moonshotai/kimi-k3.1-pro", "z-ai/glm-5.3-flash",
    "minimaxai/minimax-m3.1-flash", "mistralai/mistral-large-4-1t-a52b",
    "stepfun-ai/step-5-preview", "google/gemma-3-12b-it", "google/gemma-3-4b-it",
    "thinkingmachines/inkling-2-mini", "thinkingmachines/inkling-2-small", "poolside/laguna-xs-2.1",
];

fn ek_bilgisi(refs: &str) -> Option<(Vec<String>, Vec<String>)> {
    match refs {
        "go/gemini-4-argon" => Some((vec!["text".into(), "image".into(), "tools".into(), "stream".into()], vec!["strong".into(), "vision".into()])),
        "go/step-5" => Some((vec!["text".into(), "image".into(), "tools".into(), "stream".into()], vec!["strong".into(), "long".into(), "code".into()])),
        "go/glm-5.3-flash" => Some((vec!["text".into(), "image".into(), "tools".into(), "stream".into()], vec!["fast".into(), "code".into()])),
        "go/minimax-m3.1-flash" => Some((vec!["text".into(), "image".into(), "tools".into(), "stream".into()], vec!["fast".into(), "vision".into()])),
        "go/muse-ember-1.1-free" => Some((vec!["text".into(), "image".into(), "tools".into(), "stream".into()], vec!["fast".into(), "free".into()])),
        "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning" => Some((vec!["text".into(), "image".into(), "audio".into(), "video".into(), "tools".into(), "stream".into()], vec!["strong".into(), "vision".into(), "long".into()])),
        "nvidia/nemotron-3.5-super-vl-120b-a12b" => Some((vec!["text".into(), "image".into(), "tools".into(), "stream".into()], vec!["strong".into(), "vision".into()])),
        "nvidia/nemotron-3-ultra-550b-a55b" => Some((vec!["text".into(), "tools".into(), "stream".into()], vec!["strong".into(), "long".into(), "tools".into()])),
        "nvidia/nemotron-3.5-lightning-30b-a3b" => Some((vec!["text".into(), "tools".into(), "stream".into()], vec!["fast".into(), "tools".into()])),
        "moonshotai/kimi-k3.1-pro" => Some((vec!["text".into(), "tools".into(), "stream".into()], vec!["strong".into(), "long".into(), "code".into()])),
        "z-ai/glm-5.3-flash" => Some((vec!["text".into(), "image".into(), "tools".into(), "stream".into()], vec!["fast".into(), "vision".into(), "code".into()])),
        "minimaxai/minimax-m3.1-flash" => Some((vec!["text".into(), "image".into(), "tools".into(), "stream".into()], vec!["fast".into(), "vision".into()])),
        "mistralai/mistral-large-4-1t-a52b" => Some((vec!["text".into(), "image".into(), "tools".into(), "stream".into()], vec!["strong".into(), "vision".into()])),
        "stepfun-ai/step-5-preview" => Some((vec!["text".into(), "image".into(), "tools".into(), "stream".into()], vec!["strong".into(), "vision".into(), "long".into(), "code".into()])),
        "google/gemma-3-12b-it" | "google/gemma-3-4b-it" | "thinkingmachines/inkling-2-mini" | "thinkingmachines/inkling-2-small" =>
            Some((vec!["text".into(), "image".into(), "stream".into()], vec!["fast".into(), "vision".into()])),
        "poolside/laguna-xs-2.1" => Some((vec!["text".into(), "tools".into(), "stream".into()], vec!["code".into()])),
        _ => None,
    }
}

fn etiketler(id: &str) -> Vec<String> {
    let k = id.to_lowercase();
    let mut t: Vec<String> = Vec::new();
    let mut ekle = |x: &str, t: &mut Vec<String>| { if !t.contains(&x.to_string()) { t.push(x.to_string()); } };
    if k.contains("free") { ekle("free", &mut t); }
    if ["flash", "mini", "nano", "light", "lite", "e4b", "e5", "small", "haiku", "fast"].iter().any(|w| k.contains(w)) { ekle("fast", &mut t); }
    if ["ultra", "max", "large", "pro", "strong", "spark", "kimi", "glm-5.4", "minimax-m4"].iter().any(|w| k.contains(w)) { ekle("strong", &mut t); }
    if k.contains("code") || k.contains("coder") || k.contains("laguna") { ekle("code", &mut t); }
    if ["omni", "vision", "vl", "gemini"].iter().any(|w| k.contains(w)) { ekle("vision", &mut t); }
    if t.is_empty() { t.push("tools".into()); }
    t
}

async fn tara(saglayici: &Value, key: &str) -> Result<Vec<Value>, String> {
    let pid = s(saglayici.get("id").unwrap_or(&Value::Null));
    let base = s(saglayici.get("baseUrl").unwrap_or(&Value::Null)).trim_end_matches('/').to_string();
    let url = format!("{base}/models");
    let mut r = istemci_sure(30).get(&url).header("Authorization", format!("Bearer {key}"));
    if let Some(hs) = saglayici.get("headers").and_then(|v| v.as_object()) {
        for (k, v) in hs { if let Some(vs) = v.as_str() { r = r.header(k, vs); } }
    }
    let resp = r.send().await.map_err(|e| e.to_string())?;
    let status = resp.status();
    if !status.is_success() {
        return Err(format!("HTTP {} {}", status.as_u16(), status.canonical_reason().unwrap_or("")));
    }
    let veri: Value = resp.json().await.map_err(|e| e.to_string())?;
    let data = arr(veri.get("data").unwrap_or(&Value::Null)).clone();
    // kayit: id -> (modalities.input, tools.supported)
    let mut kayit: HashMap<String, (Option<Vec<String>>, Option<bool>)> = HashMap::new();
    for d in &data {
        let id = s(d.get("id").unwrap_or(&Value::Null));
        if id.is_empty() { continue; }
        let modlar = d.get("modalities").and_then(|m| m.get("input")).and_then(|v| v.as_array())
            .map(|a| a.iter().map(|x| s(x)).collect());
        let arac = d.get("capabilities").and_then(|c| c.get("tools")).and_then(|t| t.get("supported")).and_then(|v| v.as_bool());
        kayit.insert(id, (modlar, arac));
    }
    let mut out: Vec<Value> = Vec::new();
    for d in &data {
        let typ = d.get("type").and_then(|v| v.as_str());
        if let Some(t) = typ { if t != "chat" { continue; } }
        let id = s(d.get("id").unwrap_or(&Value::Null));
        if id.is_empty() { continue; }
        let kl = id.to_lowercase();
        if ATLA.iter().any(|w| kl.contains(w)) { continue; }
        let kisa = if id.starts_with(&format!("{pid}/")) { id[pid.len() + 1..].to_string() } else { id.clone() };
        let refs = if pid == "nvidia" && id.contains('/') { id.clone() } else { format!("{pid}/{kisa}") };
        if pid == "nvidia" && !NVIDIA_ALLOW.contains(&refs.as_str()) { continue; }
        let ek = ek_bilgisi(&refs);
        let tags = ek.as_ref().map(|e| e.1.clone()).unwrap_or_else(|| etiketler(&id));
        let caps: Vec<String> = {
            let k = kayit.get(&id);
            let mod_caps = k.and_then(|(m, _)| m.as_ref().map(|mods| {
                let mut caps: Vec<String> = vec!["text".into(), "stream".into()];
                if k.map(|x| x.1).flatten().unwrap_or(true) { caps.push("tools".into()); }
                for mm in mods {
                    let t = mm.to_lowercase();
                    if t == "text" { continue; }
                    if t.starts_with("image/") { caps.push("image".into()); }
                    else if t.starts_with("audio/") { caps.push("audio".into()); }
                    else if t.starts_with("video/") { caps.push("video".into()); }
                    else if t == "application/pdf" { caps.push("file".into()); }
                }
                caps
            }));
            mod_caps.or_else(|| ek.as_ref().map(|e| e.0.clone()))
                .unwrap_or_else(|| {
                    let mut caps: Vec<String> = vec!["text".into(), "tools".into(), "stream".into()];
                    if tags.contains(&"vision".to_string()) { caps.push("image".into()); }
                    if kl.contains("omni") { caps.push("audio".into()); caps.push("video".into()); }
                    caps
                })
        };
        out.push(json!({
            "ref": refs, "provider": pid, "native": id, "caps": caps, "tags": tags,
        }));
    }
    Ok(out)
}

fn tiers_temizle(u: &Uygulama, id: &str) {
    let mut t = u.tiers.lock().unwrap();
    if let Some(gruplar) = t.get_mut("tiers").and_then(|v| v.as_object_mut()) {
        for (_, grup) in gruplar.iter_mut() {
            if let Some(a) = grup.get_mut("models").and_then(|v| v.as_array_mut()) {
                a.retain(|r| !s(r).starts_with(&format!("{id}/")));
            }
        }
    }
}

fn tier_ata(u: &Uygulama, m: &Value) {
    let tags = tags_of(m);
    let lv = if tags.contains(&"strong".to_string()) { "high" } else if tags.contains(&"fast".to_string()) { "low" } else { "medium" };
    let refs = s(m.get("ref").unwrap_or(&Value::Null));
    let mut t = u.tiers.lock().unwrap();
    if t.get("tiers").is_none() { t.as_object_mut().unwrap().insert("tiers".into(), json!({})); }
    let gruplar = t.get_mut("tiers").and_then(|v| v.as_object_mut()).unwrap();
    let grup = gruplar.entry(lv.to_string()).or_insert_with(|| json!({"models": []}));
    let a = grup.as_object_mut().unwrap().entry("models".to_string()).or_insert_with(|| json!([]));
    if let Some(arrv) = a.as_array_mut() {
        if !arrv.iter().any(|x| s(x) == refs) { arrv.push(json!(refs)); }
    }
}

fn dosya_yaz(yol: &std::path::Path, veri: &Value) {
    let _ = std::fs::write(yol, format!("{}\n", serde_json::to_string_pretty(veri).unwrap_or_default()));
}

fn havuz_yaz(u: &Uygulama) {
    dosya_yaz(&u.havuzlar.join("providers.json"), &json!({
        "format": "sakai/pools/providers/1",
        "providers": saglayicilar(u),
    }));
    dosya_yaz(&u.havuzlar.join("models.json"), &json!({
        "format": "sakai/pools/models/1",
        "models": modeller(u),
    }));
    let t = u.tiers.lock().unwrap().clone();
    dosya_yaz(&u.havuzlar.join("tiers.json"), &t);
}

fn anahtar_yaz(u: &Uygulama, env: &str, deger: &str) {
    std::env::set_var(env, deger);
    u.anahtarlar.lock().unwrap().insert(env.to_string(), deger.to_string());
    let yol = u.havuzlar.join("keys.json");
    let mut mevcut = crate::json_dosya_oku(&yol);
    let mut keys = mevcut.get("keys").and_then(|v| v.as_object()).cloned().unwrap_or_default();
    keys.insert(env.to_string(), json!(deger));
    mevcut = json!({"format": "sakai/pools/keys/1", "keys": keys});
    dosya_yaz(&yol, &mevcut);
}

fn guvenli_saglayici(u: &Uygulama, p: &Value) -> Value {
    let id = s(p.get("id").unwrap_or(&Value::Null));
    let key_env = s(p.get("keyEnv").unwrap_or(&Value::Null));
    json!({
        "id": id,
        "adapter": p.get("adapter").cloned().unwrap_or(Value::Null),
        "baseUrl": p.get("baseUrl").cloned().unwrap_or(Value::Null),
        "keyEnv": key_env,
        "builtin": id == "nvidia" || id == "go",
        "hasKey": !anahtar_bul(u, &key_env).is_empty(),
        "models": modeller(u).iter().filter(|m| s(m.get("provider").unwrap_or(&Value::Null)) == id).count(),
    })
}

pub async fn saglayici_kaydet(State(u): State<Ortak>, Json(body): Json<Value>) -> Response {
    let id = s(body.get("id").unwrap_or(&Value::Null)).trim().to_lowercase();
    let id_ok = !id.is_empty() && id.len() >= 2 && id.len() <= 24
        && id.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_' || c == '-')
        && id.chars().next().map(|c| c.is_ascii_lowercase() || c.is_ascii_digit()).unwrap_or(false);
    if !id_ok {
        return json_yanit(json!({"code": "bad_request", "message": "id 2-24 karakter: a-z 0-9 _ -"}), StatusCode::BAD_REQUEST);
    }
    let adapter = { let x = s(body.get("adapter").unwrap_or(&Value::Null)); let x = x.trim().to_string(); if x.is_empty() { "openai".into() } else { x } };
    if !["openai", "anthropic", "google"].contains(&adapter.as_str()) {
        return json_yanit(json!({"code": "bad_request", "message": "adapter: openai | anthropic | google"}), StatusCode::BAD_REQUEST);
    }
    let base_url = s(body.get("baseUrl").unwrap_or(&Value::Null)).trim().trim_end_matches('/').to_string();
    if !(base_url.starts_with("http://") || base_url.starts_with("https://")) || base_url.is_empty() || base_url.contains(char::is_whitespace) {
        return json_yanit(json!({"code": "bad_request", "message": "baseUrl http(s) olmali"}), StatusCode::BAD_REQUEST);
    }
    let mevcut = saglayicilar(&u).into_iter().find(|p| s(p.get("id").unwrap_or(&Value::Null)) == id);
    let key_env = mevcut.as_ref().map(|m| s(m.get("keyEnv").unwrap_or(&Value::Null)))
        .unwrap_or_else(|| format!("SAKAI_KEY_{}", id.chars().map(|c| if c.is_ascii_alphanumeric() { c.to_ascii_uppercase() } else { '_' }).collect::<String>()));
    let anahtar = s(body.get("key").unwrap_or(&Value::Null)).trim().to_string();
    if !anahtar.is_empty() {
        anahtar_yaz(&u, &key_env, &anahtar);
    }
    if anahtar_bul(&u, &key_env).is_empty() {
        return json_yanit(json!({"code": "bad_request", "message": "anahtar gerekli"}), StatusCode::BAD_REQUEST);
    }
    let mut yeni = json!({"id": id, "adapter": adapter, "baseUrl": base_url, "keyEnv": key_env});
    if let Some(m) = &mevcut {
        if let Some(h) = m.get("headers") { yeni.as_object_mut().unwrap().insert("headers".into(), h.clone()); }
        if let Some(o) = m.get("options") { yeni.as_object_mut().unwrap().insert("options".into(), o.clone()); }
    }
    {
        let mut sag = u.saglayicilar.lock().unwrap();
        if let Some(i) = sag.iter().position(|p| s(p.get("id").unwrap_or(&Value::Null)) == id) {
            sag[i] = yeni.clone();
        } else {
            sag.push(yeni.clone());
        }
    }
    let mut sayi = 0usize;
    let mut tarama_hatasi: Option<String> = None;
    match tara(&yeni, &anahtar_bul(&u, &key_env)).await {
        Ok(liste) => {
            tiers_temizle(&u, &id);
            sayi = liste.len();
            {
                let mut modlar = u.modeller.lock().unwrap();
                modlar.retain(|m| s(m.get("provider").unwrap_or(&Value::Null)) != id);
                modlar.extend(liste.clone());
            }
            for m in &liste { tier_ata(&u, m); }
        }
        Err(e) => tarama_hatasi = Some(e),
    }
    havuz_yaz(&u);
    let mut o = json!({"provider": guvenli_saglayici(&u, &yeni), "models": sayi});
    if let Some(e) = tarama_hatasi {
        o.as_object_mut().unwrap().insert("scanError".into(), json!(e));
    }
    json_yanit(o, StatusCode::OK)
}

pub async fn saglayici_sil(State(u): State<Ortak>, Path(id): Path<String>) -> Response {
    let id = id;
    let sag = saglayicilar(&u);
    let bulunan = sag.iter().find(|p| s(p.get("id").unwrap_or(&Value::Null)) == id).cloned();
    let bulunan = match bulunan {
        Some(b) => b,
        None => return json_yanit(json!({"code": "not_found", "message": format!("saglayici yok: {id}")}), StatusCode::NOT_FOUND),
    };
    if id == "nvidia" || id == "go" {
        return json_yanit(json!({"code": "bad_request", "message": "yerlesik saglayici silinemez"}), StatusCode::BAD_REQUEST);
    }
    let env = s(bulunan.get("keyEnv").unwrap_or(&Value::Null));
    // yalniz keys.json'daysa sil
    {
        let yol = u.havuzlar.join("keys.json");
        let mevcut = crate::json_dosya_oku(&yol);
        if let Some(keys) = mevcut.get("keys").and_then(|v| v.as_object()) {
            if keys.contains_key(&env) {
                let mut keys2 = keys.clone();
                keys2.remove(&env);
                dosya_yaz(&yol, &json!({"format": "sakai/pools/keys/1", "keys": keys2}));
                std::env::remove_var(&env);
                u.anahtarlar.lock().unwrap().remove(&env);
            }
        }
    }
    {
        let mut sag2 = u.saglayicilar.lock().unwrap();
        sag2.retain(|p| s(p.get("id").unwrap_or(&Value::Null)) != id);
    }
    {
        let mut modlar = u.modeller.lock().unwrap();
        modlar.retain(|m| s(m.get("provider").unwrap_or(&Value::Null)) != id);
    }
    tiers_temizle(&u, &id);
    havuz_yaz(&u);
    json_yanit(json!({"ok": true, "id": id}), StatusCode::OK)
}

pub async fn saglayici_test(State(u): State<Ortak>, Json(body): Json<Value>) -> Response {
    test_uygula(u, body, None).await
}

pub async fn saglayici_test_id(State(u): State<Ortak>, Path(id): Path<String>, Json(body): Json<Value>) -> Response {
    test_uygula(u, body, Some(id)).await
}

async fn test_uygula(u: Ortak, body: Value, id: Option<String>) -> Response {
    let mevcut = id.as_ref().and_then(|id| saglayicilar(&u).into_iter().find(|p| s(p.get("id").unwrap_or(&Value::Null)) == *id));
    let base_url = {
        let x = s(body.get("baseUrl").unwrap_or(&Value::Null)); let x = x.trim().to_string();
        if !x.is_empty() { x } else { mevcut.as_ref().map(|m| s(m.get("baseUrl").unwrap_or(&Value::Null))).unwrap_or_default() }
    };
    let base_url = base_url.trim_end_matches('/').to_string();
    if !(base_url.starts_with("http://") || base_url.starts_with("https://")) || base_url.contains(char::is_whitespace) {
        return json_yanit(json!({"ok": false, "message": "baseUrl http(s) olmali"}), StatusCode::OK);
    }
    let key_env = mevcut.as_ref().map(|m| s(m.get("keyEnv").unwrap_or(&Value::Null)));
    let anahtar = {
        let x = s(body.get("key").unwrap_or(&Value::Null));
        if !x.trim().is_empty() { x.trim().to_string() }
        else if let Some(ke) = &key_env { anahtar_bul(&u, ke) }
        else { String::new() }
    };
    if anahtar.is_empty() {
        return json_yanit(json!({"ok": false, "message": "anahtar gerekli"}), StatusCode::OK);
    }
    let hedef = json!({
        "id": mevcut.as_ref().map(|m| s(m.get("id").unwrap_or(&Value::Null)))
            .unwrap_or_else(|| { let x = s(body.get("id").unwrap_or(&Value::Null)); let x = x.trim().to_lowercase(); if x.is_empty() { "test".into() } else { x } }),
        "adapter": mevcut.as_ref().map(|m| s(m.get("adapter").unwrap_or(&Value::Null)))
            .unwrap_or_else(|| { let x = s(body.get("adapter").unwrap_or(&Value::Null)); if x.is_empty() { "openai".into() } else { x } }),
        "baseUrl": base_url,
        "keyEnv": key_env.unwrap_or_else(|| "TEST".into()),
    });
    match tara(&hedef, &anahtar).await {
        Ok(liste) => {
            let refs: Vec<Value> = liste.iter().take(8).map(|m| m.get("ref").cloned().unwrap_or(Value::Null)).collect();
            json_yanit(json!({"ok": true, "count": liste.len(), "refs": refs}), StatusCode::OK)
        }
        Err(e) => json_yanit(json!({"ok": false, "message": e}), StatusCode::OK),
    }
}

// ---------- amaclar / profiller / ice aktarma ----------

const AMACLAR: [&str; 7] = ["chat", "embed", "rerank", "safety", "pii", "translate", "decide"];

fn amac_etiketi(a: &str) -> &'static str {
    match a {
        "chat" => "Text to text", "embed" => "Embedding", "rerank" => "Rerank",
        "safety" => "Safety", "pii" => "PII", "translate" => "Translate", "decide" => "Decide",
        _ => "",
    }
}

fn ref_gecerli(r: &str) -> bool {
    let mut parca = r.split('/');
    let ilk = match parca.next() { Some(x) => x, None => return false };
    if ilk.is_empty() || !ilk.chars().next().map(|c| c.is_ascii_alphanumeric()).unwrap_or(false) { return false; }
    if !ilk.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-')) { return false; }
    let mut var_mi = false;
    for p in parca {
        var_mi = true;
        if p.is_empty() || p.chars().any(|c| c.is_whitespace()) { return false; }
    }
    var_mi
}

pub async fn amaclar_kaydet(State(u): State<Ortak>, Json(body): Json<Value>) -> Response {
    // amaclariDogrula portu
    let ham = match body.get("purposes").and_then(|v| v.as_object()) {
        Some(o) => o.clone(),
        None => return json_yanit(json!({"code": "bad_request", "message": "purposes alani yok"}), StatusCode::BAD_REQUEST),
    };
    let taban = u.amaclar.lock().unwrap().clone();
    let mut cfg_purposes = Map::new();
    for a in AMACLAR {
        let modelleri: Vec<Value> = arr(taban.get("purposes").and_then(|p| p.get(a)).and_then(|x| x.get("models")).unwrap_or(&Value::Null)).clone();
        cfg_purposes.insert(a.to_string(), json!({"label": amac_etiketi(a), "models": modelleri}));
    }
    for (ad, deger) in &ham {
        let ad_ok = !ad.is_empty()
            && ad.chars().next().map(|c| c.is_ascii_lowercase()).unwrap_or(false)
            && ad.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_' || c == '-');
        if !ad_ok {
            return json_yanit(json!({"code": "bad_request", "message": format!("gecersiz amac: {ad}")}), StatusCode::BAD_REQUEST);
        }
        if !AMACLAR.contains(&ad.as_str()) {
            return json_yanit(json!({"code": "bad_request", "message": format!("bilinmeyen amac: {ad}")}), StatusCode::BAD_REQUEST);
        }
        let modeller_ham = match deger.get("models").and_then(|v| v.as_array()) {
            Some(a) => a.clone(),
            None => return json_yanit(json!({"code": "bad_request", "message": format!("models dizisi yok: {ad}")}), StatusCode::BAD_REQUEST),
        };
        if modeller_ham.len() > 64 {
            return json_yanit(json!({"code": "bad_request", "message": format!("cok fazla model: {ad}")}), StatusCode::BAD_REQUEST);
        }
        let mut temiz: Vec<Value> = Vec::new();
        for m in &modeller_ham {
            let ms = m.as_str().unwrap_or("");
            if m.as_str().is_none() || !ref_gecerli(ms) {
                return json_yanit(json!({"code": "bad_request", "message": format!("gecersiz model: {}", m)}), StatusCode::BAD_REQUEST);
            }
            if !temiz.contains(&json!(ms)) { temiz.push(json!(ms)); }
        }
        if ad != "chat" && temiz.len() > 1 { temiz.truncate(1); }
        cfg_purposes.insert(ad.clone(), json!({"label": amac_etiketi(ad), "models": temiz}));
    }
    let cfg = json!({"format": "sakai/pools/purposes/1", "purposes": cfg_purposes});
    dosya_yaz(&u.havuzlar.join("purposes.json"), &cfg);
    *u.amaclar.lock().unwrap() = cfg.clone();
    let mut o = json!({"ok": true});
    if let Some(co) = cfg.as_object() {
        for (k, v) in co { o.as_object_mut().unwrap().insert(k.clone(), v.clone()); }
    }
    json_yanit(o, StatusCode::OK)
}

pub async fn profil_kaydet(State(u): State<Ortak>, Json(body): Json<Value>) -> Response {
    let id_ham = body.get("id").and_then(|v| v.as_str()).map(|x| x.to_string());
    let pid = {
        let t = id_ham.as_deref().unwrap_or("").trim().to_string();
        if t.is_empty() { uuid::Uuid::new_v4().to_string()[..8].to_string() } else { t }
    };
    if pid == "default" {
        return json_yanit(json!({"code": "bad_request", "message": "default profil degistirilemez"}), StatusCode::BAD_REQUEST);
    }
    let ad: String = {
        let x = s(body.get("ad").unwrap_or(&Value::Null));
        let x = if x.is_empty() { "Profile".to_string() } else { x };
        x.chars().take(60).collect()
    };
    let not_t = {
        let mut x = s(body.get("not").unwrap_or(&Value::Null));
        if x.is_empty() { x = s(body.get("notlar").unwrap_or(&Value::Null)); }
        x
    };
    let now = simdi_ms();
    let db = u.db.lock().unwrap();
    let _ = db.execute(
        "INSERT INTO profiles (id,ad,notlar,created_at,updated_at) VALUES (?1,?2,?3,?4,?4)
         ON CONFLICT(id) DO UPDATE SET ad=excluded.ad, notlar=excluded.notlar, updated_at=excluded.updated_at",
        params![pid, ad, not_t, now],
    );
    let satir: Value = db.query_row(
        "SELECT id,ad,notlar,updated_at FROM profiles WHERE id=?1", params![pid],
        |r| Ok(json!({"id": r.get::<_, String>(0)?, "ad": r.get::<_, String>(1)?, "not": r.get::<_, String>(2)?, "updatedAt": r.get::<_, i64>(3)?})),
    ).unwrap_or(json!({"id": pid}));
    json_yanit(satir, StatusCode::OK)
}

pub async fn profil_sil(State(u): State<Ortak>, Path(id): Path<String>) -> Response {
    if id == "default" {
        return json_yanit(json!({"ok": false}), StatusCode::OK);
    }
    let db = u.db.lock().unwrap();
    let ok = db.execute("DELETE FROM profiles WHERE id=?1", params![id]).unwrap_or(0) > 0;
    json_yanit(json!({"ok": ok}), StatusCode::OK)
}

pub async fn thread_ice_aktar(State(u): State<Ortak>, Json(body): Json<Value>) -> Response {
    let items = arr(body.get("items").unwrap_or(&Value::Null)).clone();
    if items.is_empty() {
        return json_yanit(json!({"code": "bad_request", "message": "items gerekli"}), StatusCode::BAD_REQUEST);
    }
    let mut sayi = 0usize;
    let db = u.db.lock().unwrap();
    for it in &items {
        let title = it.get("title").and_then(|v| v.as_str()).unwrap_or("");
        let tid = uuid::Uuid::new_v4().to_string();
        let now = simdi_ms();
        let _ = db.execute(
            "INSERT INTO threads (id,title,project,summary,created_at,updated_at) VALUES (?1,?2,'default','',?3,?3)",
            params![tid, title, now],
        );
        for m in arr(it.get("messages").unwrap_or(&Value::Null)) {
            let rol = if s(m.get("role").unwrap_or(&Value::Null)) == "user" { "user" } else { "assistant" };
            let kind = if rol == "user" { "message" } else { "answer" };
            let content = m.get("content").cloned().unwrap_or(json!([]));
            olay_ekle(&db, &tid, rol, kind, &content, None);
            sayi += 1;
        }
    }
    json_yanit(json!({"ok": true, "threads": items.len(), "events": sayi}), StatusCode::OK)
}
