use OperationState::{Accepted, Blocked, Refused, Sending, Waiting};
use sync_core::SyncError;
use sync_core::send::{next_send_at, settle};

use super::*;

#[test]
fn a_discard_removes_what_the_person_saw_and_nothing_else() {
    let (mut core, _computer) = core_with_refused_comment_and_blocked_reaction();
    let other = save(&mut core, edit_individual(OTHER));
    assert_eq!(dependents(&core, REFUSED), [REACTION_OPERATION]);
    let love = update("comment_reactions", REACTION, json!({"kind": "love"}));
    let love = save(&mut core, love);

    let before = snapshot(&core);
    for seen in [&[REACTION_OPERATION][..], &[], &[REACTION_OPERATION, other]] {
        let result = discard(&mut core, REFUSED, seen);
        assert!(
            matches!(result, Err(SyncError::DependentsChanged)),
            "{result:?}"
        );
        assert_eq!(snapshot(&core), before);
    }

    let seen = dependents(&core, REFUSED);
    assert_eq!(seen, [REACTION_OPERATION, love]);
    discard(&mut core, REFUSED, &seen).expect("discard");
    assert_eq!(line(&core), [other]);
    assert_eq!(row(&core, "comments", COMMENT), None);
    assert_eq!(send_all(&mut core), [other]);
}

fn server_with_note() -> SavedRows {
    let note = json!({"id": NOTE, "workspace_id": WORKSPACE, "title": "on the server"});
    SavedRows::holding(&[("notes", note)])
}

#[test]
fn the_edit_behind_an_undone_or_discarded_one_names_the_value_before_it() {
    for is_refused in [false, true] {
        for has_restart in [false, true] {
            let (mut core, computer) = downloaded_core();
            let first = save(&mut core, change_title("on the server", "first"));
            let second = save(&mut core, change_title("first", "second"));
            let third = save(&mut core, change_title("second", "third"));
            if is_refused {
                refuse_next(&mut core, "constraint_violation");
                discard(&mut core, first, &[]).expect("discard");
            } else {
                core.undo(first, &[]).expect("undo");
            }
            if has_restart {
                drop(core);
                core = computer.open();
            }

            let from = |edit| sent_change(&core, edit)["from"]["title"].clone();
            assert_eq!([second, third].map(from), ["on the server", "second"]);
            assert!(server_with_note().take_all(&mut core).is_empty());
        }
    }
}

#[test]
fn a_value_that_somebody_saved_since_the_refusal_stays_in_a_later_edit() {
    let (mut core, _computer) = downloaded_core();
    let first = save(&mut core, change_title("on the server", "first"));
    refuse_next(&mut core, "constraint_violation");
    // A colleague chose the same title.
    download_title(&mut core, "first");
    let second = save(&mut core, change_title("first", "second"));

    discard(&mut core, first, &[]).expect("discard");

    assert_eq!(sent_change(&core, second)["from"]["title"], "first");
}

#[test]
fn a_discarded_hidden_edit_changes_what_hidden_edits_name_and_nothing_else() {
    let change_text = |from: &str, text: &str| {
        let change = Change::update("comments", COMMENT, object(json!({"body_text": text})));
        edit(change.with_from(object(json!({"body_text": from}))))
    };
    let (mut core, _computer) = core_with_refused_comment_and_blocked_reaction();
    let second = save(&mut core, change_text("Called the family", "second"));
    let third = save(&mut core, change_text("second", "third"));

    discard(&mut core, second, &[]).expect("discard");

    let from = sent_change(&core, third)["from"]["body_text"].clone();
    assert_eq!(from, "Called the family");
}

#[test]
fn a_blocked_edit_can_be_discarded_alone_with_its_own_dependents() {
    let (mut core, _computer) = core_with_refused_comment_and_blocked_reaction();
    let love = update("comment_reactions", REACTION, json!({"kind": "love"}));
    let love = save(&mut core, love);
    let text = update("comments", COMMENT, json!({"body_text": "Called twice"}));
    let text = save(&mut core, text);

    assert!(dependents(&core, text).is_empty());
    assert_eq!(dependents(&core, REACTION_OPERATION), [love]);
    discard(&mut core, REACTION_OPERATION, &[love]).expect("discard");

    assert_eq!(line(&core), [REFUSED, text]);
    assert_eq!(states(&core), [Refused, Blocked]);
    let correction = insert_comment_with(FIXED, COMMENT, "shorter");
    fix(&mut core, REFUSED, correction).expect("fix");
    assert_eq!(send_all(&mut core), [FIXED, text]);
}

