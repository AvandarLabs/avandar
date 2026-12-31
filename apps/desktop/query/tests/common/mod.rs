//! What several test programs need to open sessions and read results.
#![allow(dead_code, reason = "each test program uses a part of this module")]

#[cfg(unix)]
use std::process::Command;
use std::{
    fs,
    path::{Path, PathBuf},
    thread,
    time::{Duration, Instant},
};

use arrow::{
    array::{Array, AsArray, RecordBatch},
    datatypes::DataType,
    ipc::reader::StreamReader,
};
use avandar_query::{ApprovedFile, ArrowPage, Broker, QueryError, QueryRequest, Scope, SessionId};
use sha2::{Digest, Sha256};

pub fn scope(workspace: &str) -> Scope {
    Scope {
        project: "project".into(),
        person: "person".into(),
        workspace: workspace.into(),
        public_revision: None,
    }
}

pub fn approve(path: &Path) -> ApprovedFile {
    let bytes = fs::read(path).unwrap();
    ApprovedFile {
        path: path.to_path_buf(),
        length: bytes.len() as u64,
        digest: Sha256::digest(&bytes).into(),
    }
}

pub fn sql_literal_from_path(path: &Path) -> String {
    format!("'{}'", path.to_str().unwrap().replace('\'', "''"))
}

/// The name that Apple's tools give the architecture under test.
pub const fn apple_architecture() -> &'static str {
    if cfg!(target_arch = "aarch64") {
        "arm64"
    } else {
        "x86_64"
    }
}

/// The folder that a session's engine spills to.
pub fn scratch_folder(broker: &Broker, session: SessionId) -> PathBuf {
    let folder = run(broker, session, "SELECT current_setting('temp_directory')");
    folder.unwrap().unwrap().into()
}

pub fn request(sql: &str) -> QueryRequest {
    QueryRequest {
        sql: sql.to_owned(),
    }
}

/// The batches of one page, which is a whole Arrow stream.
pub fn batches(page: ArrowPage) -> Vec<RecordBatch> {
    batches_in(&page.into_bytes())
}

/// The batches of one page as a helper sends it.
pub fn batches_in(page: &[u8]) -> Vec<RecordBatch> {
    let stream = StreamReader::try_new(page, None).unwrap();
    let schema = stream.schema();
    let mut batches: Vec<_> = stream.map(Result::unwrap).collect();
    if batches.is_empty() {
        batches.push(RecordBatch::new_empty(schema));
    }
    batches
}

/// The first value of the first row when that value is text.
pub fn first_text(batches: Vec<RecordBatch>) -> Option<String> {
    let batch = batches.into_iter().next()?;
    let column = batch.column(0);
    let is_text = column.data_type() == &DataType::Utf8;
    (is_text && !column.is_empty() && column.is_valid(0))
        .then(|| column.as_string::<i32>().value(0).to_owned())
}

/// The process IDs of the helpers that run in `folder` or below it. Each runs in
/// its scratch folder.
#[cfg(unix)]
pub fn helpers_in(folder: &Path) -> Vec<String> {
    let user = nix::unistd::Uid::current().to_string();
    helpers_among(["-u", &user], folder)
}

/// Like [`helpers_in`], but only the helpers that this process started, which
/// takes far less time to find out.
#[cfg(unix)]
pub fn own_helpers_in(folder: &Path) -> Vec<String> {
    let children = Command::new("/usr/bin/pgrep")
        .args(["-P", &std::process::id().to_string()])
        .output()
        .unwrap();
    let children = String::from_utf8(children.stdout).unwrap();
    let children: Vec<_> = children.lines().collect();
    if children.is_empty() {
        return Vec::new();
    }
    helpers_among(["-p", &children.join(",")], folder)
}

#[cfg(unix)]
fn helpers_among(processes: [&str; 2], folder: &Path) -> Vec<String> {
    let folder = fs::canonicalize(folder).unwrap();
    let listing = Command::new("/usr/sbin/lsof")
        .args(["-w", "-a", "-d", "cwd", "-Fpn"])
        .args(processes)
        .output()
        .unwrap();
    let listing = String::from_utf8_lossy(&listing.stdout).into_owned();
    let mut helpers = Vec::new();
    let mut process = "";
    listing.lines().for_each(|line| {
        if let Some(id) = line.strip_prefix('p') {
            process = id;
        } else if let Some(path) = line.strip_prefix('n')
            && Path::new(path).starts_with(&folder)
        {
            helpers.push(process.to_owned());
        }
    });
    helpers
}

pub fn wait_until(what: &str, is_true: impl Fn() -> bool) {
    let started = Instant::now();
    while !is_true() {
        assert!(started.elapsed() < Duration::from_secs(60), "{what}");
        thread::sleep(Duration::from_millis(5));
    }
}

/// Reads a whole result and returns its first text value. With several
/// statements, the result is the last one's.
pub fn run(broker: &Broker, session: SessionId, sql: &str) -> Result<Option<String>, QueryError> {
    let query = broker.start(session, request(sql))?;
    let mut first = None;
    while let Some(page) = broker.next(query)? {
        first = first.or_else(|| Some(batches(page)));
    }
    Ok(first.and_then(first_text))
}
