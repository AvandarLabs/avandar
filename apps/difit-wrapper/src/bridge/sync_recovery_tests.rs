//! Recovery and storage isolation tests for the bridge driver.

use super::*;

#[test]
fn a_new_session_is_reseeded_not_read_as_deletion() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    rig.difit.restart();
    rig.step();
    assert_eq!(rig.difit.threads()[0]["id"], "thr-1");
    rig.step();
    assert_eq!(
        rig.canonical().threads[0].state,
        ThreadState::Open,
        "never resolved by the empty session"
    );
}

#[test]
fn an_empty_review_seeds_without_posting_or_looping() {
    let mut rig = rig();
    rig.step();
    rig.step();
    rig.step();
    assert_eq!(rig.difit.0.lock().unwrap().saves, 0);
}

#[test]
fn pr_comments_never_reach_threads_json() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    let before = rig.canonical();
    rig.difit.browser_save(|threads| {
        threads[0]["messages"].as_array_mut().unwrap().push(browser_message("pr-1", "to the PR", "2026-12-07T01:00:00Z"));
        threads.push(json!({"id": "gh-1", "filePath": "a.rs", "position": {"side": "new", "line": 9},
                            "messages": [browser_message("gh-1", "pr thread", "2026-12-07T01:00:00Z")]}));
    });
    rig.step_hiding(&["pr-1".to_owned(), "gh-1".to_owned()].into());
    assert_eq!(rig.canonical(), before);
}

#[test]
fn a_read_only_threads_file_is_never_written_and_recovers_when_fixed() {
    let mut rig = rig();
    std::fs::write(&rig.path, "{ broken").unwrap();
    rig.step();
    rig.difit.browser_save(|threads| {
        threads.push(json!({"id": "b1", "filePath": "a.rs", "position": {"side": "new", "line": 1},
                            "messages": [browser_message("b1", "kept in difit", "2026-12-07T01:00:00Z")]}));
    });
    rig.step();
    assert_eq!(std::fs::read_to_string(&rig.path).unwrap(), "{ broken");
    assert!(
        rig.live
            .read(|live| live.threads_notice.is_some() && live.canonical.is_none())
    );
    assert!(
        rig.live
            .take_logs()
            .iter()
            .any(|line| line.contains("threads.json"))
    );
    std::fs::write(&rig.path, "{\"version\": 1, \"threads\": []}\n").unwrap();
    rig.step();
    assert!(
        rig.canonical().thread("b1").is_some(),
        "browser changes made while read-only are adopted"
    );
    assert!(rig.live.read(|live| live.threads_notice.is_none()));
}

#[test]
fn a_lock_held_for_five_ticks_logs_once_then_the_change_lands() {
    let mut rig = rig();
    rig.step();
    rig.difit.browser_save(|threads| {
        threads.push(
            json!({"id": "b1", "filePath": "a.rs", "position": {"side": "new", "line": 1},
                            "messages": [browser_message("b1", "wait", "2026-12-07T01:00:00Z")]}),
        );
    });
    let held = lock::acquire(&rig.path.with_extension("lock"), &quick()).unwrap();
    for _ in 0..6 {
        rig.step();
    }
    let logs = rig.live.take_logs();
    assert_eq!(
        logs.iter()
            .filter(|line| line.contains("threads.lock"))
            .count(),
        1,
        "{logs:?}"
    );
    assert!(
        logs.iter()
            .any(|line| line.contains(&std::process::id().to_string()))
    );
    drop(held);
    rig.step();
    assert!(rig.canonical().thread("b1").is_some());
}

#[test]
fn a_failed_push_keeps_the_base_and_retries() {
    let mut rig = rig();
    rig.step();
    rig.difit.0.lock().unwrap().fail_saves = true;
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    assert!(rig.difit.threads().is_empty());
    rig.difit.0.lock().unwrap().fail_saves = false;
    rig.step();
    assert_eq!(rig.difit.threads()[0]["id"], "thr-1");
}

