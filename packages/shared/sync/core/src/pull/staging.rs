//! Staged pages, held row versions and the transaction that installs them.

use std::collections::{BTreeMap, BTreeSet};
use std::fmt::Write as _;

use rusqlite::{Transaction, params};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use super::{GroupDigests, PullPage};
use crate::catalog::{Catalog, TableSpec};
use crate::store::{SyncError, parse_uuid, validate_pulled_row};

mod install;

pub(super) use install::install;

/// Bookkeeping tables of a pull, all in the store's own file.
pub const SCHEMA: &str = "
    CREATE TABLE IF NOT EXISTS row_versions (
        table_name TEXT NOT NULL,
        bucket INTEGER NOT NULL,
        row_key TEXT NOT NULL,
        version TEXT NOT NULL,
        PRIMARY KEY (table_name, bucket, row_key)
    ) STRICT, WITHOUT ROWID;

    CREATE TABLE IF NOT EXISTS pull_rows (
        table_name TEXT NOT NULL,
        bucket INTEGER NOT NULL,
        row_key TEXT NOT NULL,
        version TEXT NOT NULL,
        row_json TEXT NOT NULL,
        PRIMARY KEY (table_name, bucket, row_key)
    ) STRICT;

    CREATE TABLE IF NOT EXISTS pull_gone (
        table_name TEXT NOT NULL,
        bucket INTEGER NOT NULL,
        row_key TEXT NOT NULL,
        PRIMARY KEY (table_name, bucket, row_key)
    ) STRICT, WITHOUT ROWID;";

const STAGED_ROWS: &str = "SELECT bucket, row_key, version FROM pull_rows WHERE table_name = ?1";

const KEPT_ROWS: &str = "SELECT v.bucket, v.row_key, v.version FROM row_versions v
    WHERE v.table_name = ?1
      AND NOT EXISTS (SELECT 1 FROM pull_rows p WHERE p.table_name = v.table_name
        AND p.bucket = v.bucket AND p.row_key = v.row_key)
      AND NOT EXISTS (SELECT 1 FROM pull_gone g WHERE g.table_name = v.table_name
        AND g.bucket = v.bucket AND g.row_key = v.row_key)";

/// Number from 0 to 255 that a key's row group carries on both sides.
fn group_of(key: &str) -> u8 {
    Sha256::digest(key.as_bytes())[0]
}

/// Digest of one group. Entries arrive in byte order of their keys.
struct GroupHasher(Sha256);

impl GroupHasher {
    fn new() -> Self {
        Self(Sha256::new())
    }

    fn add(&mut self, key: &str, version: &str) {
        for part in [key, " ", version, "\n"] {
            self.0.update(part.as_bytes());
        }
    }

    fn finish(self) -> String {
        self.0
            .finalize()
            .iter()
            .fold(String::with_capacity(64), |mut hex, byte| {
                let _ = write!(hex, "{byte:02x}");
                hex
            })
    }
}

/// Empties the staging area. It writes nothing when the area is empty already,
/// because even that rewrites a page of the file.
pub(super) fn clear(tx: &Transaction<'_>) -> Result<(), SyncError> {
    let has_pages: bool = tx.query_row(
        "SELECT EXISTS (SELECT 1 FROM pull_rows) OR EXISTS (SELECT 1 FROM pull_gone)",
        [],
        |row| row.get(0),
    )?;
    if has_pages {
        tx.execute_batch("DELETE FROM pull_rows; DELETE FROM pull_gone;")?;
    }
    Ok(())
}

/// Operations whose effect the next complete snapshot contains.
pub(super) fn accepted_operation_seqs(tx: &Transaction<'_>) -> Result<Vec<i64>, SyncError> {
    let mut statement =
        tx.prepare("SELECT seq FROM operations WHERE state = 'accepted' ORDER BY seq")?;
    let seqs = statement.query_map([], |row| row.get(0))?;
    Ok(seqs.collect::<Result<_, _>>()?)
}

/// Rows the computer would hold if the pages staged so far were installed.
#[derive(Debug)]
pub(super) struct HeldRows {
    server_id: Option<Uuid>,
    /// Whether the staged rows replace the installed snapshot instead of
    /// changing it, because they come from another server.
    replaces_snapshot: bool,
}

impl HeldRows {
    pub(super) fn load(tx: &Transaction<'_>) -> Result<Self, SyncError> {
        let server_id: Option<String> =
            tx.query_row("SELECT server_id FROM state WHERE id = 1", [], |row| {
                row.get(0)
            })?;
        Ok(Self {
            server_id: server_id
                .map(|raw| parse_uuid("server_id", &raw))
                .transpose()?,
            replaces_snapshot: false,
        })
    }

    pub(super) const fn replaced_by(server_id: Uuid) -> Self {
        Self {
            server_id: Some(server_id),
            replaces_snapshot: true,
        }
    }

    pub(super) const fn server_id(&self) -> Option<Uuid> {
        self.server_id
    }

    /// Calls `visit` with each held group, key and version, in that order.
    fn visit(
        &self,
        tx: &Transaction<'_>,
        table: &str,
        group: Option<u8>,
        mut visit: impl FnMut(u8, &str, &str),
    ) -> Result<(), SyncError> {
        let only_group = if group.is_some() {
            " AND bucket = ?2"
        } else {
            ""
        };
        let kept = if self.replaces_snapshot {
            String::new()
        } else {
            format!(" UNION ALL {KEPT_ROWS}{only_group}")
        };
        let mut statement = tx.prepare_cached(&format!(
            "{STAGED_ROWS}{only_group}{kept} ORDER BY bucket, row_key"
        ))?;
        let mut rows = match group {
            Some(group) => statement.query(params![table, group])?,
            None => statement.query(params![table])?,
        };
        while let Some(row) = rows.next()? {
            let text = |index| {
                row.get_ref(index)?
                    .as_str()
                    .map_err(|_| SyncError::CorruptState {
                        detail: "row version is not text".to_owned(),
                    })
            };
            visit(row.get(0)?, text(1)?, text(2)?);
        }
        Ok(())
    }

