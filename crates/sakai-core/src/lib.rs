//! Core building blocks for Sakai v2: paths, config, persisted UI state.

pub mod config;
pub mod paths;
pub mod state;

pub use config::AppConfig;
pub use paths::DataPaths;
pub use state::AppState;
