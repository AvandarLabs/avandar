//! Owner-only directories (`0700`) and files (`0600`), exclusive creation, and
//! atomic replacement through a unique sibling temporary file.

use std::ffi::OsStr;
use std::fs::{self, File, OpenOptions, Permissions};
use std::io::{self, Write};
use std::os::fd::{AsFd, BorrowedFd, OwnedFd};
use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
use std::path::{Component, Path, PathBuf};

use rustix::fs::{self as fs_at, AtFlags, CWD, FileType, Mode, OFlags, RenameFlags};
use rustix::io::Errno;

/// Mode for every directory created under the review state root.
pub const DIR_MODE: u32 = 0o700;
/// Mode for every file written under the review state root.
pub const FILE_MODE: u32 = 0o600;

/// Create missing directories within the review root with owner-only access.
///
/// Existing ancestors retain their modes. New state parents above the review
/// root keep their default mode with owner access added. Set the final directory
/// to the review mode. The suffix must stay within the root and contain no symlinks.
pub fn ensure_secure_dir(root: &Path, dir: &Path) -> io::Result<()> {
    let suffix = dir
        .strip_prefix(root)
        .map_err(|_| invalid_directory_path())?;
    let Some(root_name) = root.file_name() else {
        return Err(invalid_directory_path());
    };
    if suffix
        .components()
        .any(|component| !matches!(component, Component::Normal(_)))
    {
        return Err(invalid_directory_path());
    }

    let mut current = ensure_state_parent(root.parent().unwrap_or_else(|| Path::new(".")))?;
    let mut names = std::iter::once(root_name).chain(suffix.iter()).peekable();
    while let Some(name) = names.next() {
        ensure_review_entry(current.as_fd(), name)?;
        if names.peek().is_none() {
            set_directory_mode(current.as_fd(), name, Mode::RWXU)?;
            break;
        }
        current = open_directory(&current, name, OFlags::NOFOLLOW)?;
    }
    Ok(())
}

fn invalid_directory_path() -> io::Error {
    io::Error::new(io::ErrorKind::InvalidInput, "invalid review directory path")
}

fn ensure_state_parent(path: &Path) -> io::Result<OwnedFd> {
    let path = if path.as_os_str().is_empty() {
        Path::new(".")
    } else {
        path
    };
    match open_directory(CWD, path, OFlags::empty()) {
        Err(Errno::NOENT) => {}
        result => return Ok(result?),
    }

    let (Some(parent), Some(component)) = (path.parent(), path.components().next_back()) else {
        return Err(Errno::NOENT.into());
    };
    let parent = ensure_state_parent(parent)?;
    let name = component.as_os_str();
    if matches!(component, Component::Normal(_)) {
        publish_directory(parent.as_fd(), name, DirectoryKind::StateParent)?;
    }
    Ok(open_directory(&parent, name, OFlags::empty())?)
}

fn ensure_review_entry(parent: BorrowedFd<'_>, name: &OsStr) -> io::Result<()> {
    match directory_mode(parent, name) {
        Err(Errno::NOENT) => {
            publish_directory(parent, name, DirectoryKind::Review)?;
            directory_mode(parent, name)?;
        }
        result => {
            result?;
        }
    }
    Ok(())
}

fn open_directory(
    parent: impl AsFd,
    path: impl rustix::path::Arg,
    flags: OFlags,
) -> rustix::io::Result<OwnedFd> {
    #[cfg(target_os = "linux")]
    let access = OFlags::PATH;
    #[cfg(target_os = "macos")]
    let access = OFlags::from_bits_retain(libc::O_SEARCH.cast_unsigned());

    fs_at::openat(
        parent,
        path,
        access | OFlags::DIRECTORY | OFlags::CLOEXEC | flags,
        Mode::empty(),
    )
}

