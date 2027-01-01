use OperationState::{Accepted, Blocked, Refused, Sending, Waiting};
use sync_core::SyncError;
use sync_core::send::{next_send_at, settle};

use super::*;

const REFUSED: Uuid = COMMENT_OPERATION;
const FIXED: Uuid = id(110);
const FIXED_AGAIN: Uuid = id(111);

/// Saves an edit and returns its ID.
fn save(core: &mut Core, edit: Operation) -> Uuid {
    core.submit(edit).expect("save").operation_id
}

fn save_waiting_for_file(core: &mut Core, edit: Operation) -> Uuid {
    let receipt = core.submit_waiting_for_file(edit).expect("save");
    assert_eq!(receipt.state, Waiting);
    receipt.operation_id
}

fn fix(core: &mut Core, refused: Uuid, correction: Operation) -> Result<(), SyncError> {
    core.resolve(refused, Resolution::Fix(correction))
}

fn discard(core: &mut Core, edit: Uuid, dependents: &[Uuid]) -> Result<(), SyncError> {
    let dependents = dependents.to_vec();
    core.resolve(edit, Resolution::Discard { dependents })
}

fn dependents(core: &Core, edit: Uuid) -> Vec<Uuid> {
    core.dependents(edit).expect("dependents")
}

/// IDs of all edits in queue order.
fn line(core: &Core) -> Vec<Uuid> {
    let operations = core.operations().expect("operations");
    operations.iter().map(|edit| edit.operation_id).collect()
}

/// The queue and the rows of the tables that these tests edit.
fn snapshot(core: &Core) -> (Vec<sync_core::OperationRecord>, Vec<Vec<Row>>, u64) {
    let rows = ["individuals", "comments", "comment_reactions", "notes"]
        .map(|table| core.read(Read::table(table)).expect("read the table"));
    let operations = core.operations().expect("operations");
    (operations, rows.to_vec(), core.change_seq())
}

fn core_with_refused_comment_and_blocked_reaction() -> (Core, Computer) {
    let (mut core, computer) = downloaded_core();
    save(&mut core, insert_comment(COMMENT));
    save(&mut core, insert_reaction(REACTION, COMMENT));
    refuse_next(&mut core, "constraint_violation");
    assert_eq!(states(&core), [Refused, Blocked]);
    (core, computer)
}

/// Downloads the note as another save on the server left it.
fn download_title(core: &mut Core, title: &str) {
    let note = json!({"id": NOTE, "workspace_id": WORKSPACE, "title": title});
    let changes = json!({"notes": [{"key": NOTE, "version": "2", "row": note}]});
    download(core, &changes);
}

fn edit_reaction(kind: &str) -> Operation {
    update("comment_reactions", REACTION, json!({"kind": kind}))
}

/// A reaction on a refused comment, and an edit of the reaction. Somebody else has
/// created the same reaction since, so this edit does not need the comment any
/// more. Returns the ID of that edit.
fn core_with_an_edit_that_outlived_its_blocker() -> (Core, Computer, Uuid) {
    let (mut core, computer) = core_with_refused_comment_and_blocked_reaction();
    let edit = save(&mut core, edit_reaction("love"));
    let reaction = json!({"id": REACTION, "workspace_id": WORKSPACE, "comment_id": null,
        "kind": "on the server"});
    let changes = json!({"comment_reactions": [{"key": REACTION, "version": "1",
        "row": reaction}]});
    download(&mut core, &changes);
    assert_eq!(states(&core), [Refused, Blocked, Blocked]);
    assert_eq!(dependents(&core, REFUSED), [REACTION_OPERATION]);
    (core, computer, edit)
}

#[test]
fn a_waiting_upload_does_not_block_an_unrelated_comment() {
    let (mut core, _computer) = downloaded_core();
    save_waiting_for_file(&mut core, edit_title(NOTE, "with file"));
    save(&mut core, edit_title(NOTE, "later"));
    save(&mut core, insert_comment(COMMENT));
    assert_eq!(claim_id(&mut core), Some(COMMENT_OPERATION));
}

