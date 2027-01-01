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

/// A server that holds the note as this computer downloaded it.
fn server_with_note() -> SavedRows {
    let note = json!({"id": NOTE, "workspace_id": WORKSPACE, "title": "on the server",
        "body": "text"});
    SavedRows::holding(&[("notes", note)])
}

#[test]
fn the_edit_behind_a_refused_one_names_the_value_before_it() {
    for has_restart in [false, true] {
        let (mut core, computer) = downloaded_core();
        save(&mut core, change_title("on the server", "first"));
        let second = save(&mut core, change_title("first", "second"));
        let third = save(&mut core, change_title("second", "third"));
        refuse_next(&mut core, "constraint_violation");
        if has_restart {
            drop(core);
            core = computer.open();
        }

        let from = |core: &Core, edit| sent_change(core, edit)["from"]["title"].clone();
        assert_eq!(from(&core, second), "on the server");
        assert_eq!(from(&core, third), "second", "the second edit comes first");
        let server = server_with_note();
        assert!(server.take_all(&mut core).is_empty(), "{has_restart}");
        assert_eq!(server.value("notes", NOTE, "title"), Some(json!("third")));
    }
}

#[test]
fn a_strict_edit_of_another_field_is_accepted_after_the_refusal() {
    for has_restart in [false, true] {
        let (mut core, computer) = downloaded_core();
        download_comment(&mut core);
        let server = SavedRows::holding(&[(
            "comments",
            Value::Object(row(&core, "comments", COMMENT).expect("a visible comment")),
        )]);
        let text = Change::update("comments", COMMENT, object(json!({"body_text": "first"})))
            .with_from(object(json!({"body_text": "on the server"})));
        save(&mut core, edit(text));
        let seen = row(&core, "comments", COMMENT).expect("a visible comment");
        let link = Change::update("comments", COMMENT, object(json!({"individual_id": OTHER})))
            .with_from(seen)
            .only_if_unchanged();
        let strict = save(&mut core, edit(link));
        refuse_next(&mut core, "constraint_violation");
        if has_restart {
            drop(core);
            core = computer.open();
        }

        assert_eq!(sent_change(&core, strict)["onlyIfUnchanged"], true);
        assert!(server.take_all(&mut core).is_empty());
        assert_eq!(states(&core), [Refused, OperationState::Accepted]);
    }
}

#[test]
fn an_edit_that_names_another_value_than_the_refused_one_keeps_it() {
    let (mut core, _computer) = downloaded_core();
    save(&mut core, change_title("on the server", "first"));
    let after_a_change = save(&mut core, change_title("from a colleague", "second"));
    let without = save(&mut core, edit_title(NOTE, "third"));
    let named = save(&mut core, change_title("first", "fourth"));
    let before = core.operations().expect("operations");
    refuse_next(&mut core, "constraint_violation");

    let bytes = |edit| {
        let edits = core.operations().expect("operations");
        let mut edits = edits.into_iter().chain(before.clone());
        let now = edits.find(|saved| saved.operation_id == edit);
        let old = edits.find(|saved| saved.operation_id == edit);
        now.map(|edit| edit.request_bytes) == old.map(|edit| edit.request_bytes)
    };
    for edit in [after_a_change, without, named] {
        assert!(bytes(edit), "an edit in between changes the title");
    }
}

