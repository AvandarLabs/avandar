//! `AppContainer` confinement inside a job that holds one process.

use std::{
    env, fmt,
    io::{self, BufReader, ErrorKind, Read, Write},
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::Command,
    sync::Mutex,
    time::Duration,
};

use uuid::Uuid;
use win_custody::{
    AppContainerAccess, AppContainerProfile, Job, JobLimits, Launch, PipeDirection, PipeServer,
    PipeWait, ProcessAccess, SecurityDescriptor, current_user_sid_string, null_device,
};

use super::{Access, Confined, ENVIRONMENT, Pipes};
use crate::lock;

/// The variables that tell a confined program the names of its pipes.
const INPUT_PIPE: &str = "AVANDAR_QUERY_INPUT_PIPE";
const OUTPUT_PIPE: &str = "AVANDAR_QUERY_OUTPUT_PIPE";

/// How long a new program may take to open its pipes.
const START_LIMIT: Duration = Duration::from_secs(30);

/// Starts a console program without a window (`CREATE_NO_WINDOW`).
const NO_WINDOW: u32 = 0x0800_0000;

/// Held while one path's access list is changed. A change reads the list, edits
/// it and writes it back, so two at once could lose one of them.
static ACCESS_LISTS: Mutex<()> = Mutex::new(());

/// A confined program. Dropping it ends the program, waits for it and then
/// takes back its access.
#[derive(Debug)]
pub struct Process {
    child: win_custody::Process,
    job: Job,
    _grants: Grants,
}

impl Process {
    /// Always reports that the program is within its memory limit, because the
    /// job keeps it there.
    ///
    /// # Errors
    ///
    /// Returns no error on this system.
    pub const fn exceeds_memory_limit(&self) -> io::Result<bool> {
        Ok(false)
    }
}

impl Drop for Process {
    fn drop(&mut self) {
        // Both calls fail only when the program has already ended.
        let _ = self.job.terminate(1);
        let _ = self.child.wait(None);
    }
}

/// A container of its own for one program, and every path with a rule for it.
///
/// Each container has a new identity, so a path granted to one is closed to
/// every other.
struct Grants {
    container: Option<AppContainerProfile>,
    paths: Vec<PathBuf>,
}

impl fmt::Debug for Grants {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("Grants").finish_non_exhaustive()
    }
}

impl Grants {
    fn create() -> io::Result<Self> {
        let name = format!("Avandar.Query.{}", Uuid::new_v4().simple());
        let container =
            AppContainerProfile::create_or_open(&name, "Avandar query", "Runs one query session")?;
        Ok(Self {
            container: Some(container),
            paths: Vec::new(),
        })
    }

    /// Adds a rule for `path` unless every container already has the access.
    fn allow(&mut self, path: &Path, access: AppContainerAccess) -> io::Result<()> {
        if let Some(container) = &self.container {
            let _change = lock(&ACCESS_LISTS);
            if container.ensure_path_access(path, access)? {
                self.paths.push(path.to_path_buf());
            }
        }
        Ok(())
    }
}

impl Drop for Grants {
    /// Removes the container's rules from each path, then the container.
    fn drop(&mut self) {
        let Some(container) = self.container.take() else {
            return;
        };
        if let Ok(identity) = container.sid_string() {
            self.paths.drain(..).for_each(|path| {
                let _change = lock(&ACCESS_LISTS);
                // A rule that stays behind names a container that is never
                // used again, so it gives nobody access.
                let _ = Command::new(system_program("icacls.exe"))
                    .arg(path)
                    .args(["/remove:g", &format!("*{identity}"), "/q"])
                    .creation_flags(NO_WINDOW)
                    .output();
            });
        }
        let _ = container.delete();
    }
}

/// A named pipe that only this user and one container can open. It carries the
/// messages, so the program's standard handles can be the null device.
struct Pipe {
    name: String,
    server: PipeServer,
}

impl Pipe {
    fn create(direction: PipeDirection, container: &AppContainerProfile) -> io::Result<Self> {
        let name = format!(r"\\.\pipe\avandar-query-{}", Uuid::new_v4().simple());
        // The label admits a container, which runs at low integrity.
        let access = SecurityDescriptor::from_sddl(&format!(
            "D:P(A;;GA;;;{})(A;;GRGW;;;{})S:(ML;;NW;;;LW)",
            current_user_sid_string()?,
            container.sid_string()?
        ))?;
        let server = PipeServer::create(&name, direction, &access)?;
        Ok(Self { name, server })
    }

