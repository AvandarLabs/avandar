use std::collections::{BTreeMap, HashSet};

use serde_json::{Value, json};

use super::*;
use crate::bridge::adopt::AdoptContext;
use crate::bridge::projection::projection_map;
use crate::bridge::view::{canonical_view, difit_view};
use crate::difit::editor::{DifitEdit, refresh_thread_times};
use crate::github::content::PrContent;
use crate::protocol::threads::{
    Anchor, AnchorKind, AuthorRole, Category, Message, Side, Thread, ThreadState, ThreadsDoc,
};

const T0: &str = "2026-12-07T00:00:00Z";
const T1: &str = "2026-12-07T00:01:00Z";
const T2: &str = "2026-12-07T00:02:00Z";

fn message(id: &str, role: AuthorRole, body: &str, at: &str) -> Message {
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
        created_at: at.into(),
        updated_at: at.into(),
    }
}

fn thread(id: &str, messages: Vec<Message>) -> Thread {
    Thread {
        id: id.into(),
        anchor: Anchor {
            kind: AnchorKind::Line,
            file: Some(Some("a.rs".into())),
            side: Side::Right,
            start: Some(Some(3)),
            end: Some(Some(3)),
            commit: Some(None),
            snapshot: Some(None),
        },
        state: ThreadState::Open,
        outdated: false,
        category: Category::Finding,
        severity: None,
        messages,
    }
}

fn asked_and_answered() -> Thread {
    thread(
        "thr-1",
        vec![
            message("m1", AuthorRole::Human, "why?", T0),
            message("m2", AuthorRole::Agent, "because", T1),
        ],
    )
}

fn docs(threads: Vec<Thread>) -> ThreadsDoc {
    ThreadsDoc {
        version: 1,
        threads,
    }
}

fn in_difit(doc: &ThreadsDoc) -> Vec<Value> {
    projection_map(doc, &BTreeMap::new(), "jp", &PrContent::default())
        .into_values()
        .collect()
}

fn ctx() -> AdoptContext {
    AdoptContext {
        reviewer: "jp".into(),
        commit: None,
        agent_names: ["claude".into()].into(),
        now: T2.into(),
    }
}

/// Base, difit, and canonical as documents, so each test edits one side.
struct Case {
    base: ThreadsDoc,
    difit: Vec<Value>,
    canonical: ThreadsDoc,
    tombstones: HashSet<String>,
    hidden: HashSet<String>,
}

impl Case {
    fn agreed(doc: &ThreadsDoc) -> Self {
        Self {
            base: doc.clone(),
            difit: in_difit(doc),
            canonical: doc.clone(),
            tombstones: HashSet::new(),
            hidden: HashSet::new(),
        }
    }

    fn plan(&self) -> Plan {
        let hidden = |id: &str| self.hidden.contains(id);
        let none: HashSet<String> = HashSet::new();
        let base = canonical_view(&self.base, &none);
        let mut held = self.difit.clone();
        held.iter_mut().for_each(refresh_thread_times);
        let difit = difit_view(&held, &hidden, &none);
        let canonical = canonical_view(&self.canonical, &none);
        let projection = projection_map(
            &self.canonical,
            &BTreeMap::new(),
            "jp",
            &PrContent::default(),
        );
        plan(
            &ReconcileInput {
                base: &base,
                difit: &difit,
                canonical: &canonical,
                doc: &self.canonical,
                difit_threads: &held,
                projection: &projection,
                tombstones: &self.tombstones,
                hidden: &hidden,
            },
            &ctx(),
        )
    }
}

fn browser_message(id: &str, body: &str) -> Value {
    json!({"id": id, "body": body, "author": "User", "createdAt": T2, "updatedAt": T2})
}

#[test]
fn agreement_plans_nothing() {
    assert_eq!(
        Case::agreed(&docs(vec![asked_and_answered()])).plan(),
        Plan::default()
    );
}

#[test]
fn a_browser_thread_is_adopted() {
    let mut case = Case::agreed(&docs(vec![]));
    case.difit.push(
        json!({"id": "b1", "filePath": "a.rs", "position": {"side": "new", "line": 2},
                           "messages": [browser_message("b1", "new")]}),
    );
    let plan = case.plan();
    let [CanonicalChange::AdoptThread(adopted)] = plan.canonical.as_slice() else {
        panic!("{plan:?}");
    };
    assert_eq!(
        (adopted.id.as_str(), adopted.messages[0].author.as_str()),
        ("b1", "jp")
    );
    assert!(plan.difit.is_empty());
}

