use std::time::Duration;

use OperationState::{Accepted, Refused, Sending, Waiting};
use rusqlite::Connection;
use sync_core::SyncError;
use sync_core::ports::PauseReason;
use sync_core::send::{next_send_at, retry_now, settle};

use super::*;

const FIVE_MINUTES: Duration = Duration::from_mins(5);

fn accepted(operation: Uuid) -> Vec<u8> {
    json!({"operationId": operation, "status": "accepted", "rows": {}})
        .to_string()
        .into_bytes()
}

fn refused(operation: Uuid, change: u32) -> Vec<u8> {
    json!({"operationId": operation, "status": "refused", "reason": "forbidden",
        "change": change})
    .to_string()
    .into_bytes()
}

fn rolled_back() -> DeliveryError {
    DeliveryError::from_database_code("40001", "another save met this one")
}

/// Everything a person or the next send could notice.
fn snapshot(core: &Core) -> (Vec<sync_core::OperationRecord>, Vec<Vec<Row>>, u64) {
    let rows = ["individuals", "comments", "comment_reactions", "notes"]
        .map(|table| core.read(Read::table(table)).expect("read the table"));
    let operations = core.operations().expect("operations");
    (operations, rows.to_vec(), core.change_seq())
}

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

fn pause(core: &Core) -> Option<PauseReason> {
    core.status().expect("status").pause
}

#[test]
fn an_outdated_app_keeps_its_edit_and_asks_again_after_five_minutes() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    let now = Instant::now();
    let outdated = json!({"operationId": COMMENT_OPERATION, "status": "update_required"});
    let outdated = || Ok(outdated.to_string().into_bytes());

    let attempt = claimed(&mut core, now);
    let result = settle(&mut core, attempt, outdated(), now);
    assert!(
        matches!(result, Err(SyncError::UpdateRequired)),
        "{result:?}"
    );
    assert_eq!(states(&core), [Waiting]);
    assert_eq!(pause(&core), Some(PauseReason::UpdateRequired));
    assert_eq!(next_send_at(&core), Some(now + FIVE_MINUTES));

    retry_now(&mut core);
    let attempt = claimed(&mut core, now);
    let lost = Err(DeliveryError::unknown("reply lost"));
    settle(&mut core, attempt, lost, now).expect_err("the reply is lost");
    assert_eq!(pause(&core), Some(PauseReason::UpdateRequired));

    let later = now + FIVE_MINUTES;
    let attempt = claimed(&mut core, later);
    settle(&mut core, attempt, outdated(), later).expect_err("still outdated");
    assert_eq!(states(&core), [Sending], "the lost reply is still unknown");

    let attempt = claimed(&mut core, later + FIVE_MINUTES);
    settle(&mut core, attempt, Ok(accepted(COMMENT_OPERATION)), later).expect("settle");
    assert_eq!(pause(&core), None);
}

