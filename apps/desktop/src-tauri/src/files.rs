//! Lease-confined immutable file publication.

use crate::host::HostError;
#[cfg(unix)]
use crate::profile::open_directory;
use crate::profile::{
    Lease, checked_metadata, file_identity, storage_error, sync_directory, validate_path,
};
use same_file::Handle;
use sha2::{Digest as _, Sha256};
#[cfg(windows)]
use std::fs;
use std::fs::File;
use std::io::{self, Read, Seek, Write};
#[cfg(any(windows, test))]
use std::path::Path;
use std::path::PathBuf;
use uuid::Uuid;

/// Non-nil workspace identifier used to scope native publication.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct WorkspaceId(Uuid);

impl TryFrom<Uuid> for WorkspaceId {
    type Error = HostError;

    fn try_from(id: Uuid) -> Result<Self, Self::Error> {
        if id.is_nil() {
            return Err(HostError::invalid_payload());
        }
        Ok(Self(id))
    }
}

/// SHA-256 content digest supplied independently of staged storage.
#[derive(Clone, Copy, PartialEq, Eq)]
pub struct Digest([u8; 32]);
impl Digest {
    /// Computes a digest for a caller's expected bytes.
    #[must_use]
    pub fn of(bytes: &[u8]) -> Self {
        Self(Sha256::digest(bytes).into())
    }
}

/// An opaque file name scoped to its workspace.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct FileId {
    workspace: WorkspaceId,
    id: Uuid,
}
impl FileId {
    /// Accepts only canonical, non-nil UUID identifiers.
    ///
    /// # Errors
    /// Rejects paths, noncanonical spellings and nil identifiers.
    pub fn parse(workspace: WorkspaceId, text: &str) -> Result<Self, HostError> {
        let id = Uuid::parse_str(text).map_err(|_| HostError::invalid_payload())?;
        if id.is_nil() || id.to_string() != text {
            return Err(HostError::invalid_payload());
        }
        Ok(Self { workspace, id })
    }
    /// Opaque immutable filename for native storage consumers.
    #[must_use]
    pub fn name(self) -> String {
        format!("{}.blob", self.id)
    }
}

/// A private staging handle that cannot outlive its owning profile.
pub struct TempFile<'lease> {
    lease: &'lease Lease,
    file: Option<File>,
    directory: File,
    parent: PathBuf,
    temporary_name: String,
    id: FileId,
    published: bool,
}
impl TempFile<'_> {
    /// Identifier reserved for the complete immutable file.
    #[must_use]
    pub const fn id(&self) -> FileId {
        self.id
    }

    /// Writes staged bytes with the host's redacted storage error
    /// classification.
    ///
    /// # Errors
    /// Returns typed storage errors, including insufficient space.
    pub fn write_bytes(&mut self, bytes: &[u8]) -> Result<(), HostError> {
        self.ensure_owned()?;
        self.file
            .as_mut()
            .ok_or_else(HostError::internal)?
            .write_all(bytes)
            .map_err(storage_error)
    }

    // A writer denies deletion. Open a move-compatible identity while that
    // writer still pins the name so a failed move can safely clean up on drop.
    #[cfg(any(windows, test))]
    fn move_staged(
        &mut self,
        move_file: impl FnOnce(&Path, &Path) -> io::Result<()>,
    ) -> Result<(), HostError> {
        let source = self.parent.join(&self.temporary_name);
        let mut options = File::options();
        options.read(true);
        #[cfg(windows)]
        {
            use std::os::windows::fs::OpenOptionsExt;
            // Share read, write and delete. Never follow a reparse point.
            options
                .share_mode(0x1 | 0x2 | 0x4)
                .custom_flags(0x0020_0000);
        }
        let reader = options.open(&source).map_err(storage_error)?;
        let writer = self.file.as_ref().ok_or_else(HostError::internal)?;
        if file_identity(&reader)? != file_identity(writer)? {
            return Err(HostError::invalid_payload());
        }
        self.file = Some(reader);
        self.ensure_owned()?;
        move_file(&source, &self.parent.join(self.id.name())).map_err(storage_error)
    }

    fn ensure_owned(&self) -> Result<(), HostError> {
        self.lease.ensure_active()?;
        validate_path(&self.parent)?;
        if file_identity(&self.directory)?
            != Handle::from_path(&self.parent).map_err(storage_error)?
        {
            return Err(HostError::invalid_payload());
        }
        let path = self.parent.join(&self.temporary_name);
        checked_metadata(&path)?;
        let file = self.file.as_ref().ok_or_else(HostError::internal)?;
        if file_identity(file)? != Handle::from_path(path).map_err(storage_error)? {
            return Err(HostError::invalid_payload());
        }
        Ok(())
    }
}
impl Write for TempFile<'_> {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.ensure_owned().map_err(io::Error::other)?;
        self.file
            .as_mut()
            .ok_or_else(|| io::Error::other("staging is closed"))?
            .write(bytes)
    }
    fn flush(&mut self) -> io::Result<()> {
        self.file
            .as_mut()
            .ok_or_else(|| io::Error::other("staging is closed"))?
            .flush()
    }
}
impl Drop for TempFile<'_> {
    fn drop(&mut self) {
        if !self.published && self.ensure_owned().is_ok() {
            drop(self.file.take());
            #[cfg(unix)]
            let _ = rustix::fs::unlinkat(
                &self.directory,
                &self.temporary_name,
                rustix::fs::AtFlags::empty(),
            );
            #[cfg(windows)]
            let _ = fs::remove_file(self.parent.join(&self.temporary_name));
        }
    }
}

