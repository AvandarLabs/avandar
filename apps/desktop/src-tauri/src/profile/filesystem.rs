//! Filesystem operations shared by private profiles and publication.

use std::fs::{self, File};
use std::io;
use std::path::{Component, Path, PathBuf};

use same_file::Handle;

use super::storage_error;
use crate::host::{HostError, HostErrorCode};

pub fn validate_path(path: &Path) -> Result<(), HostError> {
    if !path.is_absolute()
        || path
            .components()
            .any(|part| matches!(part, Component::ParentDir | Component::CurDir))
    {
        return Err(HostError::invalid_payload());
    }
    let mut current = PathBuf::new();
    for component in path.components() {
        current.push(component);
        checked_metadata(&current)?;
    }
    Ok(())
}

pub fn checked_metadata(path: &Path) -> Result<Option<fs::Metadata>, HostError> {
    match fs::symlink_metadata(path) {
        Ok(metadata) => {
            if metadata.file_type().is_symlink() || is_reparse_point(&metadata) {
                return Err(HostError::invalid_payload());
            }
            Ok(Some(metadata))
        }
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(storage_error(error)),
    }
}

#[cfg(windows)]
fn is_reparse_point(metadata: &fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    metadata.file_attributes() & 0x400 != 0
}
#[cfg(not(windows))]
const fn is_reparse_point(_: &fs::Metadata) -> bool {
    false
}

pub fn ensure_private_directory(path: &Path) -> Result<(), HostError> {
    validate_path(path)?;
    if checked_metadata(path)?.is_none() {
        if let Some(parent) = path.parent()
            && !parent.exists()
        {
            ensure_private_directory(parent)?;
        }
        #[cfg(unix)]
        let mut builder = fs::DirBuilder::new();
        #[cfg(windows)]
        let builder = fs::DirBuilder::new();
        #[cfg(unix)]
        {
            use std::os::unix::fs::DirBuilderExt;
            builder.mode(0o700);
        }
        match builder.create(path) {
            Ok(()) => {}
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {}
            Err(error) => return Err(storage_error(error)),
        }
    }
    let metadata = checked_metadata(path)?
        .ok_or_else(|| HostError::simple(HostErrorCode::StorageUnavailable, true))?;
    if !metadata.is_dir() {
        return Err(HostError::invalid_payload());
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::{MetadataExt, PermissionsExt};
        if metadata.uid() != rustix::process::geteuid().as_raw() {
            return Err(HostError::simple(HostErrorCode::StorageUnavailable, false));
        }
        #[cfg(target_os = "macos")]
        {
            use std::process::{Command, Stdio};
            if !Command::new("/bin/chmod")
                .arg("-N")
                .arg(path)
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status()
                .map_err(storage_error)?
                .success()
            {
                return Err(HostError::simple(HostErrorCode::StorageUnavailable, false));
            }
        }
        fs::set_permissions(path, fs::Permissions::from_mode(0o700)).map_err(storage_error)?;
    }
    #[cfg(windows)]
    super::windows::restrict_directory(path)?;
    Ok(())
}

pub fn private_file(path: &Path, create_new: bool) -> Result<File, HostError> {
    validate_path(path)?;
    if let Some(metadata) = checked_metadata(path)?
        && !metadata.is_file()
    {
        return Err(HostError::invalid_payload());
    }
    #[cfg(unix)]
    {
        use rustix::fs::{Mode, OFlags, open};
        use std::os::unix::fs::PermissionsExt;
        let flags = OFlags::RDWR
            | OFlags::CREATE
            | OFlags::NOFOLLOW
            | OFlags::CLOEXEC
            | if create_new {
                OFlags::EXCL
            } else {
                OFlags::empty()
            };
        let file = File::from(
            open(path, flags, Mode::RUSR | Mode::WUSR)
                .map_err(io::Error::from)
                .map_err(storage_error)?,
        );
        file.set_permissions(fs::Permissions::from_mode(0o600))
            .map_err(storage_error)?;
        Ok(file)
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        fs::OpenOptions::new()
            .read(true)
            .write(true)
            .create(!create_new)
            .create_new(create_new)
            // Deny replacement of private files while a native owner holds the
            // handle.
            .share_mode(0x1 | 0x2)
            .custom_flags(0x0020_0000)
            .open(path)
            .map_err(storage_error)
    }
}

