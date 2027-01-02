//! The whole record that stays for a copy after its deletion.

use super::*;

/// When a book goes away, seen from the refusal that blocks an edit of it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Goes {
    Before,
    After,
    AfterItCameBack,
}

#[test]
fn a_copy_holds_all_refused_edits_of_the_record_and_none_that_was_undone() {
    let mut computer = Computer::with_books();
    let undone = computer.save(vec![rename(BOOK, "Undone")]);
    let author = edit_book(BOOK, json!({"author": "Ana"}), json!({"author": "Ben"}));
    let first = computer.save(vec![author]);
    let title = edit_book(BOOK, json!({"title": "Last"}), json!({"title": "Undone"}));
    let second = computer.save(vec![title]);
    computer.core().undo(undone, &[]).expect("undo");
    computer.download(&[], &[("books", BOOK)]);
    computer.refuse_next_as_deleted();
    computer.restart();
    computer.refuse_next_as_deleted();

    let mut expected = book(BOOK, "Old title");
    expected["author"] = json!("Ana");
    assert_eq!(copy_of(&computer.drafts(first)[0]), expected);
    expected["title"] = json!("Last");
    assert_eq!(copy_of(&computer.drafts(second)[0]), expected);
}

#[test]
fn a_copy_leaves_out_an_edit_that_was_refused_for_another_reason() {
    let mut computer = Computer::with_books();
    computer.save(vec![rename(BOOK, "Too long")]);
    let author = edit_book(BOOK, json!({"author": "Ana"}), json!({"author": "Ben"}));
    let second = computer.save(vec![author]);
    computer.refuse_next("constraint_violation", &json!({}));
    computer.refuse_next_as_deleted();
    let copy = copy_of(&computer.drafts(second)[0]);
    assert_eq!(copy["title"], json!("Old title"));
    assert_eq!(copy["author"], json!("Ana"));
}

#[test]
fn a_record_created_here_can_be_copied_after_somebody_deleted_it() {
    let new_book = id(13);
    for is_pulled_first in [true, false] {
        let mut computer = Computer::with_books();
        let data = object(json!({"title": "Mine", "author": "Ana"}));
        computer.save(vec![Change::insert("books", new_book, data)]);
        computer.accept_next();
        let title = edit_book(
            new_book,
            json!({"title": "Edited"}),
            json!({"title": "Mine"}),
        );
        let edit = computer.save(vec![title]);
        if is_pulled_first {
            computer.download(&[], &[]);
        }
        computer.refuse_next_as_deleted();
        let copy = copy_of(&computer.drafts(edit)[0]);
        assert_eq!(copy["title"], json!("Edited"), "{is_pulled_first}");
        assert_eq!(copy["author"], json!("Ana"), "{is_pulled_first}");
    }
}

#[test]
fn a_copy_of_a_record_that_no_pull_brought_leaves_out_an_undone_edit() {
    let new_book = id(13);
    let mut computer = Computer::with_books();
    let data = object(json!({"title": "Mine", "author": "Ana"}));
    computer.save(vec![Change::insert("books", new_book, data)]);
    computer.accept_next();
    let title = edit_book(
        new_book,
        json!({"title": "Edited"}),
        json!({"title": "Mine"}),
    );
    let edit = computer.save(vec![title]);
    let author = edit_book(
        new_book,
        json!({"author": "Undone"}),
        json!({"author": "Ana"}),
    );
    let undone = computer.save(vec![author]);
    computer.download(&[], &[]);
    computer.core().undo(undone, &[]).expect("undo");
    computer.refuse_next_as_deleted();

    let mut expected = book(new_book, "Edited");
    expected["author"] = json!("Ana");
    assert_eq!(copy_of(&computer.drafts(edit)[0]), expected);
}

#[test]
fn a_copy_holds_an_edit_that_the_server_accepted_before_the_deletion() {
    for is_gone_first in [true, false] {
        let mut computer = Computer::with_books();
        computer.save(vec![rename(BOOK, "Accepted")]);
        computer.accept_next();
        let author = edit_book(BOOK, json!({"author": "Ana"}), json!({"author": "Ben"}));
        let edit = computer.save(vec![author]);
        if is_gone_first {
            computer.download(&[], &[("books", BOOK)]);
            computer.restart();
        }
        computer.refuse_next_as_deleted();

        let mut expected = book(BOOK, "Accepted");
        expected["author"] = json!("Ana");
        let drafts = computer.drafts(edit);
        assert_eq!(copy_of(&drafts[0]), expected, "{is_gone_first}");
    }
}

#[test]
fn a_copy_stays_whole_when_its_edit_moves_to_the_end_of_the_line() {
    let new_book = id(13);
    for is_gone_first in [true, false] {
        let mut computer = Computer::with_books();
        computer.save(vec![insert_book(new_book)]);
        computer.refuse_next("conflict", &json!({}));
        computer.save(vec![insert_page(id(21), new_book)]);
        let edit = computer.save(vec![rename(BOOK, "New title")]);
        // The new book lets its page wait again, and the later edit moves with it.
        let arrived = [("books", vec![book(new_book, "Mine")])];
        if is_gone_first {
            computer.download(&[], &[("books", BOOK)]);
            computer.download(&arrived, &[]);
        } else {
            computer.download(&arrived, &[("books", BOOK)]);
        }
        computer.accept_next();
        computer.refuse_next_as_deleted();
        let drafts = computer.drafts(edit);
        assert_eq!(
            copy_of(&drafts[0]),
            book(BOOK, "New title"),
            "{is_gone_first}"
        );
    }
}

