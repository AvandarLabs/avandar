//! Canonical threads projected into difit's server shape.
//!
//! Only open threads project, and `file` and `diff` threads need a placement. The reviewer's own
//! human messages project as difit's `User` author, the only author the
//! browser lets them edit.

use std::collections::BTreeMap;

use serde_json::{Value, json};

use super::anchors::Placement;
use crate::github::content::{PrContent, replies_for};
use crate::protocol::threads::{AnchorKind, AuthorRole, Message, Side, Thread, ThreadsDoc};
use crate::protocol::timestamp::chronological_key;

/// The author difit's browser gives the reviewer's own comments.
pub const DIFIT_REVIEWER_AUTHOR: &str = "User";

/// One canonical message in difit's shape.
#[must_use]
pub fn project_message(message: &Message, reviewer: &str) -> Value {
    let author = if message.author_role == AuthorRole::Human && message.author == reviewer {
        DIFIT_REVIEWER_AUTHOR
    } else {
        message.author.as_str()
    };
    json!({
        "id": message.id,
        "body": message.body,
        "author": author,
        "createdAt": message.created_at,
        "updatedAt": message.updated_at,
    })
}

/// One open canonical thread (plus its PR replies) in difit's shape, or
/// `None` when it is resolved or cannot be placed.
#[must_use]
pub fn project_thread(
    thread: &Thread,
    placement: Option<&Placement>,
    reviewer: &str,
    pr_replies: &[&Value],
) -> Option<Value> {
    if !thread.is_open() {
        return None;
    }
    let (file_path, position) = position_for(thread, placement)?;
    let mut messages: Vec<Value> = thread
        .messages
        .iter()
        .map(|message| project_message(message, reviewer))
        .collect();
    insert_replies(&mut messages, pr_replies);
    let created_at = messages
        .first()
        .map_or(Value::Null, |first| first["createdAt"].clone());
    let updated_at = messages
        .iter()
        .filter_map(|message| message["updatedAt"].as_str())
        .max_by_key(|value| chronological_key(value))
        .map_or(Value::Null, |latest| json!(latest));
    let mut projected = json!({
        "id": thread.id,
        "filePath": file_path,
        "createdAt": created_at,
        "updatedAt": updated_at,
        "position": position,
        "messages": messages,
    });
    if let Some(Some(snapshot)) = &thread.anchor.snapshot {
        projected["codeSnapshot"] = json!({ "content": snapshot });
    }
    Some(projected)
}

fn position_for(thread: &Thread, placement: Option<&Placement>) -> Option<(String, Value)> {
    let anchor = &thread.anchor;
    match anchor.kind {
        AnchorKind::Line | AnchorKind::Range => {
            let file = anchor.file.clone().flatten()?;
            let start = anchor.start.flatten()?;
            let line = if anchor.kind == AnchorKind::Range {
                json!({ "start": start, "end": anchor.end.flatten()? })
            } else {
                json!(start)
            };
            let side = if anchor.side == Side::Right {
                "new"
            } else {
                "old"
            };
            Some((file, json!({ "side": side, "line": line })))
        }
        AnchorKind::File | AnchorKind::Diff => placement.map(|placed| {
            let position = json!({ "side": placed.side.as_str(), "line": placed.line });
            (placed.file_path.clone(), position)
        }),
    }
}

/// Insert each PR reply after the last message created no later than it,
/// never before the root.
fn insert_replies(messages: &mut Vec<Value>, replies: &[&Value]) {
    for reply in replies {
        let created = reply["createdAt"].as_str().and_then(chronological_key);
        let at = messages
            .iter()
            .rposition(|message| {
                message["createdAt"].as_str().and_then(chronological_key) <= created
            })
            .map_or(1, |index| index + 1)
            .min(messages.len());
        messages.insert(at, (*reply).clone());
    }
}

/// Every open, placeable local thread by id (with its PR replies).
#[must_use]
pub fn projection_map(
    doc: &ThreadsDoc,
    placements: &BTreeMap<String, Placement>,
    reviewer: &str,
    content: &PrContent,
) -> BTreeMap<String, Value> {
    doc.threads
        .iter()
        .filter_map(|thread| {
            let replies = replies_for(content, &thread.id);
            let projected = project_thread(thread, placements.get(&thread.id), reviewer, &replies)?;
            Some((thread.id.clone(), projected))
        })
        .collect()
}