#[test]
fn a_discarded_edit_gives_back_the_server_version() {
    let (mut core, _computer) = downloaded_core();
    let first = save(&mut core, edit_title(NOTE, "first"));
    refuse_next(&mut core, "constraint_violation");
    discard(&mut core, first, &[]).expect("discard");
    assert_eq!(title(&core, NOTE), "on the server");
    assert!(line(&core).is_empty());
}

#[test]
fn edits_of_a_record_that_reached_the_server_survive_the_discard_of_its_create() {
    let (mut core, _computer) = core_with_refused_comment_and_blocked_reaction();
    let edit = update("comments", COMMENT, json!({"body_text": "Edited"}));
    let edit = save(&mut core, edit);
    let other = save(&mut core, edit_individual(OTHER));
    download_comment(&mut core);

    // The server has the comment, so these edits no longer need the refused one.
    assert!(dependents(&core, REFUSED).is_empty());
    discard(&mut core, REFUSED, &[]).expect("discard");

    assert_eq!(states(&core), [Waiting; 3]);
    let comment = row(&core, "comments", COMMENT).expect("a visible comment");
    assert_eq!(comment["body_text"], "Edited");
    assert!(row(&core, "comment_reactions", REACTION).is_some());
    assert_eq!(send_all(&mut core), [REACTION_OPERATION, edit, other]);
}

#[test]
fn an_edit_that_outlived_one_refused_create_still_waits_for_another() {
    let (mut core, _computer, person) = core_with_a_reaction_behind_two_refused_creates();
    let row = json!({"id": id(21), "workspace_id": WORKSPACE, "name": "on the server"});
    let changes = json!({"individuals": [{"key": id(21), "version": "1", "row": row}]});
    download(&mut core, &changes);
    assert!(dependents(&core, person).is_empty());

    discard(&mut core, person, &[]).expect("discard");

    assert_eq!(line(&core), [REFUSED, REACTION_OPERATION]);
    assert_eq!(states(&core), [Refused, Blocked]);
    assert_eq!(blockers(&core), [None, Some(REFUSED)]);
    assert!(send_all(&mut core).is_empty());
}

#[test]
fn an_edit_that_moves_keeps_its_failures() {
    let (mut core, _computer) = core_with_refused_comment_and_blocked_reaction();
    let released = save(&mut core, edit_reaction("love"));
    let failing = save(&mut core, edit_title(NOTE, "failing"));
    let mut now = Instant::now();
    let mut fail = |core: &mut Core| {
        now = next_send_at(core).unwrap_or(now);
        let attempt = claimed(core, now);
        let busy = Err(DeliveryError::from_database_code("40001", "try again"));
        settle(core, attempt, busy, now).expect_err("nothing was stored");
    };
    for _ in 0..5 {
        fail(&mut core);
    }
    let failures = |core: &Core| {
        let edits = core.operations().expect("operations");
        let edit = edits.into_iter().find(|edit| edit.operation_id == failing);
        let edit = edit.expect("the failing edit");
        (edit.attempts, edit.last_error, edit.has_repeated_failures)
    };
    let before = failures(&core);
    assert!(
        before.0 == 5 && before.1.is_some() && before.2,
        "{before:?}"
    );
    let wait = next_send_at(&core);

    download_reaction(&mut core);

    assert_eq!(line(&core)[2..], [released, failing]);
    assert_eq!(failures(&core), before);
    assert_eq!(next_send_at(&core), wait);
}

#[test]
fn a_discard_does_not_move_an_edit_that_another_refused_one_blocks() {
    const NEW_PERSON: Uuid = id(21);
    let (mut core, _computer) = downloaded_core();
    save(&mut core, insert_comment(COMMENT));
    refuse_next(&mut core, "forbidden");
    let person = insert(id(103), "individuals", NEW_PERSON, json!({"name": "New"}));
    let person = save(&mut core, person);
    refuse_next(&mut core, "forbidden");
    let text = Change::update("comments", COMMENT, object(json!({"body_text": "Edited"})));
    let older = Change::update("notes", NOTE, object(json!({"title": "older"})));
    let older = Operation::new(id(104), Some(WORKSPACE), vec![text, older]);
    let older = save(&mut core, older);
    let about_person = json!({"individual_id": NEW_PERSON, "body_text": "again"});
    let again = save(
        &mut core,
        insert(id(105), "comments", COMMENT, about_person),
    );
    let newer = save(&mut core, edit_title(NOTE, "newer"));
    assert_eq!(blockers(&core)[2..4], [Some(REFUSED); 2]);
    assert_eq!(dependents(&core, person), [again]);

    discard(&mut core, person, &[again]).expect("discard");
    assert_eq!(line(&core), [REFUSED, older, newer]);
    download_comment(&mut core);
    discard(&mut core, REFUSED, &[]).expect("discard");

    assert_eq!(line(&core), [older, newer]);
    assert_eq!(title(&core, NOTE), "newer");
}

