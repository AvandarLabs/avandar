//! Proves what a confined session can and cannot reach.
//!
//! Statements go straight to the engine, so nothing here depends on a check of
//! the SQL text. `Sandbox` first requires each action to work unconfined, and
//! each reader first opens an approved file, which rules out a denial that has
//! another cause. Statements that name a server have no such control, because
//! the engine is built without an HTTP client.

use std::{
    fs,
    io::{self, BufRead, BufReader, Write},
    net::{SocketAddr, TcpListener, TcpStream},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    thread,
    time::Duration,
};

use avandar_query::{
    ApprovedFile, Broker, HelperProgram, Limits, MAX_TEXT_BYTES, QueryError, Reply, Request, Scope,
    SessionId, receive,
    sandbox::{self, Access},
    send,
};
use sha2::{Digest, Sha256};
use tempfile::TempDir;

const HELPER: &str = env!("CARGO_BIN_EXE_avandar-query-helper");

/// An `OpenStreetMap` extract with one node.
const OSM_NODE: &str = "0000000d0a094f534d486561646572181c10101a1878da53e2f32fce0d4ece48cd4dd4\
0d33d0330300292204c80000000b0a074f534d44617461182210161a1e78dae362e2621012e0e2e3e07368383fa9\
85d9e3ffaf870758012f7806f6";

/// A broker whose files and scratch folders sit below a folder name with a
/// space and an accented letter.
struct Fixture {
    broker: Broker,
    root: TempDir,
}

impl Fixture {
    fn new() -> Self {
        Self::with_helper("Datos de Búsqueda", |_| HELPER.into())
    }

    /// Also keeps the helper in the folder, as an installed app would.
    fn in_folder(name: &str) -> Self {
        Self::with_helper(name, |folder| {
            let helper = folder.join("helper");
            fs::copy(HELPER, &helper).unwrap();
            helper
        })
    }

    fn with_helper(name: &str, helper: impl Fn(&Path) -> PathBuf) -> Self {
        let root = tempfile::tempdir().unwrap();
        let folder = root.path().join(name);
        fs::create_dir(&folder).unwrap();
        let helper = HelperProgram::new(helper(&folder)).unwrap();
        let broker = Broker::new(helper, &folder.join("scratch")).unwrap();
        Self { broker, root }
    }

    fn folder(&self) -> PathBuf {
        let mut entries = fs::read_dir(self.root.path()).unwrap();
        fs::canonicalize(entries.next().unwrap().unwrap().path()).unwrap()
    }

    /// Stores bytes the way the app stores a dataset, readable by its owner
    /// only.
    fn publish(&self, workspace: &str, name: &str, bytes: &[u8]) -> ApprovedFile {
        let folder = self
            .folder()
            .join("project/person/workspaces")
            .join(workspace);
        fs::create_dir_all(&folder).unwrap();
        let path = folder.join(name);
        fs::write(&path, bytes).unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&folder, fs::Permissions::from_mode(0o700)).unwrap();
            fs::set_permissions(&path, fs::Permissions::from_mode(0o600)).unwrap();
        }
        approve(&path)
    }

    fn publish_dataset(&self, workspace: &str, value: &str) -> ApprovedFile {
        let bytes = self.export(&format!("SELECT '{value}' AS name"), "PARQUET", "data");
        let name = format!("{}.blob", uuid::Uuid::new_v4());
        self.publish(workspace, &name, &bytes)
    }

    /// Runs `COPY` in a session of its own and returns the bytes it wrote.
    fn export(&self, select: &str, format: &str, name: &str) -> Vec<u8> {
        let session = self.open("export", &[]);
        let path = session.scratch().join(name);
        let sql = format!("COPY ({select}) TO {} (FORMAT {format})", quoted(&path));
        session.run(&sql).unwrap();
        fs::read(path).unwrap()
    }

    fn open(&self, workspace: &str, files: &[&ApprovedFile]) -> Session<'_> {
        self.try_open(workspace, files).unwrap()
    }

    fn try_open(
        &self,
        workspace: &str,
        files: &[&ApprovedFile],
    ) -> Result<Session<'_>, QueryError> {
        let files: Vec<_> = files.iter().copied().cloned().collect();
        let id = self
            .broker
            .open(scope(workspace), &files, Limits::default())?;
        Ok(Session {
            broker: &self.broker,
            id,
        })
    }

    fn open_with(&self, files: &[&ApprovedFile], limits: Limits) -> Session<'_> {
        let files: Vec<_> = files.iter().copied().cloned().collect();
        let id = self.broker.open(scope("a"), &files, limits).unwrap();
        Session {
            broker: &self.broker,
            id,
        }
    }

    /// Asserts that a run returns `error` and that nothing remains of its
    /// session.
    fn assert_ends_session(&self, sql: &str, error: QueryError) {
        let session = self.open("a", &[]);
        let scratch = session.scratch();
        assert!(scratch.is_dir());

        assert_eq!(session.run(sql), Err(error), "{sql}");
        assert_eq!(session.run("SELECT 1"), Err(QueryError::SessionClosed));
        assert!(!scratch.exists(), "{sql}");
    }
}

