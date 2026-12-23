//! Core building blocks for Sakai v2: paths, config, persisted UI state, files.

pub mod capture;
pub mod config;
pub mod files;
pub mod paths;
pub mod state;
pub mod vault;

pub use config::AppConfig;
pub use paths::DataPaths;
pub use state::AppState;
