//! Deletes what a helper wrote.
//!
//! A helper chooses the names, the modes and the depth of its folders. So this
//! gives each folder back to its owner before it opens it, and moves folders up
//! instead of going down to them, which takes the same few open files and the
//! same stack for every depth. It works from open folders and follows no link,
//! so nothing outside changes.

use std::{
    ffi::CString,
    fs::File,
    io::{self, ErrorKind},
    os::fd::{AsFd, OwnedFd},
    path::Path,
};

use nix::{
    NixPath,
    dir::{Dir, Type},
    errno::Errno,
    fcntl::{OFlag, openat, renameat},
    sys::stat::{FchmodatFlags, Mode, fchmodat},
    unistd::{UnlinkatFlags, unlinkat},
};
use uuid::Uuid;

/// Opens a folder and nothing else.
const FOLDER: OFlag = OFlag::O_DIRECTORY
    .union(OFlag::O_NOFOLLOW)
    .union(OFlag::O_CLOEXEC);

/// Deletes the folder at `path` with everything in it, or whatever else is in
/// its place. An error does not keep it from deleting the rest.
pub(super) fn delete(path: &Path) -> io::Result<()> {
    let (Some(parent), Some(name)) = (path.parent(), path.file_name()) else {
        return Err(ErrorKind::InvalidInput.into());
    };
    let parent = File::open(parent)?;
    let root = match open_folder(&parent, name) {
        Err(Errno::ENOTDIR | Errno::ELOOP) => {
            return Ok(unlinkat(&parent, name, UnlinkatFlags::NoRemoveDir)?);
        }
        opened => opened?,
    };
    let mut waiting = Vec::new();
    let mut result = empty(&root, &root, &mut waiting);
    while let Some(moved) = waiting.pop() {
        let emptied = open_folder(&root, moved.as_str())
            .and_then(|folder| empty(&folder, &root, &mut waiting));
        let deleted = unlinkat(&root, moved.as_str(), UnlinkatFlags::RemoveDir);
        result = result.and(emptied).and(deleted);
    }
    let deleted = unlinkat(&parent, name, UnlinkatFlags::RemoveDir);
    Ok(result.and(deleted)?)
}

/// Deletes everything in `folder` but its folders. Those move to `root`, and
/// their new names to `waiting`.
fn empty(folder: &OwnedFd, root: &OwnedFd, waiting: &mut Vec<String>) -> nix::Result<()> {
    let mut result = Ok(());
    for (name, is_folder) in entries(folder)? {
        let name = name.as_c_str();
        let done = if is_folder {
            let moved = Uuid::new_v4().to_string();
            // A folder moves only when its owner may write to it.
            allow_owner(folder, name)
                .and_then(|()| renameat(folder, name, root, moved.as_str()))
                .map(|()| waiting.push(moved))
        } else {
            unlinkat(folder, name, UnlinkatFlags::NoRemoveDir)
        };
        result = result.and(done);
    }
    result
}

/// Returns the name of everything in `folder`, and whether it is a folder.
fn entries(folder: &OwnedFd) -> nix::Result<Vec<(CString, bool)>> {
    let mut entries = Vec::new();
    for entry in Dir::openat(folder, ".", FOLDER, Mode::empty())?.iter() {
        let entry = entry?;
        let name = entry.file_name();
        if name != c"." && name != c".." {
            entries.push((name.to_owned(), entry.file_type() == Some(Type::Directory)));
        }
    }
    Ok(entries)
}

fn open_folder<N: NixPath + ?Sized>(parent: impl AsFd, name: &N) -> nix::Result<OwnedFd> {
    allow_owner(&parent, name)?;
    openat(parent, name, FOLDER, Mode::empty())
}

/// Lets the owner of an entry read, change and open it.
fn allow_owner<N: NixPath + ?Sized>(parent: impl AsFd, name: &N) -> nix::Result<()> {
    fchmodat(parent, name, Mode::S_IRWXU, FchmodatFlags::NoFollowSymlink)
}