#[cfg(windows)]
fn open_directory(path: &Path) -> Result<File, HostError> {
    use std::os::windows::fs::OpenOptionsExt;

    validate_path(path)?;
    fs::OpenOptions::new()
        .read(true)
        .share_mode(0x1 | 0x2)
        .custom_flags(0x0200_0000 | 0x0020_0000)
        .open(path)
        .map_err(storage_error)
}

/// Creates private staging storage beside the eventual immutable file.
///
/// # Errors
/// Returns a typed ownership, invalid-identifier or storage error.
pub fn stage(lease: &Lease, workspace: WorkspaceId) -> Result<TempFile<'_>, HostError> {
    let parent = lease
        .workspace_path(workspace.0)?
        .parent()
        .ok_or_else(HostError::internal)?
        .to_owned();
    let directory = open_directory(&parent)?;
    let id = FileId {
        workspace,
        id: Uuid::new_v4(),
    };
    let temporary_name = format!(".{}.partial", id.id);
    #[cfg(unix)]
    let file = {
        use rustix::fs::{Mode, OFlags, openat};
        File::from(
            openat(
                &directory,
                &temporary_name,
                OFlags::RDWR | OFlags::CREATE | OFlags::EXCL | OFlags::NOFOLLOW | OFlags::CLOEXEC,
                Mode::RUSR | Mode::WUSR,
            )
            .map_err(io::Error::from)
            .map_err(storage_error)?,
        )
    };
    #[cfg(windows)]
    let file = crate::profile::private_file(&parent.join(&temporary_name), true)?;
    let temporary = TempFile {
        lease,
        file: Some(file),
        directory,
        parent,
        temporary_name,
        id,
        published: false,
    };
    temporary.ensure_owned()?;
    Ok(temporary)
}

/// Publication durability boundaries observed by native fault tests.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PublishBoundary {
    /// Before length and digest verification.
    BeforeVerify,
    /// After verification but before flushing file data.
    Verified,
    /// After flushing file data but before publication.
    FileSynced,
    /// After the permanent name appears but before directory sync.
    Renamed,
    /// After the publication directory sync completes.
    DirectorySynced,
}

fn publish_observed(
    mut temp: TempFile<'_>,
    len: u64,
    digest: Digest,
    mut boundary: impl FnMut(PublishBoundary) -> Result<(), HostError>,
) -> Result<FileId, HostError> {
    temp.ensure_owned()?;
    boundary(PublishBoundary::BeforeVerify)?;
    let file = temp.file.as_mut().ok_or_else(HostError::internal)?;
    if file.metadata().map_err(storage_error)?.len() != len {
        return Err(HostError::invalid_payload());
    }
    file.rewind().map_err(storage_error)?;
    let mut hash = Sha256::new();
    let mut buffer = [0_u8; 8192];
    loop {
        let count = file.read(&mut buffer).map_err(storage_error)?;
        if count == 0 {
            break;
        }
        hash.update(&buffer[..count]);
    }
    if Digest(hash.finalize().into()) != digest {
        return Err(HostError::invalid_payload());
    }
    boundary(PublishBoundary::Verified)?;
    file.sync_all().map_err(storage_error)?;
    boundary(PublishBoundary::FileSynced)?;
    temp.ensure_owned()?;
    #[cfg(unix)]
    {
        rustix::fs::renameat_with(
            &temp.directory,
            &temp.temporary_name,
            &temp.directory,
            temp.id.name(),
            rustix::fs::RenameFlags::NOREPLACE,
        )
        .map_err(io::Error::from)
        .map_err(storage_error)?;
    }
    #[cfg(windows)]
    {
        // The safe wrapper uses same-volume MoveFileExW with WRITE_THROUGH
        // only.
        temp.move_staged(|source, target| atomicwrites::move_atomic(source, target))?;
    }
    temp.published = true;
    boundary(PublishBoundary::Renamed)?;
    #[cfg(unix)]
    temp.directory.sync_all().map_err(storage_error)?;
    boundary(PublishBoundary::DirectorySynced)?;
    Ok(temp.id)
}

