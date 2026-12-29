use std::process::Command;

use super::*;

#[test]
fn staged_review_directory_drops_inherited_grants_before_rename() {
    let tmp = tempfile::tempdir().unwrap();
    grant_inheritance(tmp.path());
    let ordinary = tmp.path().join("ordinary");
    fs::create_dir(&ordinary).unwrap();
    assert!(acl_listing(&ordinary).contains("inherited allow"));

    let parent = File::open(tmp.path()).unwrap();
    let staged = StagedDirectory::prepare(parent.as_fd(), DirectoryKind::Review).unwrap();
    assert_no_acl(&tmp.path().join(&staged.name));
    staged.publish(OsStr::new("review")).unwrap();
    assert_no_acl(&tmp.path().join("review"));
    assert!(acl_listing(tmp.path()).contains("allow list,search,file_inherit,directory_inherit"));
}

#[test]
fn secure_file_writes_drop_inherited_grants() {
    let tmp = tempfile::tempdir().unwrap();
    grant_inheritance(tmp.path());
    let ordinary = tmp.path().join("ordinary");
    fs::write(&ordinary, b"").unwrap();
    assert!(acl_listing(&ordinary).contains("inherited allow"));

    let lock = tmp.path().join("threads.lock");
    write_new_file(&lock, b"holder").unwrap();
    assert_no_acl(&lock);
    let target = tmp.path().join("threads.json");
    write_atomic(&target, b"contents").unwrap();
    assert_no_acl(&target);
    assert!(acl_listing(tmp.path()).contains("allow list,search,file_inherit,directory_inherit"));
}

fn grant_inheritance(path: &Path) {
    let output = Command::new("/bin/chmod")
        .args([
            "+a",
            "everyone allow list,search,file_inherit,directory_inherit",
        ])
        .arg(path)
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
}

fn assert_no_acl(path: &Path) {
    let listing = acl_listing(path);
    assert_eq!(listing.lines().count(), 1, "{listing}");
}

fn acl_listing(path: &Path) -> String {
    let output = Command::new("/bin/ls")
        .env("LC_ALL", "C")
        .arg("-lde")
        .arg(path)
        .output()
        .unwrap();
    assert!(output.status.success());
    String::from_utf8(output.stdout).unwrap()
}
