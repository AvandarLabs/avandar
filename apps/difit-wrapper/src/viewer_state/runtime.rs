//! `session.json`: runtime metadata for the running launch. It replaces the
//! legacy `.difit/.session-*.json` file and carries no transcript path,
//! control port, or comparison update URL.

use std::io;
use std::path::Path;

use serde::Serialize;

use crate::protocol::{fs_secure, json_format};

/// What a running launch records about itself.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeMeta {
    /// The `dif` process id.
    pub pid: u32,
    /// The difit port.
    pub difit_port: u16,
    /// The web shell port.
    pub shell_port: u16,
    /// The URL opened in the browser.
    pub shell_url: String,
    /// The canonical comparison.
    pub comparison: String,
    /// When the launch started (UTC).
    pub started_at: String,
}

/// Write `meta` to `path` (`0600`, atomic).
pub fn write(path: &Path, meta: &RuntimeMeta) -> io::Result<()> {
    let bytes = json_format::to_pretty_bytes(meta).map_err(io::Error::other)?;
    fs_secure::write_atomic(path, &bytes)
}

/// Remove `path`, ignoring any failure (best effort on exit).
pub fn remove(path: &Path) {
    let _ = fs_secure::remove_if_exists(path);
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::PermissionsExt;

    use super::*;

    #[test]
    fn writes_only_runtime_fields_owner_only_and_removes_cleanly() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("session.json");
        let meta = RuntimeMeta {
            pid: 7,
            difit_port: 4600,
            shell_port: 4601,
            shell_url: "http://127.0.0.1:4601/".to_owned(),
            comparison: "develop".to_owned(),
            started_at: "2026-12-07T00:00:00Z".to_owned(),
        };
        write(&path, &meta).unwrap();
        let value: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        let keys: Vec<_> = value.as_object().unwrap().keys().cloned().collect();
        assert_eq!(
            keys,
            [
                "comparison",
                "difitPort",
                "pid",
                "shellPort",
                "shellUrl",
                "startedAt"
            ]
        );
        assert_eq!(
            std::fs::metadata(&path).unwrap().permissions().mode() & 0o777,
            0o600
        );
        remove(&path);
        assert!(!path.exists());
        remove(&path);
    }
}
