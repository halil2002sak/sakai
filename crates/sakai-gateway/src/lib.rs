//! Sakai v2 model gateway: provider pools, OpenAI-compatible streaming chat.

use std::collections::HashMap;
use std::fs;
use std::path::Path;

use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum GatewayError {
    #[error("provider pool is missing or invalid: {0}")]
    Pools(String),
    #[error("model not found: {0}")]
    ModelNotFound(String),
    #[error("provider has no API key configured")]
    MissingKey,
    #[error("network error: {0}")]
    Network(String),
    #[error("provider rejected the request ({status}): {body}")]
    Upstream { status: u16, body: String },
    #[error("invalid response: {0}")]
    Protocol(String),
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ProviderDef {
    pub id: String,
    #[serde(default)]
    pub adapter: String,
    #[serde(rename = "baseUrl", default)]
    pub base_url: String,
    #[serde(rename = "keyEnv", default)]
    pub key_env: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ModelDef {
    pub r#ref: String,
    pub provider: String,
    pub native: String,
    #[serde(default)]
    pub caps: Vec<String>,
    #[serde(default)]
    pub tags: Vec<String>,
}

#[derive(Debug, Clone)]
pub struct Pool {
    pub providers: HashMap<String, ProviderDef>,
    pub models: Vec<ModelDef>,
    pub keys: HashMap<String, String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelInfo {
    #[serde(rename = "ref")]
    pub model_ref: String,
    pub provider: String,
    pub native: String,
    pub caps: Vec<String>,
    pub tags: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessage {
    pub role: String,
    pub text: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatStreamEvent {
    pub request_id: String,
    pub kind: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

fn read_json(path: &Path) -> Option<Value> {
    let text = fs::read_to_string(path).ok()?;
    serde_json::from_str(&text).ok()
}

impl Pool {
    pub fn load(pools_dir: &Path) -> Result<Self, GatewayError> {
        let providers_json = read_json(&pools_dir.join("providers.json"))
            .ok_or_else(|| GatewayError::Pools(format!("cannot read {}", pools_dir.display())))?;
        let models_json = read_json(&pools_dir.join("models.json")).unwrap_or(Value::Null);
        let keys_json = read_json(&pools_dir.join("keys.json")).unwrap_or(Value::Null);

        let providers: Vec<ProviderDef> = serde_json::from_value(
            providers_json.get("providers").cloned().unwrap_or_else(|| json!([])),
        )
        .map_err(|err| GatewayError::Pools(err.to_string()))?;
        let models: Vec<ModelDef> = serde_json::from_value(
            models_json.get("models").cloned().unwrap_or_else(|| json!([])),
        )
        .unwrap_or_default();
        let keys: HashMap<String, String> = keys_json
            .get("keys")
            .and_then(|keys| serde_json::from_value(keys.clone()).ok())
            .unwrap_or_default();

        Ok(Self {
            providers: providers.into_iter().map(|provider| (provider.id.clone(), provider)).collect(),
            models,
            keys,
        })
    }

    pub fn model_list(&self) -> Vec<ModelInfo> {
        self.models
            .iter()
            .map(|model| ModelInfo {
                model_ref: model.r#ref.clone(),
                provider: model.provider.clone(),
                native: model.native.clone(),
                caps: model.caps.clone(),
                tags: model.tags.clone(),
            })
            .collect()
    }

    fn resolve(&self, model_ref: &str) -> Result<(&ModelDef, &ProviderDef, String), GatewayError> {
        let model = self
            .models
            .iter()
            .find(|model| model.r#ref == model_ref)
            .ok_or_else(|| GatewayError::ModelNotFound(model_ref.to_string()))?;
        let provider = self
            .providers
            .get(&model.provider)
            .ok_or_else(|| GatewayError::Pools(format!("provider not found: {}", model.provider)))?;
        let key = if provider.key_env.is_empty() {
            String::new()
        } else {
            std::env::var(&provider.key_env)
                .ok()
                .filter(|value| !value.is_empty())
                .or_else(|| self.keys.get(&provider.key_env).cloned())
                .unwrap_or_default()
        };
        if !provider.key_env.is_empty() && key.is_empty() {
            return Err(GatewayError::MissingKey);
        }
        Ok((model, provider, key))
    }

    pub fn endpoint(&self, model_ref: &str) -> Result<(String, String), GatewayError> {
        let (_model, provider, key) = self.resolve(model_ref)?;
        let base = provider.base_url.trim_end_matches('/');
        Ok((format!("{base}/chat/completions"), if key.is_empty() { String::new() } else { key }))
    }
}

pub struct ChatRequest<'a> {
    pub model_ref: &'a str,
    pub messages: &'a [ChatMessage],
    pub system: Option<&'a str>,
}

/// Stream chat deltas from an OpenAI-compatible provider. Calls `on_delta` for each text chunk.
pub async fn stream_chat<F>(
    pool: &Pool,
    request: ChatRequest<'_>,
    mut on_delta: F,
) -> Result<String, GatewayError>
where
    F: FnMut(String),
{
    let (model, provider, key) = pool.resolve(request.model_ref)?;
    if !provider.adapter.is_empty() && provider.adapter != "openai" && provider.adapter != "anthropic" && provider.adapter != "google" {
        return Err(GatewayError::Pools(format!("unsupported adapter: {}", provider.adapter)));
    }
    let url = format!("{}/chat/completions", provider.base_url.trim_end_matches('/'));
    let mut messages = Vec::new();
    if let Some(system) = request.system.filter(|text| !text.trim().is_empty()) {
        messages.push(json!({ "role": "system", "content": system }));
    }
    for message in request.messages {
        messages.push(json!({ "role": message.role, "content": message.text }));
    }
    let body = json!({
        "model": model.native,
        "messages": messages,
        "stream": true,
    });

    let client = reqwest::Client::new();
    let mut builder = client.post(url).header("content-type", "application/json").json(&body);
    if !key.is_empty() {
        builder = builder.header("authorization", format!("Bearer {key}"));
    }
    let response = builder.send().await.map_err(|err| GatewayError::Network(err.to_string()))?;
    if !response.status().is_success() {
        let status = response.status().as_u16();
        let body = response.text().await.unwrap_or_default();
        return Err(GatewayError::Upstream { status, body });
    }

    let mut full = String::new();
    let mut stream = response.bytes_stream();
    let mut buffer = String::new();
    while let Some(chunk) = stream.next().await {
        let bytes = chunk.map_err(|err| GatewayError::Network(err.to_string()))?;
        buffer.push_str(&String::from_utf8_lossy(&bytes));
        loop {
            let Some(index) = buffer.find('\n') else { break };
            let line = buffer[..index].trim_end_matches('\r').to_string();
            buffer.drain(..=index);
            let Some(data) = line.strip_prefix("data:") else { continue };
            let data = data.trim();
            if data.is_empty() || data == "[DONE]" {
                continue;
            }
            let value: Value = serde_json::from_str(data).map_err(|err| GatewayError::Protocol(err.to_string()))?;
            if let Some(delta) = value
                .pointer("/choices/0/delta/content")
                .and_then(|content| content.as_str())
            {
                if !delta.is_empty() {
                    full.push_str(delta);
                    on_delta(delta.to_string());
                }
            }
        }
    }
    Ok(full)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_pool() -> Pool {
        Pool {
            providers: HashMap::from([(
                "local".to_string(),
                ProviderDef {
                    id: "local".into(),
                    adapter: "openai".into(),
                    base_url: "http://127.0.0.1:8765/v1".into(),
                    key_env: String::new(),
                },
            )]),
            models: vec![ModelDef {
                r#ref: "local/test".into(),
                provider: "local".into(),
                native: "test".into(),
                caps: vec!["text".into()],
                tags: vec![],
            }],
            keys: HashMap::new(),
        }
    }

    #[test]
    fn resolves_endpoint_without_key_for_local_provider() {
        let pool = test_pool();
        let (url, key) = pool.endpoint("local/test").unwrap();
        assert_eq!(url, "http://127.0.0.1:8765/v1/chat/completions");
        assert!(key.is_empty());
        assert_eq!(pool.model_list().len(), 1);
        assert!(matches!(pool.endpoint("missing/model"), Err(GatewayError::ModelNotFound(_))));
    }
}
