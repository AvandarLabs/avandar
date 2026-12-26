//! The review protocol lock across processes: this test binary re-executes
//! itself as several writers that each append threads under the lock, and
//! nothing may be lost.

use std::path::Path;
use std::process::Command;
use std::time::Duration;

use dif::protocol::lock::LockOptions;
use dif::protocol::store::{ReadOutcome, read_doc, update_doc};
use dif::protocol::threads::ThreadsDoc;

const DIR_VAR: &str = "DIF_LOCK_TEST_DIR";
const WRITER_VAR: &str = "DIF_LOCK_TEST_WRITER";
const WRITERS: usize = 4;
const APPENDS_PER_WRITER: usize = 15;

fn thread_json(id: &str) -> serde_json::Value {
    serde_json::json!({
        "id": id,
        "anchor": {"kind": "diff", "file": null, "side": "RIGHT", "start": null, "end": null},
        "state": "open", "outdated": false, "category": "comment",
        "messages": [{"id": format!("{id}-m"), "author": "w", "authorRole": "human",
                      "body": "b", "createdAt": "2026-12-07T00:00:00Z",
                      "updatedAt": "2026-12-07T00:00:00Z"}]
    })
}

/// Runs only as a child of `concurrent_writers_lose_nothing`.
#[test]
fn lock_writer_child() {
    let (Ok(dir), Ok(writer)) = (std::env::var(DIR_VAR), std::env::var(WRITER_VAR)) else {
        return;
    };
    let path = Path::new(&dir).join("threads.json");
    // This test checks durable writes across processes. One busy writer can
    // acquire several consecutive turns while the others are in backoff.
    let contention = LockOptions {
        timeout: Duration::from_secs(30),
        ..LockOptions::default()
    };
    for index in 0..APPENDS_PER_WRITER {
        let thread = serde_json::from_value(thread_json(&format!("w{writer}-{index}"))).unwrap();
        update_doc::<ThreadsDoc, ()>(&path, &contention, |doc| {
            doc.threads.push(thread);
        })
        .expect("locked append");
    }
}

#[test]
fn concurrent_writers_lose_nothing() {
    let dir = tempfile::tempdir().unwrap();
    let exe = std::env::current_exe().unwrap();
    let mut children: Vec<_> = (0..WRITERS)
        .map(|writer| {
            Command::new(&exe)
                .args(["lock_writer_child", "--exact", "--test-threads=1"])
                .env(DIR_VAR, dir.path())
                .env(WRITER_VAR, writer.to_string())
                .spawn()
                .unwrap()
        })
        .collect();
    let statuses: Vec<_> = children
        .iter_mut()
        .map(|child| child.wait().unwrap())
        .collect();
    assert!(
        statuses.iter().all(std::process::ExitStatus::success),
        "{statuses:?}"
    );
    let ReadOutcome::Valid { doc, .. } = read_doc::<ThreadsDoc>(&dir.path().join("threads.json"))
    else {
        panic!("threads.json unreadable after concurrent writes");
    };
    assert_eq!(doc.threads.len(), WRITERS * APPENDS_PER_WRITER);
    let leftovers: Vec<_> = std::fs::read_dir(dir.path())
        .unwrap()
        .flatten()
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .filter(|name| name != "threads.json")
        .collect();
    assert!(leftovers.is_empty(), "{leftovers:?}");
}
