//! The files that the person chose, behind handles that say nothing about them.

use std::{
    collections::HashMap,
    fmt,
    fs::{self, File},
    io::{self, ErrorKind},
    path::{Path, PathBuf},
    sync::Mutex,
    time::{Duration, Instant, SystemTime},
};

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::ImportError;
use crate::lock;

/// How long a handle stays valid after its last use.
const HANDLE_LIFE: Duration = Duration::from_secs(60 * 60);

/// Opaque and random. The only thing about a file that the window ever holds.
#[derive(Clone, Copy, Debug, Deserialize, Eq, Hash, PartialEq, Serialize)]
pub struct FileHandle(Uuid);

/// The formats that can be imported.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
pub enum SourceFormat {
    /// Text with one row in a line, `.csv`.
    Csv,
    /// An Excel workbook, `.xlsx`.
    Workbook,
    /// `.parquet`.
    Parquet,
}

/// The file extensions of all formats, in lower case.
const EXTENSIONS: [(&str, SourceFormat); 3] = [
    ("csv", SourceFormat::Csv),
    ("xlsx", SourceFormat::Workbook),
    ("parquet", SourceFormat::Parquet),
];

pub(super) fn extensions() -> [&'static str; 3] {
    EXTENSIONS.map(|(extension, _)| extension)
}

impl SourceFormat {
    /// Goes by the extension in any letter case.
    fn of(path: &Path) -> Option<Self> {
        let extension = path.extension()?.to_str()?;
        EXTENSIONS
            .iter()
            .find(|(known, _)| extension.eq_ignore_ascii_case(known))
            .map(|(_, format)| *format)
    }
}

/// What the window may know about a chosen file.
#[derive(Clone, Eq, PartialEq, Serialize)]
pub struct SourceInfo {
    /// The file's name without its folder.
    pub name: String,
    /// The file's size in bytes when it was chosen.
    pub length: u64,
    pub format: SourceFormat,
}

impl fmt::Debug for SourceInfo {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("SourceInfo").finish_non_exhaustive()
    }
}

/// A file as it was when the person chose it.
#[derive(Clone)]
pub(super) struct Source {
    /// Has no links, so it names one file for as long as that stays there.
    path: PathBuf,
    format: SourceFormat,
    identity: Identity,
}

/// Tells a file from another one in its place and from its own later content.
#[derive(Clone, Eq, PartialEq)]
struct Identity {
    length: u64,
    modified: SystemTime,
    /// The disk and the file's number on it.
    #[cfg(unix)]
    place: (u64, u64),
}

impl Identity {
    /// Opens the file, because only that shows whether it can be read.
    fn read(path: &Path) -> Result<Self, ImportError> {
        let unreadable = |error: io::Error| reason(&error);
        // Opening a pipe would wait for a writer.
        if !fs::metadata(path).map_err(unreadable)?.is_file() {
            return Err(ImportError::SourceUnreadable);
        }
        let metadata = File::open(path)
            .and_then(|file| file.metadata())
            .map_err(unreadable)?;
        if !metadata.is_file() {
            return Err(ImportError::SourceUnreadable);
        }
        Ok(Self {
            length: metadata.len(),
            modified: metadata.modified().map_err(unreadable)?,
            #[cfg(unix)]
            place: {
                use std::os::unix::fs::MetadataExt;
                (metadata.dev(), metadata.ino())
            },
        })
    }
}

/// Says why a file cannot be opened.
fn reason(error: &io::Error) -> ImportError {
    /// The system's codes for a file, or a part of it, that another program
    /// keeps to itself.
    #[cfg(windows)]
    const LOCKED: [i32; 2] = [32, 33];
    #[cfg(not(windows))]
    const LOCKED: [i32; 0] = [];

    if error
        .raw_os_error()
        .is_some_and(|code| LOCKED.contains(&code))
    {
        ImportError::SourceLocked
    } else if matches!(error.kind(), ErrorKind::NotFound | ErrorKind::NotADirectory) {
        ImportError::SourceMissing
    } else {
        ImportError::SourceUnreadable
    }
}

impl Source {
    fn read(path: &Path) -> Result<Self, ImportError> {
        let path = fs::canonicalize(path).map_err(|error| reason(&error))?;
        let format = SourceFormat::of(&path).ok_or(ImportError::UnsupportedFormat)?;
        let identity = Identity::read(&path)?;
        Ok(Self {
            path,
            format,
            identity,
        })
    }

