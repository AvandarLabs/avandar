//! What a refusal keeps of the text, and what it offers.

use super::*;

#[test]
fn an_ordinary_refusal_keeps_the_text_without_a_copy() {
    for reason in ["forbidden", "constraint_violation", "invalid_changes"] {
        let mut computer = Computer::with_books();
        let edit = computer.save(vec![rename(BOOK, "New title")]);
        computer.refuse_next(reason, &json!({}));
        computer.restart();
        assert_eq!(
            computer.drafts(edit),
            [RefusedDraft {
                change: 0,
                kind: ChangeKind::Update,
                table: "books".to_owned(),
                key: BOOK.to_string(),
                data: object(json!({"title": "New title"})),
                deleted_record: None,
            }],
            "{reason}"
        );
        assert_eq!(computer.operation(edit).missing, []);
    }
}

#[test]
fn only_a_refused_edit_has_drafts() {
    let mut computer = Computer::with_books();
    let edit = computer.save(vec![rename(BOOK, "New title")]);
    assert_eq!(computer.drafts(edit), []);
    assert_eq!(computer.drafts(id(99)), []);
}

#[test]
fn a_proven_deletion_keeps_the_whole_record_for_a_copy() {
    let mut expected = book(BOOK, "New title");
    expected["author"] = json!("Ben");
    for is_gone_first in [true, false] {
        let mut computer = Computer::with_books();
        let edit = computer.save(vec![rename(BOOK, "New title")]);
        if is_gone_first {
            computer.download(&[], &[("books", BOOK)]);
            computer.restart();
        }
        computer.refuse_next_as_deleted();
        computer.restart();
        if !is_gone_first {
            computer.download(&[], &[("books", BOOK)]);
        }
        let drafts = computer.drafts(edit);
        assert_eq!(drafts.len(), 1);
        assert_eq!(drafts[0].data, object(json!({"title": "New title"})));
        assert_eq!(copy_of(&drafts[0]), expected, "{is_gone_first}");
        let books = computer.core().read(Read::table("books")).expect("read");
        assert_eq!(books.len(), 2, "the record itself is gone");
    }
}

#[test]
fn each_record_of_an_edit_has_its_own_answer() {
    let mut computer = Computer::with_books();
    let text = Change::update("pages", PAGE, object(json!({"text": "Two"})))
        .with_from(object(json!({"text": "One"})));
    let edit = computer.save(vec![
        rename(BOOK, "First"),
        rename(OTHER_BOOK, "Second"),
        rename(THIRD_BOOK, "Third"),
        text,
    ]);
    let missing = json!([{"change": 0, "reason": "unavailable"}, {"change": 1, "reason": "deleted"},
        {"change": 3, "reason": "deleted"}]);
    computer.refuse_next("unavailable", &json!({"change": 0, "missing": missing}));

    let named = |change, reason| MissingRecord { change, reason };
    assert_eq!(
        computer.operation(edit).missing,
        [
            named(0, MissingReason::Unavailable),
            named(1, MissingReason::Deleted),
            named(3, MissingReason::Deleted)
        ]
    );
    let drafts = computer.drafts(edit);
    let offered: Vec<_> = drafts
        .iter()
        .map(|draft| (draft.change, draft.deleted_record.is_some()))
        .collect();
    assert_eq!(offered, [(1, true), (2, false), (3, true)]);
    assert_eq!(copy_of(&drafts[0]), book(OTHER_BOOK, "Second"));
    assert_eq!(copy_of(&drafts[2])["text"], json!("Two"));

    // The person loses the third book too. Nothing proves that it was deleted.
    computer.download(&[], &[("books", THIRD_BOOK)]);
    let changes: Vec<_> = computer.drafts(edit).iter().map(|d| d.change).collect();
    assert_eq!(changes, [1, 3]);
}

#[test]
fn a_child_record_is_not_deleted_because_its_parent_is() {
    let mut computer = Computer::with_books();
    let text = Change::update("pages", PAGE, object(json!({"text": "Two"})))
        .with_from(object(json!({"text": "One"})));
    let edit = computer.save(vec![rename(BOOK, "First"), text]);
    let missing =
        json!([{"change": 0, "reason": "deleted"}, {"change": 1, "reason": "unavailable"}]);
    computer.refuse_next("deleted", &json!({"change": 0, "missing": missing}));
    let changes: Vec<_> = computer.drafts(edit).iter().map(|d| d.change).collect();
    assert_eq!(changes, [0]);
}

