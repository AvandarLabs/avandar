//! Tests for [`super`] (the bridge driver) against a fake difit that merges
//! exactly like difit 5.0.8's `POST /api/comments`.

use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::{Value, json};

use super::*;
use crate::bridge::difit_api::SaveAcknowledgment;
use crate::bridge::difit_shape::messages;
use crate::git_watcher::SignatureSource;
use crate::protocol::lock::{self, LockOptions};
use crate::protocol::store::{ReadOutcome, read_doc, update_doc};
use crate::protocol::threads::{
    Anchor, AnchorKind, AuthorRole, Category, Message, Severity, Side, Thread, ThreadState,
    ThreadsDoc,
};

const SHA: &str = "194f6de1e0a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6";

#[derive(Default)]
struct FakeState {
    version: i64,
    threads: Vec<Value>,
    fail_saves: bool,
    merge_next_save: bool,
    lose_next_save_response: bool,
    clear_before_next_save: bool,
    saves: usize,
    diff: Option<Vec<u8>>,
}

#[derive(Clone, Default)]
struct FakeDifit(Arc<Mutex<FakeState>>);

impl DifitComments for FakeDifit {
    fn fetch(&self) -> Option<DifitSnapshot> {
        let state = self.0.lock().unwrap();
        Some(DifitSnapshot {
            selection_revision: 0,
            version: state.version,
            threads: state.threads.clone(),
        })
    }

    fn save(&self, threads: &[Value], base_version: i64) -> anyhow::Result<SaveAcknowledgment> {
        let mut state = self.0.lock().unwrap();
        anyhow::ensure!(!state.fail_saves, "difit is down");
        state.saves += 1;
        if std::mem::take(&mut state.clear_before_next_save) {
            state.threads.clear();
            state.version += 1;
        }
        let matching = base_version == state.version && !std::mem::take(&mut state.merge_next_save);
        let next = if matching {
            threads.to_vec()
        } else {
            merge_like_difit(&state.threads, threads)
        };
        if next != state.threads {
            state.threads = next;
            state.version += 1;
        }
        anyhow::ensure!(
            !std::mem::take(&mut state.lose_next_save_response),
            "response lost after commit"
        );
        Ok(SaveAcknowledgment {
            snapshot: DifitSnapshot {
                selection_revision: 0,
                threads: state.threads.clone(),
                version: state.version,
            },
            merged: !matching,
        })
    }

    fn diff(&self, _query: &str) -> Option<Vec<u8>> {
        self.0.lock().unwrap().diff.clone()
    }
}

impl FakeDifit {
    fn browser_save(&self, change: impl FnOnce(&mut Vec<Value>)) {
        let snapshot = self.fetch().unwrap();
        let mut threads = snapshot.threads;
        change(&mut threads);
        self.save(&threads, snapshot.version).unwrap();
    }

    fn restart(&self) {
        let mut state = self.0.lock().unwrap();
        state.version = 0;
        state.threads.clear();
    }

    fn threads(&self) -> Vec<Value> {
        self.0.lock().unwrap().threads.clone()
    }
}

/// difit 5.0.8 `mergeCommentThreads`: match by id, keep the newer `updatedAt`
/// per message (incoming wins a tie), append new entries, never delete.
fn merge_like_difit(existing: &[Value], incoming: &[Value]) -> Vec<Value> {
    let mut merged = existing.to_vec();
    for thread in incoming {
        let Some(held) = merged.iter_mut().find(|held| held["id"] == thread["id"]) else {
            merged.push(thread.clone());
            continue;
        };
        for message in messages(thread) {
            let list = held["messages"].as_array_mut().unwrap();
            match list.iter_mut().find(|known| known["id"] == message["id"]) {
                None => list.push(message.clone()),
                Some(known) if message["updatedAt"].as_str() >= known["updatedAt"].as_str() => {
                    *known = message.clone();
                }
                Some(_) => {}
            }
        }
    }
    merged
}

