use OperationState::{Blocked, Refused, Waiting};
use sync_core::SyncError;

use super::*;

#[test]
fn a_corrected_create_sends_its_dependents_in_order() {
    let (mut core, _computer) = core_with_refused_comment_and_blocked_reaction();
    let correction = insert_comment_with(FIXED, COMMENT, "shorter");
    fix(&mut core, REFUSED, correction).expect("fix");
    assert_eq!(send_all(&mut core), [FIXED, REACTION_OPERATION]);
}

#[test]
fn a_correction_is_a_new_save_at_the_end_of_the_line() {
    let (mut core, _computer) = core_with_refused_comment_and_blocked_reaction();
    let love = update("comment_reactions", REACTION, json!({"kind": "love"}));
    let love = save(&mut core, love);
    let other = save(&mut core, edit_individual(OTHER));
    let reaction_bytes = core.operations().expect("operations")[1]
        .request_bytes
        .clone();
    // The pull drops the server's copy of a record that only refused and
    // blocked edits change.
    download(&mut core, &json!({}));
    let seq = core.change_seq();

    // The same values again are a retry.
    let retry = insert_comment_with(FIXED, COMMENT, "Called the family");
    fix(&mut core, REFUSED, retry).expect("fix");

    assert_eq!(line(&core), [other, FIXED, REACTION_OPERATION, love]);
    assert_eq!(states(&core), [Waiting; 4]);
    assert_eq!(blockers(&core), [None; 4]);
    let operations = core.operations().expect("operations");
    let seqs: Vec<_> = operations.iter().map(|edit| edit.seq).collect();
    assert_eq!(seqs, [4, 5, 6, 7], "no number is used twice");
    let corrected = &operations[1];
    assert_eq!((corrected.attempts, &corrected.refusal_reason), (0, &None));
    assert_eq!(corrected.refused_change, None);
    assert_eq!(operations[2].request_bytes, reaction_bytes);
    assert!(row(&core, "comments", COMMENT).is_some());
    let reaction = row(&core, "comment_reactions", REACTION).expect("a visible reaction");
    assert_eq!(reaction["kind"], "love");
    let events = core.changes_since(seq);
    assert_eq!(events.len(), 1);
    assert_eq!(events[0].tables, ["comment_reactions", "comments"]);
}

#[test]
fn a_number_is_not_used_again_when_the_last_edit_is_corrected_or_undone() {
    let (mut core, _computer) = downloaded_core();
    save(&mut core, insert_comment(COMMENT));
    refuse_next(&mut core, "forbidden");
    let correction = insert_comment_with(FIXED, COMMENT, "shorter");
    fix(&mut core, REFUSED, correction).expect("fix");
    core.undo(FIXED, &[]).expect("undo");
    assert!(line(&core).is_empty());
    let receipt = core.submit(edit_title(NOTE, "next")).expect("save");
    assert_eq!(receipt.seq, 3);
}

#[test]
fn a_correction_can_use_a_record_made_later() {
    const LATER: Uuid = id(21);
    let (mut core, _computer) = downloaded_core();
    save(&mut core, insert_comment(COMMENT));
    refuse_next(&mut core, "constraint_violation");
    let later = insert(id(103), "individuals", LATER, json!({"name": "New"}));
    let later = save(&mut core, later);

    let about_later = json!({"individual_id": LATER, "body_text": "shorter"});
    let correction = insert(FIXED, "comments", COMMENT, about_later);
    fix(&mut core, REFUSED, correction).expect("fix");

    assert_eq!(dependents(&core, later), [FIXED]);
    assert_eq!(send_all(&mut core), [later, FIXED]);
}

#[test]
fn a_corrected_edit_shows_what_the_server_will_have() {
    let (mut core, _computer) = downloaded_core();
    let first = save(&mut core, edit_title(NOTE, "first"));
    save(&mut core, edit_title(NOTE, "second"));
    refuse_next(&mut core, "constraint_violation");
    accept_next(&mut core);
    assert_eq!(title(&core, NOTE), "second");

    let correction = edit_title(NOTE, "corrected");
    let correction_id = Uuid::parse_str(&correction.operation_id).expect("a UUID");
    fix(&mut core, first, correction).expect("fix");

    assert_eq!(title(&core, NOTE), "corrected", "before the send");
    assert_eq!(send_all(&mut core), [correction_id]);
    assert_eq!(title(&core, NOTE), "corrected", "after the send");
    download_title(&mut core, "corrected");
    assert!(line(&core).is_empty());
    assert_eq!(title(&core, NOTE), "corrected", "after the pull");
}

