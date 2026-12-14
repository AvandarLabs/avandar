//! Reconcile cases where the locked read differs from the observed file.

use super::*;

#[test]
fn review_a_reply_removed_during_a_resolve_is_tombstoned() {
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
    rig.difit.browser_save(|threads| {
        threads[0]["id"] = json!("new-thread");
        threads[0]["messages"] = json!([browser_message("new-id", "new", "2026-12-07T00:00:00Z")]);
    });
    let path = rig.path.clone();
    let wrote = std::sync::atomic::AtomicBool::new(false);
    rig.sync.config.commit = Box::new(move || {
        if !wrote.swap(true, std::sync::atomic::Ordering::SeqCst) {
            update_doc::<ThreadsDoc, ()>(&path, &quick(), |doc| {
                doc.threads[0].messages.pop();
            })
            .unwrap();
        }
        None
    });
    rig.step();
    assert_eq!(rig.canonical().threads[0].state, ThreadState::Resolved);
    rig.write(|doc| doc.threads[0].state = ThreadState::Open);
    rig.step();
    rig.step();
    rig.difit.save(&old.threads, old.version).unwrap();
    rig.step();
    assert!(!rig.canonical().contains_message("msg-3"));
}

#[test]
fn review_browser_deletion_restores_the_remaining_thread_timestamp() {
    assert_timestamp_restored(false);
}

#[test]
fn review_a_failed_timestamp_push_is_retried() {
    assert_timestamp_restored(true);
}

fn assert_timestamp_restored(fail_first: bool) {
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
    rig.difit.browser_save(|threads| {
        threads[0]["messages"].as_array_mut().unwrap().pop();
        threads[0]["updatedAt"] = json!("2026-12-08T00:00:00Z");
    });
    rig.difit.0.lock().unwrap().fail_saves = fail_first;
    rig.step();
    assert!(!rig.canonical().contains_message("msg-3"));
    rig.difit.0.lock().unwrap().fail_saves = false;
    rig.step();
    assert_eq!(rig.difit.threads()[0]["updatedAt"], "2026-12-07T00:00:00Z");
}

#[test]
fn an_open_thread_that_becomes_unplaceable_is_removed_until_placeable_again() {
    let mut rig = rig();
    let diff = br#"{"files":[{"path":"a.rs","chunks":[{"lines":[{"type":"add","content":"x","newLineNumber":4}]}]}]}"#;
    rig.difit.0.lock().unwrap().diff = Some(diff.to_vec());
    rig.write(|doc| {
        let mut thread = asked_and_answered();
        thread.anchor.kind = AnchorKind::File;
        thread.anchor.start = Some(None);
        thread.anchor.end = Some(None);
        doc.threads.push(thread);
    });
    rig.step();
    rig.step();
    assert_eq!(rig.difit.threads().len(), 1);
    assert!(rig.sync.withdrawn_projections().is_empty());

    rig.write(|doc| doc.threads[0].anchor.file = Some(Some("outside.rs".into())));
    rig.difit.0.lock().unwrap().fail_saves = true;
    rig.step();
    assert_eq!(rig.difit.threads().len(), 1);
    assert!(rig.sync.withdrawn_projections().is_empty());
    rig.difit.0.lock().unwrap().fail_saves = false;
    rig.difit.0.lock().unwrap().merge_next_save = true;
    rig.step();
    assert_eq!(rig.difit.threads().len(), 1);
    assert!(rig.sync.withdrawn_projections().is_empty());
    rig.step();
    assert!(rig.difit.threads().is_empty());
    assert!(rig.sync.withdrawn_projections().contains("thr-1"));
    assert_eq!(rig.canonical().threads[0].state, ThreadState::Open);

    rig.write(|doc| doc.threads[0].anchor.file = Some(Some("a.rs".into())));
    rig.step();
    assert_eq!(rig.difit.threads().len(), 1);
    assert_eq!(rig.canonical().threads[0].state, ThreadState::Open);
}