#[test]
fn an_invalid_browser_edit_is_logged_once_and_retried_only_when_changed() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    let edit = |rig: &Rig, body: &str, at: &str| {
        rig.difit.browser_save(|threads| {
            threads[0]["messages"][0]["body"] = json!(body);
            threads[0]["messages"][0]["updatedAt"] = json!(at);
        });
    };
    edit(&rig, "   ", "2026-12-07T03:00:00Z");
    rig.step();
    rig.step();
    assert_eq!(rig.live.take_logs().len(), 1);
    assert!(rig.live.read_dispatch_document(|_| ()).is_some());
    assert_eq!(rig.canonical().threads[0].messages[0].body, "why?");
    edit(&rig, "ok", "2026-12-07T04:00:00Z");
    rig.step();
    assert_eq!(rig.canonical().threads[0].messages[0].body, "ok");
}

#[test]
fn an_unplaceable_file_thread_is_reported_and_not_projected() {
    let mut rig = rig();
    rig.difit.0.lock().unwrap().diff = Some(br#"{"files":[{"path":"a.rs","chunks":[{"lines":[{"type":"add","content":"x","newLineNumber":4}]}]}]}"#.to_vec());
    rig.write(|doc| {
        for (id, file) in [("in", "a.rs"), ("out", "z.rs")] {
            let mut thread = finding(
                id,
                vec![message(&format!("{id}-m"), AuthorRole::Human, "f")],
            );
            thread.anchor.kind = AnchorKind::File;
            thread.anchor.start = Some(None);
            thread.anchor.end = Some(None);
            thread.anchor.file = Some(Some(file.into()));
            doc.threads.push(thread);
        }
    });
    rig.step();
    let held = rig.difit.threads();
    assert_eq!(held.len(), 1);
    assert_eq!(held[0]["position"], json!({"side": "new", "line": 4}));
    rig.step();
    assert!(rig.live.read(|live| live.unplaced.contains("out")));
}

#[test]
fn an_external_anchor_edit_moves_the_existing_projection() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    rig.write(|doc| {
        doc.threads[0].anchor.start = Some(Some(24));
        doc.threads[0].anchor.end = Some(Some(24));
    });
    rig.step();
    let held = rig.difit.threads();
    assert_eq!(held[0]["position"]["line"], 24);
    assert_eq!(held[0]["messages"].as_array().unwrap().len(), 2);
}

#[test]
fn a_failed_reseed_retries_before_reconciling_browser_deletions() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    rig.difit.restart();
    rig.difit.0.lock().unwrap().fail_saves = true;
    rig.step();
    rig.difit.0.lock().unwrap().fail_saves = false;
    rig.step();
    assert_eq!(rig.canonical().threads[0].state, ThreadState::Open);
    assert_eq!(rig.difit.threads()[0]["id"], "thr-1");
}

#[test]
fn a_seed_restores_missing_private_replies_inside_a_held_thread() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.difit.browser_save(|threads| {
        threads[0]["messages"][0]["body"] = json!("early edit");
    });
    let private_reply = browser_message("pr-3", "private", "2026-12-07T01:00:00Z");
    let content = PrContent {
        local_replies: vec![crate::github::content::LocalReply {
            local_thread_id: "thr-1".into(),
            message: private_reply.clone(),
        }],
        ..PrContent::default()
    };
    rig.sync.seed(&rig.difit.fetch().unwrap(), &content);
    let held = rig.difit.threads();
    assert_eq!(held[0]["messages"][0]["body"], "early edit");
    assert_eq!(held[0]["messages"][2], private_reply);
    assert!(!rig.canonical().contains_message("pr-3"));
}

#[test]
fn review_external_root_deletion_preserves_the_surviving_thread() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    rig.write(|doc| {
        doc.threads[0].messages.remove(0);
    });
    rig.step();
    assert_eq!(rig.difit.threads()[0]["messages"][0]["id"], "msg-2");
    rig.step();
    assert_eq!(rig.canonical().threads[0].state, ThreadState::Open);
}

#[test]
fn review_stale_browser_save_cannot_reinstate_a_thread_deleted_on_both_sides() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    let old = rig.difit.fetch().unwrap();
    rig.write(|doc| doc.threads.clear());
    rig.difit.browser_save(Vec::clear);
    rig.step();
    rig.difit.save(&old.threads, old.version).unwrap();
    rig.step();
    assert!(rig.canonical().threads.is_empty());
    assert!(rig.difit.threads().is_empty());
}