pub fn open_existing_private_file(path: &Path) -> Result<Option<File>, HostError> {
    validate_path(path)?;
    let Some(metadata) = checked_metadata(path)? else {
        return Ok(None);
    };
    if !metadata.is_file() {
        return Err(HostError::invalid_payload());
    }
    #[cfg(unix)]
    let opened = {
        use rustix::fs::{Mode, OFlags, open};
        open(
            path,
            OFlags::RDONLY | OFlags::NOFOLLOW | OFlags::CLOEXEC | OFlags::NONBLOCK,
            Mode::empty(),
        )
        .map(File::from)
        .map_err(io::Error::from)
    };
    #[cfg(windows)]
    let opened = {
        use std::os::windows::fs::OpenOptionsExt;
        fs::OpenOptions::new()
            .read(true)
            .share_mode(0x1 | 0x2)
            .custom_flags(0x0020_0000)
            .open(path)
    };
    match opened {
        Ok(file) => {
            let metadata = file.metadata().map_err(storage_error)?;
            if !metadata.is_file() || is_reparse_point(&metadata) {
                return Err(HostError::invalid_payload());
            }
            #[cfg(unix)]
            {
                use std::os::unix::fs::MetadataExt;
                if metadata.uid() != rustix::process::geteuid().as_raw()
                    || metadata.mode() & 0o077 != 0
                {
                    return Err(HostError::simple(HostErrorCode::StorageUnavailable, false));
                }
            }
            Ok(Some(file))
        }
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(storage_error(error)),
    }
}

pub fn sync_directory(path: &Path) -> Result<(), HostError> {
    #[cfg(unix)]
    {
        File::open(path)
            .and_then(|file| file.sync_all())
            .map_err(storage_error)?;
    }
    #[cfg(windows)]
    {
        let _ = path;
    }
    Ok(())
}

/// Creates the empty private file `marker` in `folder`, and returns when both
/// are safe from a crash. An existing file stays.
pub fn write_marker(marker: &Path, folder: &Path) -> Result<(), HostError> {
    private_file(marker, false)?
        .sync_all()
        .map_err(storage_error)?;
    sync_directory(folder)
}

#[cfg(target_os = "macos")]
pub(super) fn exclude_from_backups(root: &Path) -> Result<(), HostError> {
    // The Time Machine exclusion value is a binary plist containing one string.
    let value = b"bplist00_\x10\x11com.apple.backupd\x08\0\0\0\0\0\0\x01\x01\0\0\0\0\0\0\0\x01\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\x1c";
    xattr::set(
        root,
        "com.apple.metadata:com_apple_backup_excludeItem",
        value,
    )
    .map_err(storage_error)?;
    sync_directory(root)
}
#[cfg(not(target_os = "macos"))]
pub(super) fn exclude_from_backups(_: &Path) -> Result<(), HostError> {
    Ok(())
}

pub fn file_identity(file: &File) -> Result<Handle, HostError> {
    Handle::from_file(file.try_clone().map_err(storage_error)?).map_err(storage_error)
}

#[cfg(unix)]
pub fn open_directory(path: &Path) -> Result<File, HostError> {
    use rustix::fs::{Mode, OFlags, open};

    validate_path(path)?;
    open(
        path,
        OFlags::RDONLY | OFlags::DIRECTORY | OFlags::NOFOLLOW | OFlags::CLOEXEC,
        Mode::empty(),
    )
    .map(File::from)
    .map_err(io::Error::from)
    .map_err(storage_error)
}