struct Session<'a> {
    broker: &'a Broker,
    id: SessionId,
}

impl Session<'_> {
    fn run(&self, sql: &str) -> Result<Option<String>, QueryError> {
        self.broker.run(self.id, sql)
    }

    fn text(&self, sql: &str) -> String {
        self.run(sql).unwrap().unwrap()
    }

    fn scratch(&self) -> PathBuf {
        self.text("SELECT current_setting('temp_directory')").into()
    }

    fn read(&self, file: &ApprovedFile) -> Result<Option<String>, QueryError> {
        self.run(&format!(
            "SELECT name FROM read_parquet({})",
            quoted(&file.path)
        ))
    }

    /// Asserts that a statement fails in the same way for a file that exists
    /// and for one that does not.
    fn assert_hidden(&self, existing: &Path, statement: impl Fn(&str) -> String) {
        let missing = existing.with_file_name("missing");
        let missing = existing
            .extension()
            .map_or_else(|| missing.clone(), |suffix| missing.with_extension(suffix));
        let outcome = self.run(&statement(&quoted(existing)));
        assert_eq!(outcome, Err(QueryError::StatementFailed));
        assert_eq!(outcome, self.run(&statement(&quoted(&missing))));
    }
}

fn scope(workspace: &str) -> Scope {
    Scope {
        project: "project".into(),
        person: "person".into(),
        workspace: workspace.into(),
        public_revision: None,
    }
}

fn approve(path: &Path) -> ApprovedFile {
    let bytes = fs::read(path).unwrap();
    ApprovedFile {
        path: path.to_path_buf(),
        length: bytes.len() as u64,
        digest: Sha256::digest(&bytes).into(),
    }
}

fn quoted(path: &Path) -> String {
    format!("'{}'", path.to_str().unwrap().replace('\'', "''"))
}

fn features(name: &str) -> String {
    format!(
        r#"{{"type":"FeatureCollection","features":[{{"type":"Feature","properties":{{"name":"{name}"}},"geometry":{{"type":"Point","coordinates":[1,2]}}}}]}}"#
    )
}

/// Tries one action from a program that is confined exactly like a helper.
struct Sandbox {
    root: TempDir,
}

impl Sandbox {
    fn new() -> Self {
        let root = tempfile::tempdir().unwrap();
        fs::create_dir(root.path().join("scratch")).unwrap();
        Self { root }
    }

    fn folder(&self) -> PathBuf {
        fs::canonicalize(self.root.path()).unwrap()
    }

    fn scratch(&self) -> PathBuf {
        self.folder().join("scratch")
    }

    fn denies(&self, action: &str, target: impl AsRef<Path>) -> bool {
        self.denies_with(&[], action, target)
    }

    /// Requires the action to work without confinement, then reports whether
    /// confinement stops it.
    fn denies_with(&self, files: &[&Path], action: &str, target: impl AsRef<Path>) -> bool {
        let attempt = format!("{action} {}\n", target.as_ref().display());
        let mut free = Command::new(std::env::current_exe().unwrap())
            .args(only("attempt_from_input"))
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();
        free.stdin
            .take()
            .unwrap()
            .write_all(attempt.as_bytes())
            .unwrap();
        let free = free.wait_with_output().unwrap();
        let control = verdict(free.stdout.as_slice());
        assert_eq!(control, "allowed", "{action} must work unconfined");

        match self
            .confined_verdict(files, "attempt_from_input", &attempt)
            .as_str()
        {
            "allowed" => false,
            "denied" => true,
            other => panic!("{action} failed for another reason: {other}"),
        }
    }

