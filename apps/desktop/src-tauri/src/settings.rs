//! Small native preferences, separate from credential storage.

use std::collections::BTreeMap;
use std::io::{Read, Write};

use atomic_write_file::AtomicWriteFile;
use serde::{Deserialize, Serialize};

use crate::host::HostError;
use crate::profile::{Lease, checked_metadata, open_existing_private_file, storage_error};

const MAX_PREFERENCES_BYTES: u64 = 16_384;

/// Non-secret choices retained when the desktop window is recreated.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Preferences {
    /// Language selected for the desktop interface.
    pub locale: String,
    /// Widths of named desktop panels.
    pub panel_sizes: BTreeMap<String, u16>,
}

impl Preferences {
    fn validate(&self) -> Result<(), HostError> {
        if self.locale.is_empty()
            || self.locale.len() > 35
            || !self
                .locale
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
            || self.panel_sizes.len() > 16
            || self.panel_sizes.iter().any(|(name, size)| {
                name.is_empty()
                    || name.len() > 64
                    || !name
                        .bytes()
                        .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-'))
                    || *size == 0
                    || *size > 8192
            })
        {
            return Err(HostError::invalid_payload());
        }
        Ok(())
    }
}

/// Atomically retains language and panel choices without storing credentials.
///
/// # Errors
/// Returns invalid-preference, lost-ownership, or redacted storage failures.
pub fn save_preferences(lease: &Lease, preferences: &Preferences) -> Result<(), HostError> {
    lease.ensure_active()?;
    preferences.validate()?;
    let path = lease.root().join("preferences.json");
    checked_metadata(&path)?;
    let mut file = AtomicWriteFile::open(&path).map_err(storage_error)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        file.as_file()
            .set_permissions(std::fs::Permissions::from_mode(0o600))
            .map_err(storage_error)?;
    }
    let bytes = serde_json::to_vec(preferences).map_err(|_| HostError::invalid_payload())?;
    file.write_all(&bytes).map_err(storage_error)?;
    lease.ensure_active()?;
    file.commit().map_err(storage_error)
}

/// Loads bounded, validated choices. Missing preferences use the caller's
/// defaults.
///
/// # Errors
/// Returns invalid-preference, lost-ownership, or redacted storage failures.
pub fn load_preferences(lease: &Lease) -> Result<Option<Preferences>, HostError> {
    lease.ensure_active()?;
    let path = lease.root().join("preferences.json");
    let Some(file) = open_existing_private_file(&path)? else {
        return Ok(None);
    };
    let mut bytes = Vec::new();
    file.take(MAX_PREFERENCES_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(storage_error)?;
    if bytes.len() as u64 > MAX_PREFERENCES_BYTES {
        return Err(HostError::invalid_payload());
    }
    let preferences: Preferences =
        serde_json::from_slice(&bytes).map_err(|_| HostError::invalid_payload())?;
    preferences.validate()?;
    Ok(Some(preferences))
}
