//! Per-repository configuration for `dif`: the LLM pane's base commands, kept
//! outside the repository in `<config-root>/<repo-key>/dif.config.json`.

use std::io;
use std::path::Path;

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::protocol::fs_secure;
use crate::protocol::lock::{self, LockOptions};

mod cli;
pub mod location;

pub use cli::run_command;
pub use location::{ConfigEnv, ConfigLocation};

const CLAUDE_CMD: &str = "claude_cmd";
const CODEX_CMD: &str = "codex_cmd";

/// Config values read from a repository's `dif.config.json`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct DifConfig {
    /// Shell command used to launch Claude. Session flags are appended.
    #[serde(default = "default_claude_cmd")]
    pub claude_cmd: String,
    /// Shell command used to launch Codex. Codex-specific args are appended.
    #[serde(default = "default_codex_cmd")]
    pub codex_cmd: String,
}

impl Default for DifConfig {
    fn default() -> Self {
        Self {
            claude_cmd: default_claude_cmd(),
            codex_cmd: default_codex_cmd(),
        }
    }
}

impl DifConfig {
    /// Load the config file at `path`. A missing, unreadable, or unparsable
    /// file, and any missing field, falls back to the defaults.
    #[must_use]
    pub fn load(path: &Path) -> Self {
        std::fs::read_to_string(path)
            .ok()
            .and_then(|contents| serde_json::from_str::<Self>(&contents).ok())
            .unwrap_or_default()
    }
}

/// Persist one known config variable in `location`'s file. Creates
/// owner-only directories under the config root and replaces the file
/// atomically under a lock, keeping any other keys already in it.
pub fn set(location: &ConfigLocation, name: &str, value: &str) -> Result<()> {
    let name = normalize_name(name);
    if !is_known(&name) {
        bail!("unknown config variable `{name}` (known: {CLAUDE_CMD}, {CODEX_CMD})");
    }
    let directory = location.directory();
    fs_secure::ensure_secure_dir(&location.root, directory)
        .with_context(|| format!("could not create {}", directory.display()))?;
    let lock_path = lock::lock_path_for(&location.file);
    let _config_lock = lock::acquire(&lock_path, &LockOptions::default())?;
    let mut map = load_map(&location.file)?;
    map.insert(name, Value::from(value.trim()));
    save_map(location, &map)
}

/// Resolve one known variable from the config file at `path`, including
/// defaults.
#[must_use]
pub fn resolve_one(path: &Path, name: &str) -> Option<String> {
    let name = normalize_name(name);
    let config = DifConfig::load(path);
    match name.as_str() {
        CLAUDE_CMD => Some(config.claude_cmd),
        CODEX_CMD => Some(config.codex_cmd),
        _ => None,
    }
}

fn default_claude_cmd() -> String {
    "claude".to_owned()
}

fn default_codex_cmd() -> String {
    "codex".to_owned()
}

fn normalize_name(name: &str) -> String {
    name.trim().to_ascii_lowercase().replace('-', "_")
}

fn is_known(name: &str) -> bool {
    matches!(name, CLAUDE_CMD | CODEX_CMD)
}

fn load_map(path: &Path) -> Result<Map<String, Value>> {
    match std::fs::read(path) {
        Ok(contents) => Ok(serde_json::from_slice(&contents).unwrap_or_default()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(Map::new()),
        Err(error) => Err(error).with_context(|| format!("could not read {}", path.display())),
    }
}

fn save_map(location: &ConfigLocation, map: &Map<String, Value>) -> Result<()> {
    let body = serde_json::to_string_pretty(map)?;
    fs_secure::write_atomic(&location.file, format!("{body}\n").as_bytes())
        .with_context(|| format!("could not write {}", location.file.display()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn location_in(directory: &Path) -> ConfigLocation {
        let config_environment = ConfigEnv {
            xdg_config_home: Some(directory.display().to_string()),
            home: directory.join("home"),
        };
        ConfigLocation::for_repo_key(&config_environment, "owner/repo").unwrap()
    }

    #[test]
    fn missing_file_loads_defaults() {
        let temporary_directory = tempfile::tempdir().unwrap();
        let path = temporary_directory.path().join("dif.config.json");
        assert_eq!(DifConfig::load(&path), DifConfig::default());
    }

    #[test]
    fn unparsable_file_loads_defaults() {
        let temporary_directory = tempfile::tempdir().unwrap();
        let path = temporary_directory.path().join("dif.config.json");
        std::fs::write(&path, "not json").unwrap();
        assert_eq!(DifConfig::load(&path), DifConfig::default());
    }

    #[test]
    fn partial_file_loads_missing_fields_from_defaults() {
        let temporary_directory = tempfile::tempdir().unwrap();
        let path = temporary_directory.path().join("dif.config.json");
        std::fs::write(&path, "{\"codex_cmd\": \"codex --search\"}").unwrap();
        let partial_config = DifConfig::load(&path);
        assert_eq!(partial_config.claude_cmd, "claude");
        assert_eq!(partial_config.codex_cmd, "codex --search");
    }

    #[test]
    fn set_replaces_an_unparsable_file_and_round_trips() {
        let temporary_directory = tempfile::tempdir().unwrap();
        let location = location_in(temporary_directory.path());
        std::fs::create_dir_all(location.directory()).unwrap();
        std::fs::write(&location.file, "not json").unwrap();
        set(&location, "claude_cmd", "claude --model opus").unwrap();
        assert_eq!(
            resolve_one(&location.file, "claude-cmd").as_deref(),
            Some("claude --model opus")
        );
        assert_eq!(
            resolve_one(&location.file, "codex_cmd").as_deref(),
            Some("codex")
        );
        assert_eq!(resolve_one(&location.file, "editor"), None);
    }
}
