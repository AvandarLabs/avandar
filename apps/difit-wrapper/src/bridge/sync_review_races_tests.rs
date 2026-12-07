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
