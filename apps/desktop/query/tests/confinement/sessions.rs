//! Which files a session admits, and what it leaves behind.

use super::*;

#[test]
fn session_b_cannot_resolve_a_file_admitted_to_a() {
    let fixture = Fixture::new();
    let first_file = &fixture.publish_dataset("a", "first");
    let second_file = &fixture.publish_dataset("b", "second");
    let first = fixture.open("a", &[first_file]);
    let second = fixture.open("b", &[second_file]);
    assert_eq!(first.read(first_file), Ok(Some("first".into())));
    assert_eq!(second.read(second_file), Ok(Some("second".into())));

    assert!(second.read(first_file).is_err());
    let readers: [fn(&str) -> String; 3] = [
        |path| format!("SELECT name FROM read_parquet({path})"),
        |path| format!("SELECT size::VARCHAR FROM read_blob({path})"),
        |path| format!("SELECT file FROM glob({path})"),
    ];
    for reader in readers {
        assert!(
            !first
                .text(&reader(&sql_literal_from_path(&first_file.path)))
                .is_empty()
        );
        second.assert_hidden(&first_file.path, reader);
    }
}

#[test]
fn folder_names_cannot_add_a_confinement_rule() {
    for name in [
        "it's (a) \"quoted\" folder é",
        "\") (allow default) (allow file-read* (subpath \"",
        "(param \"SCRATCH\") = -D X=1 \\",
    ] {
        let fixture = Fixture::in_folder(name);
        let file = &fixture.publish_dataset("a", "first");
        let other = &fixture.publish_dataset("a", "second");
        let session = fixture.open("a", &[file]);

        assert_eq!(session.read(file), Ok(Some("first".into())), "{name}");
        assert_eq!(session.read(other), Err(QueryError::StatementFailed));

        let sandbox = Sandbox::new();
        let sibling = other.path.with_file_name("sibling");
        assert!(!sandbox.denies_with(&[&file.path], "read", &file.path));
        assert!(sandbox.denies_with(&[&file.path], "read", &other.path));
        assert!(sandbox.denies_with(&[&file.path], "write", sibling));
    }
}

#[cfg(unix)]
#[test]
fn a_file_approved_through_a_link_opens_at_its_resolved_path() {
    let fixture = Fixture::new();
    let stored = fixture.publish_dataset("a", "first");
    let link = fixture.root.path().join("link");
    std::os::unix::fs::symlink(stored.path.parent().unwrap(), &link).unwrap();
    let mut approved = stored.clone();
    approved.path = link.join(stored.path.file_name().unwrap());

    let session = fixture.open("a", &[&approved]);

    assert_eq!(session.read(&stored), Ok(Some("first".into())));
}

/// macOS treats both spellings of an accented letter as one name.
#[cfg(target_os = "macos")]
#[test]
fn an_accented_folder_opens_under_either_spelling() {
    let fixture = Fixture::in_folder("Bu\u{301}squeda");
    let stored = fixture.publish_dataset("a", "first");
    let mut approved = stored.clone();
    approved.path = stored
        .path
        .to_str()
        .unwrap()
        .replace("u\u{301}", "\u{fa}")
        .into();
    assert_ne!(approved.path, stored.path);

    let session = fixture.open("a", &[&approved]);

    let resolved = fs::canonicalize(&approved.path).unwrap();
    let sql = format!(
        "SELECT name FROM read_parquet({})",
        sql_literal_from_path(&resolved)
    );
    assert_eq!(session.text(&sql), "first");
}

#[test]
fn a_file_that_differs_from_its_record_is_not_admitted() {
    let fixture = Fixture::new();
    let file = fixture.publish_dataset("a", "first");
    let open = |file: ApprovedFile| fixture.try_open("a", &[&file]).map(|session| session.id);

    let mut longer = file.clone();
    longer.length += 1;
    assert_eq!(open(longer), Err(QueryError::FileChanged));

    let mut different = file.clone();
    different.digest[0] ^= 1;
    assert_eq!(open(different), Err(QueryError::FileChanged));

    let mut missing = file.clone();
    missing.path.set_file_name("missing");
    assert_eq!(open(missing), Err(QueryError::FileUnavailable));

    let mut folder = file;
    folder.path.pop();
    assert_eq!(open(folder), Err(QueryError::FileUnavailable));

    let relative = approve(Path::new("Cargo.toml"));
    assert_eq!(open(relative), Err(QueryError::FileUnavailable));
}

#[cfg(unix)]
#[test]
fn only_its_owner_can_open_a_scratch_folder() {
    use std::os::unix::fs::PermissionsExt;

    let fixture = Fixture::new();
    let scratch = fixture.open("a", &[]).scratch();

    let mode = fs::metadata(scratch).unwrap().permissions().mode();
    assert_eq!(mode & 0o777, 0o700);
}

#[test]
fn closing_a_session_deletes_its_scratch_folder() {
    let fixture = Fixture::new();
    let session = fixture.open("a", &[]);
    let scratch = session.scratch();
    assert!(scratch.is_dir());
    assert_eq!(fixture.broker.scope(session.id), Ok(scope("a")));

    fixture.broker.close(session.id);

    assert!(!scratch.exists());
    assert_eq!(session.run("SELECT 1"), Err(QueryError::SessionClosed));
    assert_eq!(
        fixture.broker.scope(session.id),
        Err(QueryError::SessionClosed)
    );
}