#[test]
fn a_correction_lies_on_top_of_the_server_version_of_the_last_pull() {
    let (mut core, _computer) = downloaded_core();
    let edit = save(&mut core, edit_title(NOTE, "first"));
    refuse_next(&mut core, "constraint_violation");
    download_title(&mut core, "changed on the server");

    fix(&mut core, edit, edit_title(NOTE, "corrected")).expect("fix");
    assert_eq!(title(&core, NOTE), "corrected");
    refuse_next(&mut core, "constraint_violation");

    assert_eq!(title(&core, NOTE), "changed on the server");
}

#[test]
fn an_edit_blocked_twice_stays_behind_both() {
    for is_person_first in [true, false] {
        let (mut core, _computer, person) = core_with_a_reaction_behind_two_refused_creates();
        assert_eq!(dependents(&core, person), [REACTION_OPERATION]);
        assert_eq!(dependents(&core, REFUSED), [REACTION_OPERATION]);
        let fix_person = insert(FIXED_AGAIN, "individuals", id(21), json!({"name": "Ana"}));
        let fix_comment = insert_comment_with(FIXED, COMMENT, "shorter");
        let mut fixes = [(person, fix_person), (REFUSED, fix_comment)];
        if !is_person_first {
            fixes.reverse();
        }
        let [(first, first_fix), (second, second_fix)] = fixes;
        let id_of = |fix: &Operation| Uuid::parse_str(&fix.operation_id).expect("a UUID");
        let ids = [id_of(&first_fix), id_of(&second_fix)];

        fix(&mut core, first, first_fix).expect("fix");
        assert_eq!(line(&core), [second, ids[0], REACTION_OPERATION]);
        assert_eq!(states(&core), [Refused, Waiting, Blocked]);
        assert_eq!(blockers(&core), [None, None, Some(second)]);
        assert_eq!(dependents(&core, ids[0]), [REACTION_OPERATION]);

        fix(&mut core, second, second_fix).expect("fix");
        assert_eq!(send_all(&mut core), [ids[0], ids[1], REACTION_OPERATION]);
    }
}

#[test]
fn a_correction_that_uses_a_refused_record_is_blocked_at_once() {
    let (mut core, _computer, person) = core_with_a_reaction_behind_two_refused_creates();
    let about_person = json!({"individual_id": id(21), "body_text": "shorter"});
    let correction = insert(FIXED, "comments", COMMENT, about_person);

    fix(&mut core, REFUSED, correction).expect("fix");

    assert_eq!(line(&core), [person, FIXED, REACTION_OPERATION]);
    assert_eq!(states(&core), [Refused, Blocked, Blocked]);
    assert_eq!(blockers(&core), [None, Some(person), Some(person)]);
    assert_eq!(row(&core, "comments", COMMENT), None);
    assert_eq!(dependents(&core, person), [FIXED, REACTION_OPERATION]);
}

#[test]
fn a_correction_keeps_edits_that_do_not_need_it_in_their_order() {
    let (mut core, _computer, older) = core_with_an_edit_that_outlived_its_blocker();
    let newer = save(&mut core, edit_reaction("celebrate"));
    let other = save(&mut core, edit_individual(OTHER));

    let correction = insert_comment_with(FIXED, COMMENT, "shorter");
    fix(&mut core, REFUSED, correction).expect("fix");

    let expected = [older, newer, other, FIXED, REACTION_OPERATION];
    assert_eq!(line(&core), expected);
    assert_eq!(states(&core), [Waiting; 5]);
    assert_eq!(blockers(&core), [None; 5]);
    for _ in 0..4 {
        accept_next(&mut core);
    }
    // The server has this reaction already.
    refuse_next(&mut core, "conflict");
    let reaction = row(&core, "comment_reactions", REACTION).expect("a visible reaction");
    assert_eq!(reaction["kind"], "celebrate");
}

#[test]
fn an_edit_that_waits_again_goes_behind_newer_ones_only_if_they_were_sent() {
    let (mut core, _computer, older) = core_with_an_edit_that_outlived_its_blocker();
    let sent = save(&mut core, edit_reaction("celebrate"));
    accept_next(&mut core);
    let newest = save(&mut core, edit_reaction("laugh"));

    discard(&mut core, REFUSED, &[REACTION_OPERATION]).expect("discard");

    assert_eq!(line(&core), [sent, older, newest]);
    let kind = |core: &Core| {
        let reaction = row(core, "comment_reactions", REACTION);
        reaction.expect("a visible reaction")["kind"].clone()
    };
    assert_eq!(kind(&core), "laugh");
    core.undo(newest, &[]).expect("undo");
    assert_eq!(kind(&core), "love", "what the server will have");
}