fn quick() -> LockOptions {
    LockOptions {
        timeout: Duration::from_millis(100),
        stale_after: Duration::from_secs(30),
    }
}

fn message(id: &str, role: AuthorRole, body: &str) -> Message {
    let author = if role == AuthorRole::Human {
        "jp"
    } else {
        "claude"
    };
    Message {
        id: id.into(),
        author: author.into(),
        author_role: role,
        body: body.into(),
        created_at: "2026-12-07T00:00:00Z".into(),
        updated_at: "2026-12-07T00:00:00Z".into(),
    }
}

fn finding(id: &str, messages: Vec<Message>) -> Thread {
    Thread {
        id: id.into(),
        anchor: Anchor {
            kind: AnchorKind::Line,
            file: Some(Some("a.rs".into())),
            side: Side::Right,
            start: Some(Some(3)),
            end: Some(Some(3)),
            commit: Some(Some(SHA.into())),
            snapshot: Some(None),
        },
        state: ThreadState::Open,
        outdated: false,
        category: Category::Finding,
        severity: Some(Some(Severity::High)),
        messages,
    }
}

fn browser_message(id: &str, body: &str, at: &str) -> Value {
    json!({"id": id, "body": body, "author": "User", "createdAt": at, "updatedAt": at})
}

struct Rig {
    _dir: tempfile::TempDir,
    path: PathBuf,
    difit: FakeDifit,
    live: BridgeLive,
    sync: BridgeSync,
}

fn rig() -> Rig {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("threads.json");
    let difit = FakeDifit::default();
    let live = BridgeLive::default();
    let config = BridgeConfig {
        threads_path: Some(path.clone()),
        guide_path: dir.path().join("guide.json"),
        reviewer: "jp".into(),
        lock: quick(),
        commit: Box::new(|| Some(SHA.to_owned())),
        signature: SignatureSource::fixed(Some("sig".into())),
        live: live.clone(),
    };
    let sync = BridgeSync::new(config, Box::new(difit.clone()));
    Rig {
        _dir: dir,
        path,
        difit,
        live,
        sync,
    }
}

impl Rig {
    fn write(&self, change: impl FnOnce(&mut ThreadsDoc)) {
        update_doc::<ThreadsDoc, ()>(&self.path, &quick(), change).unwrap();
    }

    fn canonical(&self) -> ThreadsDoc {
        match read_doc::<ThreadsDoc>(&self.path) {
            ReadOutcome::Valid { doc, .. } => doc,
            ReadOutcome::Missing => ThreadsDoc::empty(),
            other => panic!("{other:?}"),
        }
    }

    fn step_hiding(&mut self, hidden: &HashSet<String>) {
        let snapshot = self.difit.fetch().unwrap();
        let hide = |id: &str| hidden.contains(id);
        if self.sync.needs_seed(&snapshot) {
            self.sync.seed(&snapshot, &PrContent::default());
        } else {
            self.sync.tick(&snapshot, &hide, &PrContent::default());
        }
    }

    fn step(&mut self) {
        self.step_hiding(&HashSet::new());
    }
}

fn asked_and_answered() -> Thread {
    finding(
        "thr-1",
        vec![
            message("msg-1", AuthorRole::Human, "why?"),
            message("msg-2", AuthorRole::Agent, "because"),
        ],
    )
}

#[test]
fn a_seed_pushes_open_threads_with_distinct_thread_and_message_ids() {
    let mut rig = rig();
    rig.write(|doc| {
        doc.threads.push(asked_and_answered());
        let mut resolved = finding("thr-2", vec![message("msg-9", AuthorRole::Human, "old")]);
        resolved.state = ThreadState::Resolved;
        doc.threads.push(resolved);
    });
    rig.step();
    let held = rig.difit.threads();
    assert_eq!(held.len(), 1);
    assert_eq!(
        (
            held[0]["id"].as_str(),
            held[0]["messages"][0]["id"].as_str()
        ),
        (Some("thr-1"), Some("msg-1"))
    );
}

