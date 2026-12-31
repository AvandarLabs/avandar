#![forbid(unsafe_code)]

//! Cost of keeping a workspace of 100,000 rows up to date.
//!
//! Prints its measurements, so run it with `--nocapture` on an otherwise idle
//! computer. `Cargo.toml` optimizes the core and `SQLite` for tests, because the
//! limits are those of a shipped build.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::Path;
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, Instant};

use postgres::config::Host;
use postgres::{Client, Config, NoTls};
use serde_json::{Value, json};
use sync_core::pull::{self, PullRequestState, PullResponse, PullStep};
use sync_core::{Catalog, Change, Core, Operation, Read, Row, SyncError};
use tempfile::TempDir;
use uuid::Uuid;

#[path = "pull_capacity/computer.rs"]
mod computer;
#[path = "pull_capacity/measurements.rs"]
mod measurements;
#[path = "pull_capacity/server.rs"]
mod server;

use computer::Computer;
use measurements::Measurements;
use server::Server;

/// Each dataset also has one row of file settings. The rest are columns.
const DATASET_COUNT: i64 = 1_000;
const COLUMN_COUNT: i64 = 98_000;
const TOTAL_ROWS: i64 = 2 * DATASET_COUNT + COLUMN_COUNT;

const MAX_REQUEST_TIME: Duration = Duration::from_secs(4);
const MAX_UNCHANGED_TIME: Duration = Duration::from_secs(1);
/// Longest that one local read or save may take while a computer with a complete
/// copy pulls. An install of 100,000 rows holds the core for up to a second,
/// and a busy computer needs some room above that. This shows that the store
/// answers again soon, not that a window keeps painting: no window takes part.
const MAX_LOCAL_WAIT: Duration = Duration::from_secs(2);
/// The same during the first download, whose install takes up to twice as long
/// on a busy computer. Until it ends, a read has no rows to return.
const MAX_FIRST_DOWNLOAD_WAIT: Duration = Duration::from_secs(4);
const MEBIBYTE: usize = 1024 * 1024;

type Names = BTreeMap<(String, String), String>;

fn timed(work: impl FnOnce()) -> Duration {
    let started = Instant::now();
    work();
    started.elapsed()
}

/// Whether to stop the core before this request.
fn is_stopping_point(reply_count: usize) -> bool {
    const POINTS: [usize; 6] = [1, 2, 3, 5, 20, 90];
    POINTS.contains(&reply_count)
}

/// How busy the computer is, as `uptime` reports it.
fn read_load() -> String {
    let output = Command::new("uptime").output().expect("run `uptime`");
    String::from_utf8_lossy(&output.stdout).trim().to_owned()
}

fn assert_responsive(action: &str, longest: Duration, limit: Duration) {
    println!("longest {action} meanwhile: {} ms", longest.as_millis());
    assert!(
        longest < limit,
        "a {action} during the pull took {longest:?}"
    );
}

#[test]
fn a_workspace_of_100_000_rows_stays_within_the_limits() {
    let server = Server::create();
    let computer = Computer::new(&server);
    println!("{TOTAL_ROWS} rows in {DATASET_COUNT} datasets");

    let (first, heartbeat) = computer.with_heartbeat(|| {
        computer.pull(|reply_count| {
            if is_stopping_point(reply_count) {
                assert!(matches!(
                    computer.read_after_stopping_here(),
                    Err(SyncError::NotDownloaded)
                ));
            }
            server.rename_columns(50);
        })
    });
    first.report("empty computer, 50 rows written before each request");
    assert_responsive("read", heartbeat, MAX_FIRST_DOWNLOAD_WAIT);
    assert!(first.sent_bytes <= 64 * MEBIBYTE, "{}", first.sent_bytes);
    assert_eq!(computer.read_names(), server.read_names());

    let unchanged: BTreeSet<Duration> = (0..5)
        .map(|_| {
            println!("{}", read_load());
            let started = Instant::now();
            let unchanged = computer.pull(|_| {});
            let elapsed = started.elapsed();
            assert_eq!((unchanged.request_count, unchanged.changed_rows), (1, 0));
            unchanged.report("unchanged");
            // Only tests open a PostgreSQL connection for each request. The API
            // that the app calls keeps its database connections open.
            let counted = elapsed.saturating_sub(unchanged.longest_connect);
            println!(
                "whole unchanged check: {} ms, without connecting {} ms",
                elapsed.as_millis(),
                counted.as_millis()
            );
            counted
        })
        .collect();
    println!("unchanged checks: {unchanged:?}");
    let slowest = unchanged.last().expect("five checks");
    assert!(
        *slowest < MAX_UNCHANGED_TIME,
        "an unchanged check took {slowest:?} without connecting"
    );

    server.rename_columns(3_000);
    let before = computer.read_names();
    let (changed, heartbeat) = computer.with_heartbeat(|| {
        computer.pull(|reply_count| {
            if reply_count > 0 {
                let stopped = computer.read_after_stopping_here().expect("complete copy");
                assert!(stopped == before, "a stopped pull left part of its rows");
                server.rename_columns(300);
            }
        })
    });
    changed.report("3,000 rows changed, 300 more before each request");
    assert_responsive("read", heartbeat, MAX_LOCAL_WAIT);
    let column_count = usize::try_from(COLUMN_COUNT).expect("count");
    assert_eq!(changed.listed_columns, column_count, "it lists every key");
    assert!(changed.request_count <= 10, "{}", changed.request_count);
    assert_eq!(computer.read_names(), server.read_names());

    let replaced = computer.replace_all();
    replaced.report("server restored from a backup");
    assert_responsive("read", replaced.read_wait, MAX_LOCAL_WAIT);
    assert_responsive("save", replaced.save_wait, MAX_LOCAL_WAIT);
    assert_eq!(computer.read_names(), server.read_names());
}