#[test]
fn a_correction_that_is_refused_again_blocks_the_same_edits() {
    let (mut core, _computer) = core_with_refused_comment_and_blocked_reaction();
    let correction = insert_comment_with(FIXED, COMMENT, "shorter");
    fix(&mut core, REFUSED, correction).expect("fix");
    refuse_next(&mut core, "forbidden");
    assert_eq!(states(&core), [Refused, Blocked]);
    assert_eq!(blockers(&core), [None, Some(FIXED)]);
    assert_eq!(row(&core, "comments", COMMENT), None);
    assert_eq!(row(&core, "comment_reactions", REACTION), None);

    let correction = insert_comment_with(FIXED_AGAIN, COMMENT, "shortest");
    fix(&mut core, FIXED, correction).expect("fix");
    assert_eq!(send_all(&mut core), [FIXED_AGAIN, REACTION_OPERATION]);
}

#[test]
fn a_correction_must_change_the_same_records_in_the_same_way() {
    let (mut core, _computer) = core_with_refused_comment_and_blocked_reaction();
    let comment = insert_comment_with(FIXED, COMMENT, "shorter");
    let update = Change::update("comments", COMMENT, object(json!({"body_text": "shorter"})));
    let edit = Change::update("notes", NOTE, object(json!({"title": "more"})));
    let create = comment.changes[0].clone();
    let before = snapshot(&core);
    for changes in [
        vec![update],
        vec![edit.clone()],
        vec![create, edit],
        insert_comment_with(FIXED, id(31), "shorter").changes,
    ] {
        let correction = Operation::new(FIXED, Some(WORKSPACE), changes);
        let result = fix(&mut core, REFUSED, correction);
        assert!(
            matches!(result, Err(SyncError::CorrectionMismatch)),
            "{result:?}"
        );
        assert_eq!(snapshot(&core), before);
    }
}

#[test]
fn a_correction_needs_an_id_that_no_edit_has() {
    let (mut core, _computer) = core_with_refused_comment_and_blocked_reaction();
    let before = snapshot(&core);
    for used in [REFUSED, REACTION_OPERATION] {
        let correction = insert_comment_with(used, COMMENT, "shorter");
        let result = fix(&mut core, REFUSED, correction);
        assert!(
            matches!(result, Err(SyncError::OperationIdReused { operation_id }) if operation_id == used),
            "{result:?}"
        );
        assert_eq!(snapshot(&core), before);
    }
}

#[test]
fn a_correction_fails_like_a_new_save_and_changes_nothing() {
    let (mut core, _computer) = downloaded_core();
    let edit = save(&mut core, edit_title(NOTE, "first"));
    refuse_next(&mut core, "constraint_violation");
    save(&mut core, edit_individual(OTHER));

    let before = snapshot(&core);
    let correction = update("notes", NOTE, json!({"missing": "column"}));
    let result = fix(&mut core, edit, correction);
    assert!(
        matches!(result, Err(SyncError::UnknownColumn { .. })),
        "{result:?}"
    );
    assert_eq!(snapshot(&core), before);

    let is_gone = Answers(|_: &Value| {
        Ok(
            json!({"serverId": SERVER, "changes": {}, "gone": {"notes": [NOTE]}, "more": {},
            "complete": true}),
        )
    });
    pull(&mut core, &is_gone).expect("the note is gone");
    let before = snapshot(&core);
    let result = fix(&mut core, edit, edit_title(NOTE, "corrected"));
    assert!(
        matches!(result, Err(SyncError::RowNotFound { .. })),
        "{result:?}"
    );
    assert_eq!(snapshot(&core), before);
}

#[test]
fn only_a_refused_edit_can_be_corrected() {
    let (mut core, _computer) = core_with_refused_comment_and_blocked_reaction();
    let waiting = save(&mut core, edit_title(NOTE, "waiting"));
    let before = snapshot(&core);
    for edit in [REACTION_OPERATION, waiting, id(999)] {
        let correction = insert_comment_with(FIXED, COMMENT, "shorter");
        let result = fix(&mut core, edit, correction);
        assert!(matches!(result, Err(SyncError::NotRefused)), "{result:?}");
    }
    let result = discard(&mut core, waiting, &[]);
    assert!(matches!(result, Err(SyncError::NotRefused)), "{result:?}");
    assert_eq!(snapshot(&core), before);
}
