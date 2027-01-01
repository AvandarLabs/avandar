use OperationState::{Accepted, Refused, Sending, Waiting};
use rusqlite::Connection;
use sync_core::SyncError;
use sync_core::send::{next_send_at, retry_now, settle};

use super::*;

fn core_with_an_attempt_of_an_earlier_process() -> (Core, SendAttempt, Computer) {
    let (mut core, computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    let stale = claimed(&mut core, Instant::now());
    drop(core);
    (computer.open(), stale, computer)
}

#[test]
fn a_reply_for_an_old_attempt_changes_nothing() {
    let (mut core, stale, _computer) = core_with_an_attempt_of_an_earlier_process();
    let before = snapshot(&core);
    let late = settle(
        &mut core,
        stale,
        Ok(accepted(COMMENT_OPERATION)),
        Instant::now(),
    );
    assert!(matches!(late, Err(SyncError::SendSuperseded)), "{late:?}");
    assert_eq!(snapshot(&core), before);
}

#[test]
fn a_reply_for_an_old_attempt_leaves_the_open_one_to_settle() {
    let (mut core, stale, _computer) = core_with_an_attempt_of_an_earlier_process();
    let now = Instant::now();
    let open = claimed(&mut core, now);
    settle(&mut core, stale, Err(rolled_back()), now).expect_err("the attempt is over");
    assert!(
        claim(&mut core, now).expect("claim").is_none(),
        "still open"
    );
    settle(&mut core, open, Ok(accepted(COMMENT_OPERATION)), now).expect("settle");
    assert_eq!(states(&core), [Accepted]);
}

#[test]
fn a_reply_changes_nothing_when_the_edit_is_no_longer_being_sent() {
    for change in [
        "UPDATE operations SET state = 'waiting'",
        "UPDATE operations SET operation_id = '99999999-9999-4999-8999-999999999999'",
        "DELETE FROM operations",
    ] {
        let (mut core, computer) = downloaded_core();
        core.submit(insert_comment(COMMENT)).expect("save");
        let attempt = claimed(&mut core, Instant::now());
        Connection::open(&computer.path)
            .and_then(|store| {
                store.pragma_update(None, "foreign_keys", "ON")?;
                store.execute(change, [])
            })
            .expect("change the stored edit");
        let before = snapshot(&core);

        let reply = Ok(accepted(COMMENT_OPERATION));
        let late = settle(&mut core, attempt, reply, Instant::now());

        assert!(matches!(late, Err(SyncError::SendSuperseded)), "{late:?}");
        assert_eq!(snapshot(&core), before, "{change}");
    }
}

#[test]
fn the_computer_can_be_used_while_the_server_answers() {
    let (mut core, _computer) = downloaded_core();
    core.submit(edit_title(NOTE, "first")).expect("save");
    let now = Instant::now();
    let attempt = claimed(&mut core, now);

    core.submit(edit_title(NOTE, "second")).expect("save");
    assert_eq!(title(&core, NOTE), "second");
    retry_now(&mut core);
    assert!(
        claim(&mut core, now).expect("claim").is_none(),
        "one at a time"
    );

    let reply = Ok(accepted(attempt.operation_id()));
    settle(&mut core, attempt, reply, now).expect("settle");
    assert_eq!(states(&core), [Accepted, Waiting]);
    assert_eq!(title(&core, NOTE), "second");
}

#[test]
fn a_rolled_back_save_is_sent_unchanged_until_it_settles_once() {
    let (mut core, computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    core.submit(edit_title(NOTE, "later")).expect("save");
    let mut sent = Vec::new();
    let mut now = Instant::now();
    // Before the lost reply the line can prove that nothing was stored. After
    // it, only the server can say what became of the edit.
    for (result, expected) in [
        (rolled_back(), Waiting),
        (DeliveryError::unknown("reply lost"), Sending),
        (rolled_back(), Sending),
        (DeliveryError::never_sent("offline"), Sending),
    ] {
        let attempt = claimed(&mut core, now);
        sent.push(attempt.request_bytes().to_vec());
        settle(&mut core, attempt, Err(result), now).expect_err("not settled yet");
        assert_eq!(states(&core), [expected, Waiting]);
        now = next_send_at(&core).unwrap_or(now);
    }

    drop(core);
    let mut core = computer.open();
    let attempt = claimed(&mut core, now);
    sent.push(attempt.request_bytes().to_vec());
    settle(&mut core, attempt, Ok(accepted(COMMENT_OPERATION)), now).expect("settle");

    assert_eq!(states(&core), [Accepted, Waiting]);
    assert!(sent.iter().all(|bytes| *bytes == sent[0]), "same bytes");
    assert_eq!(core.operations().expect("operations")[0].attempts, 5);
}

#[test]
fn a_rollback_after_a_restart_does_not_tell_what_became_of_the_first_send() {
    let (mut core, computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    let now = Instant::now();
    let attempt = claimed(&mut core, now);
    let lost = Err(DeliveryError::unknown("reply lost"));
    settle(&mut core, attempt, lost, now).expect_err("the reply is lost");
    drop(core);

    let mut core = computer.open();
    let attempt = claimed(&mut core, now);
    settle(&mut core, attempt, Err(rolled_back()), now).expect_err("rolled back");
    assert_eq!(states(&core), [Sending]);
}

#[test]
fn a_reply_that_does_not_name_the_result_of_the_edit_is_asked_for_again() {
    let bytes = |reply: Value| reply.to_string().into_bytes();
    for reply in [
        b"<html>gateway</html>".to_vec(),
        bytes(json!({"operationId": COMMENT_OPERATION, "status": "paused"})),
        bytes(json!({"operationId": "comment", "status": "accepted"})),
        accepted(REACTION_OPERATION),
    ] {
        let (mut core, _computer) = downloaded_core();
        core.submit(insert_comment(COMMENT)).expect("save");
        let now = Instant::now();
        let attempt = claimed(&mut core, now);
        let result = settle(&mut core, attempt, Ok(reply), now);
        assert!(
            matches!(result, Err(SyncError::InvalidResponse { .. })),
            "{result:?}"
        );
        assert_eq!(states(&core), [Sending]);
        assert!(next_send_at(&core).is_some_and(|next| next > now));
    }
}

#[test]
fn a_refusal_keeps_its_reason_and_the_refused_change() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    core.submit(edit_title(NOTE, "later")).expect("save");
    refuse_next(&mut core, "unavailable");
    let operations = core.operations().expect("operations");
    let refused = &operations[0];
    assert_eq!(refused.state, Refused);
    assert_eq!(refused.refusal_reason.as_deref(), Some("unavailable"));
    assert_eq!(refused.refused_change, Some(0));
    assert_eq!(operations[1].refused_change, None);
}

#[test]
fn a_refusal_names_the_change_that_the_server_refused() {
    let (mut core, _computer) = downloaded_core();
    let changes = ["first", "second"]
        .map(|title| Change::update("notes", NOTE, object(json!({"title": title}))));
    core.submit(Operation::new(
        COMMENT_OPERATION,
        Some(WORKSPACE),
        changes.to_vec(),
    ))
    .expect("save");
    let now = Instant::now();
    let attempt = claimed(&mut core, now);
    settle(&mut core, attempt, Ok(refused(COMMENT_OPERATION, 1)), now).expect("settle");
    let operations = core.operations().expect("operations");
    assert_eq!(operations[0].refused_change, Some(1));
}
