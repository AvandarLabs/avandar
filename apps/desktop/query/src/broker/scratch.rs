//! A session's scratch folder: how it is made, measured and deleted.

use std::{
    fs::{self, DirEntry, Metadata, ReadDir},
    io::{self, ErrorKind},
    iter::Fuse,
    path::{Path, PathBuf},
    time::{Duration, Instant},
};

use uuid::Uuid;

use crate::{Limits, QueryError};

/// How many entries of a scratch folder the driver counts in one turn at most.
pub(super) const TURN_ENTRIES: usize = 500;

/// How long the driver counts in one turn at most.
const TURN_TIME: Duration = Duration::from_millis(10);

/// A folder only this user can open, deleted with its session.
pub(super) struct Scratch(pub(super) PathBuf);

impl Scratch {
    pub(super) fn create(path: PathBuf) -> Result<Self, QueryError> {
        #[cfg(unix)]
        let created = {
            use std::os::unix::fs::DirBuilderExt;
            fs::DirBuilder::new().mode(0o700).create(&path)
        };
        // Other users cannot open a folder inside this user's own profile.
        #[cfg(not(unix))]
        let created = fs::create_dir(&path);
        created.map_err(|_| QueryError::ScratchUnavailable)?;
        Ok(Self(path))
    }
}

impl Drop for Scratch {
    fn drop(&mut self) {
        // The folder may already be gone. There is nobody to tell either way.
        let _ = fs::remove_dir_all(&self.0);
    }
}

/// Counts what is in a folder that a helper may be changing.
pub(super) struct Count {
    /// The folder that is open now, the only one.
    folder: Fuse<ReadDir>,
    /// Folders that were found and not opened yet.
    unopened: Vec<PathBuf>,
    /// Files and folders.
    pub(super) entries: u64,
    /// What the files take.
    bytes: u64,
}

impl Count {
    pub(super) fn start(folder: &Path) -> io::Result<Self> {
        Ok(Self {
            folder: fs::read_dir(folder)?.fuse(),
            unopened: Vec::new(),
            entries: 0,
            bytes: 0,
        })
    }

    /// Takes one turn, which ends early at the first entry above a limit.
    /// Returns whether everything is counted, or that the folder is full.
    pub(super) fn go_on(&mut self, limits: &Limits) -> Result<bool, QueryError> {
        let started = Instant::now();
        for _ in 0..TURN_ENTRIES {
            if !self.advance().map_err(|_| QueryError::ScratchLimit)? {
                return Ok(true);
            }
            if self.bytes > limits.scratch_bytes || self.entries > limits.scratch_entries {
                return Err(QueryError::ScratchLimit);
            }
            if started.elapsed() >= TURN_TIME {
                break;
            }
        }
        Ok(false)
    }

    /// Adds at most one entry. Returns whether there can be more.
    fn advance(&mut self) -> io::Result<bool> {
        let added = if let Some(entry) = self.folder.next() {
            entry.and_then(|entry| self.add(&entry))
        } else if let Some(folder) = self.unopened.pop() {
            fs::read_dir(folder).map(|folder| self.folder = folder.fuse())
        } else {
            return Ok(false);
        };
        match added {
            // It was deleted in the meantime.
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(true),
            added => added.map(|()| true),
        }
    }

    fn add(&mut self, entry: &DirEntry) -> io::Result<()> {
        let metadata = entry.metadata()?;
        self.entries += 1;
        if metadata.is_dir() {
            self.unopened.push(entry.path());
        } else {
            self.bytes += size_of_file(&metadata);
        }
        Ok(())
    }
}

/// The space that a file takes, or its length when that is more.
#[cfg(unix)]
fn size_of_file(metadata: &Metadata) -> u64 {
    use std::os::unix::fs::MetadataExt;
    // The system counts in blocks of this size on every disk.
    const BLOCK_BYTES: u64 = 512;
    metadata.len().max(metadata.blocks() * BLOCK_BYTES)
}

/// The length of a file.
#[cfg(not(unix))]
fn size_of_file(metadata: &Metadata) -> u64 {
    metadata.len()
}

/// Deletes the scratch folders in `scratch_root`, which are the ones named
/// after a session.
pub(super) fn delete_leftovers(scratch_root: &Path) -> io::Result<()> {
    fs::read_dir(scratch_root)?.try_for_each(|entry| {
        let entry = entry?;
        let name = entry.file_name();
        let is_session = name
            .to_str()
            .is_some_and(|name| Uuid::try_parse(name).is_ok_and(|id| id.to_string() == name));
        if is_session && entry.file_type()?.is_dir() {
            // A folder that cannot be deleted now does not stop new sessions.
            // The next broker tries again.
            let _ = fs::remove_dir_all(entry.path());
        }
        Ok(())
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    use std::fs::File;

    #[test]
    fn a_folder_is_counted_in_parts_up_to_the_first_entry_above_a_limit() {
        let folder = tempfile::tempdir().unwrap();
        for file in 0..TURN_ENTRIES {
            File::create(folder.path().join(file.to_string())).unwrap();
        }
        let counted_with = |scratch_entries| {
            let limits = Limits {
                scratch_entries,
                ..Limits::default()
            };
            let mut scratch_count = Count::start(folder.path()).unwrap();
            let mut turns = 1;
            let mut result = scratch_count.go_on(&limits);
            while result == Ok(false) {
                turns += 1;
                result = scratch_count.go_on(&limits);
            }
            (result, scratch_count.entries, turns)
        };

        let all = TURN_ENTRIES as u64;
        let (result, entries, turns) = counted_with(all);
        assert_eq!((result, entries), (Ok(true), all));
        assert!(turns > 1);

        let (result, entries, _) = counted_with(10);
        assert_eq!((result, entries), (Err(QueryError::ScratchLimit), 11));
    }
}
