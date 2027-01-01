//! A session's scratch folder: how it is made, measured and deleted.

use std::{
    fs::{self, DirEntry, Metadata, ReadDir},
    io::{self, ErrorKind},
    iter::Fuse,
    path::{Path, PathBuf},
    time::{Duration, Instant},
};

use uuid::Uuid;

#[cfg(unix)]
use super::deletion::delete;
use crate::{Limits, QueryError, import::ImportError};

/// How many entries of a scratch folder the driver counts in one turn at most.
pub(super) const TURN_ENTRIES: usize = 500;

/// How long the driver counts in one turn at most.
const TURN_TIME: Duration = Duration::from_millis(10);

/// The name of the link to a chosen file.
#[cfg(unix)]
const SOURCE_LINK: &str = "source";

/// A folder only this user can open, deleted with its owner.
pub struct Scratch {
    path: PathBuf,
    /// The disk and the folder's number on it.
    #[cfg(unix)]
    place: (u64, u64),
}

impl Scratch {
    /// Makes the folder at `path` for one owner. Returns
    /// [`QueryError::ScratchUnavailable`] when it cannot be made.
    pub fn create(path: PathBuf) -> Result<Self, QueryError> {
        #[cfg(unix)]
        let created = {
            use std::os::unix::fs::DirBuilderExt;
            fs::DirBuilder::new().mode(0o700).create(&path)
        };
        // Other users cannot open a folder inside this user's own profile.
        #[cfg(not(unix))]
        let created = fs::create_dir(&path);
        created.map_err(|_| QueryError::ScratchUnavailable)?;
        #[cfg(unix)]
        let place = fs::symlink_metadata(&path)
            .map(|metadata| place_of(&metadata))
            .map_err(|_| QueryError::ScratchUnavailable)?;
        Ok(Self {
            path,
            #[cfg(unix)]
            place,
        })
    }

    /// Returns where the folder is.
    pub fn path(&self) -> &Path {
        &self.path
    }

    /// Reports whether the path still names the folder that was made for this
    /// session.
    pub fn is_in_place(&self) -> bool {
        // This does not follow a link.
        fs::symlink_metadata(&self.path).is_ok_and(|metadata| {
            #[cfg(unix)]
            let is_same = place_of(&metadata) == self.place;
            #[cfg(not(unix))]
            let is_same = true;
            metadata.is_dir() && is_same
        })
    }

    /// Deletes everything in the folder except the entry with this name.
    pub fn keep_only(&self, name: &str) -> io::Result<()> {
        // Deleting while the folder is still being listed can skip entries.
        let entries: Vec<_> = fs::read_dir(&self.path)?.collect::<Result<_, _>>()?;
        let mut others = entries.iter().filter(|entry| entry.file_name() != name);
        others.try_for_each(|entry| delete(&entry.path()))
    }
}

impl Drop for Scratch {
    fn drop(&mut self) {
        // The folder may already be gone. There is nobody to tell either way.
        let _ = delete(&self.path);
    }
}

#[cfg(unix)]
fn place_of(metadata: &Metadata) -> (u64, u64) {
    use std::os::unix::fs::MetadataExt;
    (metadata.dev(), metadata.ino())
}

/// Returns a name by which the engine opens the file at `source` and no other.
/// The engine takes `*`, `?` and `[` in a name for a pattern, and has no way to
/// say otherwise, so the name is a link in the session's folder.
#[cfg(unix)]
pub(super) fn plain_name_of(source: &Path, scratch: &Scratch) -> Result<PathBuf, ImportError> {
    let link = scratch.path.join(SOURCE_LINK);
    std::os::unix::fs::symlink(source, &link)
        .map_err(|_| ImportError::Engine(QueryError::ScratchUnavailable))?;
    Ok(link)
}

/// Returns the file's own name, because a link needs a special right here. Of
/// the characters that the engine takes for a pattern, only `[` can be in a
/// name.
#[cfg(not(unix))]
pub(super) fn plain_name_of(source: &Path, _: &Scratch) -> Result<PathBuf, ImportError> {
    if source.to_string_lossy().contains('[') {
        return Err(ImportError::SourceUnreadable);
    }
    Ok(source.to_path_buf())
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

/// Deletes a file, or a folder with everything in it.
#[cfg(not(unix))]
fn delete(path: &Path) -> io::Result<()> {
    if fs::symlink_metadata(path)?.is_dir() {
        fs::remove_dir_all(path)
    } else {
        fs::remove_file(path)
    }
}

/// Deletes the entries of `scratch_root` that are named after a session. They
/// were made as folders. What they are now does not matter, except that Windows
/// keeps a link to a folder.
pub(super) fn delete_leftovers(scratch_root: &Path) -> io::Result<()> {
    fs::read_dir(scratch_root)?.try_for_each(|entry| {
        let entry = entry?;
        let name = entry.file_name();
        let is_session = name
            .to_str()
            .is_some_and(|name| Uuid::try_parse(name).is_ok_and(|id| id.to_string() == name));
        if is_session {
            // A folder that cannot be deleted now does not stop new sessions.
            // The next broker tries again.
            let _ = delete(&entry.path());
        }
        Ok(())
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    use std::fs::File;

    #[cfg(unix)]
    #[test]
    fn a_chosen_file_gets_a_name_that_is_no_pattern() {
        let folder = tempfile::tempdir().unwrap();
        let source = folder.path().join("a*?[b].parquet");
        fs::write(&source, "text").unwrap();
        let scratch = Scratch::create(folder.path().join("scratch")).unwrap();

        let name = plain_name_of(&source, &scratch).unwrap();

        assert!(
            !name.to_str().unwrap().contains(['*', '?', '[']),
            "{name:?}"
        );
        assert_eq!(
            fs::canonicalize(name).unwrap(),
            fs::canonicalize(source).unwrap()
        );
    }

    /// Puts a file in a folder below `scratch` that nobody can list.
    #[cfg(unix)]
    fn write_in_closed_folder(scratch: &Path) {
        use std::os::unix::fs::PermissionsExt;

        let closed = scratch.join("closed");
        fs::create_dir(&closed).unwrap();
        fs::write(closed.join("file"), "text").unwrap();
        fs::set_permissions(&closed, fs::Permissions::from_mode(0o300)).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn a_scratch_folder_is_deleted_with_its_owner_whatever_is_in_it() {
        let root = tempfile::tempdir().unwrap();
        let scratch = Scratch::create(root.path().join("scratch")).unwrap();
        write_in_closed_folder(scratch.path());

        drop(scratch);

        assert_eq!(fs::read_dir(root.path()).unwrap().count(), 0);
    }

    #[cfg(unix)]
    #[test]
    fn leftovers_are_deleted_whatever_they_are() {
        let root = tempfile::tempdir().unwrap();
        let [folder, file] = [(); 2].map(|()| root.path().join(Uuid::new_v4().to_string()));
        fs::create_dir(&folder).unwrap();
        write_in_closed_folder(&folder);
        fs::write(&file, "text").unwrap();

        delete_leftovers(root.path()).unwrap();

        assert!(!folder.exists(), "the folder stayed");
        assert!(!file.exists(), "the file stayed");
    }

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
