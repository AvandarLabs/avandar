//! Seatbelt confinement through the system's `sandbox-exec`.

use std::{
    ffi::OsString,
    fmt::Write as _,
    fs::File,
    io::{self, BufReader, ErrorKind},
    net::{Ipv4Addr, SocketAddr, TcpStream},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    time::Duration,
};

use libproc::libproc::pid_rusage::{RUsageInfoV0, pidrusage};

use super::{Access, Confined, ENVIRONMENT, Pipes};

const SANDBOX_EXEC: &str = "/usr/bin/sandbox-exec";

/// Denies everything, then allows what the helper needs to start and one
/// session's own scratch folder. The default does not cover the operations in
/// the second rule, so it names them. A program can still read its own process
/// details, which the system's logging needs. Paths arrive as parameters, so a
/// folder name is never read as part of a rule.
///
/// The app deletes the scratch folder. So everything in it keeps the mode it
/// was made with and has no access list and no flag, whichever operation or
/// system call asks for one. That includes a clone, which has the flags of its
/// original.
const PROFILE: &str = r#"(version 1)
(deny default)
(deny process-info* file-map-executable iokit-get-properties nvram*)
(allow process-info* (target self))
(allow process-exec (literal (param "PROGRAM")))
(allow file-read* file-map-executable (literal (param "PROGRAM")))
(allow file-read* file-map-executable
  (subpath "/usr/lib")
  (subpath "/System/Library")
  (subpath "/System/Volumes/Preboot/Cryptexes"))
(allow file-read* (literal "/") (literal "/dev/fd"))
(allow file-read* file-write-data (literal "/dev/null"))
(allow sysctl-read (sysctl-name-prefix "hw."))
(allow file-read* file-write* (subpath (param "SCRATCH")))
(deny file-write-acl file-write-flags file-write-mode (subpath (param "SCRATCH")))
(deny file-clone)
(deny syscall-unix (syscall-number
  SYS_mkdir_extended SYS_mkfifo_extended SYS_open_extended
  SYS_fsetattrlist SYS_setattrlist SYS_setattrlistat))
"#;

/// Lets an Intel helper run translated on Apple silicon.
#[cfg(target_arch = "x86_64")]
const TRANSLATION_RULES: &str = r#"(allow file-read* file-map-executable
  (subpath "/Library/Apple/usr/libexec/oah"))
"#;
#[cfg(not(target_arch = "x86_64"))]
const TRANSLATION_RULES: &str = "";

/// Makes the system's allocator give freed memory back sooner, because the app
/// counts it toward the helper's limit. Apple does not document this variable,
/// so a test runs many queries in one session. Only for Intel: on Apple Silicon
/// the limit relies on the default allocator.
#[cfg(target_arch = "x86_64")]
const ALLOCATOR_SETTING: Option<(&str, &str)> = Some(("MallocSpaceEfficient", "1"));
#[cfg(not(target_arch = "x86_64"))]
const ALLOCATOR_SETTING: Option<(&str, &str)> = None;

/// A confined program. Dropping it ends the program and waits for it.
#[derive(Debug)]
pub struct Process {
    child: Child,
    memory_limit: u64,
}

impl Process {
    /// Reports whether the program uses more memory than its limit, including
    /// memory that the system has compressed or moved to disk.
    ///
    /// # Errors
    ///
    /// Returns an error when the system does not say how much the program uses.
    /// That is no sign that the program has ended, because the system still
    /// answers for an ended program until this value is dropped.
    pub fn exceeds_memory_limit(&self) -> io::Result<bool> {
        let id = i32::try_from(self.child.id()).map_err(io::Error::other)?;
        let usage: RUsageInfoV0 = pidrusage(id).map_err(io::Error::other)?;
        Ok(usage.ri_phys_footprint > self.memory_limit)
    }
}

impl Drop for Process {
    fn drop(&mut self) {
        // Both calls fail only when the program has already ended.
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

/// Adds one read rule to `profile` for each file, and passes its path to
/// `command` as a parameter.
fn allow_files(profile: &mut String, command: &mut Command, files: &[PathBuf]) -> io::Result<()> {
    files.iter().enumerate().try_for_each(|(index, file)| {
        let name = format!("FILE_{index}");
        writeln!(profile, "(allow file-read* (literal (param \"{name}\")))")
            .map_err(io::Error::other)?;
        command.arg("-D").arg(parameter(&name, file));
        Ok(())
    })
}

pub fn launch(
    program: &Path,
    arguments: &[&str],
    access: &Access,
    memory_limit: u64,
) -> io::Result<Confined> {
    let mut profile = format!("{PROFILE}{TRANSLATION_RULES}");
    let mut command = Command::new(SANDBOX_EXEC);
    command
        .arg("-D")
        .arg(parameter("PROGRAM", program))
        .arg("-D")
        .arg(parameter("SCRATCH", &access.scratch));
    allow_files(&mut profile, &mut command, &access.files)?;
    let child = command
        .arg("-p")
        .arg(profile)
        .arg(program)
        .args(arguments)
        .env_clear()
        .envs(ENVIRONMENT)
        .envs(ALLOCATOR_SETTING)
        .current_dir(&access.scratch)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()?;
    let mut process = Process {
        child,
        memory_limit,
    };
    let input = process.child.stdin.take().ok_or(ErrorKind::BrokenPipe)?;
    let output = process.child.stdout.take().ok_or(ErrorKind::BrokenPipe)?;
    let pipes = Pipes {
        input: Box::new(input),
        output: BufReader::new(Box::new(output)),
    };
    Ok(Confined { pipes, process })
}

/// Moves the pipes away from standard input and output, and closes every other
/// descriptor that the program inherited.
///
/// # Errors
///
/// Returns an error when the open descriptors cannot be listed, or when a pipe
/// is missing or cannot be moved.
#[cfg(feature = "helper")]
pub fn take_pipes() -> io::Result<(File, File)> {
    use nix::unistd::{close, dup2_stdin, dup2_stdout};
    use std::os::fd::{AsFd, RawFd};

    let open = std::fs::read_dir("/dev/fd")?
        .map(|entry| {
            let name = entry?.file_name();
            let descriptor = name.to_str().and_then(|name| name.parse().ok());
            descriptor.ok_or_else(|| ErrorKind::InvalidData.into())
        })
        .collect::<io::Result<Vec<RawFd>>>()?;
    // Closing fails for the descriptor that listed the folder, which is already
    // closed.
    open.into_iter()
        .filter(|descriptor| *descriptor > 2)
        .map(close)
        .for_each(drop);
    let input = File::from(io::stdin().as_fd().try_clone_to_owned()?);
    let output = File::from(io::stdout().as_fd().try_clone_to_owned()?);
    let null = File::options().read(true).write(true).open("/dev/null")?;
    dup2_stdin(&null)?;
    dup2_stdout(&null)?;
    Ok((input, output))
}

/// Reports whether this process is refused a file, a connection and a new
/// process.
pub fn is_confined() -> bool {
    let discard_port = SocketAddr::from((Ipv4Addr::LOCALHOST, 9));
    is_refused(&File::open("/etc/passwd"))
        && is_refused(&TcpStream::connect_timeout(
            &discard_port,
            Duration::from_secs(1),
        ))
        && is_refused(&Command::new("/usr/bin/true").status())
}

fn is_refused<T>(attempt: &io::Result<T>) -> bool {
    matches!(attempt, Err(error) if error.kind() == ErrorKind::PermissionDenied)
}

fn parameter(name: &str, path: &Path) -> OsString {
    let mut parameter = OsString::from(name);
    parameter.push("=");
    parameter.push(path);
    parameter
}
