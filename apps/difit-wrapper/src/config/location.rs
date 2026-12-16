//! Where `dif` keeps its configuration: one `dif.config.json` per repository
//! under the XDG config directory, keyed by the same repository key as the
//! review state.

use std::path::{Path, PathBuf};

use anyhow::{Result, bail};

use crate::protocol::addressing::{build_repo_key, normalize_path_spelling};
use crate::protocol::git_inputs::{read_origin_url, resolve_common_git_dir};

/// The directory under the XDG config root that holds every repository's config.
pub const CONFIG_NAMESPACE: &str = "difit-wrapper";
/// The config file name inside a repository's config directory.
pub const CONFIG_FILE_NAME: &str = "dif.config.json";

/// The environment values the config location reads.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ConfigEnv {
    /// `XDG_CONFIG_HOME`, when set.
    pub xdg_config_home: Option<String>,
    /// `HOME`, falling back to the platform home directory.
    pub home: PathBuf,
}

impl ConfigEnv {
    /// Read [`ConfigEnv`] from this process.
    #[must_use]
    pub fn from_process() -> Self {
        Self {
            xdg_config_home: std::env::var("XDG_CONFIG_HOME").ok(),
            home: std::env::var_os("HOME")
                .map(PathBuf::from)
                .or_else(std::env::home_dir)
                .unwrap_or_default(),
        }
    }
}

/// `<XDG_CONFIG_HOME>/difit-wrapper` when the variable is set, non-empty, and
/// absolute, else `<home>/.config/difit-wrapper`.
pub fn resolve_config_root(environment: &ConfigEnv) -> Result<PathBuf> {
    let root = match environment.xdg_config_home.as_deref() {
        Some(value) if !value.is_empty() && Path::new(value).is_absolute() => {
            Path::new(value).join(CONFIG_NAMESPACE)
        }
        _ if environment.home.is_absolute() => {
            environment.home.join(".config").join(CONFIG_NAMESPACE)
        }
        _ => bail!("HOME must be absolute when XDG_CONFIG_HOME is unset or relative"),
    };
    Ok(normalize_path_spelling(&root))
}

/// One repository's config file and the root its directories are created under.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ConfigLocation {
    /// `<XDG_CONFIG_HOME>/difit-wrapper` or its home fallback.
    pub root: PathBuf,
    /// `<root>/<repo-key>/dif.config.json`.
    pub file: PathBuf,
}

impl ConfigLocation {
    /// The location for an already-computed repository key.
    pub fn for_repo_key(environment: &ConfigEnv, repo_key: &str) -> Result<Self> {
        let root = resolve_config_root(environment)?;
        let file = root.join(repo_key).join(CONFIG_FILE_NAME);
        Ok(Self { root, file })
    }

    /// The location for the repository at `repo_root`, keyed from `origin` and
    /// the canonical common Git directory exactly like its review state. Fails
    /// when the common Git directory cannot be resolved.
    pub fn for_repo(repo_root: &Path, environment: &ConfigEnv) -> Result<Self> {
        let common_git_dir = resolve_common_git_dir(repo_root)?;
        let origin_url = read_origin_url(repo_root);
        let repo_key = build_repo_key(origin_url.as_deref(), &common_git_dir);
        Self::for_repo_key(environment, &repo_key)
    }

    /// The directory that holds the config file.
    #[must_use]
    pub fn directory(&self) -> &Path {
        self.file.parent().unwrap_or(&self.root)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn create_config_environment(xdg_config_home: Option<&str>) -> ConfigEnv {
        ConfigEnv {
            xdg_config_home: xdg_config_home.map(str::to_owned),
            home: PathBuf::from("/h"),
        }
    }

    #[test]
    fn an_absolute_xdg_config_home_names_the_root() {
        assert_eq!(
            resolve_config_root(&create_config_environment(Some("/x"))).unwrap(),
            PathBuf::from("/x/difit-wrapper")
        );
    }

    #[test]
    fn a_relative_empty_or_unset_xdg_config_home_falls_back_to_home() {
        let roots = [Some("rel"), Some(""), None].map(|xdg_config_home| {
            resolve_config_root(&create_config_environment(xdg_config_home)).unwrap()
        });
        let expected_root = PathBuf::from("/h/.config/difit-wrapper");
        assert_eq!(
            roots,
            [expected_root.clone(), expected_root.clone(), expected_root]
        );
    }

    #[test]
    fn the_config_root_normalizes_spelling_without_resolving_parents() {
        let root =
            resolve_config_root(&create_config_environment(Some("/tmp/cfg//./a/../b"))).unwrap();
        assert_eq!(root.as_os_str(), "/tmp/cfg/a/../b/difit-wrapper");
    }

    #[test]
    fn the_config_file_sits_under_the_repo_key() {
        let location = ConfigLocation::for_repo_key(
            &create_config_environment(Some("/x")),
            "avandarlabs/avandar",
        )
        .unwrap();
        assert_eq!(location.root, PathBuf::from("/x/difit-wrapper"));
        assert_eq!(
            location.file,
            PathBuf::from("/x/difit-wrapper/avandarlabs/avandar/dif.config.json")
        );
        assert_eq!(
            location.directory(),
            Path::new("/x/difit-wrapper/avandarlabs/avandar")
        );
    }
}