#[test]
fn withdrawing_a_projection_first_saves_a_concurrent_browser_reply() {
    let mut rig = rig();
    let diff = br#"{"files":[{"path":"a.rs","chunks":[{"lines":[{"type":"add","content":"x","newLineNumber":4}]}]}]}"#;
    rig.difit.0.lock().unwrap().diff = Some(diff.to_vec());
    rig.write(|doc| {
        let mut thread = asked_and_answered();
        thread.anchor.kind = AnchorKind::File;
        thread.anchor.start = Some(None);
        thread.anchor.end = Some(None);
        doc.threads.push(thread);
    });
    rig.step();
    rig.step();

    rig.write(|doc| doc.threads[0].anchor.file = Some(Some("outside.rs".into())));
    rig.difit.browser_save(|threads| {
        threads[0]["messages"]
            .as_array_mut()
            .unwrap()
            .push(browser_message(
                "new-reply",
                "still save me",
                "2026-12-08T00:00:00Z",
            ));
    });
    rig.step();
    assert!(rig.canonical().contains_message("new-reply"));
    assert!(rig.difit.threads().is_empty());
}

#[test]
fn canonical_author_and_timestamps_update_without_a_body_change() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    assert_eq!(rig.difit.threads()[0]["messages"][0]["author"], "User");
    let created = "2026-12-06T00:00:00Z";
    let updated = "2026-12-08T00:00:00Z";
    rig.write(|doc| {
        let message = &mut doc.threads[0].messages[0];
        message.author = "other reviewer".into();
        message.created_at = created.into();
        message.updated_at = updated.into();
    });

    rig.step();
    let held = rig.difit.threads();
    let message = &held[0]["messages"][0];
    assert_eq!(message["author"], "other reviewer");
    assert_eq!(message["createdAt"], created);
    assert_eq!(message["updatedAt"], updated);
}

fn placeable_file_rig() -> Rig {
    let mut rig = rig();
    let diff = br#"{"files":[{"path":"a.rs","chunks":[{"lines":[{"type":"add","content":"x","newLineNumber":4}]}]}]}"#;
    rig.difit.0.lock().unwrap().diff = Some(diff.to_vec());
    rig.write(|doc| {
        let mut thread = asked_and_answered();
        thread.anchor.kind = AnchorKind::File;
        thread.anchor.start = Some(None);
        thread.anchor.end = Some(None);
        doc.threads.push(thread);
    });
    rig.step();
    rig.step();
    rig
}

#[test]
fn a_lost_withdrawal_response_preserves_the_canonical_thread() {
    let mut rig = placeable_file_rig();
    rig.write(|doc| doc.threads[0].anchor.file = Some(Some("outside.rs".into())));
    rig.difit.0.lock().unwrap().lose_next_save_response = true;
    rig.step();
    assert!(rig.difit.threads().is_empty());
    rig.step();
    assert_eq!(rig.canonical().threads[0].state, ThreadState::Open);
}

#[test]
fn a_stale_withdrawal_does_not_erase_a_concurrent_browser_resolve() {
    let mut rig = placeable_file_rig();
    rig.write(|doc| doc.threads[0].anchor.file = Some(Some("outside.rs".into())));
    rig.difit.0.lock().unwrap().clear_before_next_save = true;
    rig.step();
    assert!(rig.difit.threads().is_empty());
    rig.step();
    assert_eq!(rig.canonical().threads[0].state, ThreadState::Resolved);
}

#[test]
fn a_metadata_push_does_not_replay_an_old_body_over_a_concurrent_browser_edit() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    rig.write(|doc| doc.threads[0].messages[0].author = "other reviewer".into());
    let observed = rig.difit.fetch().unwrap();
    rig.difit.browser_save(|threads| {
        let message = &mut threads[0]["messages"][0];
        message["body"] = json!("browser edit");
        message["updatedAt"] = json!("2026-12-07T00:00:00.123Z");
    });

    rig.sync.tick(&observed, &|_| false, &PrContent::default());
    assert_eq!(
        rig.difit.threads()[0]["messages"][0]["body"],
        "browser edit"
    );
    rig.step();
    assert_eq!(rig.canonical().threads[0].messages[0].body, "browser edit");
}

