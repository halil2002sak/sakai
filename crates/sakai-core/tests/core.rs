use sakai_core::{paths::DataPaths, AppConfig, AppState};
use std::fs;

fn temp_dir(label: &str) -> std::path::PathBuf {
    let dir = std::env::temp_dir().join(format!(
        "sakai-core-test-{label}-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir_all(&dir).unwrap();
    dir
}

#[test]
fn paths_create_standard_directories() {
    let root = temp_dir("paths");
    let paths = DataPaths::at(root.join("home"));
    paths.ensure().unwrap();
    assert!(paths.root.exists());
    assert!(paths.recordings_dir().exists());
    assert!(paths.logs_dir().exists());
    assert_eq!(paths.config_file(), paths.root.join("config.json"));
}

#[test]
fn config_roundtrip_and_defaults() {
    let root = temp_dir("config");
    let path = root.join("config.json");
    let missing = AppConfig::load(&path).unwrap();
    assert_eq!(missing.locale, "tr");
    assert_eq!(missing.gateway_port, 8520);

    let mut cfg = missing;
    cfg.locale = "en".into();
    cfg.theme = "paper".into();
    cfg.save(&path).unwrap();
    let loaded = AppConfig::load(&path).unwrap();
    assert_eq!(loaded.locale, "en");
    assert_eq!(loaded.theme, "paper");
}

#[test]
fn state_roundtrip_nested_panes() {
    let root = temp_dir("state");
    let path = root.join("state.json");
    let empty = AppState::load(&path).unwrap();
    assert!(empty.workspaces.is_empty());

    let state = AppState {
        version: 1,
        active_workspace_id: "ws-1".into(),
        workspaces: vec![sakai_core::state::Workspace {
            id: "ws-1".into(),
            name: "General".into(),
            active_tab_id: "tab-1".into(),
            tabs: vec![sakai_core::state::Tab {
                id: "tab-1".into(),
                title: "Workbench".into(),
                icon: "grid".into(),
                layout: sakai_core::state::PaneNode::Leaf {
                    pane: sakai_core::state::Pane {
                        id: "pane-1".into(),
                        active_tab_id: "pt-1".into(),
                        tabs: vec![sakai_core::state::PaneTab {
                            id: "pt-1".into(),
                            app: "terminal".into(),
                            payload: serde_json::json!({ "cwd": "." }),
                        }],
                    },
                },
            }],
        }],
    };
    state.save(&path).unwrap();
    let loaded = AppState::load(&path).unwrap();
    assert_eq!(loaded.active_workspace_id, "ws-1");
    assert!(matches!(loaded.workspaces[0].tabs[0].layout, sakai_core::state::PaneNode::Leaf { .. }));
}
