use std::io::{BufRead, BufReader, Read};
use std::os::fd::AsFd;
use std::os::unix::fs::{MetadataExt, symlink};
use std::process::{Command, Output, Stdio};

use crate::protocol::addressing::resolve_xdg_state_root;

use super::*;

fn mode(path: &Path) -> u32 {
    std::fs::metadata(path).unwrap().permissions().mode() & 0o7777
}

const CHILD_ROOT: &str = "DIFIT_SECURE_TEST_ROOT";
const CHILD_COMPLETED: &str = "secure filesystem child completed";

fn child_command(name: &str, root: &Path, setup: &str) -> Command {
    let mut command = Command::new("/bin/sh");
    command
        .arg("-c")
        .arg(format!("{setup} && exec \"$@\""))
        .arg("sh")
        .arg(std::env::current_exe().unwrap())
        .arg("--exact")
        .arg(format!("protocol::fs_secure::tests::{name}"))
        .arg("--nocapture")
        .env(CHILD_ROOT, root);
    command
}

fn assert_child_completed(output: &Output) {
    let stdout = String::from_utf8_lossy(&output.stdout);
    assert!(
        output.status.success() && stdout.lines().any(|line| line == CHILD_COMPLETED),
        "{:?}\n{stdout}\n{}",
        output.status,
        String::from_utf8_lossy(&output.stderr)
    );
}

#[test]
fn restrictive_umask_preserves_required_modes() {
    if let Some(parent) = std::env::var_os(CHILD_ROOT) {
        let parent = PathBuf::from(parent);
        let parent_mode =
            u32::from_str_radix(&std::env::var("DIFIT_TEST_PARENT_MODE").unwrap(), 8).unwrap();
        let configured = parent.join("configured/state");
        let configured_root = resolve_xdg_state_root(Some(configured.to_str().unwrap()), &parent);
        let fallback_root = resolve_xdg_state_root(None, &parent.join("home"));
        for root in [configured_root, fallback_root] {
            let dir = root.join("review/nested");
            ensure_secure_dir(&root, &dir).unwrap();
            for path in [&root, &root.join("review"), &dir] {
                assert_eq!(mode(path), 0o700, "{}", path.display());
            }
            assert_eq!(mode(root.parent().unwrap()), parent_mode);
            let file = dir.join("threads.json");
            write_atomic(&file, b"data").unwrap();
            assert_eq!(mode(&file), 0o600);
        }
        println!("\n{CHILD_COMPLETED}");
        return;
    }
    for (setup, parent_mode) in [("umask 777", "700"), ("umask 027", "750")] {
        let tmp = tempfile::tempdir().unwrap();
        let output = child_command(
            "restrictive_umask_preserves_required_modes",
            tmp.path(),
            setup,
        )
        .env("DIFIT_TEST_PARENT_MODE", parent_mode)
        .output()
        .unwrap();
        assert_child_completed(&output);
    }
}

#[test]
fn concurrent_creation_with_restrictive_umask() {
    if let Some(root) = std::env::var_os(CHILD_ROOT) {
        let root = PathBuf::from(root);
        assert_eq!(io::stdin().read(&mut [0]).unwrap(), 0);
        for index in 0..30 {
            let shared = root.join(index.to_string());
            let dir = shared.join("one/two/three");
            ensure_secure_dir(&shared, &dir).unwrap();
            assert_eq!(mode(&shared), 0o700);
            assert_eq!(mode(&dir), 0o700);
        }
        println!("\n{CHILD_COMPLETED}");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let mut children = Vec::new();
    for _ in 0..8 {
        let child = child_command(
            "concurrent_creation_with_restrictive_umask",
            tmp.path(),
            "umask 777",
        )
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
        children.push(child);
    }
    for child in &mut children {
        drop(child.stdin.take());
    }
    let outputs: Vec<_> = children
        .into_iter()
        .map(|child| child.wait_with_output().unwrap())
        .collect();
    for output in &outputs {
        assert_child_completed(output);
    }
}

#[test]
fn failed_writes_only_clean_up_unique_temporary_paths() {
    if let Some(root) = std::env::var_os(CHILD_ROOT) {
        let path = PathBuf::from(root).join("failed.lock");
        let error = write_new_file(&path, b"data").unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::FileTooLarge);
        assert!(fs::read(&path).unwrap().is_empty());
        let target = path.with_file_name("threads.json");
        let error = write_atomic(&target, b"data").unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::FileTooLarge);
        assert_eq!(fs::read_dir(path.parent().unwrap()).unwrap().count(), 1);
        println!("\n{CHILD_COMPLETED}");
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let output = child_command(
        "failed_writes_only_clean_up_unique_temporary_paths",
        tmp.path(),
        "trap '' XFSZ && ulimit -f 0",
    )
    .output()
    .unwrap();
    assert_child_completed(&output);
}

#[test]
fn rejects_invalid_suffix_before_creating_any_directories() {
    let tmp = tempfile::tempdir().unwrap();
    let parent = tmp.path().join("state");
    let root = parent.join("ava-review");
    for invalid in [root.join("review/../other"), parent.join("unrelated")] {
        let error = ensure_secure_dir(&root, &invalid).unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::InvalidInput);
        assert!(!parent.exists());
    }
}

