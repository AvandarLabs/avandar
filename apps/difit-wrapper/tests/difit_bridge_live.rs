//! The threads bridge against a real difit 5.0.8: seeding, external writes,
//! browser saves with baseVersion, Resolve, reseeding a restarted difit, and
//! a stale push. Skips when git or difit is absent.

mod support;

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::process::Command;

use dif::bridge::difit_api::{DifitComments, DifitHttp};
use dif::bridge::live::BridgeLive;
use dif::bridge::sync::{BridgeConfig, BridgeSync};
use dif::comparison::ComparisonKey;
use dif::difit::server;
use dif::git_watcher::SignatureSource;
use dif::github::content::PrContent;
use dif::protocol::fs_secure::write_atomic;
use dif::protocol::lock::LockOptions;
use dif::protocol::store::{ReadOutcome, read_doc, update_doc};
use dif::protocol::threads::{Category, Severity, ThreadState, ThreadsDoc};
use dif::pty_pane::PtyPane;
use serde_json::{Value, json};

const SHA: &str = "194f6de1e0a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6";

fn git(repo: &Path, args: &[&str]) {
    assert!(
        Command::new("git")
            .args(args)
            .current_dir(repo)
            .status()
            .unwrap()
            .success(),
        "git {args:?}"
    );
}

struct Live {
    _tmp: tempfile::TempDir,
    repo: PathBuf,
    threads: PathBuf,
    port: u16,
    difit: PtyPane,
    sync: BridgeSync,
}

fn seed_doc() -> Value {
    json!({"version": 1, "threads": [{
        "id": "thr-1",
        "anchor": {"kind": "line", "file": "file.txt", "side": "RIGHT", "start": 2, "end": 2, "commit": SHA, "snapshot": null},
        "state": "open", "outdated": false, "category": "finding", "severity": "high",
        "messages": [
            {"id": "msg-1", "author": "jp", "authorRole": "human", "body": "why?",
             "createdAt": "2026-12-07T00:00:00Z", "updatedAt": "2026-12-07T00:00:00Z"},
            {"id": "msg-2", "author": "claude", "authorRole": "agent", "body": "because",
             "createdAt": "2026-12-07T00:01:00Z", "updatedAt": "2026-12-07T00:01:00Z"}]}]})
}

fn start() -> Option<Live> {
    if !support::have("git", "--version") || !support::have("difit", "--version") {
        eprintln!("SKIP: git or difit not available");
        return None;
    }
    let tmp = tempfile::tempdir().unwrap();
    let repo = tmp.path().join("repo");
    std::fs::create_dir(&repo).unwrap();
    git(&repo, &["init", "-q"]);
    git(&repo, &["config", "user.email", "t@t.test"]);
    git(&repo, &["config", "user.name", "Test"]);
    std::fs::write(repo.join("file.txt"), "line one\n").unwrap();
    git(&repo, &["add", "."]);
    git(&repo, &["commit", "-q", "-m", "init"]);
    std::fs::write(repo.join("file.txt"), "line one\nline two\n").unwrap();
    let threads = tmp.path().join("threads.json");
    std::fs::write(&threads, serde_json::to_vec_pretty(&seed_doc()).unwrap()).unwrap();
    let port = server::pick_port(support::free_port());
    let difit = server::spawn(
        &repo,
        &ComparisonKey::Uncommitted,
        port,
        "127.0.0.1",
        false,
        24,
        80,
    )
    .unwrap();
    assert!(
        server::wait_until_ready(port, 75),
        "difit never became ready"
    );
    let sync = bridge(&threads, port);
    Some(Live {
        _tmp: tmp,
        repo,
        threads,
        port,
        difit,
        sync,
    })
}

fn bridge(threads: &Path, port: u16) -> BridgeSync {
    BridgeSync::new(
        BridgeConfig {
            threads_path: Some(threads.to_path_buf()),
            guide_path: threads.with_file_name("guide.json"),
            reviewer: "jp".into(),
            lock: LockOptions::default(),
            commit: Box::new(|| None),
            signature: SignatureSource::fixed(Some("live".into())),
            live: BridgeLive::default(),
        },
        Box::new(DifitHttp {
            port,
            live: BridgeLive::default(),
        }),
    )
}

impl Live {
    fn http(&self) -> DifitHttp {
        DifitHttp {
            port: self.port,
            live: BridgeLive::default(),
        }
    }

    fn step(&mut self) {
        let snapshot = self.http().fetch().expect("difit answers");
        if self.sync.needs_seed(&snapshot) {
            self.sync.seed(&snapshot, &PrContent::default());
        } else {
            self.sync
                .tick(&snapshot, &|_: &str| false, &PrContent::default());
        }
    }

    fn settle(&mut self) {
        for _ in 0..3 {
            self.step();
        }
    }

    fn browser_save(&self, change: impl FnOnce(&mut Vec<Value>)) {
        let snapshot = self.http().fetch().unwrap();
        let mut threads = snapshot.threads;
        change(&mut threads);
        self.http().save(&threads, snapshot.version).unwrap();
    }

    fn difit_threads(&self) -> Vec<Value> {
        self.http().fetch().unwrap().threads
    }

    fn canonical(&self) -> ThreadsDoc {
        let ReadOutcome::Valid { doc, .. } = read_doc::<ThreadsDoc>(&self.threads) else {
            panic!("threads.json unreadable")
        };
        doc
    }
}

