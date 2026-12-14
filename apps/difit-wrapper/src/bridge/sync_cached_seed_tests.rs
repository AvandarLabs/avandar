//! Restoring a previously withdrawn projection from a cached difit comparison.

use super::*;

#[test]
fn a_user_can_resolve_a_reseeded_thread_in_the_new_comparison_immediately() {
    assert_immediate_seed_resolve(false);
}

#[test]
fn a_cached_comparison_preserves_its_held_body_and_baselines_the_reseed() {
    assert_immediate_seed_resolve(true);
}

#[test]
fn seed_baselines_placeable_threads_that_were_never_withdrawn() {
    let mut rig = placeable_file_rig();
    let before = rig.difit.fetch().unwrap();
    let content = seeded_private_reply();
    rig.sync.seed(&before, &content);
    rig.difit.browser_save(Vec::clear);
    let after = rig.difit.fetch().unwrap();
    rig.sync.tick(&after, &|id| id == "private", &content);
    assert_eq!(rig.canonical().threads[0].state, ThreadState::Resolved);
    assert!(rig.difit.threads().is_empty());
}

#[test]
fn seed_cannot_restore_a_thread_resolved_between_fetch_and_save() {
    let mut rig = placeable_file_rig();
    let before = rig.difit.fetch().unwrap();
    rig.difit.browser_save(Vec::clear);
    let content = seeded_private_reply();
    rig.sync.seed(&before, &content);
    assert!(rig.difit.threads().is_empty());
    let after = rig.difit.fetch().unwrap();
    rig.sync.tick(&after, &|id| id == "private", &content);
    assert_eq!(rig.canonical().threads[0].state, ThreadState::Resolved);
}

#[test]
fn seed_cannot_restore_a_reply_deleted_between_fetch_and_save() {
    let mut rig = placeable_file_rig();
    rig.difit.browser_save(|threads| {
        threads[0]["messages"]
            .as_array_mut()
            .unwrap()
            .push(browser_message(
                "deleted-reply",
                "browser reply",
                "2026-12-08T00:00:00Z",
            ));
    });
    rig.step();
    rig.step();
    assert!(rig.canonical().contains_message("deleted-reply"));
    let before = rig.difit.fetch().unwrap();
    rig.difit.browser_save(|threads| {
        threads[0]["messages"].as_array_mut().unwrap().pop();
    });
    let content = seeded_private_reply();
    rig.sync.seed(&before, &content);
    assert!(
        !messages(&rig.difit.threads()[0])
            .iter()
            .any(|reply| reply["id"] == "deleted-reply")
    );
    let after = rig.difit.fetch().unwrap();
    rig.sync.tick(&after, &|id| id == "private", &content);
    assert!(!rig.canonical().contains_message("deleted-reply"));
}

fn assert_immediate_seed_resolve(cached_comparison: bool) {
    let (mut rig, content) = reseeded_rig(cached_comparison);
    rig.difit.browser_save(Vec::clear);
    let mut after = rig.difit.fetch().unwrap();
    after.selection_revision = 1;
    rig.sync.tick(&after, &|id| id == "private", &content);
    assert_eq!(rig.canonical().threads[0].state, ThreadState::Resolved);
    assert!(rig.difit.threads().is_empty());
    let restored = rig.sync.take_restored_projections();
    assert_eq!(restored[0]["id"], "thr-1");
    assert!(
        messages(&restored[0])
            .iter()
            .any(|reply| reply["id"] == "private")
    );
}

#[test]
fn a_cached_comparison_reconciles_edits_and_new_replies_after_reseed() {
    let (mut rig, content) = reseeded_rig(true);
    let mut observed = rig.difit.fetch().unwrap();
    observed.selection_revision = 1;
    rig.sync.tick(&observed, &|id| id == "private", &content);
    let doc = rig.canonical();
    assert_eq!(doc.threads[0].state, ThreadState::Open);
    assert_eq!(
        doc.threads[0].messages[0].body,
        "body held in the cached comparison"
    );
    assert!(doc.contains_message("cached-reply"));
    assert!(!doc.contains_message("private"));
}