#[test]
fn only_what_uses_a_record_of_an_edit_with_a_file_waits_with_it() {
    let (mut core, computer) = downloaded_core();
    let comment = save_waiting_for_file(&mut core, insert_comment(COMMENT));
    let reaction = save(&mut core, insert_reaction(REACTION, COMMENT));
    // This edit uses only the reaction, which waits because of the comment.
    let love = update("comment_reactions", REACTION, json!({"kind": "love"}));
    let love = save(&mut core, love);
    // The comment refers to this record and does not change it.
    let other = save(&mut core, edit_individual(OTHER));
    assert!(row(&core, "comments", COMMENT).is_some(), "shown at once");

    drop(core);
    let mut core = computer.open();
    assert_eq!(send_all(&mut core), [other]);
    assert_eq!(core.next_pending_bytes().expect("next bytes"), None);

    core.file_ready(comment).expect("the file arrived");
    assert_eq!(send_all(&mut core), [comment, reaction, love]);
}

#[test]
fn a_blocked_edit_still_waits_for_its_file_after_the_correction() {
    let (mut core, _computer) = downloaded_core();
    save(&mut core, insert_comment(COMMENT));
    refuse_next(&mut core, "forbidden");
    let reaction = insert_reaction(REACTION, COMMENT);
    let receipt = core.submit_waiting_for_file(reaction).expect("save");
    assert_eq!(receipt.state, Blocked);

    let retry = insert_comment_with(FIXED, COMMENT, "shorter");
    fix(&mut core, REFUSED, retry).expect("fix");

    assert_eq!(send_all(&mut core), [FIXED]);
    core.file_ready(REACTION_OPERATION)
        .expect("the file arrived");
    assert_eq!(send_all(&mut core), [REACTION_OPERATION]);
}

#[test]
fn undoing_an_edit_that_waits_for_a_file_lets_the_later_ones_pass() {
    let (mut core, _computer) = downloaded_core();
    let with_file = save_waiting_for_file(&mut core, edit_title(NOTE, "with file"));
    let later = save(&mut core, edit_title(NOTE, "later"));
    core.undo(with_file, &[]).expect("undo");
    core.file_ready(with_file)
        .expect("the file of an undone edit");
    assert_eq!(send_all(&mut core), [later]);
}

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

/// A comment about a new person. The server refused both records.
fn core_with_a_reaction_behind_two_refused_creates() -> (Core, Computer, Uuid) {
    const PERSON_IN_CASE: Uuid = id(21);
    let reactions = table(
        "tagged_reactions",
        &[
            foreign_key(&["comment_id"], "comments", &["id"]),
            foreign_key(&["individual_id"], "individuals", &["id"]),
        ],
        vec![
            column("comment_id", "uuid", "insert_optional"),
            column("individual_id", "uuid", "insert_optional"),
        ],
    );
    let computer = Computer::new(catalog_with(vec![reactions]));
    let mut core = computer.download();
    let person = insert(
        id(103),
        "individuals",
        PERSON_IN_CASE,
        json!({"name": "New"}),
    );
    let person = save(&mut core, person);
    save(&mut core, insert_comment(COMMENT));
    let both = json!({"comment_id": COMMENT, "individual_id": PERSON_IN_CASE});
    let reaction = insert(REACTION_OPERATION, "tagged_reactions", REACTION, both);
    save(&mut core, reaction);
    refuse_next(&mut core, "forbidden");
    refuse_next(&mut core, "forbidden");
    assert_eq!(states(&core), [Refused, Refused, Blocked]);
    (core, computer, person)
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
fn a_discarded_edit_gives_back_the_server_version_with_the_other_edits() {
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
    let (mut core, _computer, older) = core_with_an_edit_that_outlived_its_blocker();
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

    discard(&mut core, REFUSED, &[REACTION_OPERATION]).expect("discard");

    assert_eq!(line(&core), [older, failing]);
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
