//! Records that stay on this computer, kept beside the synced tables.
//!
//! A privacy log or a chat thread belongs to one person and never goes to the
//! server. Its records live in one table, `local_records`, in the person's own
//! `SQLite` files: in the workspace file when the record names a workspace,
//! otherwise in the account file. Deleting a workspace's file therefore deletes
//! its records.
//!
//! This module has no transport, no catalog and no access to the operation
//! queue, so nothing written here can be sent.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use rusqlite::{Connection, OpenFlags, OptionalExtension, TransactionBehavior};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use thiserror::Error;
use uuid::Uuid;

const CREATE_TABLE: &str = "CREATE TABLE IF NOT EXISTS local_records (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
) STRICT";

/// Whose records a call is about, and where they live.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct LocalScope {
    /// Remote project identifier.
    pub project: String,
    /// The signed-in person, or `None` while nobody is signed in.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub person: Option<Uuid>,
    /// The workspace a record belongs to. A write without one goes to the
    /// account file. Any other call without one covers the account file and
    /// every workspace file.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub workspace: Option<Uuid>,
}

/// One stored record: its key and the value written under it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LocalRecord {
    /// Key of the record, `<model name>/<row ID>`.
    pub key: String,
    /// JSON value of the record.
    pub value: Value,
}

/// The files of one person's open profile.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LocalProfile {
    /// Remote project identifier.
    pub project: String,
    /// The person the profile belongs to.
    pub person: Uuid,
    /// Path of the account's `SQLite` file.
    pub account_file: PathBuf,
    /// Path of the `SQLite` file of every workspace the person has on this
    /// computer, not only the active one. Clearing a log reaches exactly these
    /// files.
    pub workspace_files: BTreeMap<Uuid, PathBuf>,
}

