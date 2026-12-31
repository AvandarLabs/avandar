//! Starts a program that can reach only what one session needs.

use std::{
    env, fmt,
    io::{self, BufReader, Read, Write},
    path::PathBuf,
};

use crate::{HelperProgram, QueryError};

#[cfg(target_os = "macos")]
#[path = "macos.rs"]
mod platform;

#[cfg(target_os = "windows")]
#[path = "windows.rs"]
mod platform;

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
compile_error!("the query helper can be confined on macOS and Windows only");

pub use platform::Process;

/// Returns a confined program's own ends of its two pipes, to read from and to
/// write to. From then on its standard input, output and error are the null
/// device, so a library that uses the standard streams does not touch the pipes.
#[cfg(feature = "helper")]
pub use platform::take_pipes;

/// The settings a confined program starts with. It inherits none.
const ENVIRONMENT: [(&str, &str); 1] = [("PROJ_NETWORK", "OFF")];

/// Settings that could point the engine at other files, extensions or servers.
const REDIRECTING_PREFIXES: [&str; 3] = ["DUCKDB_", "PROJ_", "GDAL_"];

/// Everything outside the operating system that a confined program can reach.
/// Every path is absolute with its links resolved.
#[derive(Clone)]
pub struct Access {
    /// Files the program can read and cannot change.
    pub files: Vec<PathBuf>,
    /// Folder the program can read and write.
    pub scratch: PathBuf,
}

impl fmt::Debug for Access {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("Access").finish_non_exhaustive()
    }
}

/// A running confined program and the pipes to it. They are separate, so one
/// thread can end the program while another waits for its output.
#[derive(Debug)]
pub struct Confined {
    pub pipes: Pipes,
    pub process: Process,
}

/// The other ends of a confined program's two pipes. Reading and writing fail
/// once the program has ended.
pub struct Pipes {
    pub input: Box<dyn Write + Send>,
    pub output: Output,
}

impl fmt::Debug for Pipes {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("Pipes").finish_non_exhaustive()
    }
}

/// Buffers a confined program's output, so a small message takes one read.
pub type Output = BufReader<Box<dyn Read + Send>>;

/// Starts `program` with only `access`, its own environment and a pipe in each
/// direction. Inside the program, `take_pipes` returns its ends of the pipes.
///
/// `memory_limit` is in bytes. The caller ends the program when
/// [`Process::exceeds_memory_limit`] says so.
///
/// # Errors
///
/// Returns an error when the program cannot be started with every restriction
/// in place. It never falls back to an unconfined start.
pub fn launch(
    program: &HelperProgram,
    arguments: &[&str],
    access: &Access,
    memory_limit: u64,
) -> io::Result<Confined> {
    platform::launch(program.path(), arguments, access, memory_limit)
}

/// Confirms from inside a program that its restrictions are in force.
///
/// # Errors
///
/// Returns [`QueryError::ConfinementFailed`] when the program inherited a
/// setting that could redirect the engine, or can do something that a confined
/// program cannot.
pub fn confirm() -> Result<(), QueryError> {
    let is_redirected = env::vars_os().any(|(name, value)| {
        let name = name.to_string_lossy();
        let is_own = ENVIRONMENT
            .iter()
            .any(|(own_name, own_value)| name == *own_name && value == *own_value);
        !is_own
            && REDIRECTING_PREFIXES
                .iter()
                .any(|prefix| name.starts_with(prefix))
    });
    if is_redirected || !platform::is_confined() {
        return Err(QueryError::ConfinementFailed);
    }
    Ok(())
}