    pub(super) fn digests(
        &self,
        tx: &Transaction<'_>,
        table: &str,
    ) -> Result<GroupDigests, SyncError> {
        let mut hashers: BTreeMap<u8, GroupHasher> = BTreeMap::new();
        self.visit(tx, table, None, |group, key, version| {
            hashers
                .entry(group)
                .or_insert_with(GroupHasher::new)
                .add(key, version);
        })?;
        Ok(hashers
            .into_iter()
            .map(|(group, hasher)| (group, hasher.finish()))
            .collect())
    }

    pub(super) fn group_digest(
        &self,
        tx: &Transaction<'_>,
        table: &str,
        group: u8,
    ) -> Result<Option<String>, SyncError> {
        let mut hasher = None;
        self.visit(tx, table, Some(group), |_, key, version| {
            hasher
                .get_or_insert_with(GroupHasher::new)
                .add(key, version);
        })?;
        Ok(hasher.map(GroupHasher::finish))
    }

    /// Versions of every key held in `groups`.
    pub(super) fn versions(
        &self,
        tx: &Transaction<'_>,
        table: &str,
        groups: &BTreeSet<u8>,
    ) -> Result<BTreeMap<String, String>, SyncError> {
        let mut versions = BTreeMap::new();
        for group in groups {
            self.visit(tx, table, Some(*group), |_, key, version| {
                versions.insert(key.to_owned(), version.to_owned());
            })?;
        }
        Ok(versions)
    }

    /// Adds one page to the staging area and returns the groups it touched.
    pub(super) fn stage(
        &self,
        tx: &Transaction<'_>,
        catalog: &Catalog,
        page: &PullPage,
    ) -> Result<BTreeMap<String, BTreeSet<u8>>, SyncError> {
        let mut touched: BTreeMap<String, BTreeSet<u8>> = BTreeMap::new();
        for (name, changes) in &page.changes {
            let table = known_table(catalog, name)?;
            let mut stage_row = tx.prepare_cached(
                "INSERT OR REPLACE INTO pull_rows (table_name, bucket, row_key, version, row_json)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
            )?;
            let mut unmark_gone = tx.prepare_cached(
                "DELETE FROM pull_gone WHERE table_name = ?1 AND bucket = ?2 AND row_key = ?3",
            )?;
            for change in changes {
                let row = validate_pulled_row(table, catalog.workspace_id, &change.row)?;
                if row[&table.primary_key] != change.key.as_str() {
                    return Err(SyncError::InvalidResponse {
                        detail: "pulled row does not match its key".to_owned(),
                    });
                }
                let group = group_of(&change.key);
                stage_row.execute(params![
                    name,
                    group,
                    change.key,
                    change.version,
                    serde_json::to_string(&row)?
                ])?;
                unmark_gone.execute(params![name, group, change.key])?;
                touched.entry(name.clone()).or_default().insert(group);
            }
        }
        for (name, keys) in &page.gone {
            known_table(catalog, name)?;
            for key in keys {
                let group = group_of(key);
                self.stage_gone(tx, name, group, key)?;
                touched.entry(name.clone()).or_default().insert(group);
            }
        }
        Ok(touched)
    }

    fn stage_gone(
        &self,
        tx: &Transaction<'_>,
        table: &str,
        group: u8,
        key: &str,
    ) -> Result<(), SyncError> {
        tx.prepare_cached(
            "DELETE FROM pull_rows WHERE table_name = ?1 AND bucket = ?2 AND row_key = ?3",
        )?
        .execute(params![table, group, key])?;
        if !self.replaces_snapshot {
            tx.prepare_cached(
                "INSERT OR IGNORE INTO pull_gone (table_name, bucket, row_key)
                 SELECT table_name, bucket, row_key FROM row_versions
                 WHERE table_name = ?1 AND bucket = ?2 AND row_key = ?3",
            )?
            .execute(params![table, group, key])?;
        }
        Ok(())
    }
}

fn known_table<'catalog>(
    catalog: &'catalog Catalog,
    name: &str,
) -> Result<&'catalog TableSpec, SyncError> {
    catalog.table(name).ok_or_else(|| SyncError::UnknownTable {
        table: name.to_owned(),
    })
}

#[cfg(test)]
mod tests {
    use serde_json::Value;

    use super::*;

    #[test]
    fn groups_and_digests_match_the_shared_wire_vector() {
        let fixture: Value = serde_json::from_str(include_str!("../../../fixtures/wire.json"))
            .expect("wire fixture");
        let vector = &fixture["examples"]["pullDigestVector"];
        let text = |entry: &Value, field: &str| entry[field].as_str().expect(field).to_owned();
        let mut hasher = GroupHasher::new();
        for entry in vector["entries"].as_array().expect("entries") {
            let key = text(entry, "key");
            assert_eq!(entry["group"], group_of(&key));
            hasher.add(&key, &text(entry, "version"));
        }
        assert_eq!(hasher.finish(), text(vector, "digest"));
    }
}