/// A core whose server just said that the app is outdated, and the next attempt.
fn attempt_of_an_outdated_app(now: Instant) -> (Core, SendAttempt, Computer) {
    let (mut core, computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    let outdated = json!({"operationId": COMMENT_OPERATION, "status": "update_required"});
    let outdated = Ok(outdated.to_string().into_bytes());
    let attempt = claimed(&mut core, now);
    settle(&mut core, attempt, outdated, now).expect_err("the app is outdated");
    retry_now(&mut core);
    let attempt = claimed(&mut core, now);
    (core, attempt, computer)
}

#[test]
fn a_failure_never_ends_the_pause_of_an_outdated_app() {
    for reply in [
        Err(DeliveryError::never_sent("offline")),
        Err(DeliveryError::unknown("timeout")),
        Err(DeliveryError::unknown("busy").with_retry_after(FIVE_MINUTES)),
        Err(rolled_back()),
        Ok(b"no JSON".to_vec()),
        Ok(accepted(REACTION_OPERATION)),
    ] {
        let now = Instant::now();
        let label = format!("{reply:?}");
        let (mut core, attempt, _computer) = attempt_of_an_outdated_app(now);
        settle(&mut core, attempt, reply, now).expect_err("the edit is not settled");
        assert_eq!(pause(&core), Some(PauseReason::UpdateRequired), "{label}");
    }
}

#[test]
fn an_accepted_edit_ends_the_pause_of_an_outdated_app_although_it_cannot_be_stored() {
    let now = Instant::now();
    let (mut core, attempt, computer) = attempt_of_an_outdated_app(now);
    Connection::open(&computer.path)
        .expect("open the store")
        .execute_batch(
            "CREATE TRIGGER stop BEFORE UPDATE ON operations
             BEGIN SELECT RAISE(ABORT, 'no'); END",
        )
        .expect("stop every settlement");
    let result = settle(&mut core, attempt, Ok(accepted(COMMENT_OPERATION)), now);
    assert!(matches!(result, Err(SyncError::Storage(_))), "{result:?}");
    assert_eq!(pause(&core), None);
}

#[test]
fn a_settlement_that_cannot_be_stored_leads_to_the_same_bytes_again() {
    let (mut core, computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    let now = Instant::now();
    let attempt = claimed(&mut core, now);
    let bytes = attempt.request_bytes().to_vec();
    let store = Connection::open(&computer.path).expect("open the store");
    store
        .execute_batch(
            "CREATE TRIGGER stop BEFORE UPDATE ON operations
             BEGIN SELECT RAISE(ABORT, 'no'); END",
        )
        .expect("stop every settlement");

    let reply = Ok(accepted(COMMENT_OPERATION));
    let result = settle(&mut core, attempt, reply, now);
    assert!(matches!(result, Err(SyncError::Storage(_))), "{result:?}");
    assert_eq!(states(&core), [Sending]);

    store
        .execute_batch("DROP TRIGGER stop")
        .expect("allow settlements");
    let next = next_send_at(&core).expect("a wait after the failure");
    let attempt = claimed(&mut core, next);
    assert_eq!(attempt.request_bytes(), bytes);
    settle(&mut core, attempt, Ok(accepted(COMMENT_OPERATION)), next).expect("settle");
    assert_eq!(states(&core), [Accepted]);
}

#[test]
fn a_failure_that_cannot_be_stored_counts_only_if_the_server_may_have_answered() {
    let (mut core, computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    // A claim clears the last error and stays possible.
    Connection::open(&computer.path)
        .expect("open the store")
        .execute_batch(
            "CREATE TRIGGER stop BEFORE UPDATE ON operations WHEN NEW.last_error IS NOT NULL
             BEGIN SELECT RAISE(ABORT, 'no'); END",
        )
        .expect("stop the settlement of every failure");
    let now = Instant::now();
    let fail = |core: &mut Core, error: DeliveryError| {
        let attempt = claimed(core, now);
        let result = settle(core, attempt, Err(error), now);
        assert!(matches!(result, Err(SyncError::Storage(_))), "{result:?}");
    };

    for _ in 0..5 {
        fail(&mut core, DeliveryError::never_sent("offline"));
        assert_eq!(next_send_at(&core), None);
    }
    assert_eq!(problems(&core), [false]);

    for _ in 0..5 {
        fail(&mut core, DeliveryError::unknown("timeout"));
        retry_now(&mut core);
    }
    assert_eq!(problems(&core), [true]);
    let hour = Duration::from_hours(1);
    fail(&mut core, rolled_back().with_retry_after(hour));
    assert_eq!(next_send_at(&core), Some(now + hour));
}

#[test]
fn the_wait_doubles_with_each_failure_and_ends_with_a_restart() {
    let (mut core, computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    let mut now = Instant::now();
    assert_eq!(next_send_at(&core), None);
    for limit_secs in [2, 4, 8] {
        let attempt = claimed(&mut core, now);
        settle(&mut core, attempt, Err(rolled_back()), now).expect_err("rolled back");
        let next = next_send_at(&core).expect("a wait after the failure");
        let limit = Duration::from_secs(limit_secs);
        assert!(now + limit / 2 <= next && next <= now + limit);
        let too_early = now + (next - now) / 2;
        assert!(claim(&mut core, too_early).expect("claim").is_none());
        now = next;
    }
    let attempt = claimed(&mut core, now);
    settle(&mut core, attempt, Err(rolled_back()), now).expect_err("rolled back");
    drop(core);

    let mut core = computer.open();
    assert_eq!(next_send_at(&core), None);
    claimed(&mut core, now);
}

#[test]
fn a_wait_the_server_asked_for_cannot_be_skipped() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    let now = Instant::now();
    let fail = |core: &mut Core, now: Instant, asked: Duration| {
        let attempt = claimed(core, now);
        let busy = rolled_back().with_retry_after(asked);
        settle(core, attempt, Err(busy), now).expect_err("the server is busy");
    };

    let hour = Duration::from_hours(1);
    fail(&mut core, now, hour);
    assert_eq!(next_send_at(&core), Some(now + hour));
    retry_now(&mut core);
    assert_eq!(next_send_at(&core), Some(now + hour));

    let now = now + hour;
    let moment = Duration::from_millis(1);
    fail(&mut core, now, moment);
    assert!(next_send_at(&core) > Some(now + moment), "the longer wait");
    retry_now(&mut core);
    assert_eq!(next_send_at(&core), Some(now + moment));

    // Too long for the clock, so only the ordinary wait is left.
    let start = now + moment;
    fail(&mut core, start, Duration::MAX);
    assert!(
        next_send_at(&core).is_some_and(|next| next > start && next <= start + FIVE_MINUTES),
        "the ordinary wait"
    );
}

fn problems(core: &Core) -> Vec<bool> {
    let operations = core.operations().expect("operations");
    operations
        .iter()
        .map(|operation| operation.has_repeated_failures)
        .collect()
}

/// Fails the next edit and skips the wait.
fn fail_next(core: &mut Core, error: DeliveryError) {
    let now = Instant::now();
    let attempt = claimed(core, now);
    settle(core, attempt, Err(error), now).expect_err("the edit is not settled");
    retry_now(core);
}

#[test]
fn the_fifth_failure_marks_the_edit_until_it_settles() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    core.submit(edit_title(NOTE, "later")).expect("save");
    for _ in 0..4 {
        fail_next(&mut core, DeliveryError::unknown("timeout"));
        assert_eq!(problems(&core), [false, false]);
    }
    fail_next(&mut core, rolled_back());
    assert_eq!(problems(&core), [true, false]);

    let now = Instant::now();
    let attempt = claimed(&mut core, now);
    settle(&mut core, attempt, Ok(accepted(COMMENT_OPERATION)), now).expect("settle");
    fail_next(&mut core, rolled_back());
    assert_eq!(problems(&core), [false, false], "the count starts over");
}

#[test]
fn undoing_the_edit_that_keeps_failing_ends_the_wait_and_the_count() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    core.submit(edit_title(NOTE, "later")).expect("save");
    for _ in 0..3 {
        fail_next(&mut core, rolled_back());
    }
    let now = Instant::now();
    let attempt = claimed(&mut core, now);
    settle(&mut core, attempt, Err(rolled_back()), now).expect_err("rolled back");
    assert!(next_send_at(&core).is_some_and(|next| next > now));

    core.undo(COMMENT_OPERATION, &[]).expect("undo");

    assert_eq!(next_send_at(&core), None, "another edit need not wait");
    fail_next(&mut core, rolled_back());
    assert_eq!(problems(&core), [false]);
    assert_eq!(pause(&core), None);
}

#[test]
fn undoing_an_edit_that_an_outdated_app_sent_ends_the_pause() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    let now = Instant::now();
    let attempt = claimed(&mut core, now);
    let outdated = json!({"operationId": COMMENT_OPERATION, "status": "update_required"});
    let outdated = Ok(outdated.to_string().into_bytes());
    settle(&mut core, attempt, outdated, now).expect_err("the app is outdated");
    core.undo(COMMENT_OPERATION, &[]).expect("undo");
    assert_eq!((pause(&core), next_send_at(&core)), (None, None));
}