#[test]
fn a_browser_reply_is_appended() {
    let mut case = Case::agreed(&docs(vec![asked_and_answered()]));
    case.difit[0]["messages"]
        .as_array_mut()
        .unwrap()
        .push(browser_message("m3", "more"));
    let plan = case.plan();
    assert!(matches!(plan.canonical.as_slice(),
        [CanonicalChange::AppendMessage { thread_id, message }] if thread_id == "thr-1" && message.id == "m3"));
}

#[test]
fn a_browser_edit_updates_canonical() {
    let mut case = Case::agreed(&docs(vec![asked_and_answered()]));
    case.difit[0]["messages"][0]["body"] = json!("why not?");
    case.difit[0]["messages"][0]["updatedAt"] = json!(T2);
    assert_eq!(
        case.plan().canonical,
        vec![CanonicalChange::SetBody {
            message_id: "m1".into(),
            expected_body: "why?".into(),
            body: "why not?".into(),
            updated_at: T2.into(),
        }]
    );
}

#[test]
fn a_browser_resolve_resolves_canonical() {
    let mut case = Case::agreed(&docs(vec![asked_and_answered()]));
    case.difit.clear();
    assert_eq!(
        case.plan().canonical,
        vec![CanonicalChange::Resolve {
            thread_id: "thr-1".into()
        }]
    );
}

#[test]
fn a_browser_delete_of_a_human_reply_removes_and_tombstones_it() {
    let doc = docs(vec![thread(
        "thr-1",
        vec![
            message("m1", AuthorRole::Human, "a", T0),
            message("m2", AuthorRole::Human, "b", T1),
        ],
    )]);
    let mut case = Case::agreed(&doc);
    case.difit[0]["messages"].as_array_mut().unwrap().pop();
    let plan = case.plan();
    assert_eq!(
        plan.canonical,
        vec![CanonicalChange::RemoveMessage {
            message_id: "m2".into()
        }]
    );
    assert_eq!(plan.tombstones, vec!["m2".to_owned()]);
}

#[test]
fn a_browser_delete_of_an_agent_reply_is_reprojected() {
    let mut case = Case::agreed(&docs(vec![asked_and_answered()]));
    case.difit[0]["messages"].as_array_mut().unwrap().pop();
    let plan = case.plan();
    assert!(plan.canonical.is_empty());
    assert!(matches!(plan.difit.as_slice(),
        [DifitEdit::AddMessage { thread_id, message }] if thread_id == "thr-1" && message["id"] == "m2"));
}

#[test]
fn an_external_thread_or_reopen_is_pushed() {
    let mut case = Case::agreed(&docs(vec![]));
    case.canonical = docs(vec![asked_and_answered()]);
    assert!(
        matches!(case.plan().difit.as_slice(), [DifitEdit::AddThread(added)] if added["id"] == "thr-1")
    );
}

#[test]
fn an_external_reply_and_edit_are_pushed() {
    let mut case = Case::agreed(&docs(vec![asked_and_answered()]));
    case.canonical.threads[0].messages[1].body = "edited".into();
    case.canonical.threads[0].messages[1].updated_at = T2.into();
    case.canonical.threads[0]
        .messages
        .push(message("m3", AuthorRole::Agent, "follow-up", T2));
    let plan = case.plan();
    assert!(plan.canonical.is_empty());
    assert!(plan.difit.contains(&DifitEdit::SetBody {
        message_id: "m2".into(),
        body: "edited".into(),
        updated_at: T2.into(),
    }));
    assert!(plan.difit.iter().any(
        |edit| matches!(edit, DifitEdit::AddMessage { message, .. } if message["id"] == "m3")
    ));
}

#[test]
fn an_external_resolve_removes_the_thread_from_difit() {
    let mut case = Case::agreed(&docs(vec![asked_and_answered()]));
    case.canonical.threads[0].state = ThreadState::Resolved;
    let plan = case.plan();
    assert!(plan.canonical.is_empty());
    assert_eq!(
        plan.difit,
        vec![DifitEdit::Remove {
            message_id: "m1".into()
        }]
    );
}