fn directory_mode(parent: BorrowedFd<'_>, name: &OsStr) -> rustix::io::Result<Mode> {
    let stat = fs_at::statat(parent, name, AtFlags::SYMLINK_NOFOLLOW)?;
    if FileType::from_raw_mode(stat.st_mode) != FileType::Directory {
        return Err(Errno::NOTDIR);
    }
    Ok(Mode::from_raw_mode(stat.st_mode))
}

fn set_directory_mode(parent: BorrowedFd<'_>, name: &OsStr, mode: Mode) -> rustix::io::Result<()> {
    if directory_mode(parent, name)? == mode {
        return Ok(());
    }
    change_directory_mode(parent, name, mode)
}

#[cfg(target_os = "linux")]
fn change_directory_mode(
    parent: BorrowedFd<'_>,
    name: &OsStr,
    mode: Mode,
) -> rustix::io::Result<()> {
    use std::os::fd::AsRawFd;

    // O_PATH can open a mode-000 directory. The procfs link addresses that
    // open inode even if its original pathname is replaced.
    let directory = open_directory(parent, name, OFlags::NOFOLLOW)?;
    fs_at::chmod(format!("/proc/self/fd/{}", directory.as_raw_fd()), mode)
}

#[cfg(target_os = "macos")]
fn change_directory_mode(
    parent: BorrowedFd<'_>,
    name: &OsStr,
    mode: Mode,
) -> rustix::io::Result<()> {
    match open_directory(parent, name, OFlags::NOFOLLOW) {
        Ok(directory) => fs_at::fchmod(directory, mode),
        // O_SEARCH needs search permission. chmodat can fix a mode-000
        // directory by name without following a final symlink.
        Err(Errno::ACCESS) => fs_at::chmodat(parent, name, mode, AtFlags::SYMLINK_NOFOLLOW),
        Err(error) => Err(error),
    }
}

#[derive(Clone, Copy)]
enum DirectoryKind {
    StateParent,
    Review,
}

fn publish_directory(parent: BorrowedFd<'_>, name: &OsStr, kind: DirectoryKind) -> io::Result<()> {
    match StagedDirectory::prepare(parent, kind)?.publish(name) {
        Err(Errno::EXIST) => Ok(()),
        result => result.map_err(Into::into),
    }
}

struct StagedDirectory<'parent> {
    parent: BorrowedFd<'parent>,
    name: String,
    is_published: bool,
}

impl<'parent> StagedDirectory<'parent> {
    fn prepare(parent: BorrowedFd<'parent>, kind: DirectoryKind) -> io::Result<Self> {
        let name = format!(".dif-dir-{}", uuid::Uuid::new_v4().simple());
        let creation_mode = match kind {
            DirectoryKind::StateParent => Mode::RWXU | Mode::RWXG | Mode::RWXO,
            DirectoryKind::Review => Mode::RWXU,
        };
        fs_at::mkdirat(parent, &name, creation_mode)?;
        let staged = Self {
            parent,
            name,
            is_published: false,
        };
        let name = OsStr::new(&staged.name);
        let mode = match kind {
            DirectoryKind::StateParent => directory_mode(parent, name)? | Mode::RWXU,
            DirectoryKind::Review => Mode::RWXU,
        };
        set_directory_mode(parent, name, mode)?;
        #[cfg(target_os = "macos")]
        if matches!(kind, DirectoryKind::Review) {
            strip_extended_acl(open_directory(parent, name, OFlags::NOFOLLOW)?.as_fd())?;
        }
        Ok(staged)
    }

    fn publish(mut self, name: &OsStr) -> rustix::io::Result<()> {
        fs_at::renameat_with(
            self.parent,
            &self.name,
            self.parent,
            name,
            RenameFlags::NOREPLACE,
        )?;
        self.is_published = true;
        Ok(())
    }
}

impl Drop for StagedDirectory<'_> {
    fn drop(&mut self) {
        if !self.is_published {
            let _ = fs_at::unlinkat(self.parent, &self.name, AtFlags::REMOVEDIR);
        }
    }
}