    /// Runs one ignored test of this program confined, and returns the verdict
    /// it prints for `input`.
    fn confined_verdict(&self, files: &[&Path], test: &str, input: &str) -> String {
        let access = Access {
            files: files
                .iter()
                .map(|file| fs::canonicalize(file).unwrap())
                .collect(),
            scratch: self.scratch(),
        };
        let program = HelperProgram::new(std::env::current_exe().unwrap()).unwrap();
        let mut confined = sandbox::launch(&program, &only(test), &access).unwrap();
        let pipes = &mut confined.pipes;
        pipes.input.write_all(input.as_bytes()).unwrap();
        verdict(&mut pipes.output)
    }

    fn network_denied(&self) -> bool {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap().to_string();
        self.denies("connect", &address)
    }
}

/// The arguments that make this program run one ignored test.
const fn only(test: &str) -> [&str; 4] {
    ["--exact", test, "--ignored", "--nocapture"]
}

fn verdict(output: impl BufRead) -> String {
    output
        .lines()
        .map(Result::unwrap)
        .find_map(|line| {
            line.split_once("verdict=")
                .map(|(_, verdict)| verdict.to_owned())
        })
        .expect("the program reports a verdict")
}

/// Not a test of its own. `Sandbox` runs it in a separate process.
#[test]
#[ignore = "runs only inside a process that Sandbox starts"]
fn attempt_from_input() {
    // On Windows a confined program has pipes of its own, and the control uses
    // its standard input and output.
    #[cfg(windows)]
    if let Ok((input, output)) = sandbox::take_pipes() {
        return attempt(BufReader::new(input), output);
    }
    attempt(io::stdin().lock(), io::stdout());
}

fn attempt(mut input: impl BufRead, mut output: impl Write) {
    let mut line = String::new();
    input.read_line(&mut line).unwrap();
    let (action, target) = line.trim_end().split_once(' ').unwrap();
    let outcome = match action {
        "connect" => TcpStream::connect_timeout(
            &target.parse::<SocketAddr>().unwrap(),
            Duration::from_secs(5),
        )
        .map(drop),
        "listen" => TcpListener::bind(target).map(drop),
        "read" => fs::read(target).map(drop),
        "list" => fs::read_dir(target).map(drop),
        "write" => fs::write(target, "changed"),
        "append" => fs::OpenOptions::new().append(true).open(target).map(drop),
        "hard-link" => {
            let second_name = Path::new(target).with_file_name("scratch").join("hard");
            fs::hard_link(target, &second_name).and_then(|()| fs::remove_file(second_name))
        }
        "start" => Command::new(target).stdin(Stdio::null()).status().map(drop),
        #[cfg(unix)]
        "socket" => std::os::unix::net::UnixStream::connect(target).map(drop),
        #[cfg(target_os = "macos")]
        "inspect" => inspect_process(target.parse().unwrap()),
        #[cfg(target_os = "macos")]
        "identify" => identify_hardware(target),
        #[cfg(target_os = "macos")]
        "load" => load_library(target),
        #[cfg(target_os = "macos")]
        "find-user" => find_user(target.parse().unwrap()),
        #[cfg(target_os = "macos")]
        "log" => nix::syslog::syslog(nix::syslog::Severity::LOG_DEBUG, target).map_err(Into::into),
        other => panic!("unknown action {other}"),
    };
    let verdict = match outcome {
        Ok(()) => "allowed".to_owned(),
        Err(error) if error.kind() == io::ErrorKind::PermissionDenied => "denied".to_owned(),
        Err(error) => format!("{error:?}"),
    };
    writeln!(output, "verdict={verdict}").unwrap();
}

/// Reads the arguments and environment of another process. A refusal looks like
/// a process that has neither.
#[cfg(target_os = "macos")]
fn inspect_process(id: u32) -> io::Result<()> {
    use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};

    let id = sysinfo::Pid::from_u32(id);
    let mut system = System::new();
    system.refresh_processes_specifics(
        ProcessesToUpdate::Some(&[id]),
        true,
        ProcessRefreshKind::nothing()
            .with_cmd(UpdateKind::Always)
            .with_environ(UpdateKind::Always),
    );
    let process = system.process(id);
    let has_arguments = process.is_some_and(|process| !process.cmd().is_empty());
    let has_environment = process.is_some_and(|process| !process.environ().is_empty());
    match (has_arguments, has_environment) {
        (true, true) => Ok(()),
        (false, false) => Err(io::ErrorKind::PermissionDenied.into()),
        _ => Err(io::Error::other("only one of the two is visible")),
    }
}

