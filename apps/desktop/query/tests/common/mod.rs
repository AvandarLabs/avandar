//! What several test programs need to open sessions and read results.
#![allow(dead_code, reason = "each test program uses a part of this module")]

#[cfg(unix)]
use std::process::Command;
#[cfg(target_os = "macos")]
use std::sync::atomic::{AtomicBool, Ordering};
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
use avandar_query::{
    ApprovedFile, ArrowPage, Broker, HelperProgram, Limits, QueryError, QueryRequest, Scope,
    SessionId,
    sandbox::{self, Access, Confined},
    wire::{Reply, Request, receive_reply, send},
};
#[cfg(target_os = "macos")]
use libproc::libproc::pid_rusage::{RUsageInfoV0, pidrusage};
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

/// Starts a helper that can read `files` and works in `scratch`, and opens its
/// session, so a test can take the place of the broker.
pub fn open_helper(
    scratch: &Path,
    files: Vec<PathBuf>,
    limits: Limits,
    time_zone: Option<&str>,
) -> Confined {
    let access = Access {
        files,
        scratch: fs::canonicalize(scratch).unwrap(),
    };
    let program = HelperProgram::new(env!("CARGO_BIN_EXE_avandar-query-helper")).unwrap();
    let mut helper = sandbox::launch(&program, &[], &access, limits.helper_memory_bytes).unwrap();
    let open = Request::Open {
        files: access.files,
        scratch: access.scratch,
        limits,
        time_zone: time_zone.map(str::to_owned),
    };
    send(&mut helper.pipes.input, &open).unwrap();
    let opened = receive_reply(&mut helper.pipes.output);
    assert!(matches!(opened, Ok(Reply::Ready)));
    helper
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

/// Reads a whole result.
pub fn read(
    broker: &Broker,
    session: SessionId,
    sql: &str,
) -> Result<Vec<RecordBatch>, QueryError> {
    let query = broker.start(session, request(sql))?;
    let mut rows = Vec::new();
    while let Some(page) = broker.next(query)? {
        rows.extend(batches(page));
    }
    Ok(rows)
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

/// What a helper used while it worked.
#[cfg(target_os = "macos")]
pub struct Usage {
    pub peak_footprint_mebibytes: u64,
    pub peak_resident_mebibytes: u64,
    pub peak_scratch_mebibytes: u64,
    pub time: Duration,
}

/// Does `work` and measures a helper every few milliseconds until the work or
/// the helper ends. `helper` returns its process ID and its scratch folder, or
/// `None` while it has not started.
#[cfg(target_os = "macos")]
pub fn measured<T>(
    helper: impl Fn() -> Option<(i32, PathBuf)> + Sync,
    work: impl FnOnce() -> T,
) -> (T, Usage) {
    let is_done = AtomicBool::new(false);
    thread::scope(|threads| {
        let watcher = threads.spawn(|| {
            let mut peaks = (0, 0, 0);
            let mut known = None;
            while !is_done.load(Ordering::Relaxed) {
                known = known.or_else(&helper);
                if let Some((process, scratch)) = &known {
                    let Ok(memory) = pidrusage::<RUsageInfoV0>(*process) else {
                        break;
                    };
                    let files = fs::read_dir(scratch).into_iter().flatten().flatten();
                    let written: u64 = files
                        .filter_map(|file| file.metadata().ok())
                        .map(|metadata| metadata.len())
                        .sum();
                    peaks = (
                        peaks.0.max(memory.ri_phys_footprint),
                        peaks.1.max(memory.ri_resident_size),
                        peaks.2.max(written),
                    );
                }
                thread::sleep(Duration::from_millis(10));
            }
            peaks
        });
        let started = Instant::now();
        let result = work();
        let time = started.elapsed();
        is_done.store(true, Ordering::Relaxed);
        let (footprint, resident, scratch) = watcher.join().unwrap();
        let usage = Usage {
            peak_footprint_mebibytes: footprint / 1024 / 1024,
            peak_resident_mebibytes: resident / 1024 / 1024,
            peak_scratch_mebibytes: scratch / 1024 / 1024,
            time,
        };
        (result, usage)
    })
}

/// Prints what work on a file of `file_bytes` used.
#[cfg(target_os = "macos")]
pub fn report(name: &str, file_bytes: u64, limits: Limits, usage: &Usage) {
    println!(
        "{name}: file {} MiB, engine memory {} MiB, helper {} MiB footprint and {} MiB resident, \
         {} MiB scratch, {:?}",
        file_bytes / 1024 / 1024,
        limits.memory_bytes / 1024 / 1024,
        usage.peak_footprint_mebibytes,
        usage.peak_resident_mebibytes,
        usage.peak_scratch_mebibytes,
        usage.time
    );
}
