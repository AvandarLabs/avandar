//! The result of an import, which a confined helper wrote.

use std::{
    fmt,
    fs::{self, File, Metadata},
    io::{self, Read, Seek, SeekFrom},
    path::Path,
};

use sha2::{Digest, Sha256};

use super::{Column, Details, ImportError, ImportJob};
use crate::{
    Limits, QueryError,
    broker::Scratch,
    wire::{Imported, STAGED_FILE},
};

/// What a Parquet file starts and ends with.
const MARK: [u8; 4] = *b"PAR1";

/// Both marks and the length of the footer.
const SHORTEST_FILE_BYTES: u64 = 12;

const HASH_BUFFER_BYTES: usize = 64 * 1024;

/// A new Parquet file with every row of a chosen file. Dropping it deletes the
/// file.
pub struct StagedDataset {
    imported: Imported,
    length: u64,
    digest: [u8; 32],
    scratch: Scratch,
}

impl StagedDataset {
    /// Takes over the file that a helper left in `scratch`. The helper has to
    /// be gone, because nothing it wrote is trusted before these checks. They
    /// cover the folder and then the file in it.
    ///
    /// Whatever else is in the folder is deleted. The helper was ended and did
    /// not clean up, so rows that the engine spilled can still be there.
    pub(super) fn accept(
        scratch: Scratch,
        imported: Imported,
        limits: &Limits,
        job: &ImportJob,
    ) -> Result<Self, ImportError> {
        if !scratch.is_in_place() {
            return Err(ImportError::BrokenFile);
        }
        let (length, digest) = check(&scratch.path().join(STAGED_FILE), limits, job)?;
        scratch
            .keep_only(STAGED_FILE)
            .map_err(|_| QueryError::ScratchUnavailable)?;
        Ok(Self {
            imported,
            length,
            digest,
            scratch,
        })
    }

    /// Returns how many rows the helper says the file has.
    #[must_use]
    pub const fn rows(&self) -> u64 {
        self.imported.rows
    }

    /// Returns the columns in the order of the file.
    #[must_use]
    pub fn columns(&self) -> &[Column] {
        &self.imported.columns
    }

    /// Returns the file's size in bytes.
    #[must_use]
    pub const fn length(&self) -> u64 {
        self.length
    }

    /// Returns the SHA-256 of the file's contents.
    #[must_use]
    pub const fn digest(&self) -> [u8; 32] {
        self.digest
    }

    /// Returns what the import found out besides columns and rows.
    #[must_use]
    pub const fn details(&self) -> &Details {
        &self.imported.details
    }

    /// Opens the file from its start.
    ///
    /// # Errors
    ///
    /// Returns an error when the file cannot be opened.
    pub fn reader(&self) -> io::Result<File> {
        File::open(self.scratch.path().join(STAGED_FILE))
    }
}

impl fmt::Debug for StagedDataset {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("StagedDataset")
            .finish_non_exhaustive()
    }
}

/// Returns the length and the digest of a complete Parquet file that fits the
/// limits.
fn check(path: &Path, limits: &Limits, job: &ImportJob) -> Result<(u64, [u8; 32]), ImportError> {
    // This does not follow a link, and opening a pipe would wait for a writer.
    let entry = fs::symlink_metadata(path).map_err(broken)?;
    if !entry.is_file() || !has_one_name(&entry) {
        return Err(ImportError::BrokenFile);
    }
    let mut contents = File::open(path).map_err(broken)?;
    let length = contents.metadata().map_err(broken)?.len();
    // The limit of the folder applies to the finished file too.
    if length > limits.scratch_bytes {
        return Err(ImportError::ScratchLimit);
    }
    if length < SHORTEST_FILE_BYTES || !has_both_marks(&mut contents, length).map_err(broken)? {
        return Err(ImportError::BrokenFile);
    }
    let mut contents = contents.take(length);
    let mut hasher = Sha256::new();
    let mut buffer = vec![0; HASH_BUFFER_BYTES];
    while contents.limit() > 0 {
        job.check()?;
        let num_bytes_read = contents.read(&mut buffer).map_err(broken)?;
        if num_bytes_read == 0 {
            return Err(ImportError::BrokenFile);
        }
        hasher.update(&buffer[..num_bytes_read]);
    }
    Ok((length, hasher.finalize().into()))
}