#[test]
fn an_outdated_app_stays_paused_while_another_edit_waits() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    refuse_next(&mut core, "forbidden");
    let [first, second] = ["first", "second"].map(|title| {
        let receipt = core.submit(edit_title(NOTE, title)).expect("save");
        receipt.operation_id
    });
    let now = Instant::now();
    let attempt = claimed(&mut core, now);
    let outdated = json!({"operationId": first, "status": "update_required"});
    let outdated = Ok(outdated.to_string().into_bytes());
    settle(&mut core, attempt, outdated, now).expect_err("the app is outdated");

    core.undo(first, &[]).expect("undo");
    assert_eq!(pause(&core), Some(PauseReason::UpdateRequired));
    assert_eq!(next_send_at(&core), Some(now + FIVE_MINUTES));

    core.undo(second, &[]).expect("undo");
    assert_eq!(states(&core), [Refused]);
    assert_eq!((pause(&core), next_send_at(&core)), (None, None));
}

#[test]
fn undoing_an_edit_keeps_the_wait_that_the_server_asked_for() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    let later = edit_title(NOTE, "later");
    core.submit(later.clone()).expect("save");
    let now = Instant::now();
    let hour = Duration::from_hours(1);
    let attempt = claimed(&mut core, now);
    let busy = rolled_back().with_retry_after(hour);
    settle(&mut core, attempt, Err(busy), now).expect_err("the server is busy");

    let later = Uuid::parse_str(&later.operation_id).expect("a UUID");
    core.undo(later, &[]).expect("undo");
    core.undo(COMMENT_OPERATION, &[]).expect("undo");

    assert_eq!(next_send_at(&core), Some(now + hour));
}

#[test]
fn undoing_another_edit_keeps_the_count_of_the_failing_one() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    let later = core.submit(edit_title(NOTE, "later")).expect("save");
    for _ in 0..4 {
        fail_next(&mut core, rolled_back());
    }
    core.undo(later.operation_id, &[]).expect("undo");
    fail_next(&mut core, rolled_back());
    assert_eq!(problems(&core), [true]);
}