#[cfg(test)]
mod tests {
    use super::*;

    use std::{
        fs,
        os::unix::fs::{PermissionsExt, symlink},
        thread,
    };

    use nix::sys::stat::mkdirat;

    /// Makes `depth` folders called `name`, each in the one before it, and a
    /// file in the last one. That one then gets `mode`. No path gets long here,
    /// because each step starts at the folder before.
    fn nest(root: &Path, name: &str, depth: usize, mode: u32) {
        fs::create_dir(root).unwrap();
        let mut folder: OwnedFd = fs::File::open(root).unwrap().into();
        for _ in 0..depth {
            mkdirat(&folder, name, Mode::S_IRWXU).unwrap();
            folder = openat(&folder, name, OFlag::O_DIRECTORY, Mode::empty()).unwrap();
        }
        let flags = OFlag::O_CREAT | OFlag::O_WRONLY;
        drop(openat(folder.as_fd(), "file", flags, Mode::S_IRWXU).unwrap());
        let last = fs::File::from(folder);
        last.set_permissions(fs::Permissions::from_mode(mode))
            .unwrap();
    }

    #[test]
    fn a_folder_is_deleted_whatever_the_modes_and_names_in_it() {
        let long_name = "n".repeat(250);
        for (what, name, depth, mode) in [
            ("one without rights", "folder", 1, 0),
            ("one that cannot be listed", "folder", 1, 0o300),
            ("the folder itself", "folder", 0, 0),
            ("one at a long path", long_name.as_str(), 6, 0o300),
        ] {
            let parent = tempfile::tempdir().unwrap();
            let folder = parent.path().join("scratch");
            nest(&folder, name, depth, mode);

            let deleted = delete(&folder);

            assert!(deleted.is_ok(), "{what}: {deleted:?}");
            assert!(!folder.exists(), "{what}");
        }
    }

    #[test]
    fn many_levels_of_folders_take_no_more_stack_than_one() {
        const STACK_BYTES: usize = 64 * 1024;
        let parent = tempfile::tempdir().unwrap();
        let folder = parent.path().join("scratch");
        nest(&folder, "folder", 500, 0o700);

        let deleted = thread::Builder::new()
            .stack_size(STACK_BYTES)
            .spawn({
                let folder = folder.clone();
                move || delete(&folder)
            })
            .unwrap();

        assert!(deleted.join().unwrap().is_ok());
        assert!(!folder.exists());
    }

    #[test]
    fn what_a_link_names_stays_as_it_is() {
        let parent = tempfile::tempdir().unwrap();
        let [outside, folder, link] =
            ["outside", "scratch", "link"].map(|name| parent.path().join(name));
        fs::create_dir(&outside).unwrap();
        fs::write(outside.join("file"), "text").unwrap();
        fs::set_permissions(&outside, fs::Permissions::from_mode(0o750)).unwrap();
        fs::create_dir(&folder).unwrap();
        symlink(&outside, folder.join("link")).unwrap();
        symlink("nowhere", folder.join("dangling")).unwrap();
        symlink(&outside, &link).unwrap();

        delete(&folder).unwrap();
        delete(&link).unwrap();

        assert!(!folder.exists());
        assert!(!link.is_symlink());
        assert_eq!(fs::read(outside.join("file")).unwrap(), b"text");
        let mode = fs::metadata(&outside).unwrap().permissions().mode();
        assert_eq!(mode & 0o777, 0o750);
    }

    #[test]
    fn a_file_in_the_place_of_the_folder_is_deleted() {
        let parent = tempfile::tempdir().unwrap();
        let file = parent.path().join("scratch");
        fs::write(&file, "text").unwrap();

        delete(&file).unwrap();

        assert!(!file.exists());
        assert!(delete(&file).is_err(), "nothing is left to delete");
    }
}