#[test]
fn the_text_stays_when_the_person_can_still_read_the_record_but_not_change_it() {
    // The server lists every record that it did not find. Without a list, the
    // person still sees all of them.
    for reason in ["unavailable", "deleted"] {
        let mut computer = Computer::with_books();
        let edit = computer.save(vec![rename(BOOK, "New title")]);
        computer.refuse_next(reason, &json!({"change": 0}));
        computer.restart();
        assert_eq!(computer.operation(edit).missing, [], "{reason}");
        let drafts = computer.drafts(edit);
        assert_eq!(drafts.len(), 1, "{reason}");
        assert_eq!(drafts[0].data, object(json!({"title": "New title"})));
        assert_eq!(drafts[0].deleted_record, None);
        let books = computer.core().read(Read::table("books")).expect("read");
        assert_eq!(books.len(), 3, "the record is still shown");
    }
}

#[test]
fn a_draft_says_whether_the_edit_creates_the_record() {
    let mut computer = Computer::with_books();
    let data = object(json!({"title": "Mine", "author": "Ana"}));
    let create = Change::insert("books", id(13), data.clone());
    let edit = computer.save(vec![create, rename(BOOK, "New title")]);
    computer.refuse_next("forbidden", &json!({}));
    let drafts = json!(computer.drafts(edit));
    assert_eq!(drafts[0]["kind"], "insert");
    assert_eq!(drafts[0]["data"]["title"], "Mine");
    assert_eq!(drafts[1]["kind"], "update");
}

#[test]
fn nothing_of_a_record_stays_without_proof_of_its_deletion() {
    let mut computer = Computer::with_books();
    let edit = computer.save(vec![rename(BOOK, "New title")]);
    computer.download(&[], &[("books", BOOK)]);
    let missing = json!([{"change": 0, "reason": "unavailable"}]);
    computer.refuse_next("unavailable", &json!({"change": 0, "missing": missing}));
    assert_eq!(computer.drafts(edit), []);

    assert_eq!(computer.num_kept_records(), 0);
}

#[test]
fn a_discarded_edit_takes_its_record_along() {
    let mut computer = Computer::with_books();
    let edit = computer.save(vec![rename(BOOK, "New title")]);
    computer.refuse_next_as_deleted();
    let discard = Resolution::Discard {
        dependents: Vec::new(),
    };
    computer.core().resolve(edit, discard).expect("discard");
    assert_eq!(computer.drafts(edit), []);
}

#[test]
fn the_text_of_a_readable_record_is_sent_only_as_a_new_edit() {
    let mut computer = Computer::with_books();
    let edit = computer.save(vec![rename(BOOK, "First"), rename(OTHER_BOOK, "Second")]);
    computer.refuse_next_as_deleted();
    let draft = computer.drafts(edit).pop().expect("the second book");
    assert_eq!(draft.key, OTHER_BOOK.to_string());
    assert_eq!(
        computer.core().next_pending_bytes().expect("the line"),
        None,
        "nothing is sent by itself"
    );

    let again = Change::update("books", OTHER_BOOK, draft.data)
        .with_from(object(json!({"title": "Old title"})));
    computer.save(vec![again]);
    let bytes = computer.core().next_pending_bytes().expect("the line");
    let request: Value = serde_json::from_slice(&bytes.expect("a new edit")).expect("JSON");
    assert_eq!(request["changes"][0]["data"], json!({"title": "Second"}));
    assert_eq!(request["changes"].as_array().map(Vec::len), Some(1));
}

#[test]
fn a_refusal_keeps_the_texts_of_the_database_rule() {
    let mut computer = Computer::with_books();
    let edit = computer.save(vec![rename(BOOK, "New title")]);
    let texts = json!({"message": "Title is taken", "hint": "title_taken"});
    computer.refuse_next("conflict", &texts);
    computer.restart();
    let refused = computer.operation(edit);
    assert_eq!(refused.refusal_message.as_deref(), Some("Title is taken"));
    assert_eq!(refused.refusal_hint.as_deref(), Some("title_taken"));

    // A repeated answer has only the reason.
    let repeated = computer.save(vec![rename(OTHER_BOOK, "New title")]);
    computer.refuse_next("conflict", &json!({}));
    let refused = computer.operation(repeated);
    assert_eq!(
        (refused.refusal_message, refused.refusal_hint),
        (None, None)
    );
}

#[test]
fn an_answer_about_a_change_that_was_not_sent_proves_nothing() {
    let mut computer = Computer::with_books();
    let edit = computer.save(vec![rename(BOOK, "New title")]);
    let missing = json!([{"change": 1, "reason": "deleted"}]);
    computer.refuse_next("deleted", &json!({"change": 0, "missing": missing}));
    let refused = computer.operation(edit);
    assert_eq!(refused.state, OperationState::Refused);
    assert_eq!(refused.missing, []);
    assert_eq!(computer.drafts(edit)[0].deleted_record, None);
}
