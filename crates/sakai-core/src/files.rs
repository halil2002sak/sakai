use std::io;
use std::path::{Component, Path, PathBuf};

use serde::Serialize;
use thiserror::Error;

pub const MAX_TEXT_FILE_BYTES: u64 = 2_000_000;

#[derive(Debug, Error)]
pub enum FileError {
    #[error("invalid path")]
    InvalidPath,
    #[error("file is too large")]
    TooLarge,
    #[error("binary file is not supported")]
    Binary,
    #[error("root folder cannot be removed")]
    RootDelete,
    #[error("target already exists")]
    AlreadyExists,
    #[error(transparent)]
    Io(#[from] io::Error),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
}

/// Resolve a user-supplied relative path inside `root`, rejecting traversal and absolute paths.
pub fn resolve(root: &Path, relative: &str) -> Result<PathBuf, FileError> {
    let mut out = root.to_path_buf();
    for component in Path::new(relative).components() {
        match component {
            Component::Normal(segment) => out.push(segment),
            Component::CurDir => {}
            _ => return Err(FileError::InvalidPath),
        }
    }
    Ok(out)
}

fn normalize_rel(root: &Path, path: &Path) -> String {
    match path.strip_prefix(root) {
        Ok(rel) => rel.to_string_lossy().replace('\\', "/"),
        Err(_) => path.to_string_lossy().replace('\\', "/"),
    }
}

pub async fn list(root: &Path, relative: &str) -> Result<Vec<FileEntry>, FileError> {
    let dir = resolve(root, relative)?;
    let mut entries = Vec::new();
    let mut reader = tokio::fs::read_dir(&dir).await?;
    while let Some(entry) = reader.next_entry().await? {
        let name = entry.file_name().to_string_lossy().to_string();
        if name == "node_modules" || name == ".git" {
            continue;
        }
        let path = entry.path();
        let is_dir = entry.file_type().await?.is_dir();
        entries.push(FileEntry {
            name,
            path: normalize_rel(root, &path),
            is_dir,
        });
    }
    entries.sort_by(|a, b| b.is_dir.cmp(&a.is_dir).then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase())));
    Ok(entries)
}

pub async fn read_text(root: &Path, relative: &str) -> Result<String, FileError> {
    let path = resolve(root, relative)?;
    let meta = tokio::fs::metadata(&path).await?;
    if meta.len() > MAX_TEXT_FILE_BYTES {
        return Err(FileError::TooLarge);
    }
    let bytes = tokio::fs::read(&path).await?;
    if bytes.contains(&0) {
        return Err(FileError::Binary);
    }
    Ok(String::from_utf8_lossy(&bytes).to_string())
}

pub async fn write_text(root: &Path, relative: &str, content: &str) -> Result<(), FileError> {
    let path = resolve(root, relative)?;
    if let Some(parent) = path.parent() {
        tokio::fs::create_dir_all(parent).await?;
    }
    tokio::fs::write(&path, content.as_bytes()).await?;
    Ok(())
}

pub async fn create_file(root: &Path, relative: &str) -> Result<(), FileError> {
    let path = resolve(root, relative)?;
    if tokio::fs::try_exists(&path).await? {
        return Err(FileError::AlreadyExists);
    }
    if let Some(parent) = path.parent() {
        tokio::fs::create_dir_all(parent).await?;
    }
    tokio::fs::write(&path, b"").await?;
    Ok(())
}

pub async fn create_dir(root: &Path, relative: &str) -> Result<(), FileError> {
    let path = resolve(root, relative)?;
    if tokio::fs::try_exists(&path).await? {
        return Err(FileError::AlreadyExists);
    }
    tokio::fs::create_dir_all(&path).await?;
    Ok(())
}

pub async fn rename(root: &Path, relative: &str, new_name: &str) -> Result<String, FileError> {
    let name = new_name.trim();
    if name.is_empty() || name == "." || name == ".." || name.contains(['/', '\\']) {
        return Err(FileError::InvalidPath);
    }
    let source = resolve(root, relative)?;
    let parent = source.parent().ok_or(FileError::InvalidPath)?;
    let target = parent.join(name);
    if tokio::fs::try_exists(&target).await? {
        return Err(FileError::AlreadyExists);
    }
    tokio::fs::rename(&source, &target).await?;
    Ok(normalize_rel(root, &target))
}

pub async fn delete(root: &Path, relative: &str) -> Result<(), FileError> {
    let path = resolve(root, relative)?;
    if path == root {
        return Err(FileError::RootDelete);
    }
    let meta = tokio::fs::metadata(&path).await?;
    if meta.is_dir() {
        tokio::fs::remove_dir_all(&path).await?;
    } else {
        tokio::fs::remove_file(&path).await?;
    }
    Ok(())
}
