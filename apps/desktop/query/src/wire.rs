//! The messages between the broker and a helper.
//!
//! A frame is its length in four bytes, least significant first, and then that
//! many bytes. A message is one frame of JSON. A page follows its message in a
//! frame of its own.

use std::{
    io::{self, ErrorKind, Read, Write},
    path::PathBuf,
};

use serde::{Deserialize, Serialize, de::DeserializeOwned};

use crate::{
    Limits, QueryError,
    import::{Column, Details, ImportError, ImportOptions},
};

/// Longest message either side accepts from the other.
pub const MAX_MESSAGE_BYTES: usize = 1024 * 1024;

/// Longest statement in a message. JSON can write one byte as six, and a
/// message holds more than its text.
pub const MAX_TEXT_BYTES: usize = 128 * 1024;

/// Largest page of a result.
pub const MAX_PAGE_BYTES: usize = 4 * 1024 * 1024;

/// The name of an import's result in the scratch folder.
pub const STAGED_FILE: &str = "staged.parquet";

/// The temporary table that keeps the first rows of an inspected file. It is
/// missing when the file has no columns.
pub const PREVIEW_TABLE: &str = "import_preview";

/// The temporary table that keeps the lines of a converted CSV file that did
/// not become rows.
pub const REJECTS_TABLE: &str = "import_rejects";

/// A chosen file, and what to do with it.
#[derive(Clone, Deserialize, Serialize)]
pub struct ImportTask {
    pub action: ImportAction,
    /// The name by which the helper opens the file.
    pub source: PathBuf,
    pub options: ImportOptions,
}

/// What an import makes of a file.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
pub enum ImportAction {
    /// Keeps the first rows in [`PREVIEW_TABLE`].
    Inspect,
    /// Writes every row to [`STAGED_FILE`].
    Convert,
}

/// What the helper says about a file that it read.
#[derive(Clone, Deserialize, Eq, PartialEq, Serialize)]
pub struct Imported {
    pub columns: Vec<Column>,
    /// How many rows the table or the file of the action has.
    pub rows: u64,
    pub details: Details,
}

/// What the broker asks the helper to do.
///
/// Runs are numbered from one. The helper answers every request with one reply,
/// except for two. `Import` gets `Imported` and then `Done` or `Ended`, and
/// `Cancel` gets no reply of its own.
#[derive(Deserialize, Serialize)]
pub enum Request {
    /// Starts the engine. This is the first and only request of its kind.
    Open {
        files: Vec<PathBuf>,
        scratch: PathBuf,
        limits: Limits,
        /// The computer's own time zone, which a confined helper cannot look
        /// up.
        time_zone: Option<String>,
    },
    /// Runs SQL and asks for the first page of its result.
    Start { run: u64, sql: String },
    /// Reads a chosen file, which is the only one of its session.
    Import { run: u64, job: ImportTask },
    /// Asks for the next page of the current result.
    Next { run: u64 },
    /// Stops a run at any point. The run still ends with `Done` or `Ended`,
    /// which can already be on its way.
    Cancel { run: u64 },
}

/// What the helper answers.
#[derive(Deserialize, Serialize)]
pub enum Reply {
    /// The engine is running and its access and limits are locked.
    Ready,
    /// The engine did not start, and the helper stops.
    Refused(QueryError),
    Page {
        run: u64,
        /// Travels in a frame of its own.
        #[serde(skip)]
        page: Vec<u8>,
    },
    /// What an import found, or why it could not go on. The run then ends as
    /// every other.
    Imported {
        run: u64,
        outcome: Result<Imported, ImportError>,
    },
    /// The run is over and cleaned up, and the helper can start another.
    Done {
        run: u64,
        result: Result<(), QueryError>,
    },
    /// The run is over with this error, and the helper stops.
    Ended { run: u64, error: QueryError },
}

/// Reports whether a message is short enough for the other side to accept it.
#[must_use]
pub fn fits(message: &impl Serialize) -> bool {
    serde_json::to_vec(message).is_ok_and(|bytes| bytes.len() <= MAX_MESSAGE_BYTES)
}

/// Writes one message.
///
/// # Errors
///
/// Returns an error when the message cannot be encoded or written.
pub fn send(output: &mut impl Write, message: &impl Serialize) -> io::Result<()> {
    write_frame(output, &serde_json::to_vec(message)?, MAX_MESSAGE_BYTES)?;
    output.flush()
}

/// Reads one message.
///
/// # Errors
///
/// Returns [`ErrorKind::InvalidData`] when the message is malformed or longer
/// than [`MAX_MESSAGE_BYTES`], and another error when the other side has gone.
pub fn receive<T: DeserializeOwned>(input: &mut impl Read) -> io::Result<T> {
    let message = read_frame(input, MAX_MESSAGE_BYTES)?;
    serde_json::from_slice(&message).map_err(|error| io::Error::new(ErrorKind::InvalidData, error))
}

/// Writes one reply, with its page if it has one.
///
/// # Errors
///
/// Returns an error when the reply cannot be encoded or written, or when its
/// page is longer than [`MAX_PAGE_BYTES`].
pub fn send_reply(output: &mut impl Write, reply: &Reply) -> io::Result<()> {
    send(output, reply)?;
    if let Reply::Page { page, .. } = reply {
        write_frame(output, page, MAX_PAGE_BYTES)?;
    }
    output.flush()
}

/// Reads one reply, with its page if it has one.
///
/// # Errors
///
/// Returns [`ErrorKind::InvalidData`] when the reply is malformed or too long,
/// and another error when the helper has gone.
pub fn receive_reply(input: &mut impl Read) -> io::Result<Reply> {
    let mut reply = receive(input)?;
    if let Reply::Page { page, .. } = &mut reply {
        *page = read_frame(input, MAX_PAGE_BYTES)?;
    }
    Ok(reply)
}

fn write_frame(output: &mut impl Write, bytes: &[u8], limit: usize) -> io::Result<()> {
    let length = u32::try_from(bytes.len())
        .ok()
        .filter(|_| bytes.len() <= limit)
        .ok_or(ErrorKind::InvalidInput)?;
    output.write_all(&length.to_le_bytes())?;
    output.write_all(bytes)
}

/// Checks the length before it makes room for the frame.
fn read_frame(input: &mut impl Read, limit: usize) -> io::Result<Vec<u8>> {
    let mut length = [0; 4];
    input.read_exact(&mut length)?;
    let length = usize::try_from(u32::from_le_bytes(length))
        .ok()
        .filter(|length| *length <= limit)
        .ok_or(ErrorKind::InvalidData)?;
    let mut bytes = vec![0; length];
    input.read_exact(&mut bytes)?;
    Ok(bytes)
}