#[test]
fn a_failure_counts_only_for_the_edit_that_failed() {
    let (mut core, _computer) = downloaded_core();
    let with_file = edit_title(NOTE, "with file");
    let with_file = core.submit_waiting_for_file(with_file).expect("save");
    core.submit(insert_comment(COMMENT)).expect("save");
    for _ in 0..4 {
        fail_next(&mut core, rolled_back());
    }
    core.file_ready(with_file.operation_id)
        .expect("the file arrived");
    fail_next(&mut core, rolled_back());
    assert_eq!(problems(&core), [false, false]);
}

#[test]
fn an_edit_that_cannot_be_read_stops_the_line_and_stays() {
    for damage in [
        "UPDATE operations SET operation_id = 'damaged' WHERE seq = 1",
        "UPDATE operations SET request_bytes = x'00' WHERE seq = 1",
        "UPDATE operations SET request_bytes = (SELECT request_bytes FROM operations
           WHERE seq = 2) WHERE seq = 1",
    ] {
        let (mut core, computer) = downloaded_core();
        core.submit(insert_comment(COMMENT)).expect("save");
        core.submit(edit_title(NOTE, "later")).expect("save");
        let store = Connection::open(&computer.path).expect("open the store");
        store.execute(damage, []).expect("damage the first edit");

        for _ in 0..2 {
            let result = claim(&mut core, Instant::now());
            assert!(
                matches!(result, Err(SyncError::CorruptState { .. })),
                "{damage}: {result:?}"
            );
        }
        let stored: String = store
            .query_row(
                "SELECT group_concat(state ORDER BY seq) FROM operations",
                [],
                |row| row.get(0),
            )
            .expect("read the states");
        assert_eq!(stored, "waiting,waiting", "{damage}");
    }
}

#[test]
fn a_repair_that_needs_an_unreadable_edit_changes_nothing() {
    let (mut core, computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    core.submit(insert_reaction(REACTION, COMMENT))
        .expect("save");
    core.submit(edit_title(NOTE, "first")).expect("save");
    let second = core.submit(edit_title(NOTE, "second")).expect("save");
    refuse_next(&mut core, "forbidden");
    Connection::open(&computer.path)
        .expect("open the store")
        .execute(
            "UPDATE operations SET request_bytes = x'00' WHERE seq IN (2, 3)",
            [],
        )
        .expect("damage the reaction and the first title");
    let before = snapshot(&core);

    // The correction moves the reaction, and without the second title the row
    // needs the first one.
    let correction = insert_comment_with(id(110), COMMENT, "shorter");
    let results = [
        core.resolve(COMMENT_OPERATION, Resolution::Fix(correction)),
        core.undo(second.operation_id, &[]),
    ];

    for result in results {
        assert!(
            matches!(result, Err(SyncError::CorruptState { .. })),
            "{result:?}"
        );
    }
    assert_eq!(snapshot(&core), before);
}

#[test]
fn a_refusal_ends_the_pause_and_the_count_of_failures() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    core.submit(edit_title(NOTE, "later")).expect("save");
    for _ in 0..4 {
        fail_next(&mut core, DeliveryError::unknown("timeout"));
    }
    let now = Instant::now();
    let attempt = claimed(&mut core, now);
    let outdated = json!({"operationId": COMMENT_OPERATION, "status": "update_required"});
    let outdated = Ok(outdated.to_string().into_bytes());
    settle(&mut core, attempt, outdated, now).expect_err("the app is outdated");
    assert_eq!(pause(&core), Some(PauseReason::UpdateRequired));

    retry_now(&mut core);
    let attempt = claimed(&mut core, now);
    settle(&mut core, attempt, Ok(refused(COMMENT_OPERATION, 0)), now).expect("settle");
    assert_eq!(pause(&core), None);
    assert_eq!(next_send_at(&core), None);
    fail_next(&mut core, rolled_back());
    assert_eq!(problems(&core), [false, false], "the count starts over");
}

#[test]
fn a_computer_without_a_connection_shows_no_problem_and_needs_no_wait() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    let now = Instant::now();
    for _ in 0..10 {
        let attempt = claimed(&mut core, now);
        let offline = Err(DeliveryError::never_sent("offline"));
        settle(&mut core, attempt, offline, now).expect_err("offline");
        assert_eq!(next_send_at(&core), None);
    }
    assert_eq!(problems(&core), [false]);
}

#[test]
fn a_database_code_tells_whether_anything_can_have_been_stored() {
    for code in ["40001", "42501", "57014", "42P01", "P0001"] {
        let error = DeliveryError::from_database_code(code, code);
        assert!(
            matches!(error, DeliveryError::NeverSent { .. }),
            "{error:?}"
        );
    }
    for code in [
        "08006", "08P01", "57P01", "57P03", "", "PGRST301", "4000", "42p01",
    ] {
        let error = DeliveryError::from_database_code(code, code);
        assert!(matches!(error, DeliveryError::Unknown { .. }), "{error:?}");
    }
}