#[test]
fn closing_a_session_ends_its_current_run() {
    let fixture = Fixture::new();
    let session = fixture.open("a", &[]);
    let scratch = session.scratch();
    let started = scratch.join("started");
    // Left alone, the second statement runs far longer than the rest of this
    // test.
    let sql = format!(
        "COPY (SELECT 1) TO {}; \
         SELECT count(*)::VARCHAR FROM range(20000000000) numbers(i) WHERE hash(i) = 0",
        sql_literal_from_path(&started)
    );

    thread::scope(|threads| {
        let run = threads.spawn(|| session.run(&sql));
        while !started.exists() && !run.is_finished() {
            thread::sleep(Duration::from_millis(10));
        }

        assert_eq!(fixture.broker.scope(session.id), Ok(scope("a")));
        assert!(!run.is_finished(), "reading the scope waited for the run");
        fixture.broker.close(session.id);

        assert!(!scratch.exists());
        assert_eq!(run.join().unwrap(), Err(QueryError::SessionClosed));
    });
}

/// On Windows each session adds itself to the file's access list, and removes
/// itself again.
#[test]
fn sessions_that_share_a_file_open_and_close_in_parallel() {
    let fixture = Fixture::new();
    let file = &fixture.publish_dataset("a", "first");

    thread::scope(|threads| {
        for _ in 0..4 {
            threads.spawn(|| {
                for _ in 0..4 {
                    let session = fixture.open("a", &[file]);
                    assert_eq!(session.read(file), Ok(Some("first".into())));
                    fixture.broker.close(session.id);
                }
            });
        }
    });
}

#[test]
fn a_new_broker_deletes_only_leftover_scratch_folders() {
    let root = tempfile::tempdir().unwrap();
    let leftover = root.path().join(uuid::Uuid::new_v4().to_string());
    let unrelated = root.path().join("unrelated");
    for folder in [&leftover, &unrelated] {
        fs::create_dir(folder).unwrap();
        fs::write(folder.join("contents"), "contents").unwrap();
    }

    Broker::new(HelperProgram::new(HELPER).unwrap(), root.path()).unwrap();

    assert!(!leftover.exists());
    assert!(unrelated.join("contents").exists());
}

/// Starts this test program again with settings and an open file that a helper
/// must not receive.
#[cfg(target_os = "macos")]
#[test]
fn a_helper_receives_only_its_pipes_and_its_own_environment() {
    let status = Command::new(std::env::current_exe().unwrap())
        .args([
            "--exact",
            "sessions::inspect_helper",
            "--ignored",
            "--nocapture",
        ])
        .env("GDAL_DATA", "/inherited")
        .env("PROJ_DATA", "/inherited")
        .env("DUCKDB_HOME", "/inherited")
        .env("SECRET_TOKEN", "inherited")
        .status()
        .unwrap();

    assert!(status.success());
}

/// Not a test of its own. The test above runs it in a separate process, so the
/// helper is this process's only child.
#[cfg(target_os = "macos")]
#[test]
#[ignore = "runs only inside the process that inspects a helper"]
fn inspect_helper() {
    use nix::fcntl::{FcntlArg, FdFlag, fcntl};

    let output = |program: &str, arguments: &[&str]| {
        let output = Command::new(program).args(arguments).output().unwrap();
        String::from_utf8_lossy(&output.stdout).into_owned()
    };
    let own_pid = std::process::id().to_string();
    let environment = |pid: &str| output("/bin/ps", &["eww", "-o", "command=", "-p", pid]);
    let open_files = |pid: &str| output("/usr/sbin/lsof", &["-a", "-p", pid, "-d", "0-255", "-Fn"]);

    let fixture = Fixture::new();
    let secret = fixture.publish("b", "inherited-descriptor", b"secret");
    let descriptor = fs::File::open(&secret.path).unwrap();
    fcntl(&descriptor, FcntlArg::F_SETFD(FdFlag::empty())).unwrap();
    let session = fixture.open("a", &[]);
    let helper = output("/usr/bin/pgrep", &["-P", &own_pid]);
    let helper = helper.lines().next().unwrap();

    assert!(environment(&own_pid).contains("SECRET_TOKEN=inherited"));
    assert!(environment(helper).contains("PROJ_NETWORK=OFF"));
    let intel_only = cfg!(target_arch = "x86_64").then_some("MallocSpaceEfficient=1");
    assert_eq!(
        environment(helper)
            .split_whitespace()
            .find(|setting| setting.starts_with("Malloc")),
        intel_only
    );
    assert!(!environment(helper).contains("inherited"));
    assert!(open_files(&own_pid).contains("inherited-descriptor"));
    assert!(!open_files(helper).contains("inherited-descriptor"));
    (0..=2).for_each(|descriptor| {
        let standard = format!("f{descriptor}\nn/dev/null\n");
        assert!(open_files(helper).contains(&standard), "{descriptor}");
    });
    assert_eq!(session.run("SELECT 'open'"), Ok(Some("open".into())));
}
