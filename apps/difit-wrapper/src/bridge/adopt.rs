//! difit threads and messages adopted into canonical v1 form.
//!
//! Keep ids and timestamps, map `User` to the reviewer handle, and the canonical
//! defaults (`comment`, open, not outdated, no severity) for new threads.

use std::collections::HashSet;

use serde_json::Value;

use super::difit_shape::{message_id, messages, thread_id};
use super::projection::DIFIT_REVIEWER_AUTHOR;
use crate::protocol::threads::{
    Anchor, AnchorKind, AuthorRole, Category, Message, Side, Thread, ThreadState, ThreadsDoc,
};

/// What adoption needs besides difit's JSON.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AdoptContext {
    /// The reviewer handle `User` maps to.
    pub reviewer: String,
    /// `git rev-parse HEAD` for a base-ref comparison, `None` for `.`,
    /// `working`, and `staged`.
    pub commit: Option<String>,
    /// Authors the file already uses with `authorRole: "agent"`.
    pub agent_names: HashSet<String>,
    /// The timestamp for a message difit gave none.
    pub now: String,
}

/// Every author the document uses with `authorRole: "agent"`.
#[must_use]
pub fn agent_names(doc: &ThreadsDoc) -> HashSet<String> {
    doc.threads
        .iter()
        .flat_map(|thread| thread.messages.iter())
        .filter(|message| message.author_role == AuthorRole::Agent)
        .map(|message| message.author.clone())
        .collect()
}

/// One difit message as canonical, or `None` without an id or body.
#[must_use]
pub fn adopt_message(raw: &Value, ctx: &AdoptContext) -> Option<Message> {
    let id = message_id(raw)?.to_owned();
    let body = raw["body"].as_str()?.to_owned();
    let author = raw["author"].as_str().unwrap_or_default();
    let (author, author_role) = if author == DIFIT_REVIEWER_AUTHOR {
        (ctx.reviewer.clone(), AuthorRole::Human)
    } else if ctx.agent_names.contains(author) {
        (author.to_owned(), AuthorRole::Agent)
    } else {
        (author.to_owned(), AuthorRole::Human)
    };
    let created_at = non_empty(raw["createdAt"].as_str())
        .unwrap_or(ctx.now.as_str())
        .to_owned();
    let updated_at =
        non_empty(raw["updatedAt"].as_str()).map_or_else(|| created_at.clone(), ToOwned::to_owned);
    Some(Message {
        id,
        author,
        author_role,
        body,
        created_at,
        updated_at,
    })
}

/// A browser-created difit thread as a new canonical thread, keeping only
/// messages `keep` accepts (PR comments are never adopted).
#[must_use]
pub fn adopt_thread(
    raw: &Value,
    keep: impl Fn(&str) -> bool,
    ctx: &AdoptContext,
) -> Option<Thread> {
    let id = thread_id(raw)?.to_owned();
    let anchor = anchor_from_difit(raw, ctx.commit.clone())?;
    let adopted: Vec<Message> = messages(raw)
        .iter()
        .filter(|message| message_id(message).is_some_and(&keep))
        .filter_map(|message| adopt_message(message, ctx))
        .collect();
    if adopted.is_empty() {
        return None;
    }
    Some(Thread {
        id,
        anchor,
        state: ThreadState::Open,
        outdated: false,
        category: Category::Comment,
        severity: None,
        messages: adopted,
    })
}

fn anchor_from_difit(raw: &Value, commit: Option<String>) -> Option<Anchor> {
    let file = non_empty(raw["filePath"].as_str())?.to_owned();
    let side = if raw["position"]["side"].as_str() == Some("old") {
        Side::Left
    } else {
        Side::Right
    };
    let (kind, start, end) = line_bounds(&raw["position"]["line"])?;
    let snapshot = non_empty(raw["codeSnapshot"]["content"].as_str()).map(ToOwned::to_owned);
    Some(Anchor {
        kind,
        file: Some(Some(file)),
        side,
        start: Some(Some(start)),
        end: Some(Some(end)),
        commit: Some(commit),
        snapshot: Some(snapshot),
    })
}

fn line_bounds(line: &Value) -> Option<(AnchorKind, u64, u64)> {
    if let Some(number) = line.as_u64() {
        return Some((AnchorKind::Line, number, number));
    }
    let (start, end) = (line["start"].as_u64()?, line["end"].as_u64()?);
    match start.cmp(&end) {
        std::cmp::Ordering::Equal => Some((AnchorKind::Line, start, end)),
        std::cmp::Ordering::Less => Some((AnchorKind::Range, start, end)),
        std::cmp::Ordering::Greater => None,
    }
}