#[test]
fn an_old_tab_restoring_a_withdrawn_projection_cannot_remove_newer_replies() {
    let mut rig = placeable_file_rig();
    let stale = rig.difit.fetch().unwrap();
    rig.difit.browser_save(|threads| {
        threads[0]["messages"]
            .as_array_mut()
            .unwrap()
            .push(browser_message(
                "fresh",
                "newer reply",
                "2026-12-08T00:00:00Z",
            ));
    });
    rig.step();
    rig.step();
    assert!(rig.canonical().contains_message("fresh"));
    rig.write(|doc| doc.threads[0].anchor.file = Some(Some("outside.rs".into())));
    rig.step();
    rig.difit.save(&stale.threads, stale.version).unwrap();
    rig.step();
    assert!(rig.canonical().contains_message("fresh"));
    assert!(rig.difit.threads().is_empty());
    rig.write(|doc| doc.threads[0].anchor.file = Some(Some("a.rs".into())));
    rig.step();
    assert_eq!(rig.difit.threads()[0]["messages"][2]["id"], "fresh");
    assert!(rig.sync.withdrawn_projections().is_empty());
}

#[test]
fn a_switch_to_an_equal_version_comparison_prevents_an_old_projection_write() {
    let mut rig = placeable_file_rig();
    let observed = rig.difit.fetch().unwrap();
    rig.write(|doc| doc.threads[0].anchor.file = Some(Some("outside.rs".into())));
    rig.live.record_diff_selection(
        "base=B",
        br#"{"baseCommitish":"B","targetCommitish":"HEAD"}"#,
    );
    rig.sync.tick(&observed, &|_| false, &PrContent::default());
    assert_eq!(rig.difit.threads(), observed.threads);
    assert!(rig.sync.withdrawn_projections().is_empty());
}

#[test]
fn a_user_can_resolve_a_restored_thread_before_the_next_poll() {
    let mut rig = placeable_file_rig();
    rig.write(|doc| doc.threads[0].anchor.file = Some(Some("outside.rs".into())));
    rig.step();
    assert!(rig.difit.threads().is_empty());
    rig.write(|doc| doc.threads[0].anchor.file = Some(Some("a.rs".into())));
    rig.step();
    assert_eq!(rig.difit.threads().len(), 1);
    rig.difit.browser_save(Vec::clear);
    rig.step();
    assert_eq!(rig.canonical().threads[0].state, ThreadState::Resolved);
    assert!(rig.difit.threads().is_empty());
}

#[path = "sync_cached_seed_tests.rs"]
mod cached_seed;

#[test]
fn publishing_an_old_comparison_does_not_resume_dispatch() {
    let mut rig = rig();
    rig.step();
    assert!(rig.live.read_dispatch_document(|_| ()).is_some());
    let old_revision = rig.live.read(|live| live.selection_revision);
    rig.live.record_diff_selection(
        "base=develop",
        br#"{"baseCommitish":"aaaaaaa","targetCommitish":"bbbbbbb"}"#,
    );
    rig.sync.publish(&Placements::default(), old_revision, true);
    assert!(rig.live.read_dispatch_document(|_| ()).is_none());
}

#[test]
fn restarting_before_the_first_post_seed_poll_cannot_resolve_the_review() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    assert_eq!(rig.difit.fetch().unwrap().version, 1);

    rig.difit.restart();
    rig.step();
    assert_eq!(rig.canonical().threads[0].state, ThreadState::Open);
    assert_eq!(rig.difit.threads()[0]["id"], "thr-1");
}

#[test]
fn fixing_only_a_rejected_reply_timestamp_retries_the_append() {
    let mut rig = rig();
    rig.write(|doc| doc.threads.push(asked_and_answered()));
    rig.step();
    rig.step();
    rig.difit.browser_save(|threads| {
        threads[0]["messages"].as_array_mut().unwrap().push(json!({
            "id": "new-reply",
            "author": "User",
            "body": "reply",
            "createdAt": "broken timestamp",
            "updatedAt": "2026-12-07T04:00:00Z"
        }));
    });
    rig.step();
    assert_eq!(rig.canonical().threads[0].messages.len(), 2);
    rig.difit.browser_save(|threads| {
        threads[0]["messages"][2]["createdAt"] = json!("2026-12-07T04:00:00Z");
    });
    rig.step();
    assert_eq!(rig.canonical().threads[0].messages[2].id, "new-reply");
}
