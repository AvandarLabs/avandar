//! Remembered LLM session ids (`claude-session`, `codex-session`), so a
//! relaunch can resume the same conversation.

use std::io;
use std::path::Path;

use crate::protocol::fs_secure;

/// The saved id, trimmed, or `None` when missing or blank.
#[must_use]
pub fn read_session_id(path: &Path) -> Option<String> {
    let id = std::fs::read_to_string(path).ok()?.trim().to_owned();
    (!id.is_empty()).then_some(id)
}

/// Save `id` (`0600`, atomic).
pub fn write_session_id(path: &Path, id: &str) -> io::Result<()> {
    fs_secure::write_atomic(path, id.as_bytes())
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::PermissionsExt;

    use super::*;

    #[test]
    fn a_saved_id_reads_back_trimmed_and_owner_only() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("claude-session");
        assert_eq!(read_session_id(&path), None);
        write_session_id(&path, "abc-123").unwrap();
        assert_eq!(read_session_id(&path).as_deref(), Some("abc-123"));
        assert_eq!(
            std::fs::metadata(&path).unwrap().permissions().mode() & 0o777,
            0o600
        );
        std::fs::write(&path, "  \n").unwrap();
        assert_eq!(read_session_id(&path), None);
    }
}
