//! Embedded browser webviews (WebView2 child webviews inside the main window).

use std::collections::HashMap;
use std::sync::Mutex;

use serde::Serialize;
use tauri::webview::{PageLoadEvent, WebviewBuilder};
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Url, Webview, WebviewUrl};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct BrowserEvent {
    id: String,
    url: String,
}

#[derive(Default)]
pub struct BrowserManager {
    views: Mutex<HashMap<String, Webview>>,
}

fn parse_target(raw: &str) -> Result<Url, String> {
    let trimmed = raw.trim();
    let candidate = if trimmed.contains("://") {
        trimmed.to_string()
    } else {
        format!("https://{trimmed}")
    };
    let url = Url::parse(&candidate).map_err(|err| format!("invalid URL: {err}"))?;
    if url.scheme() != "http" && url.scheme() != "https" {
        return Err("only http and https URLs are allowed".into());
    }
    Ok(url)
}

fn label_for(id: &str) -> String {
    let clean: String = id
        .chars()
        .map(|ch| if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' { ch } else { '-' })
        .collect();
    format!("browser-{clean}")
}

impl BrowserManager {
    #[allow(clippy::too_many_arguments)]
    pub fn create(
        &self,
        app: &AppHandle,
        id: &str,
        url: &str,
        x: f64,
        y: f64,
        width: f64,
        height: f64,
    ) -> Result<(), String> {
        let parsed = parse_target(url)?;
        let window = app
            .get_window("main")
            .ok_or_else(|| "main window not found".to_string())?;
        let mut views = self.views.lock().map_err(|_| "browser lock poisoned".to_string())?;
        if let Some(existing) = views.remove(id) {
            let _ = existing.close();
        }
        let app_handle = app.clone();
        let event_id = id.to_string();
        let builder = WebviewBuilder::new(label_for(id), WebviewUrl::External(parsed)).on_page_load(
            move |webview, payload| {
                if matches!(payload.event(), PageLoadEvent::Finished) {
                    let url = webview
                        .url()
                        .map(|value| value.to_string())
                        .unwrap_or_else(|_| payload.url().to_string());
                    let _ = app_handle.emit(
                        "browser:event",
                        BrowserEvent {
                            id: event_id.clone(),
                            url,
                        },
                    );
                }
            },
        );
        let view = window
            .add_child(
                builder,
                LogicalPosition::new(x, y),
                LogicalSize::new(width.max(1.0), height.max(1.0)),
            )
            .map_err(|err| err.to_string())?;
        views.insert(id.to_string(), view);
        Ok(())
    }

    pub fn set_bounds(&self, id: &str, x: f64, y: f64, width: f64, height: f64) -> Result<(), String> {
        let views = self.views.lock().map_err(|_| "browser lock poisoned".to_string())?;
        let Some(view) = views.get(id) else { return Ok(()) };
        view.set_position(LogicalPosition::new(x, y)).map_err(|err| err.to_string())?;
        view.set_size(LogicalSize::new(width.max(1.0), height.max(1.0)))
            .map_err(|err| err.to_string())
    }

    pub fn set_visible(&self, id: &str, visible: bool) -> Result<(), String> {
        let views = self.views.lock().map_err(|_| "browser lock poisoned".to_string())?;
        let Some(view) = views.get(id) else { return Ok(()) };
        let result = if visible { view.show() } else { view.hide() };
        result.map_err(|err| err.to_string())
    }

    pub fn navigate(&self, id: &str, url: &str) -> Result<(), String> {
        let parsed = parse_target(url)?;
        let views = self.views.lock().map_err(|_| "browser lock poisoned".to_string())?;
        let Some(view) = views.get(id) else { return Ok(()) };
        view.navigate(parsed).map_err(|err| err.to_string())
    }

    pub fn eval(&self, id: &str, script: &str) -> Result<(), String> {
        let views = self.views.lock().map_err(|_| "browser lock poisoned".to_string())?;
        let Some(view) = views.get(id) else { return Ok(()) };
        view.eval(script.to_string()).map_err(|err| err.to_string())
    }

    pub fn current_url(&self, id: &str) -> Result<String, String> {
        let views = self.views.lock().map_err(|_| "browser lock poisoned".to_string())?;
        let Some(view) = views.get(id) else { return Ok(String::new()) };
        view.url().map(|url| url.to_string()).map_err(|err| err.to_string())
    }

    pub fn close(&self, id: &str) {
        if let Ok(mut views) = self.views.lock() {
            if let Some(view) = views.remove(id) {
                let _ = view.close();
            }
        }
    }
}

impl Drop for BrowserManager {
    fn drop(&mut self) {
        if let Ok(mut views) = self.views.lock() {
            for (_, view) in views.drain() {
                let _ = view.close();
            }
        }
    }
}