#[test]
fn a_copy_stays_whole_when_the_record_goes_while_its_edit_is_blocked() {
    let new_book = id(13);
    for goes in [Goes::Before, Goes::After, Goes::AfterItCameBack] {
        let mut computer = Computer::with_books();
        let create = computer.save(vec![insert_book(new_book)]);
        let changes = vec![insert_page(id(21), new_book), rename(BOOK, "New title")];
        let edit = computer.save(changes);
        if goes == Goes::Before {
            computer.download(&[], &[("books", BOOK)]);
        }
        computer.refuse_next("conflict", &json!({}));
        let mut expected = book(BOOK, "New title");
        if goes == Goes::AfterItCameBack {
            computer.download(&[], &[("books", BOOK)]);
            let mut returned = book(BOOK, "Old title");
            returned["author"] = json!("Zoe");
            expected["author"] = json!("Zoe");
            computer.download(&[("books", vec![returned.clone()])], &[]);
            let by_id = Read::table("books").order_by("id", SortDirection::Asc);
            let books = json!(computer.core().read(by_id).expect("read"));
            assert_eq!(books[0], returned, "the blocked edit is not shown");
        }
        if goes != Goes::Before {
            computer.download(&[], &[("books", BOOK)]);
        }
        computer.restart();

        let correction =
            Operation::new(Uuid::new_v4(), Some(WORKSPACE), vec![insert_book(new_book)]);
        let fix = Resolution::Fix(correction);
        computer.core().resolve(create, fix).expect("fix");
        computer.accept_next();
        let missing = json!([{"change": 1, "reason": "deleted"}]);
        computer.refuse_next("deleted", &json!({"change": 1, "missing": missing}));
        let drafts = computer.drafts(edit);
        assert_eq!(copy_of(&drafts[1]), expected, "{goes:?}");
    }
}

#[test]
fn a_copy_from_a_blocked_edit_holds_what_the_server_accepted_meanwhile() {
    let new_book = id(13);
    for is_blocked_first in [false, true] {
        let mut computer = Computer::with_books();
        let create = computer.save(vec![insert_book(new_book)]);
        computer.refuse_next("conflict", &json!({}));
        if !is_blocked_first {
            computer.save(vec![rename(BOOK, "Accepted")]);
        }
        let author = edit_book(BOOK, json!({"author": "Ana"}), json!({"author": "Ben"}));
        let edit = computer.save(vec![insert_page(id(21), new_book), author]);
        if is_blocked_first {
            computer.save(vec![rename(BOOK, "Accepted")]);
        }
        computer.accept_next();
        computer.download(&[], &[("books", BOOK)]);
        let correction =
            Operation::new(Uuid::new_v4(), Some(WORKSPACE), vec![insert_book(new_book)]);
        let fix = Resolution::Fix(correction);
        computer.core().resolve(create, fix).expect("fix");
        computer.accept_next();
        let missing = json!([{"change": 1, "reason": "deleted"}]);
        computer.refuse_next("deleted", &json!({"change": 1, "missing": missing}));

        let mut expected = book(BOOK, "Accepted");
        expected["author"] = json!("Ana");
        let drafts = computer.drafts(edit);
        assert_eq!(copy_of(&drafts[1]), expected, "{is_blocked_first}");
    }
}

#[test]
fn nothing_of_a_record_stays_after_its_blocked_edit_is_discarded() {
    let new_book = id(13);
    let mut computer = Computer::with_books();
    let create = computer.save(vec![insert_book(new_book)]);
    computer.refuse_next("conflict", &json!({}));
    let changes = vec![insert_page(id(21), new_book), rename(BOOK, "New title")];
    let edit = computer.save(changes);
    computer.download(&[], &[("books", BOOK)]);
    assert!(computer.num_kept_records() > 0, "a correction can need it");
    let discard = Resolution::Discard {
        dependents: vec![edit],
    };
    computer.core().resolve(create, discard).expect("discard");
    assert_eq!(computer.num_kept_records(), 0);
}

#[test]
fn a_record_without_a_whole_version_keeps_its_text_and_offers_no_copy() {
    let mut computer = Computer::with_books();
    let edit = computer.save(vec![rename(BOOK, "New title")]);
    computer.download(&[], &[("books", BOOK)]);
    let store = rusqlite::Connection::open(computer.path()).expect("open the store");
    store
        .execute("UPDATE base_rows SET row_json = NULL", [])
        .expect("lose the version");
    drop(store);
    computer.refuse_next_as_deleted();
    let drafts = computer.drafts(edit);
    assert_eq!(drafts.len(), 1);
    assert_eq!(drafts[0].data, object(json!({"title": "New title"})));
    assert_eq!(drafts[0].deleted_record, None);
}
