use sakai_core::files;

fn temp_root(label: &str) -> std::path::PathBuf {
    let dir = std::env::temp_dir().join(format!(
        "sakai-files-test-{label}-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

#[test]
fn resolve_rejects_traversal_and_absolute_paths() {
    let root = temp_root("resolve");
    assert!(files::resolve(&root, "../escape").is_err());
    assert!(files::resolve(&root, "a/../../escape").is_err());
    assert!(files::resolve(&root, "/etc/passwd").is_err());
    assert!(files::resolve(&root, "src/main.ts").is_ok());
}

#[tokio::test]
async fn file_operations_roundtrip() {
    let root = temp_root("ops");
    files::create_dir(&root, "src").await.unwrap();
    files::create_file(&root, "src/main.ts").await.unwrap();
    files::write_text(&root, "src/main.ts", "console.log('hi');").await.unwrap();
    assert_eq!(files::read_text(&root, "src/main.ts").await.unwrap(), "console.log('hi');");

    let entries = files::list(&root, "").await.unwrap();
    assert_eq!(entries.len(), 1);
    assert!(entries[0].is_dir);
    assert_eq!(entries[0].name, "src");

    let renamed = files::rename(&root, "src/main.ts", "app.ts").await.unwrap();
    assert_eq!(renamed, "src/app.ts");
    files::delete(&root, "src").await.unwrap();
    assert!(files::list(&root, "").await.unwrap().is_empty());
}

#[tokio::test]
async fn read_rejects_binary_and_delete_rejects_root() {
    let root = temp_root("guards");
    files::write_text(&root, "data.bin", "abc\0def").await.unwrap();
    assert!(matches!(files::read_text(&root, "data.bin").await, Err(files::FileError::Binary)));
    assert!(matches!(files::delete(&root, "").await, Err(files::FileError::RootDelete)));
}
