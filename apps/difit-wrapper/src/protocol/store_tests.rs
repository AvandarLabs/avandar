//! Tests for [`super`] (the protocol store).

use std::os::unix::fs::PermissionsExt;
use std::time::Duration;

use super::*;
use crate::protocol::threads::{AuthorRole, Message};

const ONE_THREAD: &str = "{\n  \"version\": 1,\n  \"threads\": [\n    {\n      \"id\": \"t1\",\n      \"anchor\": {\n        \"kind\": \"diff\",\n        \"side\": \"RIGHT\"\n      },\n      \"state\": \"open\",\n      \"outdated\": false,\n      \"category\": \"comment\",\n      \"messages\": [\n        {\n          \"id\": \"m1\",\n          \"author\": \"jp\",\n          \"authorRole\": \"human\",\n          \"body\": \"caf\\u00e9\",\n          \"createdAt\": \"2026-12-07T00:00:00Z\",\n          \"updatedAt\": \"2026-12-07T00:00:00Z\"\n        }\n      ]\n    }\n  ]\n}\n";

fn reply(id: &str, body: &str) -> Message {
    Message {
        id: id.to_owned(),
        author: "claude".to_owned(),
        author_role: AuthorRole::Agent,
        body: body.to_owned(),
        created_at: "2026-12-07T00:01:00Z".to_owned(),
        updated_at: "2026-12-07T00:01:00Z".to_owned(),
    }
}

fn quick() -> LockOptions {
    LockOptions {
        timeout: Duration::from_millis(150),
        stale_after: Duration::from_secs(30),
    }
}

#[test]
fn a_missing_file_reads_as_missing_and_an_update_creates_it_owner_only() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("threads.json");
    assert_eq!(read_doc::<ThreadsDoc>(&path), ReadOutcome::Missing);
    assert!(!path.exists(), "a read never creates the file");
    let written = update_doc::<ThreadsDoc, ()>(&path, &quick(), |_| {}).unwrap();
    assert!(written.changed);
    assert_eq!(
        std::fs::read(&path).unwrap(),
        b"{\n  \"version\": 1,\n  \"threads\": []\n}\n"
    );
    assert_eq!(
        std::fs::metadata(&path).unwrap().permissions().mode() & 0o777,
        0o600
    );
    assert!(!tmp.path().join("threads.lock").exists());
}

#[test]
fn corrupt_and_newer_files_are_reported_and_never_overwritten() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("threads.json");
    for (bytes, newer) in [
        (&b"{not json"[..], false),
        (&b"{\"version\": 2, \"threads\": []}\n"[..], true),
    ] {
        std::fs::write(&path, bytes).unwrap();
        let outcome = read_doc::<ThreadsDoc>(&path);
        assert_eq!(matches!(outcome, ReadOutcome::Newer(_)), newer);
        let error =
            update_doc::<ThreadsDoc, ()>(&path, &quick(), |doc| doc.threads.clear()).unwrap_err();
        assert!(matches!(
            error,
            StoreError::Corrupt(_) | StoreError::Newer(_)
        ));
        assert_eq!(std::fs::read(&path).unwrap(), bytes, "never overwritten");
    }
}

#[test]
fn an_unchanged_document_is_not_rewritten_even_in_another_format() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("threads.json");
    std::fs::write(&path, ONE_THREAD).unwrap();
    let written = update_doc::<ThreadsDoc, ()>(&path, &quick(), |_| {}).unwrap();
    assert!(!written.changed);
    assert_eq!(
        std::fs::read_to_string(&path).unwrap(),
        ONE_THREAD,
        "the \\u escape survives"
    );
}

#[test]
fn an_update_keeps_unrelated_fields_and_appends_in_order() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("threads.json");
    std::fs::write(&path, ONE_THREAD).unwrap();
    update_doc::<ThreadsDoc, ()>(&path, &quick(), |doc| {
        doc.threads[0].messages.push(reply("m2", "ok"));
    })
    .unwrap();
    let text = std::fs::read_to_string(&path).unwrap();
    assert!(
        !text.contains("\"file\""),
        "an absent anchor key stays absent: {text}"
    );
    assert!(text.contains("caf\u{e9}"), "non-ASCII is written raw");
    let ReadOutcome::Valid { doc, .. } = read_doc::<ThreadsDoc>(&path) else {
        panic!()
    };
    let ids: Vec<_> = doc.threads[0]
        .messages
        .iter()
        .map(|m| m.id.as_str())
        .collect();
    assert_eq!(ids, ["m1", "m2"]);
}

#[test]
fn a_change_that_breaks_an_invariant_writes_nothing() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("threads.json");
    std::fs::write(&path, ONE_THREAD).unwrap();
    let error = update_doc::<ThreadsDoc, ()>(&path, &quick(), |doc| {
        doc.threads[0].messages.push(reply("m1", "dup"));
    })
    .unwrap_err();
    let StoreError::Invalid(errors) = error else {
        panic!("expected Invalid")
    };
    assert!(errors.join(";").contains("duplicate message id"));
    assert_eq!(std::fs::read_to_string(&path).unwrap(), ONE_THREAD);
}

#[test]
fn a_held_lock_surfaces_as_a_lock_error() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("viewed.json");
    let _held = lock::acquire(&tmp.path().join("viewed.lock"), &quick()).unwrap();
    let error = update_doc::<ViewedDoc, ()>(&path, &quick(), |_| {}).unwrap_err();
    assert!(matches!(error, StoreError::Lock(LockError::Timeout { .. })));
}

#[test]
fn a_stamp_moves_when_the_file_is_replaced() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("threads.json");
    assert_eq!(stamp(&path), None);
    std::fs::write(&path, "a").unwrap();
    let before = stamp(&path);
    std::fs::write(&path, "bb").unwrap();
    assert_ne!(stamp(&path), before);
}