fn message_ids(thread: &Value) -> Vec<String> {
    thread["messages"]
        .as_array()
        .unwrap()
        .iter()
        .map(|m| m["id"].as_str().unwrap().to_owned())
        .collect()
}

fn browser_message(id: &str, body: &str) -> Value {
    json!({"id": id, "body": body, "author": "User", "createdAt": "2026-12-07T05:00:00.000Z", "updatedAt": "2026-12-07T05:00:00.000Z"})
}

#[test]
fn seeding_keeps_distinct_thread_and_message_ids() {
    let Some(mut live) = start() else { return };
    live.settle();
    let held = live.difit_threads();
    assert_eq!(held[0]["id"], "thr-1");
    assert_eq!(message_ids(&held[0]), ["msg-1", "msg-2"]);
    assert_eq!(held[0]["messages"][0]["author"], "User");
}

#[test]
fn an_external_write_reaches_difit_while_a_browser_save_is_kept() {
    let Some(mut live) = start() else { return };
    live.settle();
    update_doc::<ThreadsDoc, ()>(&live.threads, &LockOptions::default(), |doc| {
        let mut reply = doc.threads[0].messages[1].clone();
        reply.id = "msg-3".into();
        reply.body = "via the store".into();
        doc.threads[0].messages.push(reply);
    })
    .unwrap();
    live.browser_save(|threads| threads.push(json!({"id": "b1", "filePath": "file.txt",
        "position": {"side": "new", "line": 1}, "messages": [browser_message("b1", "browser thread")]})));
    live.settle();
    let mut raw = live.canonical();
    let mut extra = raw.threads[0].clone();
    extra.id = "thr-raw".into();
    extra.messages.truncate(1);
    extra.messages[0].id = "msg-raw".into();
    raw.threads.push(extra);
    write_atomic(
        &live.threads,
        &dif::protocol::json_format::to_pretty_bytes(&raw).unwrap(),
    )
    .unwrap();
    live.settle();
    let held = live.difit_threads();
    let ids: HashSet<_> = held
        .iter()
        .map(|thread| thread["id"].as_str().unwrap().to_owned())
        .collect();
    assert!(ids.contains("b1") && ids.contains("thr-raw"), "{ids:?}");
    assert!(message_ids(&held[0]).contains(&"msg-3".to_owned()));
    assert!(
        live.canonical().thread("b1").is_some(),
        "the browser save landed in threads.json"
    );
}

#[test]
fn a_browser_save_lands_with_metadata_and_ids_preserved() {
    let Some(mut live) = start() else { return };
    live.settle();
    live.browser_save(|threads| {
        threads[0]["messages"]
            .as_array_mut()
            .unwrap()
            .push(browser_message("msg-b", "follow-up"));
    });
    live.settle();
    let thread = live.canonical().thread("thr-1").cloned().unwrap();
    assert_eq!(
        (thread.category, thread.severity),
        (Category::Finding, Some(Some(Severity::High)))
    );
    assert_eq!(thread.anchor.commit, Some(Some(SHA.to_owned())));
    assert_eq!(thread.messages.last().unwrap().id, "msg-b");
    assert_eq!(thread.messages.last().unwrap().author, "jp");
}

#[test]
fn a_browser_resolve_sets_resolved() {
    let Some(mut live) = start() else { return };
    live.settle();
    live.browser_save(Vec::clear);
    live.settle();
    assert_eq!(live.canonical().threads[0].state, ThreadState::Resolved);
    assert!(live.difit_threads().is_empty(), "never reopened");
}

#[test]
fn a_restarted_difit_is_reseeded_from_threads_json() {
    let Some(mut live) = start() else { return };
    live.settle();
    live.difit.kill_child();
    assert!(server::wait_until_port_free(live.port, 100));
    let command = server::build_command(
        &live.repo,
        &ComparisonKey::Uncommitted,
        live.port,
        "127.0.0.1",
        false,
    );
    live.difit
        .respawn_shell_command_with_env(&command, &[], &live.repo)
        .unwrap();
    assert!(server::wait_until_ready(live.port, 75));
    live.settle();
    assert_eq!(live.difit_threads()[0]["id"], "thr-1");
    assert_eq!(live.canonical().threads[0].state, ThreadState::Open);
}

#[test]
fn a_stale_push_keeps_the_browser_save_and_retries_the_removal() {
    let Some(mut live) = start() else { return };
    live.settle();
    update_doc::<ThreadsDoc, ()>(&live.threads, &LockOptions::default(), |doc| {
        doc.threads[0].messages.pop();
    })
    .unwrap();
    let stale = live.http().fetch().unwrap();
    live.browser_save(|threads| {
        threads[0]["messages"]
            .as_array_mut()
            .unwrap()
            .push(browser_message("msg-late", "late"));
    });
    live.sync
        .tick(&stale, &|_: &str| false, &PrContent::default());
    assert!(
        message_ids(&live.difit_threads()[0]).contains(&"msg-2".to_owned()),
        "difit merged the stale push"
    );
    live.settle();
    let ids = message_ids(&live.difit_threads()[0]);
    assert!(
        !ids.contains(&"msg-2".to_owned()) && ids.contains(&"msg-late".to_owned()),
        "{ids:?}"
    );
    assert!(
        live.canonical().threads[0]
            .messages
            .iter()
            .any(|m| m.id == "msg-late")
    );
}
