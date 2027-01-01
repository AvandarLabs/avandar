//! What a confined program cannot reach.

use super::*;

#[test]
fn a_helper_cannot_reach_the_network() {
    let sandbox = Sandbox::new();

    assert!(sandbox.network_denied());
    assert!(sandbox.denies("listen", "127.0.0.1:0"));
}

#[test]
fn a_confined_program_cannot_read_files_outside_its_access() {
    let sandbox = Sandbox::new();
    let approved = sandbox.folder().join("approved");
    let sibling = sandbox.folder().join("sibling");
    let credentials = sandbox.folder().join(".aws/credentials");
    fs::create_dir(sandbox.folder().join(".aws")).unwrap();
    for path in [&approved, &sibling, &credentials] {
        fs::write(path, "contents").unwrap();
    }

    assert!(!sandbox.denies_with(&[&approved], "read", &approved));
    assert!(sandbox.denies_with(&[&approved], "read", &sibling));
    assert!(sandbox.denies_with(&[&approved], "read", &credentials));
    assert!(sandbox.denies_with(&[&approved], "list", sandbox.folder()));
    assert!(sandbox.denies("read", concat!(env!("CARGO_MANIFEST_DIR"), "/Cargo.toml")));
    #[cfg(unix)]
    assert!(sandbox.denies("read", "/etc/passwd"));
}

#[test]
fn a_confined_program_can_write_only_to_its_scratch_folder() {
    let sandbox = Sandbox::new();
    let approved = sandbox.folder().join("approved");
    fs::write(&approved, "contents").unwrap();

    assert!(!sandbox.denies("write", sandbox.scratch().join("spill")));
    assert!(sandbox.denies("write", sandbox.folder().join("outside")));
    assert!(sandbox.denies_with(&[&approved], "append", &approved));
    assert_eq!(fs::read_to_string(&approved).unwrap(), "contents");
}

#[cfg(target_os = "macos")]
#[test]
fn a_confined_program_cannot_change_the_flags_or_the_mode_of_a_file() {
    let sandbox = Sandbox::new();
    let own = sandbox.scratch().join("own");
    fs::write(&own, "contents").unwrap();

    assert!(sandbox.denies("set-flag", &own));
    assert!(sandbox.denies("set-mode", &own));
}

/// A clone keeps the flags of the file.
#[cfg(target_os = "macos")]
#[test]
fn a_confined_program_cannot_clone_a_file() {
    let sandbox = Sandbox::new();
    let approved = sandbox.folder().join("approved");
    fs::write(&approved, "contents").unwrap();

    assert!(sandbox.denies_with(&[&approved], "clone", &approved));
}

#[test]
fn a_confined_program_cannot_start_another_program() {
    let program = if cfg!(windows) {
        r"C:\Windows\System32\whoami.exe"
    } else {
        "/usr/bin/true"
    };

    assert!(Sandbox::new().denies("start", program));
}

#[cfg(target_os = "macos")]
#[test]
fn a_confined_program_cannot_reach_system_services() {
    let sandbox = Sandbox::new();

    let user = nix::unistd::Uid::current().to_string();
    assert!(sandbox.denies("socket", "/var/run/mDNSResponder"));
    assert!(sandbox.denies("start", "/usr/bin/security"));
    assert!(sandbox.denies("find-user", user));
}

#[cfg(target_os = "macos")]
#[test]
fn a_confined_program_cannot_inspect_another_process() {
    let this_process = std::process::id().to_string();

    assert!(Sandbox::new().denies("inspect", this_process));
}

#[cfg(target_os = "macos")]
#[test]
fn a_confined_program_cannot_identify_the_hardware() {
    let sandbox = Sandbox::new();

    assert!(sandbox.denies("identify", "serial-number"));
    assert!(sandbox.denies("identify", "uuid"));
}

/// The system's logging ends a process that cannot read its own details.
#[cfg(target_os = "macos")]
#[test]
fn a_confined_program_survives_writing_to_the_system_log() {
    assert!(!Sandbox::new().denies("log", "confinement-test"));
}