#[test]
fn review_stale_browser_save_cannot_reinstate_a_reply_deleted_on_both_sides() {
    let mut rig = rig();
    rig.write(|doc| {
        let mut thread = asked_and_answered();
        thread
            .messages
            .push(message("msg-3", AuthorRole::Human, "reply"));
        doc.threads.push(thread);
    });
    rig.step();
    rig.step();
    let old = rig.difit.fetch().unwrap();
    rig.write(|doc| {
        doc.threads[0].messages.pop();
    });
    rig.difit.browser_save(|threads| {
        threads[0]["messages"].as_array_mut().unwrap().pop();
    });
    rig.step();
    rig.difit.save(&old.threads, old.version).unwrap();
    rig.step();
    assert!(!rig.canonical().contains_message("msg-3"));
    assert_eq!(messages(&rig.difit.threads()[0]).len(), 2);
}

#[test]
fn review_repair_with_an_intentional_removal_preserves_it() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    std::fs::write(&rig.path, "broken").unwrap();
    rig.step();
    assert!(rig.live.read(|live| live.threads_notice.is_some()));
    std::fs::remove_file(&rig.path).unwrap();
    rig.write(|_| {});
    rig.step();
    assert!(rig.canonical().threads.is_empty());
    assert!(rig.difit.threads().is_empty());
}

#[test]
fn review_a_fresh_read_error_cancels_the_prepared_browser_push() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    rig.write(|doc| doc.threads.clear());
    rig.difit.browser_save(|threads| {
        let mut fresh = threads[0].clone();
        fresh["id"] = json!("new-thread");
        fresh["messages"] = json!([browser_message(
            "new-message",
            "new",
            "2026-12-07T00:00:00Z"
        )]);
        threads.push(fresh);
    });
    let path = rig.path.clone();
    rig.sync.config.commit = Box::new(move || {
        std::fs::write(&path, "broken").unwrap();
        None
    });
    let before = rig.difit.threads();
    rig.step();
    assert!(rig.live.read(|live| live.threads_notice.is_some()));
    assert_eq!(rig.difit.threads(), before);
}

#[test]
fn review_followup_a_surviving_local_root_precedes_interleaved_pr_replies() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    rig.difit.browser_save(|threads| {
        threads[0]["messages"].as_array_mut().unwrap().insert(
            1,
            browser_message("pr-reply", "private", "2026-12-07T00:00:00Z"),
        );
    });
    let hidden = HashSet::from(["pr-reply".to_owned()]);
    rig.write(|doc| {
        doc.threads[0].messages.remove(0);
    });
    rig.step_hiding(&hidden);
    let held = rig.difit.threads();
    assert_eq!(held[0]["messages"][0]["id"], "msg-2");
    assert_eq!(held[0]["messages"][1]["id"], "pr-reply");
    rig.step_hiding(&hidden);
    assert_eq!(rig.canonical().threads[0].state, ThreadState::Open);
}

#[test]
fn review_followup_root_deletion_updates_projected_thread_timestamps() {
    let mut rig = rig();
    rig.write(|doc| {
        let mut thread = asked_and_answered();
        thread.messages[0].updated_at = "2026-12-07T02:00:00Z".into();
        thread.messages[1].created_at = "2026-12-07T01:00:00Z".into();
        thread.messages[1].updated_at = "2026-12-07T01:00:00Z".into();
        doc.threads.push(thread);
    });
    rig.step();
    rig.step();
    rig.write(|doc| {
        doc.threads[0].messages.remove(0);
    });
    rig.step();
    let held = rig.difit.threads();
    assert_eq!(held[0]["createdAt"], "2026-12-07T01:00:00Z");
    assert_eq!(held[0]["updatedAt"], "2026-12-07T01:00:00Z");
}

#[test]
fn review_followup_browser_resolve_does_not_forget_an_external_reply_deletion() {
    let mut rig = rig();
    rig.write(|doc| {
        let mut thread = asked_and_answered();
        thread
            .messages
            .push(message("msg-3", AuthorRole::Human, "reply"));
        doc.threads.push(thread);
    });
    rig.step();
    rig.step();
    let old = rig.difit.fetch().unwrap();
    rig.write(|doc| {
        doc.threads[0].messages.pop();
    });
    rig.difit.browser_save(Vec::clear);
    rig.step();
    assert_eq!(rig.canonical().threads[0].state, ThreadState::Resolved);
    rig.write(|doc| doc.threads[0].state = ThreadState::Open);
    rig.step();
    rig.step();
    rig.difit.save(&old.threads, old.version).unwrap();
    rig.step();
    assert!(!rig.canonical().contains_message("msg-3"));
}

#[path = "sync_review_races_tests.rs"]
mod review_races;
