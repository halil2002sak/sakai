use std::fs;
use std::io;
use std::path::Path;

use serde::{Deserialize, Serialize};

/// Application settings stored in `<data root>/config.json`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct AppConfig {
    pub locale: String,
    pub theme: String,
    pub shell: String,
    pub gateway_port: u16,
    pub restore_window: bool,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            locale: "tr".to_string(),
            theme: "graphite".to_string(),
            shell: "pwsh".to_string(),
            gateway_port: 8520,
            restore_window: true,
        }
    }
}

impl AppConfig {
    pub fn load(path: &Path) -> io::Result<Self> {
        match fs::read_to_string(path) {
            Ok(text) => serde_json::from_str(&text)
                .map_err(|err| io::Error::new(io::ErrorKind::InvalidData, err.to_string())),
            Err(err) if err.kind() == io::ErrorKind::NotFound => Ok(Self::default()),
            Err(err) => Err(err),
        }
    }

    pub fn save(&self, path: &Path) -> io::Result<()> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        let body = serde_json::to_vec_pretty(self)
            .map_err(|err| io::Error::new(io::ErrorKind::InvalidData, err.to_string()))?;
        let tmp = path.with_extension("json.tmp");
        fs::write(&tmp, body)?;
        fs::rename(tmp, path)
    }
}