    /// Waits for `program`, and nobody else, to open the other end.
    fn connect(self, program: &win_custody::Process) -> io::Result<Messages> {
        self.server
            .connect(&PipeWait::within(START_LIMIT).with_peer(program))?;
        if self.server.client_process_id()? == program.pid()? {
            Ok(Messages(self.server))
        } else {
            Err(ErrorKind::PermissionDenied.into())
        }
    }
}

/// The broker's end of a pipe. Reading and writing wait until the program
/// answers or ends.
struct Messages(PipeServer);

impl Messages {
    fn unlimited() -> PipeWait<'static> {
        PipeWait::within(Duration::from_secs(u32::MAX.into()))
    }
}

impl Read for Messages {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        Ok(self.0.read(buffer, &Self::unlimited())?)
    }
}

impl Write for Messages {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.0.write_all(bytes, &Self::unlimited())?;
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

/// Gives a new container the program, its scratch folder and the approved files.
fn grants_for(program: &Path, access: &Access) -> io::Result<Grants> {
    let mut grants = Grants::create()?;
    grants.allow(program, AppContainerAccess::ReadExecute)?;
    grants.allow(&access.scratch, AppContainerAccess::ReadWrite)?;
    access
        .files
        .iter()
        .try_for_each(|file| grants.allow(file, AppContainerAccess::Read))?;
    Ok(grants)
}

/// A job that holds one process and ends it when the job closes.
fn job_with_memory_limit(memory_limit: u64) -> io::Result<Job> {
    let limits = JobLimits::new()
        .kill_on_close(true)
        .active_processes(1)
        .process_memory(usize::try_from(memory_limit).map_err(io::Error::other)?);
    Ok(Job::create(&limits)?)
}

pub fn launch(
    program: &Path,
    arguments: &[&str],
    access: &Access,
    memory_limit: u64,
) -> io::Result<Confined> {
    let grants = grants_for(program, access)?;
    let container = grants.container.as_ref().ok_or(io::ErrorKind::NotFound)?;

    let job = job_with_memory_limit(memory_limit)?;
    let input = Pipe::create(PipeDirection::Outbound, container)?;
    let output = Pipe::create(PipeDirection::Inbound, container)?;
    let null = null_device()?;
    let mut launch = Launch::new(program);
    launch
        .args(arguments)
        .env_clear()
        .current_dir(&access.scratch)
        .stdin(&null)
        .stdout(&null)
        .stderr(&null)
        .env(INPUT_PIPE, &input.name)
        .env(OUTPUT_PIPE, &output.name)
        .app_container(container);
    ENVIRONMENT
        .into_iter()
        .fold(&mut launch, |launch, (name, value)| launch.env(name, value));
    // Windows sockets and system libraries do not load without it.
    if let Some(root) = env::var_os("SystemRoot") {
        launch.env("SystemRoot", root);
    }
    let process = Process {
        child: launch.spawn_in_job(&job)?,
        job,
        _grants: grants,
    };
    let pipes = Pipes {
        input: Box::new(input.connect(&process.child)?),
        output: BufReader::new(Box::new(output.connect(&process.child)?)),
    };
    Ok(Confined { pipes, process })
}

/// Opens the pipes whose names [`launch`] passed to this program.
///
/// # Errors
///
/// Returns an error when the program was started another way.
#[cfg(feature = "helper")]
pub fn take_pipes() -> io::Result<(std::fs::File, std::fs::File)> {
    let name = |variable| env::var_os(variable).ok_or(ErrorKind::NotFound);
    let input = std::fs::File::open(name(INPUT_PIPE)?)?;
    let output = std::fs::File::options()
        .write(true)
        .open(name(OUTPUT_PIPE)?)?;
    Ok((input, output))
}

/// Reports whether this process runs in a container and is refused a new
/// process.
pub fn is_confined() -> bool {
    let in_container = win_custody::Process::open(std::process::id(), ProcessAccess::QueryLimited)
        .and_then(|process| process.is_app_container())
        .unwrap_or(false);
    // The new process would share this one's standard handles, which are the
    // null device, so only the start itself can be refused.
    in_container
        && matches!(
            Command::new(system_program("whoami.exe")).status(),
            Err(error) if error.kind() != ErrorKind::NotFound
        )
}

fn system_program(name: &str) -> PathBuf {
    let root = env::var_os("SystemRoot").unwrap_or_else(|| r"C:\Windows".into());
    PathBuf::from(root).join("System32").join(name)
}