#[test]
fn an_external_delete_removes_from_difit_and_tombstones() {
    let doc = docs(vec![asked_and_answered()]);
    let mut reply_gone = Case::agreed(&doc);
    reply_gone.canonical.threads[0].messages.pop();
    let plan = reply_gone.plan();
    assert_eq!(
        plan.difit,
        vec![DifitEdit::RemoveMessage {
            message_id: "m2".into(),
            canonical_root: Some("m1".into()),
        }]
    );
    assert_eq!(plan.tombstones, vec!["m2".to_owned()]);
    let mut thread_gone = Case::agreed(&doc);
    thread_gone.canonical.threads.clear();
    let plan = thread_gone.plan();
    assert_eq!(
        plan.difit,
        vec![DifitEdit::Remove {
            message_id: "m1".into()
        }]
    );
    assert_eq!(plan.tombstones, vec!["m1".to_owned(), "m2".to_owned()]);
}

#[test]
fn a_stale_save_never_reopens_a_thread_or_resurrects_a_message() {
    let doc = docs(vec![asked_and_answered()]);
    let mut resolved = doc.clone();
    resolved.threads[0].state = ThreadState::Resolved;
    let reopen = Case {
        base: docs(vec![]),
        difit: in_difit(&doc),
        canonical: resolved,
        tombstones: HashSet::new(),
        hidden: HashSet::new(),
    };
    let plan = reopen.plan();
    assert!(plan.canonical.is_empty(), "never reopened");
    assert_eq!(
        plan.difit,
        vec![DifitEdit::Remove {
            message_id: "m1".into()
        }]
    );

    let mut resurrect = Case::agreed(&doc);
    resurrect.canonical.threads[0].messages.pop();
    resurrect.base = resurrect.canonical.clone();
    resurrect.tombstones.insert("m2".into());
    let plan = resurrect.plan();
    assert!(plan.canonical.is_empty(), "never re-adopted");
    assert_eq!(
        plan.difit,
        vec![DifitEdit::RemoveMessage {
            message_id: "m2".into(),
            canonical_root: Some("m1".into()),
        }]
    );
}

#[test]
fn a_same_message_conflict_takes_the_newer_and_a_tie_goes_to_canonical() {
    let doc = docs(vec![asked_and_answered()]);
    let edited = |difit_at: &str, canonical_at: &str| {
        let mut case = Case::agreed(&doc);
        case.difit[0]["messages"][0]["body"] = json!("browser");
        case.difit[0]["messages"][0]["updatedAt"] = json!(difit_at);
        case.canonical.threads[0].messages[0].body = "skill".into();
        case.canonical.threads[0].messages[0].updated_at = canonical_at.into();
        case.plan()
    };
    assert!(
        matches!(edited(T2, T1).canonical.as_slice(), [CanonicalChange::SetBody { body, .. }] if body == "browser")
    );
    assert!(
        matches!(edited(T1, T2).difit.as_slice(), [DifitEdit::SetBody { body, .. }] if body == "skill")
    );
    let offset_conflict = edited("2026-12-07T02:10:00+02:00", "2026-12-07T00:20:00Z");
    assert!(offset_conflict.canonical.is_empty());
    assert!(matches!(offset_conflict.difit.as_slice(),
        [DifitEdit::SetBody { body, .. }] if body == "skill"));
    let tie = edited(T2, T2);
    assert!(tie.canonical.is_empty());
    assert!(matches!(tie.difit.as_slice(), [DifitEdit::SetBody { body, .. }] if body == "skill"));
}

#[test]
fn an_agent_body_edited_in_difit_is_reverted() {
    let mut case = Case::agreed(&docs(vec![asked_and_answered()]));
    case.difit[0]["messages"][1]["body"] = json!("tampered");
    case.difit[0]["messages"][1]["updatedAt"] = json!(T2);
    let plan = case.plan();
    assert!(plan.canonical.is_empty());
    assert_eq!(
        plan.difit,
        vec![DifitEdit::SetBody {
            message_id: "m2".into(),
            body: "because".into(),
            updated_at: T1.into(),
        }]
    );
}

#[test]
fn pr_comments_are_never_adopted() {
    let mut case = Case::agreed(&docs(vec![asked_and_answered()]));
    case.difit.push(
        json!({"id": "gh-1", "filePath": "a.rs", "position": {"side": "new", "line": 9},
                           "messages": [browser_message("gh-1", "pr")]}),
    );
    case.difit[0]["messages"]
        .as_array_mut()
        .unwrap()
        .push(browser_message("pr-reply", "to the PR"));
    case.hidden = ["gh-1".into(), "pr-reply".into()].into();
    assert_eq!(case.plan(), Plan::default());
}