fn broken(_: io::Error) -> ImportError {
    ImportError::BrokenFile
}

/// Looks at the start and the end of a file of `length` bytes, and leaves it at
/// its start.
fn has_both_marks(contents: &mut File, length: u64) -> io::Result<bool> {
    let mut start = [0; MARK.len()];
    let mut end = [0; MARK.len()];
    contents.read_exact(&mut start)?;
    contents.seek(SeekFrom::Start(length - MARK.len() as u64))?;
    contents.read_exact(&mut end)?;
    contents.rewind()?;
    Ok(start == MARK && end == MARK)
}

/// Reports whether no other folder entry names the same file. Such a file could
/// change after it was checked, or belong to somebody else.
#[cfg(unix)]
fn has_one_name(entry: &Metadata) -> bool {
    use std::os::unix::fs::MetadataExt;
    entry.nlink() == 1
}

/// Windows lets a program add a name only to a file whose attributes it may
/// change. For the helper those are the files in its own scratch folder.
#[cfg(not(unix))]
const fn has_one_name(_: &Metadata) -> bool {
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    use std::{io::Write, path::PathBuf};

    use tempfile::TempDir;

    const FILE: &[u8] = b"PAR1 and a footer PAR1";

    /// The limits of an import, except for one mebibyte of scratch.
    fn limits() -> Limits {
        Limits {
            scratch_bytes: 1024 * 1024,
            ..Limits::for_import()
        }
    }

    fn staged_in(folder: &TempDir) -> PathBuf {
        folder.path().join(STAGED_FILE)
    }

    /// Checks what `put` leaves in the place of the staged file. Another
    /// complete file lies at the second path.
    fn checked(put: impl FnOnce(&Path, &Path)) -> Result<(u64, [u8; 32]), ImportError> {
        let folder = tempfile::tempdir().unwrap();
        let other = folder.path().join("other");
        fs::write(&other, FILE).unwrap();
        put(&staged_in(&folder), &other);
        check(&staged_in(&folder), &limits(), &ImportJob::default())
    }

    #[test]
    fn a_complete_file_is_measured_as_it_is() {
        let result = checked(|staged, _| fs::write(staged, FILE).unwrap());
        assert_eq!(result, Ok((22, Sha256::digest(FILE).into())));
    }

    #[test]
    fn what_a_helper_puts_in_the_place_of_the_file_is_refused() {
        let missing = checked(|_, _| {});
        let folder = checked(|staged, _| fs::create_dir(staged).unwrap());
        let empty = checked(|staged, _| fs::write(staged, b"").unwrap());

        for (name, result) in [("missing", missing), ("folder", folder), ("empty", empty)] {
            assert_eq!(result, Err(ImportError::BrokenFile), "{name}");
        }
    }

    #[cfg(unix)]
    #[test]
    fn a_link_in_the_place_of_the_file_is_refused() {
        use std::os::unix::fs::symlink;

        let symbolic = checked(|staged, other| symlink(other, staged).unwrap());
        let dangling = checked(|staged, _| symlink("nowhere", staged).unwrap());
        let hard = checked(|staged, other| fs::hard_link(other, staged).unwrap());
        // Opening it would wait for a writer that never comes.
        let pipe = checked(|staged, _| {
            let mode = nix::sys::stat::Mode::S_IRUSR | nix::sys::stat::Mode::S_IWUSR;
            nix::unistd::mkfifo(staged, mode).unwrap();
        });

        for (name, result) in [
            ("symbolic", symbolic),
            ("dangling", dangling),
            ("hard", hard),
            ("pipe", pipe),
        ] {
            assert_eq!(result, Err(ImportError::BrokenFile), "{name}");
        }
    }

    /// Takes over the result of a session after `change` had the session's
    /// folder and another one, which has a complete file too. Returns the
    /// length of the result.
    fn accepted(change: impl FnOnce(&Path, &Path)) -> Result<u64, ImportError> {
        let root = tempfile::tempdir().unwrap();
        let [own, other] = ["own", "other"].map(|name| root.path().join(name));
        let scratch = Scratch::create(own.clone()).unwrap();
        fs::write(own.join(STAGED_FILE), FILE).unwrap();
        fs::create_dir(&other).unwrap();
        fs::write(other.join(STAGED_FILE), [FILE, FILE].concat()).unwrap();
        change(&own, &other);

        accept(scratch).map(|staged| staged.length())
    }

    fn accept(scratch: Scratch) -> Result<StagedDataset, ImportError> {
        let imported = Imported {
            columns: Vec::new(),
            rows: 1,
            details: Details::Parquet,
        };
        StagedDataset::accept(scratch, imported, &limits(), &ImportJob::default())
    }

    #[test]
    fn only_the_result_stays_in_the_folder() {
        let root = tempfile::tempdir().unwrap();
        let chosen = root.path().join("chosen");
        fs::write(&chosen, "text").unwrap();
        let scratch = Scratch::create(root.path().join("own")).unwrap();
        let folder = scratch.path().to_path_buf();
        for name in [STAGED_FILE, "duckdb_temp_storage_DEFAULT-0.tmp", "a.tmp"] {
            fs::write(folder.join(name), FILE).unwrap();
        }
        fs::create_dir_all(folder.join("deep/deeper")).unwrap();
        fs::write(folder.join("deep/deeper/rows"), "text").unwrap();
        #[cfg(unix)]
        std::os::unix::fs::symlink(&chosen, folder.join("source")).unwrap();

        let staged = accept(scratch).unwrap();

        let entries = fs::read_dir(folder).unwrap();
        let names: Vec<_> = entries.map(|entry| entry.unwrap().file_name()).collect();
        assert_eq!(names, [STAGED_FILE]);
        let mut contents = Vec::new();
        staged.reader().unwrap().read_to_end(&mut contents).unwrap();
        assert_eq!(contents, FILE);
        assert_eq!(fs::read(chosen).unwrap(), b"text");
    }

    #[test]
    fn a_result_comes_from_the_folder_of_its_session() {
        assert_eq!(accepted(|_, _| {}), Ok(22));

        let missing = accepted(|own, _| fs::remove_dir_all(own).unwrap());
        assert_eq!(missing, Err(ImportError::BrokenFile));
    }

    #[cfg(unix)]
    #[test]
    fn a_result_from_another_folder_is_refused() {
        let linked = accepted(|own, other| {
            fs::remove_dir_all(own).unwrap();
            std::os::unix::fs::symlink(other, own).unwrap();
        });
        assert_eq!(linked, Err(ImportError::BrokenFile), "a link");

        let replaced = accepted(|own, other| {
            fs::remove_dir_all(own).unwrap();
            fs::rename(other, own).unwrap();
        });
        assert_eq!(replaced, Err(ImportError::BrokenFile), "a folder");
    }

    #[test]
    fn a_file_without_both_marks_of_parquet_is_refused() {
        for bytes in [
            b"PAR1".as_slice(),
            b"PAR1PAR1",
            b"PAR1 without an end",
            b"without a start PAR1",
            b"a text that is long enough",
        ] {
            let result = checked(|staged, _| fs::write(staged, bytes).unwrap());
            assert_eq!(result, Err(ImportError::BrokenFile), "{bytes:?}");
        }
    }

    /// Writes a complete file of `length` bytes that takes little space.
    fn write_sparse(path: &Path, length: u64) {
        let mut file = File::create(path).unwrap();
        file.write_all(&MARK).unwrap();
        file.seek(SeekFrom::Start(length - MARK.len() as u64))
            .unwrap();
        file.write_all(&MARK).unwrap();
    }

    #[test]
    fn a_result_is_not_longer_than_the_scratch_limit() {
        let limit = limits().scratch_bytes;

        let longest = checked(|staged, _| write_sparse(staged, limit));
        let longer = checked(|staged, _| write_sparse(staged, limit + 1));

        assert_eq!(longest.map(|(length, _)| length), Ok(limit));
        assert_eq!(longer, Err(ImportError::ScratchLimit));
    }

    #[test]
    fn a_cancelled_check_does_not_finish() {
        let folder = tempfile::tempdir().unwrap();
        fs::write(staged_in(&folder), FILE).unwrap();
        let job = ImportJob::default();
        job.cancel();

        let result = check(&staged_in(&folder), &limits(), &job);

        assert_eq!(result, Err(ImportError::Cancelled));
    }
}