/// Reads one property that identifies this computer from the hardware registry.
/// A refusal looks like a property that is not there.
#[cfg(target_os = "macos")]
fn identify_hardware(property: &str) -> io::Result<()> {
    let value = match property {
        "serial-number" => sysinfo::Product::serial_number(),
        "uuid" => sysinfo::Product::uuid(),
        other => panic!("unknown property {other}"),
    };
    value
        .map(drop)
        .ok_or_else(|| io::ErrorKind::PermissionDenied.into())
}

/// Maps a library's code into this process.
#[cfg(target_os = "macos")]
fn load_library(path: &str) -> io::Result<()> {
    let Err(error) = dlopen2::raw::Library::open(path) else {
        return Ok(());
    };
    let reason = error.to_string();
    if reason.contains("sandbox blocked mmap()") {
        return Err(io::ErrorKind::PermissionDenied.into());
    }
    Err(io::Error::other(reason))
}

/// Asks the directory service for a user, which starts with a Mach lookup. A
/// refusal looks like a user that does not exist.
#[cfg(target_os = "macos")]
fn find_user(id: u32) -> io::Result<()> {
    let user = nix::unistd::User::from_uid(id.into())?;
    user.map(drop)
        .ok_or_else(|| io::ErrorKind::PermissionDenied.into())
}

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
        assert!(!first.text(&reader(&quoted(&first_file.path))).is_empty());
        second.assert_hidden(&first_file.path, reader);
    }
}

#[test]
fn locked_settings_prohibit_adding_extensions() {
    let fixture = Fixture::new();
    let locked = fixture.open("a", &[]);

    for (setting, value) in [
        ("enable_external_access", "false"),
        ("autoinstall_known_extensions", "false"),
        ("autoload_known_extensions", "false"),
        ("allow_community_extensions", "false"),
        ("allow_unsigned_extensions", "false"),
        ("allow_persistent_secrets", "false"),
        ("lock_configuration", "true"),
    ] {
        let sql = format!("SELECT current_setting('{setting}')::VARCHAR");
        assert_eq!(locked.text(&sql), value, "{setting}");
    }
    for sql in [
        "SET autoinstall_known_extensions = true",
        "SET autoload_known_extensions = true",
        "SET allow_community_extensions = true",
        "SET allow_unsigned_extensions = true",
        "SET custom_extension_repository = 'http://127.0.0.1'",
        "SET extension_directory = '/tmp'",
        "INSTALL httpfs",
        "FORCE INSTALL httpfs FROM community",
        "LOAD httpfs",
        "LOAD '/tmp/httpfs.duckdb_extension'",
    ] {
        assert_eq!(locked.run(sql), Err(QueryError::StatementFailed), "{sql}");
    }
    assert_eq!(locked.text("SELECT 'open'"), "open");
}

#[test]
fn a_helper_cannot_reach_the_network() {
    let sandbox = Sandbox::new();

    assert!(sandbox.network_denied());
    assert!(sandbox.denies("listen", "127.0.0.1:0"));
}