/// What a new difit comment session is seeded with: every open, placeable
/// local thread in file order, then every PR-only thread.
#[must_use]
pub fn project_all(
    doc: &ThreadsDoc,
    placements: &BTreeMap<String, Placement>,
    reviewer: &str,
    content: &PrContent,
) -> Vec<Value> {
    let local = doc.threads.iter().filter_map(|thread| {
        let replies = replies_for(content, &thread.id);
        project_thread(thread, placements.get(&thread.id), reviewer, &replies)
    });
    local.chain(content.threads.iter().cloned()).collect()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::bridge::anchors::DiffSide;
    use crate::github::content::LocalReply;
    use crate::protocol::threads::{Anchor, AnchorKind, Category, Side, ThreadState};

    fn message(id: &str, author: &str, role: AuthorRole, at: &str) -> Message {
        Message {
            id: id.to_owned(),
            author: author.to_owned(),
            author_role: role,
            body: format!("body {id}"),
            created_at: at.to_owned(),
            updated_at: at.to_owned(),
        }
    }

    fn thread(kind: AnchorKind, side: Side, start: Option<u64>, end: Option<u64>) -> Thread {
        Thread {
            id: "thr-1".to_owned(),
            anchor: Anchor {
                kind,
                file: Some(Some("src/a.rs".to_owned())),
                side,
                start: Some(start),
                end: Some(end),
                commit: Some(None),
                snapshot: Some(Some("let x = 1;".to_owned())),
            },
            state: ThreadState::Open,
            outdated: false,
            category: Category::Finding,
            severity: None,
            messages: vec![
                message("msg-1", "jp", AuthorRole::Human, "2026-12-07T00:00:00Z"),
                message("msg-2", "claude", AuthorRole::Agent, "2026-12-07T00:05:00Z"),
            ],
        }
    }

    #[test]
    fn a_line_thread_keeps_ids_and_maps_the_reviewer_to_user() {
        let projected = project_thread(
            &thread(AnchorKind::Line, Side::Right, Some(5), Some(5)),
            None,
            "jp",
            &[],
        )
        .unwrap();
        assert_eq!(projected["id"], "thr-1");
        assert_eq!(projected["filePath"], "src/a.rs");
        assert_eq!(projected["position"], json!({"side": "new", "line": 5}));
        assert_eq!(projected["codeSnapshot"], json!({"content": "let x = 1;"}));
        assert_eq!(projected["messages"][0]["id"], "msg-1");
        assert_eq!(projected["messages"][0]["author"], "User");
        assert_eq!(projected["messages"][1]["author"], "claude");
        assert_eq!(projected["createdAt"], "2026-12-07T00:00:00Z");
        assert_eq!(projected["updatedAt"], "2026-12-07T00:05:00Z");
    }

    #[test]
    fn a_range_thread_projects_a_line_range_on_the_old_side() {
        let projected = project_thread(
            &thread(AnchorKind::Range, Side::Left, Some(3), Some(6)),
            None,
            "jp",
            &[],
        )
        .unwrap();
        assert_eq!(
            projected["position"],
            json!({"side": "old", "line": {"start": 3, "end": 6}})
        );
    }

    #[test]
    fn only_another_humans_name_and_agents_stay_verbatim() {
        let projected = project_thread(
            &thread(AnchorKind::Line, Side::Right, Some(5), Some(5)),
            None,
            "someone-else",
            &[],
        )
        .unwrap();
        assert_eq!(projected["messages"][0]["author"], "jp");
    }

    #[test]
    fn a_file_thread_needs_a_placement_and_a_resolved_thread_never_projects() {
        let file = thread(AnchorKind::File, Side::Right, None, None);
        assert_eq!(project_thread(&file, None, "jp", &[]), None);
        let placement = Placement {
            file_path: "src/a.rs".to_owned(),
            side: DiffSide::New,
            line: 9,
        };
        let projected = project_thread(&file, Some(&placement), "jp", &[]).unwrap();
        assert_eq!(projected["position"], json!({"side": "new", "line": 9}));
        let mut resolved = thread(AnchorKind::Line, Side::Right, Some(5), Some(5));
        resolved.state = ThreadState::Resolved;
        assert_eq!(project_thread(&resolved, None, "jp", &[]), None);
    }

    #[test]
    fn a_null_snapshot_omits_the_code_snapshot() {
        let mut plain = thread(AnchorKind::Line, Side::Right, Some(5), Some(5));
        plain.anchor.snapshot = Some(None);
        let projected = project_thread(&plain, None, "jp", &[]).unwrap();
        assert!(projected.get("codeSnapshot").is_none());
    }

    #[test]
    fn pr_replies_sit_in_created_order_and_pr_only_threads_follow_local_ones() {
        let doc = ThreadsDoc {
            version: 1,
            threads: vec![thread(AnchorKind::Line, Side::Right, Some(5), Some(5))],
        };
        let content = PrContent {
            threads: vec![json!({"id": "gh-1", "messages": [{"id": "gh-1"}]})],
            local_replies: vec![LocalReply {
                local_thread_id: "thr-1".to_owned(),
                message: json!({"id": "pr-1", "body": "to the PR", "author": "User",
                                "createdAt": "2026-12-07T00:02:00Z", "updatedAt": "2026-12-07T00:02:00Z"}),
            }],
        };
        let all = project_all(&doc, &BTreeMap::new(), "jp", &content);
        assert_eq!(all.len(), 2);
        let ids: Vec<_> = all[0]["messages"]
            .as_array()
            .unwrap()
            .iter()
            .map(|m| m["id"].as_str().unwrap())
            .collect();
        assert_eq!(ids, ["msg-1", "pr-1", "msg-2"]);
        assert_eq!(all[1]["id"], "gh-1");
    }

    #[test]
    fn the_latest_update_is_compared_as_an_instant() {
        let mut local = thread(AnchorKind::Line, Side::Right, Some(5), Some(5));
        local.messages[0].updated_at = "2026-12-07T01:00:00+02:00".to_owned();
        local.messages[1].updated_at = "2026-12-06T23:30:00Z".to_owned();
        let projected = project_thread(&local, None, "jp", &[]).unwrap();
        assert_eq!(projected["updatedAt"], "2026-12-06T23:30:00Z");
    }
}
