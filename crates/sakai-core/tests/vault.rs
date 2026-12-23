use sakai_core::vault::{self, VaultData, VaultEntry};

fn temp_vault(label: &str) -> std::path::PathBuf {
    let dir = std::env::temp_dir().join(format!(
        "sakai-vault-test-{label}-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    std::fs::create_dir_all(&dir).unwrap();
    dir.join("vault.json")
}

#[test]
fn vault_roundtrip_and_wrong_password() {
    let path = temp_vault("roundtrip");
    assert!(!vault::exists(&path));
    let data = VaultData {
        version: 1,
        entries: vec![VaultEntry {
            id: "e1".into(),
            title: "Example".into(),
            username: "user@example.com".into(),
            password: "secret".into(),
            url: "https://example.com".into(),
            notes: String::new(),
        }],
    };
    vault::save(&path, "master-password", &data).unwrap();
    assert!(vault::exists(&path));
    let text = std::fs::read_to_string(&path).unwrap();
    assert!(!text.contains("secret"));
    let loaded = vault::load(&path, "master-password").unwrap();
    assert_eq!(loaded.entries.len(), 1);
    assert_eq!(loaded.entries[0].password, "secret");
    assert!(matches!(vault::load(&path, "wrong"), Err(vault::VaultError::WrongPassword)));
}

#[test]
fn missing_vault_is_empty() {
    let path = temp_vault("missing");
    let loaded = vault::load(&path, "anything").unwrap();
    assert!(loaded.entries.is_empty());
}