/// Failure of a call on [`LocalRecords`]. Messages never contain paths or
/// record content.
#[derive(Debug, Error)]
pub enum LocalRecordError {
    /// Nobody is signed in, so there is nobody the record could belong to.
    #[error("nobody is signed in to own local records")]
    NoPerson,
    /// The scope names somebody other than the person the store is open for.
    #[error("the scope names another person or project")]
    WrongPerson,
    /// The scope names a workspace that is not part of the open profile.
    #[error("the workspace has no file in the open profile")]
    UnknownWorkspace,
    /// The file system refused access to a file of the profile.
    #[error("local file unavailable ({:?})", .0.kind())]
    Unavailable(#[from] std::io::Error),
    /// A stored value is not valid JSON.
    #[error("stored record is not valid JSON")]
    CorruptRecord(#[from] serde_json::Error),
    /// Underlying `SQLite` storage error.
    #[error("sqlite storage error ({:?})", .0.sqlite_error_code())]
    Storage(#[from] rusqlite::Error),
}

/// The local records of one person, or of nobody while nobody is signed in.
///
/// Reads and lists for anybody else find nothing, and changes for them are
/// refused. Every call opens its own connection, so the store never keeps a
/// workspace folder from being deleted. A file that does not exist yet holds no
/// records.
///
/// Values are JSON and the table refuses anything but text, so a record cannot
/// hold bytes. It holds the opaque ID of a file instead.
#[derive(Debug, Clone)]
pub struct LocalRecords {
    profile: Option<LocalProfile>,
}

impl LocalRecords {
    /// Opens the store for the person who owns `profile`. Open it again when
    /// the person or the set of workspaces on this computer changes.
    #[must_use]
    pub const fn open(profile: LocalProfile) -> Self {
        Self {
            profile: Some(profile),
        }
    }

    /// Creates the store for the time nobody is signed in.
    #[must_use]
    pub const fn signed_out() -> Self {
        Self { profile: None }
    }

    /// Returns the value under `key`, or `None` when the scope has no such
    /// record. The account file comes first when several files of the scope
    /// hold the key.
    ///
    /// # Errors
    ///
    /// Returns [`LocalRecordError`] if the workspace is unknown or a file
    /// cannot be read, so a failure never looks like an absent record.
    pub fn read(&self, scope: &LocalScope, key: &str) -> Result<Option<Value>, LocalRecordError> {
        for file in self.visible_files(scope)? {
            if let Some(value) = read_from_file(file, key)? {
                return Ok(Some(value));
            }
        }
        Ok(None)
    }

    /// Adds or replaces the value under `key`, in the workspace file when the
    /// scope names a workspace and otherwise in the account file.
    ///
    /// # Errors
    ///
    /// Returns [`LocalRecordError`] if the record belongs to nobody or to
    /// somebody else, if the workspace is unknown, or if storage fails.
    pub fn write(
        &self,
        scope: &LocalScope,
        key: &str,
        value: &Value,
    ) -> Result<(), LocalRecordError> {
        // Does not read the stored value, so a corrupt one can be replaced.
        write_value(&self.open_for_write(scope)?, key, value)
    }

    /// Replaces the value under `key` with what `change` returns for the
    /// current one, as one step: no other connection can change the record in
    /// between. Writes nothing when `change` returns `None`. The scope names
    /// the file as in [`Self::write`].
    ///
    /// # Errors
    ///
    /// Returns [`LocalRecordError`] if the record belongs to nobody or to
    /// somebody else, if the workspace is unknown, if the current value is not
    /// valid JSON, or if storage fails.
    pub fn update(
        &self,
        scope: &LocalScope,
        key: &str,
        change: impl FnOnce(Option<Value>) -> Option<Value>,
    ) -> Result<(), LocalRecordError> {
        let mut conn = self.open_for_write(scope)?;
        let transaction = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        if let Some(value) = change(read_value(&transaction, key)?) {
            write_value(&transaction, key, &value)?;
            transaction.commit()?;
        }
        Ok(())
    }

    /// Returns the records whose key starts with `prefix`, ordered by key.
    ///
    /// # Errors
    ///
    /// Returns [`LocalRecordError`] if the workspace is unknown or any file
    /// cannot be read. It never returns part of a list.
    pub fn list(
        &self,
        scope: &LocalScope,
        prefix: &str,
    ) -> Result<Vec<LocalRecord>, LocalRecordError> {
        let mut records =
            self.visible_files(scope)?
                .into_iter()
                .try_fold(Vec::new(), |mut records, file| {
                    records.extend(list_from_file(file, prefix)?);
                    Ok::<_, LocalRecordError>(records)
                })?;
        records.sort_by(|left, right| left.key.cmp(&right.key));
        Ok(records)
    }

    /// Deletes the record under `key` from every file of the scope. Deleting an
    /// absent record is not an error. The text can stay in a file's write-ahead
    /// log while another connection reads that file.
    ///
    /// # Errors
    ///
    /// Returns [`LocalRecordError`] if the scope is refused, if the workspace
    /// is unknown, or if storage fails.
    pub fn remove(&self, scope: &LocalScope, key: &str) -> Result<(), LocalRecordError> {
        self.delete(scope, "DELETE FROM local_records WHERE key = ?1", key)
    }

    /// Deletes the records whose key starts with `prefix` from every file of
    /// the scope.
    ///
    /// Each file commits on its own. When one fails, the others are still
    /// cleared, and calling again finishes the work. As in [`Self::remove`], a
    /// reader can keep the text in the log.
    ///
    /// # Errors
    ///
    /// Returns [`LocalRecordError`] if the scope is refused or the workspace is
    /// unknown, or the first storage failure.
    pub fn remove_all(&self, scope: &LocalScope, prefix: &str) -> Result<(), LocalRecordError> {
        self.delete(
            scope,
            "DELETE FROM local_records WHERE instr(key, ?1) = 1",
            prefix,
        )
    }

    fn delete(&self, scope: &LocalScope, sql: &str, key: &str) -> Result<(), LocalRecordError> {
        self.owned_profile(scope)?
            .files(scope.workspace)?
            .into_iter()
            .map(|file| delete_from_file(file, sql, key))
            .fold(Ok(()), Result::and)
    }

    /// Opens the file that a write to `scope` goes to, and creates it if it
    /// does not exist.
    fn open_for_write(&self, scope: &LocalScope) -> Result<Connection, LocalRecordError> {
        let profile = self.owned_profile(scope)?;
        let file = match scope.workspace {
            Some(workspace) => profile.workspace_file(workspace)?,
            None => &profile.account_file,
        };
        open_connection(file, OpenFlags::default())
    }

    /// Returns the open profile when the scope names its owner, and refuses any
    /// other scope.
    fn owned_profile(&self, scope: &LocalScope) -> Result<&LocalProfile, LocalRecordError> {
        let profile = self.profile.as_ref().ok_or(LocalRecordError::NoPerson)?;
        if scope.person == Some(profile.person) && scope.project == profile.project {
            Ok(profile)
        } else {
            Err(LocalRecordError::WrongPerson)
        }
    }

    /// Returns the files a scope can see: none when it does not name the
    /// store's owner.
    fn visible_files(&self, scope: &LocalScope) -> Result<Vec<&Path>, LocalRecordError> {
        self.owned_profile(scope)
            .map_or_else(|_| Ok(Vec::new()), |profile| profile.files(scope.workspace))
    }
}

impl LocalProfile {
    fn workspace_file(&self, workspace: Uuid) -> Result<&Path, LocalRecordError> {
        self.workspace_files
            .get(&workspace)
            .map(PathBuf::as_path)
            .ok_or(LocalRecordError::UnknownWorkspace)
    }

    /// Returns the file of one workspace, or the account file and every
    /// workspace file.
    fn files(&self, workspace: Option<Uuid>) -> Result<Vec<&Path>, LocalRecordError> {
        workspace.map_or_else(
            || {
                Ok(std::iter::once(&self.account_file)
                    .chain(self.workspace_files.values())
                    .map(PathBuf::as_path)
                    .collect())
            },
            |workspace| Ok(vec![self.workspace_file(workspace)?]),
        )
    }
}

fn read_from_file(file: &Path, key: &str) -> Result<Option<Value>, LocalRecordError> {
    open_existing(file)?.map_or(Ok(None), |conn| read_value(&conn, key))
}

fn read_value(conn: &Connection, key: &str) -> Result<Option<Value>, LocalRecordError> {
    let text: Option<String> = conn
        .query_row(
            "SELECT value FROM local_records WHERE key = ?1",
            [key],
            |row| row.get(0),
        )
        .optional()?;
    Ok(text.as_deref().map(serde_json::from_str).transpose()?)
}

fn write_value(conn: &Connection, key: &str, value: &Value) -> Result<(), LocalRecordError> {
    conn.execute(
        "INSERT INTO local_records (key, value) VALUES (?1, ?2)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        [key, &value.to_string()],
    )?;
    Ok(())
}

fn list_from_file(file: &Path, prefix: &str) -> Result<Vec<LocalRecord>, LocalRecordError> {
    let Some(conn) = open_existing(file)? else {
        return Ok(Vec::new());
    };
    let mut statement =
        conn.prepare("SELECT key, value FROM local_records WHERE instr(key, ?1) = 1")?;
    let rows = statement
        .query_map([prefix], |row| Ok((row.get(0)?, row.get(1)?)))?
        .collect::<Result<Vec<(String, String)>, _>>()?;
    rows.into_iter()
        .map(|(key, text)| {
            Ok(LocalRecord {
                key,
                value: serde_json::from_str(&text)?,
            })
        })
        .collect()
}

fn delete_from_file(file: &Path, sql: &str, key: &str) -> Result<(), LocalRecordError> {
    let Some(conn) = open_existing(file)? else {
        return Ok(());
    };
    conn.execute(sql, [key])?;
    // `secure_delete` overwrites the deleted text in the database file only.
    // Emptying the write-ahead log removes the copy there. The checkpoint must
    // not wait for other connections, because it keeps writers out while it
    // waits. If one is busy, the text stays in the log until a later checkpoint
    // empties it. That is not an error, because the records are already gone.
    conn.pragma_update(None, "busy_timeout", 0_i64)?;
    conn.query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |_| Ok(()))?;
    Ok(())
}

/// Opens a file for anything but a write, or returns `None` when it does not
/// exist.
fn open_existing(file: &Path) -> Result<Option<Connection>, LocalRecordError> {
    file.try_exists()?
        .then(|| {
            open_connection(
                file,
                OpenFlags::default().difference(OpenFlags::SQLITE_OPEN_CREATE),
            )
        })
        .transpose()
}

fn open_connection(file: &Path, flags: OpenFlags) -> Result<Connection, LocalRecordError> {
    let conn = Connection::open_with_flags(file, flags)?;
    configure_connection(&conn)?;
    conn.execute_batch(CREATE_TABLE)?;
    Ok(conn)
}

/// Applies the durability settings of the synced store, which shares the file,
/// and overwrites deleted text.
fn configure_connection(conn: &Connection) -> Result<(), rusqlite::Error> {
    conn.pragma_update(None, "busy_timeout", 5_000_i64)?;
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "synchronous", "FULL")?;
    conn.pragma_update(None, "fullfsync", "ON")?;
    conn.pragma_update(None, "secure_delete", "ON")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn connections_are_durable_wait_for_a_busy_file_and_overwrite_deleted_text() {
        let dir = tempfile::tempdir().expect("tempdir");
        let conn = open_connection(&dir.path().join("account.sqlite"), OpenFlags::default())
            .expect("open connection");
        let setting = |name: &str| -> i64 {
            conn.pragma_query_value(None, name, |row| row.get(0))
                .expect("read setting")
        };

        let journal_mode: String = conn
            .pragma_query_value(None, "journal_mode", |row| row.get(0))
            .expect("read journal mode");
        assert_eq!(journal_mode, "wal");
        assert_eq!(setting("busy_timeout"), 5_000);
        assert_eq!(setting("synchronous"), 2);
        assert_eq!(setting("fullfsync"), 1);
        assert_eq!(setting("secure_delete"), 1);
    }
}
