//! Encrypted local vault for passwords and keys (Argon2id + AES-256-GCM).

use std::fs;
use std::io;
use std::path::Path;

use aes_gcm::aead::{rand_core::RngCore, Aead, OsRng};
use aes_gcm::{Aes256Gcm, KeyInit, Nonce};
use argon2::Argon2;
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine as _;
use serde::{Deserialize, Serialize};
use thiserror::Error;

const SALT_LEN: usize = 16;
const NONCE_LEN: usize = 12;

#[derive(Debug, Error)]
pub enum VaultError {
    #[error(transparent)]
    Io(#[from] io::Error),
    #[error("wrong password or corrupted vault")]
    WrongPassword,
    #[error("invalid vault format")]
    InvalidFormat,
    #[error("encryption failed")]
    Crypto,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct VaultData {
    pub version: u32,
    pub entries: Vec<VaultEntry>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct VaultEntry {
    pub id: String,
    pub title: String,
    pub username: String,
    pub password: String,
    pub url: String,
    pub notes: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct VaultFile {
    version: u32,
    kdf: String,
    salt: String,
    nonce: String,
    ciphertext: String,
}

fn derive_key(password: &str, salt: &[u8]) -> Result<[u8; 32], VaultError> {
    let mut key = [0u8; 32];
    Argon2::default()
        .hash_password_into(password.as_bytes(), salt, &mut key)
        .map_err(|_| VaultError::Crypto)?;
    Ok(key)
}

pub fn save(path: &Path, password: &str, data: &VaultData) -> Result<(), VaultError> {
    let mut salt = [0u8; SALT_LEN];
    let mut nonce_bytes = [0u8; NONCE_LEN];
    OsRng.fill_bytes(&mut salt);
    OsRng.fill_bytes(&mut nonce_bytes);
    let key = derive_key(password, &salt)?;
    let cipher = Aes256Gcm::new_from_slice(&key).map_err(|_| VaultError::Crypto)?;
    let plain = serde_json::to_vec(data).map_err(|_| VaultError::InvalidFormat)?;
    let ciphertext = cipher
        .encrypt(Nonce::from_slice(&nonce_bytes), plain.as_ref())
        .map_err(|_| VaultError::Crypto)?;
    let file = VaultFile {
        version: 1,
        kdf: "argon2id".into(),
        salt: BASE64.encode(salt),
        nonce: BASE64.encode(nonce_bytes),
        ciphertext: BASE64.encode(ciphertext),
    };
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let body = serde_json::to_vec_pretty(&file).map_err(|_| VaultError::InvalidFormat)?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, body)?;
    fs::rename(tmp, path)?;
    Ok(())
}

pub fn load(path: &Path, password: &str) -> Result<VaultData, VaultError> {
    match fs::read_to_string(path) {
        Ok(text) => decrypt_text(&text, password),
        Err(err) if err.kind() == io::ErrorKind::NotFound => Ok(VaultData { version: 1, entries: Vec::new() }),
        Err(err) => Err(err.into()),
    }
}

pub fn decrypt_text(text: &str, password: &str) -> Result<VaultData, VaultError> {
    let file: VaultFile = serde_json::from_str(text).map_err(|_| VaultError::InvalidFormat)?;
    let salt = BASE64.decode(file.salt).map_err(|_| VaultError::InvalidFormat)?;
    let nonce = BASE64.decode(file.nonce).map_err(|_| VaultError::InvalidFormat)?;
    let ciphertext = BASE64.decode(file.ciphertext).map_err(|_| VaultError::InvalidFormat)?;
    if nonce.len() != NONCE_LEN {
        return Err(VaultError::InvalidFormat);
    }
    let key = derive_key(password, &salt)?;
    let cipher = Aes256Gcm::new_from_slice(&key).map_err(|_| VaultError::Crypto)?;
    let plain = cipher
        .decrypt(Nonce::from_slice(&nonce), ciphertext.as_ref())
        .map_err(|_| VaultError::WrongPassword)?;
    serde_json::from_slice(&plain).map_err(|_| VaultError::InvalidFormat)
}

pub fn exists(path: &Path) -> bool {
    path.is_file()
}