fn non_empty(value: Option<&str>) -> Option<&str> {
    value.filter(|text| !text.is_empty())
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::protocol::store::{ProtocolDoc, ReadOutcome, parse_doc};
    use crate::protocol::threads::{AnchorKind, Side, ThreadState};

    const SHA: &str = "194f6de1e0a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6";

    fn ctx(commit: Option<&str>) -> AdoptContext {
        AdoptContext {
            reviewer: "jp".to_owned(),
            commit: commit.map(ToOwned::to_owned),
            agent_names: ["claude".to_owned()].into(),
            now: "2026-12-07T09:00:00Z".to_owned(),
        }
    }

    fn browser_thread(line: &Value, snapshot: Option<&str>) -> Value {
        let mut thread = json!({
            "id": "Ab3dEf6hIj9kLm2n", "filePath": "src/a.rs", "createdAt": "2026-12-07T08:00:00.123Z",
            "updatedAt": "2026-12-07T08:00:00.123Z", "position": {"side": "new", "line": line},
            "messages": [{"id": "Ab3dEf6hIj9kLm2n", "body": "why?", "author": "User",
                          "createdAt": "2026-12-07T08:00:00.123Z", "updatedAt": "2026-12-07T08:00:00.123Z"}]
        });
        if let Some(content) = snapshot {
            thread["codeSnapshot"] = json!({"content": content, "language": "rust"});
        }
        thread
    }

    #[test]
    fn a_browser_thread_takes_the_canonical_defaults() {
        let thread = adopt_thread(
            &browser_thread(&json!(7), Some("x")),
            |_| true,
            &ctx(Some(SHA)),
        )
        .unwrap();
        assert_eq!(thread.id, "Ab3dEf6hIj9kLm2n");
        assert_eq!(thread.anchor.kind, AnchorKind::Line);
        assert_eq!(thread.anchor.side, Side::Right);
        assert_eq!(
            (thread.anchor.start, thread.anchor.end),
            (Some(Some(7)), Some(Some(7)))
        );
        assert_eq!(thread.anchor.commit, Some(Some(SHA.to_owned())));
        assert_eq!(thread.anchor.snapshot, Some(Some("x".to_owned())));
        assert_eq!(thread.state, ThreadState::Open);
        assert!(!thread.outdated);
        assert_eq!(thread.category, crate::protocol::threads::Category::Comment);
        assert_eq!(thread.severity, None);
        let message = &thread.messages[0];
        assert_eq!(
            (message.author.as_str(), message.author_role),
            ("jp", AuthorRole::Human)
        );
        assert_eq!(message.created_at, "2026-12-07T08:00:00.123Z");
    }

    #[test]
    fn ranges_sides_snapshots_and_worktree_commits_map_exactly() {
        let range = adopt_thread(
            &browser_thread(&json!({"start": 3, "end": 6}), Some("")),
            |_| true,
            &ctx(None),
        )
        .unwrap();
        assert_eq!(range.anchor.kind, AnchorKind::Range);
        assert_eq!(
            range.anchor.snapshot,
            Some(None),
            "an empty snapshot becomes null"
        );
        assert_eq!(
            range.anchor.commit,
            Some(None),
            "worktree scopes record no commit"
        );
        let same = adopt_thread(
            &browser_thread(&json!({"start": 4, "end": 4}), None),
            |_| true,
            &ctx(None),
        )
        .unwrap();
        assert_eq!(same.anchor.kind, AnchorKind::Line);
        let mut old_side = browser_thread(&json!(2), None);
        old_side["position"]["side"] = json!("old");
        assert_eq!(
            adopt_thread(&old_side, |_| true, &ctx(None))
                .unwrap()
                .anchor
                .side,
            Side::Left
        );
        assert!(
            adopt_thread(
                &browser_thread(&json!({"start": 6, "end": 3}), None),
                |_| true,
                &ctx(None)
            )
            .is_none()
        );
    }

    #[test]
    fn hidden_messages_are_dropped_and_a_fully_hidden_thread_is_not_adopted() {
        let mut thread = browser_thread(&json!(7), None);
        thread["messages"]
            .as_array_mut()
            .unwrap()
            .push(json!({"id": "pr-1", "body": "pr", "author": "User",
            "createdAt": "2026-12-07T08:01:00Z", "updatedAt": "2026-12-07T08:01:00Z"}));
        let adopted = adopt_thread(&thread, |id| id != "pr-1", &ctx(None)).unwrap();
        assert_eq!(adopted.messages.len(), 1);
        assert!(adopt_thread(&thread, |_| false, &ctx(None)).is_none());
    }

    #[test]
    fn other_authors_are_agents_only_when_the_file_already_says_so() {
        let agent = adopt_message(
            &json!({"id": "m", "body": "b", "author": "claude"}),
            &ctx(None),
        )
        .unwrap();
        assert_eq!(agent.author_role, AuthorRole::Agent);
        let human = adopt_message(
            &json!({"id": "m", "body": "b", "author": "alice"}),
            &ctx(None),
        )
        .unwrap();
        assert_eq!(human.author_role, AuthorRole::Human);
        assert_eq!(
            human.created_at, "2026-12-07T09:00:00Z",
            "missing timestamps take now"
        );
    }

    #[test]
    fn an_adopted_thread_is_a_valid_v1_document() {
        let thread = adopt_thread(
            &browser_thread(&json!(7), Some("x")),
            |_| true,
            &ctx(Some(SHA)),
        )
        .unwrap();
        let doc = ThreadsDoc {
            version: 1,
            threads: vec![thread],
        };
        let bytes = crate::protocol::json_format::to_pretty_bytes(&doc).unwrap();
        assert!(matches!(
            parse_doc::<ThreadsDoc>(bytes),
            ReadOutcome::Valid { .. }
        ));
        assert_eq!(<ThreadsDoc as ProtocolDoc>::empty().threads.len(), 0);
    }

    #[test]
    fn agent_names_come_from_agent_messages_in_the_file() {
        let mut doc = ThreadsDoc::empty();
        let mut thread =
            adopt_thread(&browser_thread(&json!(1), None), |_| true, &ctx(None)).unwrap();
        thread.messages[0].author = "codex".to_owned();
        thread.messages[0].author_role = AuthorRole::Agent;
        doc.threads.push(thread);
        assert_eq!(agent_names(&doc), ["codex".to_owned()].into());
    }
}