#[test]
fn rejects_symlinks_in_the_review_tree() {
    let tmp = tempfile::tempdir().unwrap();
    let outside = tmp.path().join("outside");
    fs::create_dir(&outside).unwrap();
    fs::set_permissions(&outside, Permissions::from_mode(0o755)).unwrap();
    let root = tmp.path().join("state");
    fs::create_dir(&root).unwrap();
    let link = root.join("review");
    symlink(&outside, &link).unwrap();
    assert!(ensure_secure_dir(&root, &link).is_err());
    assert!(ensure_secure_dir(&root, &link.join("nested")).is_err());
    assert_eq!(mode(&outside), 0o755);
    assert!(!outside.join("nested").exists());
    assert!(ensure_secure_dir(&link, &link.join("nested")).is_err());
}

#[test]
fn xdg_parent_resolves_symlinks_and_parent_components() {
    let tmp = tempfile::tempdir().unwrap();
    let actual = tmp.path().join("actual/inner");
    fs::create_dir_all(&actual).unwrap();
    let alias = tmp.path().join("alias");
    symlink(&actual, &alias).unwrap();
    let root = alias.join("../missing/../state/ava-review");
    ensure_secure_dir(&root, &root.join("review")).unwrap();
    assert!(tmp.path().join("actual/state/ava-review/review").is_dir());
    assert!(!tmp.path().join("state").exists());
}

#[test]
fn preserves_deliberately_inaccessible_ancestor() {
    let tmp = tempfile::tempdir().unwrap();
    let parent = tmp.path().join("state");
    fs::create_dir(&parent).unwrap();
    fs::set_permissions(&parent, Permissions::from_mode(0o000)).unwrap();
    let root = parent.join("ava-review");
    let result = ensure_secure_dir(&root, &root.join("review"));
    let actual_mode = mode(&parent);
    fs::set_permissions(&parent, Permissions::from_mode(0o700)).unwrap();
    assert_eq!(actual_mode, 0);
    // Root can access the existing directory regardless of its mode.
    if result.is_err() {
        assert!(!root.exists());
    }
}

#[cfg(target_os = "linux")]
#[test]
fn directories_have_exact_mode_under_a_setgid_parent() {
    let tmp = tempfile::tempdir().unwrap();
    fs::set_permissions(tmp.path(), Permissions::from_mode(0o2700)).unwrap();
    assert_eq!(mode(tmp.path()), 0o2700);
    let root = tmp.path().join("ava-review");
    let dir = root.join("review");
    ensure_secure_dir(&root, &dir).unwrap();
    assert_eq!(mode(&root), 0o700);
    assert_eq!(mode(&dir), 0o700);
    assert_eq!(mode(tmp.path()), 0o2700);
}

#[cfg(target_os = "linux")]
#[test]
fn directories_have_exact_mode_under_a_default_acl() {
    let tmp = tempfile::tempdir().unwrap();
    if !set_default_acl(tmp.path()) {
        return;
    }
    let root = tmp.path().join("ava-review");
    let dir = root.join("review");
    ensure_secure_dir(&root, &dir).unwrap();
    assert_eq!(mode(&root), 0o700);
    assert_eq!(mode(&dir), 0o700);
}

#[cfg(target_os = "linux")]
fn set_default_acl(path: &Path) -> bool {
    let output = Command::new("setfacl")
        .env("LC_ALL", "C")
        .args(["-d", "-m", "u::r--,u:65533:rwx,g::rwx,m::rwx,o::rwx"])
        .arg(path)
        .output();
    let output = match output {
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            eprintln!("skipped: setfacl is unavailable");
            return false;
        }
        result => result.unwrap(),
    };
    let stderr = String::from_utf8_lossy(&output.stderr);
    if stderr.contains("Operation not supported") {
        eprintln!("skipped: temporary filesystem lacks POSIX ACL support");
        return false;
    }
    assert!(output.status.success(), "{stderr}");
    true
}

#[test]
fn preserves_existing_ancestor_permissions() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path().join("state");
    let intermediate = root.join("review");
    std::fs::create_dir_all(&intermediate).unwrap();
    std::fs::set_permissions(&intermediate, std::fs::Permissions::from_mode(0o755)).unwrap();
    let dir = intermediate.join("nested");
    let result = ensure_secure_dir(&root, &dir);
    let intermediate_mode = mode(&intermediate);
    std::fs::set_permissions(&intermediate, std::fs::Permissions::from_mode(0o700)).unwrap();
    result.unwrap();
    assert_eq!(intermediate_mode, 0o755);
    assert_eq!(mode(&dir), 0o700);
}

#[test]
fn creates_every_new_directory_owner_only() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path().join("state/ava-review");
    let dir = root.join("o/r/branch/scope");
    ensure_secure_dir(&root, &dir).unwrap();
    for created in [&root, &root.join("o"), &root.join("o/r"), &dir] {
        assert_eq!(mode(created), 0o700, "{}", created.display());
    }
}