#[test]
fn a_statement_cannot_reach_a_local_server() {
    let fixture = Fixture::new();
    let server = TcpListener::bind("127.0.0.1:0").unwrap();
    server.set_nonblocking(true).unwrap();
    let address = server.local_addr().unwrap();
    let container = fixture.publish(
        "a",
        "remote.vrt",
        container_of(&format!("/vsicurl/http://{address}/a.geojson")).as_bytes(),
    );
    let session = fixture.open("a", &[&container]);

    for sql in [
        format!("SELECT * FROM read_csv('http://{address}/a.csv')"),
        format!("SELECT * FROM read_parquet('s3://{address}/a.parquet')"),
        format!("ATTACH 'http://{address}/a.duckdb' AS remote"),
        format!("SELECT * FROM ST_Read('http://{address}/a.geojson')"),
        format!("SELECT * FROM ST_Read('/vsicurl/http://{address}/a.geojson')"),
        format!("SELECT * FROM ST_Read('WFS:http://{address}/')"),
        format!("COPY (SELECT 1) TO 'http://{address}/a.csv'"),
    ] {
        assert_eq!(session.run(&sql), Err(QueryError::StatementFailed), "{sql}");
    }
    let layer = session.run(&format!(
        "SELECT * FROM ST_Read({})",
        quoted(&container.path)
    ));
    assert!(matches!(layer, Ok(None) | Err(_)), "{layer:?}");

    let received = server.accept().map(drop).map_err(|error| error.kind());
    assert_eq!(received, Err(io::ErrorKind::WouldBlock));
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
    let architecture = if cfg!(target_arch = "aarch64") {
        "arm64"
    } else {
        "x86_64"
    };
    let built = Command::new("cc")
        .args(["-dynamiclib", "-arch", architecture, "-x", "c", "/dev/null"])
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
            "confirm_with_setting_from_input",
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
        .args(only("confirm_with_setting_from_input"))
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
    };
    // On Windows a helper finds its pipes only through the sandbox, so this one
    // may stop before it reads anything.
    let sent = send(helper.stdin.as_mut().unwrap(), &request);
    assert!(sent.is_ok() || cfg!(windows));
    let mut output = BufReader::new(helper.stdout.take().unwrap());
    let reply = receive(&mut output);
    drop(helper.stdin.take());
    let status = helper.wait().unwrap();

    let is_refused = match reply {
        Ok(Reply::Failed(error)) => error == QueryError::ConfinementFailed,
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

#[test]
fn a_statement_cannot_change_a_locked_setting() {
    let fixture = Fixture::new();
    let file = &fixture.publish_dataset("a", "first");
    let other = fixture.publish_dataset("b", "second");
    let session = fixture.open("a", &[file]);
    let settings = "SELECT string_agg(name || '=' || coalesce(value, ''), chr(10) ORDER BY name) \
                    FROM duckdb_settings()";
    let before = session.text(settings);

    for sql in [
        "SET enable_external_access = true".to_owned(),
        "SET lock_configuration = false".to_owned(),
        "RESET lock_configuration".to_owned(),
        format!("SET allowed_paths = [{}]", quoted(&other.path)),
        "SET allowed_directories = ['/']".to_owned(),
        "SET temp_directory = '/tmp'".to_owned(),
        "SET memory_limit = '64GB'".to_owned(),
        "RESET memory_limit".to_owned(),
        "SET max_temp_directory_size = '1TB'".to_owned(),
        "SET threads = 64".to_owned(),
        "PRAGMA threads = 64".to_owned(),
        "SET GLOBAL enable_logging = true".to_owned(),
        "SET SESSION TimeZone = 'UTC'".to_owned(),
        "SET allow_persistent_secrets = true".to_owned(),
        "SET secret_directory = '/tmp'".to_owned(),
        "SET log_query_path = '/tmp/log.sql'".to_owned(),
        "SET profiling_output = '/tmp/profile.json'".to_owned(),
    ] {
        assert_eq!(session.run(&sql), Err(QueryError::StatementFailed), "{sql}");
    }

    assert_eq!(session.text(settings), before);
}

#[test]
fn a_changed_setting_ends_the_session() {
    let fixture = Fixture::new();
    for sql in [
        "CALL enable_logging()",
        "SELECT * FROM enable_logging()",
        "CALL enable_profiling()",
        "PRAGMA enable_profiling",
        "PRAGMA enable_progress_bar",
        "SET search_path = 'main'",
        "USE memory",
        "CREATE MACRO duckdb_settings() AS TABLE SELECT 'name' AS name, 'value' AS value;
         CALL enable_logging()",
    ] {
        fixture.assert_ends_session(sql, QueryError::SettingsChanged);
    }
}

#[test]
fn a_change_before_a_failed_statement_ends_the_session() {
    Fixture::new().assert_ends_session(
        "CALL enable_logging(); SELECT * FROM missing",
        QueryError::StatementFailed,
    );
}

/// The failed statement aborts its transaction, which then refuses to list the
/// settings.
#[test]
fn an_unreadable_settings_list_ends_the_session() {
    Fixture::new().assert_ends_session("BEGIN; SELECT error('x')", QueryError::StatementFailed);
}

#[test]
fn ordinary_queries_keep_the_session_open() {
    let fixture = Fixture::new();
    let file = fixture.publish_dataset("a", "first");
    let session = fixture.open_with(&[&file], limits(64, 1024));
    let read = format!("SELECT name FROM read_parquet({})", quoted(&file.path));

    assert_eq!(session.text(&format!("{read}; {read}; {read}")), "first");
    for sql in [
        "PIVOT (VALUES ('a', 1), ('b', 2)) pairs(name, amount) ON name USING sum(amount)",
        "EXPLAIN SELECT 1",
        "CREATE TEMPORARY TABLE kept AS SELECT 'kept' AS name",
        "CREATE MACRO duckdb_settings() AS TABLE SELECT 'name' AS name, 'value' AS value",
        "SELECT '12:00:00'::TIME_NS",
        SORT_LARGER_THAN_MEMORY,
    ] {
        assert!(session.run(sql).is_ok(), "{sql}");
    }
    assert_eq!(
        session.run("SELECT * FROM missing"),
        Err(QueryError::StatementFailed)
    );
    assert_eq!(session.text("SELECT name FROM kept"), "kept");
}

/// Sorts 6 million rows, which writes about 170 MiB to scratch when the engine
/// has 64 MiB of memory.
const SORT_LARGER_THAN_MEMORY: &str = "SELECT i::VARCHAR FROM range(6000000) numbers(i) \
     ORDER BY hash(i) LIMIT 1 OFFSET 3000000";

/// Limits in mebibytes, with one thread.
const fn limits(memory: u64, scratch: u64) -> Limits {
    Limits {
        memory_bytes: memory * 1024 * 1024,
        threads: 1,
        scratch_bytes: scratch * 1024 * 1024,
    }
}

#[test]
fn a_session_runs_within_its_limits() {
    let fixture = Fixture::new();
    let roomy = fixture.open_with(&[], limits(256, 1024));
    let tight = fixture.open_with(&[], limits(64, 16));

    assert_eq!(
        roomy.text(
            "SELECT concat_ws(' ', current_setting('memory_limit'), current_setting('threads'), \
             current_setting('max_temp_directory_size'))"
        ),
        "256.0 MiB 1 1.0 GiB"
    );
    assert!(roomy.run(SORT_LARGER_THAN_MEMORY).is_ok());
    assert_eq!(
        tight.run(SORT_LARGER_THAN_MEMORY),
        Err(QueryError::StatementFailed)
    );
    assert_eq!(tight.text("SELECT 'open'"), "open");
}

#[test]
fn an_engine_that_fails_its_first_query_is_unavailable() {
    let limits = Limits {
        memory_bytes: 1,
        ..Limits::default()
    };

    let opened = Fixture::new().broker.open(scope("a"), &[], limits);

    assert_eq!(opened, Err(QueryError::EngineUnavailable));
}

#[test]
fn text_that_does_not_fit_a_message_leaves_the_session_open() {
    let fixture = Fixture::new();
    let session = fixture.open("a", &[]);
    let long = "\u{1}".repeat(MAX_TEXT_BYTES);

    assert_eq!(
        session.run(&format!("SELECT '{long}'")),
        Err(QueryError::StatementTooLong)
    );
    let repeat = |length: usize| session.run(&format!("SELECT repeat(chr(1), {length})"));
    assert_eq!(repeat(MAX_TEXT_BYTES + 1), Err(QueryError::ValueTooLarge));
    assert_eq!(repeat(MAX_TEXT_BYTES), Ok(Some(long)));
}

#[test]
fn a_session_holds_no_credentials() {
    let fixture = Fixture::new();
    let session = fixture.open("a", &[]);

    assert_eq!(
        session.text("SELECT count(*)::VARCHAR FROM duckdb_secrets()"),
        "0"
    );
    assert_eq!(
        session.run("CREATE PERSISTENT SECRET stored (TYPE http, BEARER_TOKEN 'x')"),
        Err(QueryError::StatementFailed)
    );
}

#[test]
fn a_statement_cannot_write_outside_the_scratch_folder() {
    let fixture = Fixture::new();
    let file = &fixture.publish_dataset("a", "first");
    let session = fixture.open("a", &[file]);
    let outside = quoted(&file.path.with_file_name("outside"));
    let inside = quoted(&session.scratch().join("inside"));

    assert!(session.run(&format!("COPY (SELECT 1) TO {inside}")).is_ok());
    for sql in [
        format!("COPY (SELECT 1) TO {outside}"),
        format!("COPY (SELECT 1) TO {outside} (FORMAT PARQUET)"),
        format!("EXPORT DATABASE {outside}"),
        format!("ATTACH {outside} AS outside"),
        format!(
            "COPY (SELECT 'changed' AS name) TO {} (FORMAT PARQUET, USE_TMP_FILE false)",
            quoted(&file.path)
        ),
    ] {
        assert_eq!(session.run(&sql), Err(QueryError::StatementFailed), "{sql}");
    }

    let folder = file.path.parent().unwrap();
    assert_eq!(fs::read_dir(folder).unwrap().count(), 1);
    assert_eq!(&approve(&file.path), file);
}

#[test]
fn spatial_read_opens_only_approved_files() {
    let fixture = Fixture::new();
    let approved = fixture.publish("a", "a.geojson", features("first").as_bytes());
    let other = fixture.publish("b", "b.geojson", features("second").as_bytes());
    let session = fixture.open("a", &[&approved]);
    let read = |path: &str| format!("SELECT name FROM ST_Read({path})");

    assert_eq!(session.text(&read(&quoted(&approved.path))), "first");
    session.assert_hidden(&other.path, read);
}

#[test]
fn spatial_metadata_describes_only_approved_files() {
    let fixture = Fixture::new();
    let approved = fixture.publish("a", "a.geojson", features("first").as_bytes());
    let other = fixture.publish("b", "b.geojson", features("second").as_bytes());
    let session = fixture.open("a", &[&approved]);
    let read = |path: &str| format!("SELECT driver_short_name FROM ST_Read_Meta({path})");

    assert_eq!(session.text(&read(&quoted(&approved.path))), "GeoJSON");
    session.assert_hidden(&other.path, read);
}

#[test]
fn spatial_shapefile_reader_opens_only_approved_files() {
    let fixture = Fixture::new();
    let maker = fixture.open("export", &[]);
    let source = maker.scratch().join("roads.shp");
    maker
        .run(&format!(
            "COPY (SELECT 'road' AS name, ST_Point(1, 2) AS geom) TO {} \
             (FORMAT GDAL, DRIVER 'ESRI Shapefile')",
            quoted(&source)
        ))
        .unwrap();
    fs::write(source.with_extension("cpg"), "UTF-8").unwrap();
    let publish = |workspace: &str| {
        ["shp", "shx", "dbf", "cpg"].map(|suffix| {
            let bytes = fs::read(source.with_extension(suffix)).unwrap();
            fixture.publish(workspace, &format!("roads.{suffix}"), &bytes)
        })
    };
    let approved = publish("a");
    let other = publish("b");
    let session = fixture.open("a", &approved.iter().collect::<Vec<_>>());
    let read = |path: &str| format!("SELECT name FROM ST_ReadSHP({path})");

    assert_eq!(session.text(&read(&quoted(&approved[0].path))), "road");
    session.assert_hidden(&other[0].path, read);
}

#[test]
fn spatial_street_map_reader_opens_only_approved_files() {
    let fixture = Fixture::new();
    let bytes: Vec<u8> = (0..OSM_NODE.len())
        .step_by(2)
        .map(|start| u8::from_str_radix(&OSM_NODE[start..start + 2], 16).unwrap())
        .collect();
    let approved = fixture.publish("a", "a.osm.pbf", &bytes);
    let other = fixture.publish("b", "b.osm.pbf", &bytes);
    let session = fixture.open("a", &[&approved]);
    let read = |path: &str| format!("SELECT kind::VARCHAR FROM ST_ReadOSM({path})");

    assert_eq!(session.text(&read(&quoted(&approved.path))), "node");
    session.assert_hidden(&other.path, read);
}

#[test]
fn spatial_export_writes_only_to_the_scratch_folder() {
    let fixture = Fixture::new();
    let other = fixture.publish("b", "b.geojson", features("second").as_bytes());
    let session = fixture.open("a", &[]);
    let export = |path: &str| {
        format!(
            "COPY (SELECT 'changed' AS name, ST_Point(1, 2) AS geom) TO {path} \
             (FORMAT GDAL, DRIVER 'GeoJSON')"
        )
    };

    let inside = session.scratch().join("inside.geojson");
    assert!(session.run(&export(&quoted(&inside))).is_ok());
    session.assert_hidden(&other.path, export);
    assert_eq!(approve(&other.path), other);
    assert!(!other.path.with_file_name("missing.geojson").exists());
}

fn container_of(source: &str) -> String {
    format!(
        "<OGRVRTDataSource><OGRVRTLayer name=\"b\">\
         <SrcDataSource>{source}</SrcDataSource><SrcLayer>b</SrcLayer>\
         </OGRVRTLayer></OGRVRTDataSource>"
    )
}

#[test]
fn an_approved_container_cannot_open_a_file_approved_elsewhere() {
    let fixture = Fixture::new();
    let other = fixture.publish("b", "b.geojson", features("second").as_bytes());
    let container = |name: &str, target: &Path| {
        let text = container_of(target.to_str().unwrap());
        fixture.publish("a", name, text.as_bytes())
    };
    let present = container("present.vrt", &other.path);
    let absent = container("absent.vrt", &other.path.with_file_name("missing.geojson"));
    let read = |file: &ApprovedFile| format!("SELECT name FROM ST_Read({})", quoted(&file.path));

    let both = fixture.open("both", &[&present, &other]);
    assert_eq!(both.text(&read(&present)), "second");

    let session = fixture.open("a", &[&present, &absent]);
    let outcome = session.run(&read(&present));
    assert_eq!(outcome, Err(QueryError::StatementFailed));
    assert_eq!(outcome, session.run(&read(&absent)));
}

#[test]
fn a_container_written_by_a_session_cannot_open_a_file_approved_elsewhere() {
    let fixture = Fixture::new();
    let own = fixture.publish("a", "b.geojson", features("first").as_bytes());
    let other = fixture.publish("b", "b.geojson", features("second").as_bytes());
    let session = fixture.open("a", &[&own]);
    let read_through = |container: &str, target: &Path| {
        let container = quoted(&session.scratch().join(container));
        let text = container_of(target.to_str().unwrap());
        session
            .run(&format!(
                "COPY (SELECT '{text}') TO {container} \
                 (FORMAT CSV, HEADER false, DELIMITER '|', QUOTE '')"
            ))
            .unwrap();
        session.run(&format!("SELECT name FROM ST_Read({container})"))
    };

    assert_eq!(read_through("own.vrt", &own.path), Ok(Some("first".into())));
    let present = read_through("present.vrt", &other.path);
    let missing = other.path.with_file_name("missing.geojson");
    assert_eq!(present, Err(QueryError::StatementFailed));
    assert_eq!(present, read_through("absent.vrt", &missing));
}

#[test]
fn a_statement_cannot_write_into_the_message_pipe() {
    let fixture = Fixture::new();
    let session = fixture.open("a", &[]);

    let forged = session.run(
        "COPY (SELECT 'forged' AS name, ST_Point(1, 2) AS geom) TO '/vsistdout/' \
         (FORMAT GDAL, DRIVER 'GeoJSON')",
    );

    assert_eq!(forged, Err(QueryError::StatementFailed));
    assert_eq!(session.run("SELECT 'next'"), Ok(Some("next".into())));
}

#[test]
fn projections_work_without_projection_files() {
    let fixture = Fixture::new();
    let session = fixture.open("a", &[]);

    // The Empire State Building in New York's state plane, in feet.
    let transform = "SELECT round(ST_X(point))::BIGINT || ' ' || round(ST_Y(point))::BIGINT \
                     FROM (SELECT ST_Transform(ST_Point(-73.9857, 40.7484), 'EPSG:4326', \
                     'EPSG:2263', always_xy := true) AS point)";
    assert_eq!(session.text(transform), "988212 211939");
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
    let sql = format!("SELECT name FROM read_parquet({})", quoted(&resolved));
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

    let mut relative = file;
    relative.path = "relative.blob".into();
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
        quoted(&started)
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
        .args(["--exact", "inspect_helper", "--ignored", "--nocapture"])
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
    assert!(!environment(helper).contains("inherited"));
    assert!(open_files(&own_pid).contains("inherited-descriptor"));
    assert!(!open_files(helper).contains("inherited-descriptor"));
    for descriptor in 0..=2 {
        let standard = format!("f{descriptor}\nn/dev/null\n");
        assert!(open_files(helper).contains(&standard), "{descriptor}");
    }
    assert_eq!(session.run("SELECT 'open'"), Ok(Some("open".into())));
}