    pub(super) fn path(&self) -> &Path {
        &self.path
    }

    pub(super) const fn format(&self) -> SourceFormat {
        self.format
    }

    pub(super) fn info(&self) -> SourceInfo {
        let name = self.path.file_name().unwrap_or_default();
        SourceInfo {
            name: name.to_string_lossy().into_owned(),
            length: self.identity.length,
            format: self.format,
        }
    }

    /// Checks that the file is still the one that was chosen. This does not
    /// read it, so it costs the same for every size.
    pub(super) fn confirm(&self) -> Result<(), ImportError> {
        if Identity::read(&self.path)? == self.identity {
            Ok(())
        } else {
            Err(ImportError::SourceChanged)
        }
    }
}

/// Every chosen file that has a handle.
#[derive(Default)]
pub(super) struct Sources(Mutex<HashMap<FileHandle, Entry>>);

struct Entry {
    source: Source,
    last_used: Instant,
}

impl Sources {
    /// Gives each of `paths` a handle, or none of them when one cannot be
    /// imported.
    pub(super) fn admit_all(
        &self,
        paths: &[impl AsRef<Path>],
        now: Instant,
    ) -> Result<Vec<FileHandle>, ImportError> {
        let sources = paths
            .iter()
            .map(|path| Source::read(path.as_ref()))
            .collect::<Result<Vec<_>, _>>()?;
        Ok(sources
            .into_iter()
            .map(|source| self.keep(source, now))
            .collect())
    }

    pub(super) fn admit(&self, path: &Path, now: Instant) -> Result<FileHandle, ImportError> {
        let source = Source::read(path)?;
        Ok(self.keep(source, now))
    }

    fn keep(&self, source: Source, now: Instant) -> FileHandle {
        let handle = FileHandle(Uuid::new_v4());
        let last_used = now;
        lock(&self.0).insert(handle, Entry { source, last_used });
        handle
    }

    /// Returns the file behind a handle, which counts as a use of it.
    pub(super) fn find(&self, file: FileHandle, now: Instant) -> Result<Source, ImportError> {
        let mut entries = lock(&self.0);
        entries.retain(|_, entry| now.saturating_duration_since(entry.last_used) < HANDLE_LIFE);
        let source = entries.get_mut(&file).map(|entry| {
            entry.last_used = now;
            entry.source.clone()
        });
        drop(entries);
        source.ok_or(ImportError::HandleUnknown)
    }

    pub(super) fn release(&self, file: FileHandle) {
        lock(&self.0).remove(&file);
    }

    pub(super) fn release_all(&self) {
        lock(&self.0).clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write_sample(folder: &Path, name: &str) -> PathBuf {
        let path = folder.join(name);
        fs::write(&path, "text").unwrap();
        path
    }

    #[test]
    fn a_handle_ends_one_hour_after_its_last_use() {
        let folder = tempfile::tempdir().unwrap();
        let path = write_sample(folder.path(), "a.csv");
        let sources = Sources::default();
        let chosen = Instant::now();
        let [used, unused] = sources.admit_all(&[&path, &path], chosen).unwrap()[..] else {
            panic!("two files get two handles");
        };
        let almost = HANDLE_LIFE.saturating_sub(Duration::from_secs(1));

        assert!(sources.find(used, chosen + almost).is_ok());

        let later = chosen + almost * 2;
        assert!(sources.find(used, later).is_ok());
        assert_eq!(
            sources.find(unused, later).map(drop),
            Err(ImportError::HandleUnknown)
        );
        assert_eq!(
            sources.find(used, later + HANDLE_LIFE).map(drop),
            Err(ImportError::HandleUnknown)
        );
        assert!(lock(&sources.0).is_empty(), "the paths are still kept");
    }

    #[test]
    fn one_file_that_cannot_be_imported_admits_none_of_the_others() {
        let folder = tempfile::tempdir().unwrap();
        let good = write_sample(folder.path(), "a.csv");
        let bad = write_sample(folder.path(), "b.xls");
        let sources = Sources::default();

        let admitted = sources.admit_all(&[&good, &bad], Instant::now());

        assert_eq!(admitted, Err(ImportError::UnsupportedFormat));
        assert!(lock(&sources.0).is_empty(), "a path is still kept");
    }
}