#[test]
fn a_refusal_changes_values_that_differ_only_in_empty_names() {
    let pages = table(
        "pages",
        &[],
        vec![column("config", "json", "insert_optional_updatable")],
    );
    let computer = Computer::new(catalog_with(vec![pages]));
    let mut core = computer.download();
    let config = |from: Value, to: Value| {
        let change = Change::update("pages", id(80), object(json!({"config": to})));
        edit(change.with_from(object(json!({"config": from}))))
    };
    let start = json!({"zoom": 1});
    let page = json!({"id": id(80), "workspace_id": WORKSPACE, "config": start});
    let changes = json!({"pages": [{"key": id(80), "version": "1", "row": page}]});
    download(&mut core, &changes);
    let first = json!({"zoom": 2, "layers": [{"name": "a", "color": null}], "title": null});
    save(&mut core, config(start.clone(), first));
    let seen = json!({"zoom": 2, "layers": [{"name": "a"}]});
    let second = save(&mut core, config(seen, json!({"zoom": 3})));

    refuse_next(&mut core, "constraint_violation");

    assert_eq!(sent_change(&core, second)["from"]["config"], start);
}

#[test]
fn an_edit_behind_a_corrected_create_names_the_corrected_value() {
    let change_text = |from: &str, text: &str| {
        let change = Change::update("comments", COMMENT, object(json!({"body_text": text})));
        edit(change.with_from(object(json!({"body_text": from}))))
    };
    for has_restart in [false, true] {
        let (mut core, computer) = downloaded_core();
        save(&mut core, insert_comment_with(REFUSED, COMMENT, "first"));
        let second = save(&mut core, change_text("first", "second"));
        let third = save(&mut core, change_text("second", "third"));
        refuse_next(&mut core, "constraint_violation");
        let late = save(&mut core, change_text("third", "fourth"));
        if has_restart {
            drop(core);
            core = computer.open();
        }

        let correction = insert_comment_with(FIXED, COMMENT, "corrected");
        fix(&mut core, REFUSED, correction).expect("fix");

        let from = |edit| sent_change(&core, edit)["from"]["body_text"].clone();
        assert_eq!(
            [second, third, late].map(from),
            ["corrected", "second", "third"]
        );
        let server = SavedRows::default();
        assert!(server.take_all(&mut core).is_empty());
        assert_eq!(
            server.value("comments", COMMENT, "body_text"),
            Some(json!("fourth"))
        );
    }
}

#[test]
fn a_repeated_save_is_the_same_edit_after_its_starting_value_was_corrected() {
    let (mut core, _computer) = downloaded_core();
    save(&mut core, change_title("on the server", "first"));
    let second = change_title("first", "second");
    let saved = core.submit(second.clone()).expect("save");
    refuse_next(&mut core, "constraint_violation");
    let before = core.operations().expect("operations");

    let repeated = core.submit(second.clone()).expect("the same save again");

    assert_eq!((repeated.seq, repeated.rows), (saved.seq, saved.rows));
    assert_eq!(core.operations().expect("operations"), before);
    let mut other = second;
    other.changes[0] = other.changes[0].clone().only_if_unchanged();
    let result = core.submit(other);
    assert!(
        matches!(result, Err(SyncError::OperationIdReused { .. })),
        "{result:?}"
    );
}

/// Edits the title and refers to the comment in the same save.
fn link_and_change_title(core: &mut Core, from: &str, title: &str) -> Uuid {
    let change = Change::update("notes", NOTE, object(json!({"title": title})));
    let changes = vec![
        insert_reaction(REACTION, COMMENT).changes.remove(0),
        change.with_from(object(json!({"title": from}))),
    ];
    save(core, Operation::new(id(106), Some(WORKSPACE), changes))
}

#[test]
fn an_edit_behind_one_that_a_refusal_hides_names_the_value_before_it() {
    let (mut core, _computer) = downloaded_core();
    save(&mut core, insert_comment(COMMENT));
    let hidden = link_and_change_title(&mut core, "on the server", "hidden");
    let shown = save(&mut core, change_title("hidden", "shown"));
    refuse_next(&mut core, "constraint_violation");

    assert_eq!(states(&core), [Refused, Blocked, Waiting]);
    assert_eq!(sent_change(&core, shown)["from"]["title"], "on the server");
    assert!(server_with_note().take_all(&mut core).is_empty());
    discard(&mut core, REFUSED, &[hidden]).expect("discard");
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