#[test]
fn tightens_an_existing_final_directory() {
    let tmp = tempfile::tempdir().unwrap();
    let dir = tmp.path().join("review");
    std::fs::create_dir(&dir).unwrap();
    std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o755)).unwrap();
    ensure_secure_dir(tmp.path(), &dir).unwrap();
    assert_eq!(mode(&dir), 0o700);
}

#[test]
fn atomic_write_is_owner_only_and_leaves_no_temp_file() {
    let tmp = tempfile::tempdir().unwrap();
    let target = tmp.path().join("threads.json");
    write_atomic(&target, b"one\n").unwrap();
    write_atomic(&target, b"two\n").unwrap();
    assert_eq!(std::fs::read(&target).unwrap(), b"two\n");
    assert_eq!(mode(&target), 0o600);
    let leftovers: Vec<_> = std::fs::read_dir(tmp.path())
        .unwrap()
        .flatten()
        .filter(|entry| entry.file_name().to_string_lossy().ends_with(".tmp"))
        .collect();
    assert!(leftovers.is_empty(), "{leftovers:?}");
}

#[test]
fn create_new_refuses_an_existing_file() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("x.lock");
    write_new_file(&path, b"a").unwrap();
    let error = write_new_file(&path, b"b").unwrap_err();
    assert_eq!(error.kind(), std::io::ErrorKind::AlreadyExists);
    assert_eq!(fs::read(&path).unwrap(), b"a");
}

#[test]
fn atomic_temp_collision_keeps_the_existing_file() {
    let tmp = tempfile::tempdir().unwrap();
    let temp_file = tmp.path().join(".threads.tmp");
    let target = tmp.path().join("threads.json");
    fs::write(&temp_file, b"mine").unwrap();
    let error = write_atomic_from_temp(&target, &temp_file, b"other").unwrap_err();
    assert_eq!(error.kind(), io::ErrorKind::AlreadyExists);
    assert_eq!(fs::read(&temp_file).unwrap(), b"mine");
    assert!(!target.exists());
}

#[test]
fn publication_preserves_an_existing_empty_directory() {
    let tmp = tempfile::tempdir().unwrap();
    let parent = File::open(tmp.path()).unwrap();
    let dest = tmp.path().join("state");
    fs::create_dir(&dest).unwrap();
    let inode = fs::metadata(&dest).unwrap().ino();
    let staged = StagedDirectory::prepare(parent.as_fd(), DirectoryKind::Review).unwrap();
    let error = staged.publish(OsStr::new("state")).unwrap_err();
    assert_eq!(io::Error::from(error).kind(), io::ErrorKind::AlreadyExists);
    assert_eq!(fs::metadata(&dest).unwrap().ino(), inode);
    assert_eq!(fs::read_dir(tmp.path()).unwrap().count(), 1);
}

#[test]
fn interrupted_initialization_publishes_accessible_directories() {
    if let Some(parent) = std::env::var_os(CHILD_ROOT) {
        run_interrupted_or_retry_child(Path::new(&parent));
        return;
    }
    let tmp = tempfile::tempdir().unwrap();
    let child = || {
        child_command(
            "interrupted_initialization_publishes_accessible_directories",
            tmp.path(),
            "umask 777",
        )
    };
    let mut interrupted = child()
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let observed = BufReader::new(interrupted.stdout.take().unwrap())
        .lines()
        .any(|line| line.unwrap() == CHILD_COMPLETED);
    assert!(observed, "child exited before publishing the directory");
    interrupted.kill().unwrap();
    assert!(!interrupted.wait().unwrap().success());
    assert_eq!(mode(&tmp.path().join("state")), 0o700);
    assert!(!tmp.path().join("state/review").exists());

    let output = child().env("DIFIT_SECURE_RETRY", "1").output().unwrap();
    assert_child_completed(&output);
    assert_eq!(mode(&tmp.path().join("state/review")), 0o700);
}

fn run_interrupted_or_retry_child(parent: &Path) {
    let root = parent.join("state");
    if std::env::var_os("DIFIT_SECURE_RETRY").is_some() {
        ensure_secure_dir(&root, &root.join("review")).unwrap();
        write_new_file(&root.join("review/threads.json"), b"retry").unwrap();
        println!("\n{CHILD_COMPLETED}");
        return;
    }
    let parent_fd = File::open(parent).unwrap();
    let staged = StagedDirectory::prepare(parent_fd.as_fd(), DirectoryKind::Review).unwrap();
    // The inode has owner access while the public name is still absent.
    // A mkdir at the public name followed by chmod cannot pass this check.
    assert_eq!(mode(&parent.join(&staged.name)), 0o700);
    assert!(!root.exists());
    staged.publish(OsStr::new("state")).unwrap();
    assert_eq!(mode(&root), 0o700);
    write_new_file(&root.join("proof.json"), b"ready").unwrap();
    println!("\n{CHILD_COMPLETED}");
    io::stdout().flush().unwrap();
    assert_eq!(io::stdin().read(&mut [0]).unwrap(), 0);
}