#[cfg(target_os = "macos")]
#[test]
fn a_confined_program_cannot_run_code_from_its_scratch_folder() {
    let sandbox = Sandbox::new();
    let library = sandbox.scratch().join("library.dylib");
    let built = Command::new("cc")
        .args([
            "-dynamiclib",
            "-arch",
            common::apple_architecture(),
            "-x",
            "c",
            "/dev/null",
        ])
        .arg("-o")
        .arg(&library)
        .status()
        .unwrap();
    assert!(built.success());

    assert!(!sandbox.denies("read", &library));
    assert!(sandbox.denies("load", &library));
}

#[cfg(target_os = "macos")]
#[test]
fn a_setting_that_redirects_the_engine_fails_confinement() {
    let sandbox = Sandbox::new();
    let confirm = |setting: &str| {
        sandbox.confined_verdict(
            &[],
            "program_access::confirm_with_setting_from_input",
            &format!("{setting}\n"),
        )
    };

    assert_eq!(confirm("LANG=C"), "Ok(())");
    for setting in [
        "DUCKDB_HOME=/inherited",
        "GDAL_DATA=/inherited",
        "PROJ_DATA=/inherited",
        "PROJ_NETWORK=ON",
    ] {
        assert_eq!(confirm(setting), "Err(ConfinementFailed)", "{setting}");
    }
}

/// Not a test of its own. The test above runs it confined, where it starts
/// itself again with one more setting.
#[cfg(target_os = "macos")]
#[test]
#[ignore = "runs only inside a process that Sandbox starts"]
fn confirm_with_setting_from_input() {
    use std::os::unix::process::CommandExt;

    const RESTARTED: &str = "RESTARTED";
    if std::env::var_os(RESTARTED).is_some() {
        println!("verdict={:?}", sandbox::confirm());
        return;
    }
    let mut line = String::new();
    io::stdin().read_line(&mut line).unwrap();
    let (name, value) = line.trim_end().split_once('=').unwrap();
    let error = Command::new(std::env::current_exe().unwrap())
        .args(only("program_access::confirm_with_setting_from_input"))
        .env(RESTARTED, "yes")
        .env(name, value)
        .exec();
    panic!("{error}");
}

#[cfg(unix)]
#[test]
fn a_link_in_the_scratch_folder_does_not_reach_outside_it() {
    let sandbox = Sandbox::new();
    let outside = sandbox.folder().join("outside");
    fs::write(&outside, "contents").unwrap();
    let link = sandbox.scratch().join("link");
    std::os::unix::fs::symlink(&outside, &link).unwrap();

    assert!(sandbox.denies("read", &link));
    assert!(sandbox.denies("append", &link));
    assert!(sandbox.denies("hard-link", &outside));
}

#[test]
fn a_helper_that_is_not_confined_refuses_to_open_a_session() {
    let scratch = tempfile::tempdir().unwrap();
    let mut helper = Command::new(HELPER)
        .env_clear()
        .env("PROJ_NETWORK", "OFF")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let request = Request::Open {
        files: Vec::new(),
        scratch: scratch.path().to_path_buf(),
        limits: Limits::default(),
        time_zone: None,
    };
    // On Windows a helper finds its pipes only through the sandbox, so this one
    // may stop before it reads anything.
    let sent = send(helper.stdin.as_mut().unwrap(), &request);
    assert!(sent.is_ok() || cfg!(windows));
    let mut output = BufReader::new(helper.stdout.take().unwrap());
    let reply = receive_reply(&mut output);
    drop(helper.stdin.take());
    let status = helper.wait().unwrap();

    let is_refused = match reply {
        Ok(Reply::Refused(error)) => error == QueryError::ConfinementFailed,
        Ok(_) => false,
        Err(_) => cfg!(windows),
    };
    assert!(is_refused);
    assert!(!status.success());
}

#[test]
fn a_session_does_not_open_when_the_program_is_not_a_helper() {
    let scratch = tempfile::tempdir().unwrap();
    let not_a_program = scratch.path().join("helper");
    fs::write(&not_a_program, "not a program").unwrap();
    let helper = HelperProgram::new(&not_a_program).unwrap();
    let broker = Broker::new(helper, &scratch.path().join("scratch")).unwrap();

    let opened = broker.open(scope("a"), &[], Limits::default());

    assert_eq!(opened, Err(QueryError::ConfinementFailed));
    let left_over = fs::read_dir(scratch.path().join("scratch"))
        .unwrap()
        .count();
    assert_eq!(left_over, 0);
}