#[test]
fn browser_changes_land_with_canonical_metadata_preserved() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.difit.browser_save(|threads| {
        threads[0]["messages"].as_array_mut().unwrap().push(browser_message("msg-3", "and then?", "2026-12-07T01:00:00.000Z"));
        threads.push(json!({"id": "b1", "filePath": "a.rs", "position": {"side": "new", "line": 7},
                            "messages": [browser_message("b1", "new thread", "2026-12-07T01:00:00.000Z")]}));
    });
    rig.step();
    let doc = rig.canonical();
    let first = doc.thread("thr-1").unwrap();
    assert_eq!(
        (first.category, first.severity),
        (Category::Finding, Some(Some(Severity::High)))
    );
    assert_eq!(first.anchor.commit, Some(Some(SHA.to_owned())));
    assert_eq!(first.messages[2].id, "msg-3");
    assert_eq!(first.messages[2].author, "jp");
    let adopted = doc.thread("b1").unwrap();
    assert_eq!(
        (adopted.category, adopted.anchor.commit.clone()),
        (Category::Comment, Some(Some(SHA.to_owned())))
    );
}

#[test]
fn a_browser_resolve_and_a_human_reply_delete_land_canonically() {
    let mut rig = rig();
    rig.write(|doc| {
        doc.threads.push(finding(
            "thr-1",
            vec![
                message("m1", AuthorRole::Human, "a"),
                message("m2", AuthorRole::Human, "b"),
            ],
        ));
        doc.threads.push(finding(
            "thr-2",
            vec![message("m9", AuthorRole::Human, "c")],
        ));
    });
    rig.step();
    rig.step();
    rig.difit.browser_save(|threads| {
        threads[0]["messages"].as_array_mut().unwrap().pop();
        threads.retain(|thread| thread["id"] != "thr-2");
    });
    rig.step();
    let doc = rig.canonical();
    assert_eq!(doc.thread("thr-1").unwrap().messages.len(), 1);
    assert_eq!(doc.thread("thr-2").unwrap().state, ThreadState::Resolved);
}

#[test]
fn an_external_write_reaches_difit_and_is_never_written_back() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    rig.write(|doc| {
        doc.threads[0]
            .messages
            .push(message("msg-3", AuthorRole::Agent, "more"));
    });
    let before = std::fs::read(&rig.path).unwrap();
    rig.step();
    assert_eq!(
        std::fs::read(&rig.path).unwrap(),
        before,
        "the bridge never rewrites an external write"
    );
    assert_eq!(
        rig.difit.threads()[0]["messages"].as_array().unwrap().len(),
        3
    );
}

#[test]
fn stale_base_version_drops_a_removal_until_the_next_tick() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    rig.write(|doc| {
        doc.threads[0].messages.pop();
    });
    let stale = rig.difit.fetch().unwrap();
    rig.difit.browser_save(|threads| {
        threads[0]["messages"]
            .as_array_mut()
            .unwrap()
            .push(browser_message("msg-3", "late", "2026-12-07T02:00:00.000Z"));
    });
    rig.sync
        .tick(&stale, &|_: &str| false, &PrContent::default());
    let ids = |rig: &Rig| -> Vec<String> {
        messages(&rig.difit.threads()[0])
            .iter()
            .map(|m| m["id"].as_str().unwrap().to_owned())
            .collect()
    };
    assert_eq!(
        ids(&rig),
        ["msg-1", "msg-2", "msg-3"],
        "the stale push merged: removal dropped, browser save kept"
    );
    rig.step();
    assert_eq!(
        ids(&rig),
        ["msg-1", "msg-3"],
        "the removal is planned again and lands"
    );
    let canonical: Vec<_> = rig.canonical().threads[0]
        .messages
        .iter()
        .map(|m| m.id.clone())
        .collect();
    assert_eq!(canonical, ["msg-1", "msg-3"]);
}

#[path = "sync_recovery_tests.rs"]
mod recovery;