#[test]
fn undoing_a_waiting_edit_shows_the_row_without_it() {
    let (mut core, _computer) = downloaded_core();
    let first = save(&mut core, edit_title(NOTE, "first"));
    let second = save(&mut core, edit_title(NOTE, "second"));
    let seq = core.change_seq();

    core.undo(second, &[]).expect("undo");
    assert_eq!(title(&core, NOTE), "first");
    assert_eq!(core.changes_since(seq)[0].tables, ["notes"]);
    core.undo(first, &[]).expect("undo");
    assert_eq!(title(&core, NOTE), "on the server");
    assert!(line(&core).is_empty());
}

#[test]
fn undoing_a_create_removes_what_depends_on_it_if_the_person_saw_it() {
    let (mut core, _computer) = downloaded_core();
    save(&mut core, insert_comment(COMMENT));
    let other = save(&mut core, edit_individual(OTHER));
    save(&mut core, insert_reaction(REACTION, COMMENT));

    let before = snapshot(&core);
    let result = core.undo(COMMENT_OPERATION, &[]);
    assert!(
        matches!(result, Err(SyncError::DependentsChanged)),
        "{result:?}"
    );
    assert_eq!(snapshot(&core), before);

    core.undo(COMMENT_OPERATION, &[REACTION_OPERATION])
        .expect("undo");
    assert_eq!(line(&core), [other]);
    assert_eq!(row(&core, "comments", COMMENT), None);
    assert_eq!(row(&core, "comment_reactions", REACTION), None);
}

#[test]
fn an_edit_can_be_undone_only_while_the_server_cannot_have_it() {
    let (mut core, _computer) = downloaded_core();
    let edit = save(&mut core, edit_title(NOTE, "first"));
    let now = Instant::now();
    let cannot_undo = |core: &mut Core, state: OperationState| {
        assert_eq!(states(core), [state]);
        let before = snapshot(core);
        let result = core.undo(edit, &[]);
        assert!(matches!(result, Err(SyncError::NotUndoable)), "{result:?}");
        assert_eq!(snapshot(core), before);
    };

    let attempt = claimed(&mut core, now);
    cannot_undo(&mut core, Sending);
    let lost = Err(DeliveryError::unknown("reply lost"));
    settle(&mut core, attempt, lost, now).expect_err("the reply is lost");
    cannot_undo(&mut core, Sending);
    accept_next(&mut core);
    cannot_undo(&mut core, Accepted);
    download_title(&mut core, "first");
    let result = core.undo(edit, &[]);
    assert!(matches!(result, Err(SyncError::NotUndoable)), "{result:?}");
    assert!(dependents(&core, edit).is_empty(), "the edit is gone");

    let edit = save(&mut core, edit_title(NOTE, "second"));
    let attempt = claimed(&mut core, now);
    let offline = Err(DeliveryError::never_sent("offline"));
    settle(&mut core, attempt, offline, now).expect_err("offline");
    core.undo(edit, &[])
        .expect("undo after an attempt that stored nothing");
    assert_eq!(title(&core, NOTE), "first");
}

#[test]
fn a_refused_or_blocked_edit_is_discarded_and_not_undone() {
    let (mut core, _computer) = core_with_refused_comment_and_blocked_reaction();
    for (edit, seen) in [
        (REFUSED, &[REACTION_OPERATION][..]),
        (REACTION_OPERATION, &[]),
    ] {
        let result = core.undo(edit, seen);
        assert!(matches!(result, Err(SyncError::NotUndoable)), "{result:?}");
    }
    assert_eq!(states(&core), [Refused, Blocked]);
}

#[test]
fn nothing_can_be_repaired_in_a_removed_store() {
    let (mut core, _computer) = core_with_refused_comment_and_blocked_reaction();
    core.prepare_removal(true).expect("remove the workspace");
    let correction = insert_comment_with(FIXED, COMMENT, "shorter");
    for result in [
        core.dependents(REFUSED).map(drop),
        core.undo(REFUSED, &[]),
        fix(&mut core, REFUSED, correction),
        discard(&mut core, REFUSED, &[REACTION_OPERATION]),
        core.submit_waiting_for_file(edit_title(NOTE, "with file"))
            .map(drop),
        core.file_ready(REFUSED),
    ] {
        assert!(matches!(result, Err(SyncError::StoreRemoved)), "{result:?}");
    }
}