fn reseeded_rig(cached_comparison: bool) -> (Rig, PrContent) {
    let mut rig = placeable_file_rig();
    let cached = cached_threads(&rig);
    rig.write(|doc| doc.threads[0].anchor.file = Some(Some("outside.rs".into())));
    rig.step();
    assert!(rig.difit.threads().is_empty());

    rig.write(|doc| doc.threads[0].anchor.file = Some(Some("a.rs".into())));
    rig.difit.restart();
    if cached_comparison {
        rig.difit.save(&cached, 0).unwrap();
    }
    rig.live.record_diff_selection(
        "base=B",
        br#"{"baseCommitish":"B","targetCommitish":"HEAD"}"#,
    );
    let content = seeded_private_reply();
    let mut observed = rig.difit.fetch().unwrap();
    observed.selection_revision = 1;
    assert!(rig.sync.needs_seed(&observed));
    rig.sync.seed(&observed, &content);
    assert_eq!(rig.difit.threads().len(), 1);
    if cached_comparison {
        assert_eq!(
            rig.difit.threads()[0]["messages"][0]["body"],
            "body held in the cached comparison"
        );
        assert!(
            messages(&rig.difit.threads()[0])
                .iter()
                .any(|message| { message["id"] == "private" && message["body"] == "PR only" })
        );
    }

    (rig, content)
}

fn cached_threads(rig: &Rig) -> Vec<Value> {
    let mut cached = rig.difit.threads();
    cached[0]["messages"][0]["body"] = json!("body held in the cached comparison");
    cached[0]["messages"][0]["updatedAt"] = json!("2026-12-08T00:00:00Z");
    cached[0]["messages"].as_array_mut().unwrap().extend([
        browser_message(
            "cached-reply",
            "created before seeding",
            "2026-12-08T00:00:00Z",
        ),
        browser_message("private", "older private body", "2026-12-06T00:00:00Z"),
    ]);
    cached
}

fn seeded_private_reply() -> PrContent {
    PrContent {
        local_replies: vec![crate::github::content::LocalReply {
            local_thread_id: "thr-1".into(),
            message: browser_message("private", "PR only", "2026-12-08T00:00:00Z"),
        }],
        ..PrContent::default()
    }
}

#[test]
fn a_reseed_adopts_a_new_reply_without_restoring_an_externally_deleted_one() {
    let mut rig = placeable_file_rig();
    let mut cached = rig.difit.threads();
    cached[0]["messages"]
        .as_array_mut()
        .unwrap()
        .push(browser_message(
            "cached-reply",
            "created before seeding",
            "2026-12-08T00:00:00Z",
        ));
    rig.write(|doc| doc.threads[0].anchor.file = Some(Some("outside.rs".into())));
    rig.step();
    rig.step();
    rig.write(|doc| {
        doc.threads[0].messages.pop();
        doc.threads[0].anchor.file = Some(Some("a.rs".into()));
    });
    rig.difit.restart();
    rig.difit.save(&cached, 0).unwrap();
    rig.live.record_diff_selection(
        "base=B",
        br#"{"baseCommitish":"B","targetCommitish":"HEAD"}"#,
    );
    let content = seeded_private_reply();
    let mut observed = rig.difit.fetch().unwrap();
    observed.selection_revision = 1;
    rig.sync.seed(&observed, &content);
    let mut observed = rig.difit.fetch().unwrap();
    observed.selection_revision = 1;
    rig.sync.tick(&observed, &|id| id == "private", &content);

    assert!(rig.canonical().contains_message("cached-reply"));
    assert!(!rig.canonical().contains_message("msg-2"));
    assert!(
        !messages(&rig.difit.threads()[0])
            .iter()
            .any(|reply| reply["id"] == "msg-2")
    );
}