/// Publishes only complete verified bytes without replacing an existing name.
/// Callers may publish pointers only after this function succeeds.
///
/// # Errors
/// Returns invalid payload for a size/digest mismatch, or typed storage errors.
pub fn publish(temp: TempFile<'_>, len: u64, digest: Digest) -> Result<FileId, HostError> {
    publish_observed(temp, len, digest, |_| Ok(()))
}

/// Debug-only storage fault seam, absent from release binaries.
///
/// # Errors
/// Injects a storage error at the named production durability boundary.
#[cfg(debug_assertions)]
pub fn publish_with_fault(
    temp: TempFile<'_>,
    len: u64,
    digest: Digest,
    fault: PublishBoundary,
    kind: io::ErrorKind,
) -> Result<FileId, HostError> {
    publish_observed(temp, len, digest, |point| {
        if point == fault {
            Err(storage_error(io::Error::from(kind)))
        } else {
            Ok(())
        }
    })
}

/// Available bytes on the profile's volume before beginning a write.
///
/// # Errors
/// Returns typed ownership or unavailable-storage errors.
pub fn free_bytes(lease: &Lease) -> Result<u64, HostError> {
    lease.ensure_active()?;
    fs2::available_space(lease.root()).map_err(storage_error)
}

/// Removes a complete file, permitting safe repeated removal.
///
/// # Errors
/// Returns typed ownership or storage errors. Missing files are already
/// removed.
pub fn remove(lease: &Lease, id: FileId) -> Result<(), HostError> {
    let parent = lease
        .workspace_path(id.workspace.0)?
        .parent()
        .ok_or_else(HostError::internal)?
        .to_owned();
    #[cfg(unix)]
    let directory = open_directory(&parent)?;
    #[cfg(windows)]
    let _directory_guard = open_directory(&parent)?;
    checked_metadata(&parent.join(id.name()))?;
    lease.ensure_active()?;
    #[cfg(unix)]
    let result = rustix::fs::unlinkat(&directory, id.name(), rustix::fs::AtFlags::empty())
        .map_err(io::Error::from);
    #[cfg(windows)]
    let result = fs::remove_file(parent.join(id.name()));
    match result {
        Ok(()) => sync_directory(&parent),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(storage_error(error)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::profile::Profile;

    #[test]
    fn failed_move_after_closing_the_writer_cleans_only_the_owned_stage() {
        let temp = tempfile::tempdir().expect("private fixture");
        let root = temp.path().canonicalize().expect("fixture path");
        let lease = Profile::open(&root, Uuid::new_v4(), Uuid::new_v4()).expect("profile");
        let mut staged = stage(
            &lease,
            WorkspaceId::try_from(Uuid::new_v4()).expect("workspace"),
        )
        .expect("stage");
        let partial = staged.parent.join(&staged.temporary_name);
        let destination = staged.parent.join(staged.id.name());
        std::fs::write(&destination, b"old").expect("existing name");
        let result = staged.move_staged(|source, target| {
            assert_eq!(source, partial);
            assert_eq!(target, destination);
            Err(io::ErrorKind::AlreadyExists.into())
        });
        assert!(result.is_err());
        drop(staged);
        assert!(!partial.exists(), "owned staging was left behind");
        assert_eq!(std::fs::read(destination).expect("original"), b"old");
    }

    #[test]
    fn failed_move_cannot_remove_a_replacement_at_the_staging_name() {
        let temp = tempfile::tempdir().expect("private fixture");
        let root = temp.path().canonicalize().expect("fixture path");
        let lease = Profile::open(&root, Uuid::new_v4(), Uuid::new_v4()).expect("profile");
        let mut staged = stage(
            &lease,
            WorkspaceId::try_from(Uuid::new_v4()).expect("workspace"),
        )
        .expect("stage");
        let partial = staged.parent.join(&staged.temporary_name);
        let result = staged.move_staged(|source, _| {
            std::fs::rename(source, source.with_extension("displaced")).expect("displace");
            std::fs::write(source, b"replacement").expect("replace");
            Err(io::ErrorKind::Interrupted.into())
        });
        assert!(result.is_err());
        drop(staged);
        assert_eq!(std::fs::read(partial).expect("replacement"), b"replacement");
    }
}
