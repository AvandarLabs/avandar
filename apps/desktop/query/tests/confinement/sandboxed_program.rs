//! The program that the confinement tests run, and the actions it can try.

use super::*;

/// Tries one action from a program that is confined exactly like a helper.
pub struct Sandbox {
    root: TempDir,
}

impl Sandbox {
    pub fn new() -> Self {
        let root = tempfile::tempdir().unwrap();
        fs::create_dir(root.path().join("scratch")).unwrap();
        Self { root }
    }

    pub fn folder(&self) -> PathBuf {
        fs::canonicalize(self.root.path()).unwrap()
    }

    pub fn scratch(&self) -> PathBuf {
        self.folder().join("scratch")
    }

    pub fn denies(&self, action: &str, target: impl AsRef<Path>) -> bool {
        self.denies_with(&[], action, target)
    }

    /// Requires the action to work without confinement, then reports whether
    /// confinement stops it.
    pub fn denies_with(&self, files: &[&Path], action: &str, target: impl AsRef<Path>) -> bool {
        let attempt = format!("{action} {}\n", target.as_ref().display());
        let mut free = Command::new(std::env::current_exe().unwrap())
            .args(only("sandboxed_program::attempt_from_input"))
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
            .confined_verdict(files, "sandboxed_program::attempt_from_input", &attempt)
            .as_str()
        {
            "allowed" => false,
            "denied" => true,
            other => panic!("{action} failed for another reason: {other}"),
        }
    }

    /// Runs one ignored test of this program confined, and returns the verdict
    /// it prints for `input`.
    pub fn confined_verdict(&self, files: &[&Path], test: &str, input: &str) -> String {
        let access = Access {
            files: files
                .iter()
                .map(|file| fs::canonicalize(file).unwrap())
                .collect(),
            scratch: self.scratch(),
        };
        let program = HelperProgram::new(std::env::current_exe().unwrap()).unwrap();
        let mut confined = sandbox::launch(
            &program,
            &only(test),
            &access,
            Limits::default().helper_memory_bytes,
        )
        .unwrap();
        let pipes = &mut confined.pipes;
        pipes.input.write_all(input.as_bytes()).unwrap();
        verdict(&mut pipes.output)
    }

    pub fn network_denied(&self) -> bool {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap().to_string();
        self.denies("connect", &address)
    }
}

/// The arguments that make this program run one ignored test.
pub const fn only(test: &str) -> [&str; 4] {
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
        #[cfg(target_os = "macos")]
        "clone" => {
            let clone = Path::new(target).with_file_name("scratch").join("clone");
            fs::copy(target, &clone).and_then(|_| fs::remove_file(clone))
        }
        #[cfg(target_os = "macos")]
        "set-flag" => {
            use nix::{sys::stat::FileFlag, unistd::chflags};

            chflags(target, FileFlag::UF_IMMUTABLE)
                .and_then(|()| chflags(target, FileFlag::empty()))
                .map_err(Into::into)
        }
        #[cfg(unix)]
        "set-mode" => {
            use std::os::unix::fs::PermissionsExt;

            fs::set_permissions(target, fs::Permissions::from_mode(0o600))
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