/// Exclusively create an owner-only file, write its bytes, and sync it.
///
/// After creation, a failed write may leave an empty or partial file. The
/// shared path may already name a successor, so this function never unlinks
/// it. A caller acquiring a protocol lock leaves recovery to stale eviction
/// and must only install a release guard after success.
pub fn write_new_file(path: &Path, bytes: &[u8]) -> io::Result<File> {
    let mut file = create_new_file(path)?;
    write_synced(&mut file, bytes)?;
    Ok(file)
}

/// Sync a unique owner-only sibling temp file, rename it over the target,
/// then attempt to sync the parent directory.
pub fn write_atomic(target: &Path, bytes: &[u8]) -> io::Result<()> {
    write_atomic_from_temp(target, &temp_sibling(target), bytes)
}

fn write_atomic_from_temp(target: &Path, tmp: &Path, bytes: &[u8]) -> io::Result<()> {
    let mut file = create_new_file(tmp)?;
    let result = write_synced(&mut file, bytes).and_then(|()| fs::rename(tmp, target));
    if result.is_err() {
        // This exclusive create succeeded and no other writer reclaims the
        // UUID temporary name.
        let _ = remove_if_exists(tmp);
    }
    result?;
    if let Some(parent) = target.parent() {
        sync_dir_best_effort(parent);
    }
    Ok(())
}

fn create_new_file(path: &Path) -> io::Result<File> {
    OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(FILE_MODE)
        .open(path)
}

fn write_synced(file: &mut File, bytes: &[u8]) -> io::Result<()> {
    file.set_permissions(Permissions::from_mode(FILE_MODE))?;
    #[cfg(target_os = "macos")]
    strip_extended_acl(file.as_fd())?;
    file.write_all(bytes)?;
    file.sync_all()
}

#[cfg(target_os = "macos")]
fn strip_extended_acl(entry: BorrowedFd<'_>) -> io::Result<()> {
    // Keep the inode open across attempts. Concurrent chmod children can see
    // a transient ENOENT while resolving the inherited /dev/fd/0 entry.
    const MAX_ATTEMPTS: usize = 4;
    for attempt in 1.. {
        let output = std::process::Command::new("/bin/chmod")
            .env("LC_ALL", "C")
            .args(["-N", "/dev/fd/0"])
            .stdin(entry.try_clone_to_owned()?)
            .output()?;
        if output.status.success() {
            return Ok(());
        }
        let error = String::from_utf8_lossy(&output.stderr);
        if attempt == MAX_ATTEMPTS || !error.contains("/dev/fd/0: No such file or directory") {
            return Err(io::Error::other(format!(
                "could not strip extended ACL ({}): {}",
                output.status,
                error.trim(),
            )));
        }
        std::thread::sleep(std::time::Duration::from_millis(5));
    }
    unreachable!("the final chmod attempt returns its result")
}

/// Remove `path`, treating "already gone" as success. This is an
/// unconditional pathname removal.
pub fn remove_if_exists(path: &Path) -> io::Result<()> {
    match fs::remove_file(path) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        other => other,
    }
}

fn temp_sibling(target: &Path) -> PathBuf {
    let name = target.file_name().map_or_else(
        || "file".to_owned(),
        |name| name.to_string_lossy().into_owned(),
    );
    target.with_file_name(format!(
        ".{name}.{}.{}.tmp",
        std::process::id(),
        uuid::Uuid::new_v4().simple()
    ))
}

/// Sync a directory's entries, ignoring any failure.
pub fn sync_dir_best_effort(dir: &Path) {
    if let Ok(handle) = File::open(dir) {
        let _ = handle.sync_all();
    }
}

#[cfg(test)]
#[path = "fs_secure_tests.rs"]
mod tests;

#[cfg(all(test, target_os = "macos"))]
#[path = "fs_secure_macos_tests.rs"]
mod macos_tests;
