//! Local databases of one person and workspace.

use std::collections::BTreeSet;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use sync_core::{Catalog, Core, SyncError};
use uuid::Uuid;

/// One database, open until its workspace is removed from the computer.
pub struct Store {
    /// Position of this store in the change feed.
    pub(crate) feed_index: usize,
    path: PathBuf,
    core: Mutex<Option<Core>>,
}

impl Store {
    fn open(feed_index: usize, path: PathBuf, catalog: Catalog) -> Result<Self, SyncError> {
        let core = Core::open(&path, catalog)?;
        Ok(Self {
            feed_index,
            path,
            core: Mutex::new(Some(core)),
        })
    }

    /// Locks the store for one step. Never keep the guard during a request to
    /// the server, because reads and saves wait for it.
    pub(crate) fn lock(&self) -> Result<MutexGuard<'_, Option<Core>>, SyncError> {
        self.core.lock().map_err(|_| SyncError::CorruptState {
            detail: "core lock poisoned".to_owned(),
        })
    }

    /// Ends all use of the store and deletes its files. A second call finishes
    /// a removal that failed halfway.
    pub(crate) fn remove(&self, discard_unsent: bool) -> Result<(), SyncError> {
        let mut core = self.lock()?;
        if let Some(open) = core.as_mut() {
            open.prepare_removal(discard_unsent)?;
        }
        *core = None;
        let deleted = delete_database(&self.path);
        drop(core);
        deleted.map_err(|error| SyncError::CorruptState {
            detail: format!("could not delete the database files: {}", error.kind()),
        })
    }
}

/// Deletes the main file last. [`Core::prepare_removal`] recorded the removal in
/// that file and not only in its log, so whatever an interrupted deletion leaves
/// behind still answers that the store was removed.
fn delete_database(path: &Path) -> io::Result<()> {
    for suffix in ["-wal", "-shm", ""] {
        let mut file = path.as_os_str().to_owned();
        file.push(suffix);
        match fs::remove_file(&file) {
            Err(error) if error.kind() != io::ErrorKind::NotFound => return Err(error),
            Ok(()) | Err(_) => {}
        }
    }
    Ok(())
}

/// Workspace database, with the account database beside it when the catalog
/// has account tables.
pub struct Stores {
    pub(crate) workspace_id: Uuid,
    pub(crate) workspace: Store,
    pub(crate) account: Option<Store>,
    account_tables: BTreeSet<String>,
}

impl Stores {
    pub(crate) fn open(
        workspace_path: &Path,
        workspace_id: Uuid,
        catalog: &Catalog,
    ) -> Result<Self, SyncError> {
        let account_catalog = catalog.for_account();
        let account_tables: BTreeSet<_> = table_names(&account_catalog).collect();
        let account = if account_tables.is_empty() {
            None
        } else {
            let path = workspace_path.with_file_name("account.sqlite");
            Some(Store::open(1, path, account_catalog)?)
        };
        Ok(Self {
            workspace_id,
            workspace: Store::open(0, workspace_path.to_owned(), catalog.for_workspace())?,
            account,
            account_tables,
        })
    }

    /// Returns the store that holds any of `tables`. The workspace store
    /// answers for names that no catalog knows.
    pub(crate) fn holding<'name>(&self, mut tables: impl Iterator<Item = &'name str>) -> &Store {
        match &self.account {
            Some(account) if tables.any(|name| self.account_tables.contains(name)) => account,
            Some(_) | None => &self.workspace,
        }
    }

    pub(crate) fn iter(&self) -> impl Iterator<Item = &Store> {
        std::iter::once(&self.workspace).chain(&self.account)
    }
}

/// Names of every table in the catalog.
pub fn table_names(catalog: &Catalog) -> impl Iterator<Item = String> + '_ {
    catalog.tables.iter().map(|table| table.name.clone())
}
