//! Regression tests for difit's comments editor.

use super::*;

#[test]
fn a_github_edit_from_the_previous_selection_cannot_publish_ids() {
    let live = BridgeLive::default();
    live.record_diff_selection(
        "base=B",
        br#"{"baseCommitish":"B","targetCommitish":"HEAD"}"#,
    );
    let editor = DifitHttp { port: 0, live };
    let mut registered = false;
    let observed = Snapshot {
        selection_revision: 0,
        version: 1,
        threads: Vec::new(),
    };
    let result = editor.apply(
        &[],
        &observed,
        Box::new(|_| {
            registered = true;
            Ok(())
        }),
    );
    assert!(result.is_err());
    assert!(!registered);
}

#[test]
fn an_older_github_plan_cannot_overwrite_a_browser_save() {
    assert_stale_plan_rejected(&[DifitEdit::Remove {
        message_id: "old".into(),
    }]);
}

#[test]
fn an_older_registry_only_github_plan_cannot_forget_a_restored_browser_comment() {
    assert_stale_plan_rejected(&[]);
}

fn assert_stale_plan_rejected(edits: &[DifitEdit]) {
    let upstream = tiny_http::Server::http("[::1]:0").unwrap();
    let port = upstream.server_addr().to_ip().unwrap().port();
    let worker = std::thread::spawn(move || {
        let request = upstream
            .recv_timeout(Duration::from_secs(2))
            .unwrap()
            .unwrap();
        assert_eq!(request.method(), &tiny_http::Method::Get);
        request
            .respond(tiny_http::Response::from_string(
                r#"{"version":2,"threads":[]}"#,
            ))
            .unwrap();
    });
    let editor = DifitHttp {
        port,
        live: BridgeLive::default(),
    };
    let observed = Snapshot {
        selection_revision: 0,
        version: 1,
        threads: Vec::new(),
    };
    let mut registered = false;
    let result = editor.apply(
        edits,
        &observed,
        Box::new(|_| {
            registered = true;
            Ok(())
        }),
    );
    assert!(result.unwrap_err().is::<CommentSnapshotChanged>());
    assert!(!registered);
    worker.join().unwrap();
}

fn threads() -> Vec<Value> {
    vec![json!({
        "id": "t1", "filePath": "a.rs", "position": {"side": "new", "line": 3},
        "messages": [
            {"id": "m1", "body": "root", "author": "User"},
            {"id": "m2", "body": "reply", "author": "claude"}
        ]
    })]
}

#[test]
fn adds_threads_and_messages_once() {
    let mut t = threads();
    let thread = json!({"id": "gh:C9", "filePath": "b.rs", "position": {"side": "new", "line": 1},
        "messages": [{"id": "gh:C9", "body": "hi", "author": "bot[bot]"}]});
    let message = json!({"id": "gh:C10", "body": "more", "author": "alice"});
    let edits = [
        DifitEdit::AddThread(thread.clone()),
        DifitEdit::AddThread(thread),
        DifitEdit::AddMessage {
            thread_id: "t1".to_owned(),
            message: message.clone(),
        },
        DifitEdit::AddMessage {
            thread_id: "t1".to_owned(),
            message,
        },
    ];
    apply_edits(&mut t, &edits);
    assert_eq!(t.len(), 2);
    assert_eq!(t[0]["messages"].as_array().unwrap().len(), 3);
}

#[test]
fn sets_a_body() {
    let mut t = threads();
    apply_edits(
        &mut t,
        &[DifitEdit::SetBody {
            message_id: "m2".to_owned(),
            body: "edited".to_owned(),
            updated_at: "2026-10-30T00:00:00Z".to_owned(),
        }],
    );
    assert_eq!(t[0]["messages"][1]["body"], "edited");
    assert_eq!(t[0]["messages"][1]["updatedAt"], "2026-10-30T00:00:00Z");
}

#[test]
fn removing_a_reply_keeps_the_thread_and_removing_a_root_drops_it() {
    let mut t = threads();
    apply_edits(
        &mut t,
        &[DifitEdit::Remove {
            message_id: "m2".to_owned(),
        }],
    );
    assert_eq!(t[0]["messages"].as_array().unwrap().len(), 1);
    apply_edits(
        &mut t,
        &[DifitEdit::Remove {
            message_id: "m1".to_owned(),
        }],
    );
    assert!(t.is_empty());
}

#[test]
fn merged_pull_save_requires_replanning() {
    let upstream = tiny_http::Server::http("[::1]:0").unwrap();
    let port = upstream.server_addr().to_ip().unwrap().port();
    let worker = std::thread::spawn(move || {
        for (method, body) in [
            (tiny_http::Method::Get, r#"{"version":1,"threads":[]}"#),
            (
                tiny_http::Method::Post,
                r#"{"version":3,"threads":[],"merged":true}"#,
            ),
        ] {
            let request = upstream
                .recv_timeout(Duration::from_secs(2))
                .unwrap()
                .unwrap();
            assert_eq!(request.method(), &method);
            request
                .respond(tiny_http::Response::from_string(body))
                .unwrap();
        }
    });
    let editor = DifitHttp {
        port,
        live: BridgeLive::default(),
    };
    let observed = Snapshot {
        selection_revision: 0,
        version: 1,
        threads: Vec::new(),
    };
    let result = editor.apply(
        &[DifitEdit::Remove {
            message_id: "old".into(),
        }],
        &observed,
        Box::new(|_| Ok(())),
    );
    worker.join().unwrap();
    assert!(result.unwrap_err().is::<CommentSnapshotChanged>());
}
