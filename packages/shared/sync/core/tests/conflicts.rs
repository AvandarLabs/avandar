//! What a person can still do with the text of an edit that the server refused.

use std::collections::BTreeMap;
use std::path::PathBuf;

use serde_json::{Value, json};
use sync_core::store::{MissingReason, MissingRecord, RefusedDraft, Resolution};
use sync_core::{
    Catalog, Change, ChangeKind, Core, DeliveryError, Operation, OperationRecord, OperationState,
    Read, Route, Row, SortDirection, SyncError, Transport, pull, send_next,
};
use tempfile::TempDir;
use uuid::Uuid;

const WORKSPACE: Uuid = id(1);
const PERSON: Uuid = id(2);
const SERVER: Uuid = id(3);
const BOOK: Uuid = id(10);
const OTHER_BOOK: Uuid = id(11);
const THIRD_BOOK: Uuid = id(12);
const PAGE: Uuid = id(20);
const VERSION: Uuid = id(30);

/// Stable ID, so that a failure names the same row in every run.
const fn id(number: u128) -> Uuid {
    Uuid::from_u128(0x4000_0000_0000_0000_8000_0000_0000_0000 | number)
}

fn object(data: Value) -> Row {
    serde_json::from_value(data).expect("column values")
}

fn column(name: &str, column_type: &str, write_policy: &str) -> Value {
    json!({"name": name, "columnType": column_type, "nullable": false,
        "writePolicy": write_policy})
}

fn table(name: &str, foreign_keys: &Value, columns: Vec<Value>) -> Value {
    let mut all = vec![
        column("id", "uuid", "insert_optional"),
        column("workspace_id", "uuid", "insert_optional"),
    ];
    all.extend(columns);
    json!({"name": name, "primaryKey": "id", "writable": true, "deletable": true,
        "scope": {"column": "workspace_id"}, "foreignKeys": foreign_keys, "columns": all})
}

/// Books with pages, and the kept versions of both.
fn catalog() -> Catalog {
    let text = |name| column(name, "text", "insert_required_updatable");
    let to_book = json!([{"columns": ["book_id"], "schema": "public", "table": "books",
        "references": ["id"], "onDelete": "cascade"}]);
    let mut reviewed_at = column("reviewed_at", "timestamp", "update_only");
    reviewed_at["nullable"] = json!(true);
    let mut versions = table(
        "versions",
        &json!([]),
        vec![column("value", "json", "read_only"), reviewed_at],
    );
    versions["deletable"] = json!(false);
    // The server also keeps versions of records that belong to no workspace.
    versions["columns"][1]["nullable"] = json!(true);
    let tables = [
        table("books", &json!([]), vec![text("title"), text("author")]),
        table(
            "pages",
            &to_book,
            vec![column("book_id", "uuid", "insert_required"), text("text")],
        ),
        versions,
    ];
    let json = json!({"contract": 1, "tables": tables}).to_string();
    Catalog::parse(json.as_bytes(), WORKSPACE, PERSON).expect("valid catalog")
}

fn book(key: Uuid, title: &str) -> Value {
    json!({"id": key, "workspace_id": WORKSPACE, "title": title, "author": "Ben"})
}

fn page() -> Value {
    json!({"id": PAGE, "workspace_id": WORKSPACE, "book_id": BOOK, "text": "One"})
}

/// Answers every request from its content.
struct Answers<F>(F);

impl<F: Fn(&Value) -> Value> Transport for Answers<F> {
    fn request(&self, _: Route, bytes: &[u8]) -> Result<Vec<u8>, DeliveryError> {
        let request = serde_json::from_slice(bytes).expect("request JSON");
        Ok((self.0)(&request).to_string().into_bytes())
    }
}

/// One computer's store, reopened as often as a test needs.
struct Computer {
    dir: TempDir,
    core: Option<Core>,
    version: u32,
}

impl Computer {
    /// Downloads three books and a page.
    fn with_books() -> Self {
        let dir = TempDir::new().expect("tempdir");
        let mut computer = Self {
            dir,
            core: None,
            version: 0,
        };
        computer.restart();
        let books = [BOOK, OTHER_BOOK, THIRD_BOOK].map(|key| book(key, "Old title"));
        computer.download(&[("books", books.to_vec()), ("pages", vec![page()])], &[]);
        computer
    }

    fn path(&self) -> PathBuf {
        self.dir.path().join("data.sqlite")
    }

    fn restart(&mut self) {
        drop(self.core.take());
        self.core = Some(Core::open(&self.path(), catalog()).expect("open store"));
    }

    fn core(&mut self) -> &mut Core {
        self.core.as_mut().expect("an open store")
    }

    /// Installs changed rows and removes the records that the server hides.
    fn download(&mut self, changed: &[(&str, Vec<Value>)], gone: &[(&str, Uuid)]) {
        self.version += 1;
        let version = self.version.to_string();
        let changes: BTreeMap<_, Vec<_>> = changed
            .iter()
            .map(|(table, rows)| {
                let rows = rows.iter();
                let rows =
                    rows.map(|row| json!({"key": row["id"], "version": version, "row": row}));
                (*table, rows.collect())
            })
            .collect();
        let mut gone_keys = BTreeMap::<_, Vec<_>>::new();
        for (table, key) in gone {
            gone_keys.entry(*table).or_default().push(key);
        }
        let server = Answers(|request: &Value| {
            let is_known = request["serverId"] == json!(SERVER);
            let (changes, gone) = if is_known {
                (json!(changes), json!(gone_keys))
            } else {
                (json!({}), json!({}))
            };
            json!({"serverId": SERVER, "changes": changes, "gone": gone, "more": {},
                "complete": is_known})
        });
        pull(self.core(), &server).expect("download the workspace");
    }

    fn save(&mut self, changes: Vec<Change>) -> Uuid {
        let edit = Operation::new(Uuid::new_v4(), Some(WORKSPACE), changes);
        self.core().submit(edit).expect("save").operation_id
    }

    /// Answers the next edit that the server stored it.
    fn accept_next(&mut self) {
        let server = Answers(
            |request: &Value| json!({"operationId": request["operationId"], "status": "accepted", "rows": {}}),
        );
        send_next(self.core(), &server).expect("settle the edit");
    }

    /// Answers the next edit with a refusal that has these extra fields.
    fn refuse_next(&mut self, reason: &str, more: &Value) {
        let server = Answers(|request: &Value| {
            let mut reply = json!({"operationId": request["operationId"], "status": "refused",
                "reason": reason});
            for (name, value) in more.as_object().expect("fields") {
                reply[name] = value.clone();
            }
            reply
        });
        send_next(self.core(), &server).expect("settle the refusal");
    }

    /// Answers the next edit, of one record, that the record was deleted.
    fn refuse_next_as_deleted(&mut self) {
        let missing = json!([{"change": 0, "reason": "deleted"}]);
        self.refuse_next("deleted", &json!({"change": 0, "missing": missing}));
    }

    fn drafts(&mut self, edit: Uuid) -> Vec<RefusedDraft> {
        self.core().refused_drafts(edit).expect("drafts")
    }

    fn operation(&mut self, edit: Uuid) -> OperationRecord {
        let operations = self.core().operations().expect("operations");
        let mut found = operations
            .into_iter()
            .filter(|saved| saved.operation_id == edit);
        found.next().expect("an edit in the line")
    }

    /// Counts the copies of records that the store holds beside the visible rows.
    fn num_kept_records(&self) -> u32 {
        let store = rusqlite::Connection::open(self.path()).expect("open the store");
        store
            .query_row(
                "SELECT (SELECT count(*) FROM base_rows)
                      + (SELECT count(*) FROM operation_keys WHERE deleted_record IS NOT NULL)",
                [],
                |row| row.get(0),
            )
            .expect("count the kept records")
    }
}

fn insert_book(key: Uuid) -> Change {
    Change::insert(
        "books",
        key,
        object(json!({"title": "Mine", "author": "Ana"})),
    )
}

fn insert_page(key: Uuid, book: Uuid) -> Change {
    Change::insert(
        "pages",
        key,
        object(json!({"book_id": book, "text": "One"})),
    )
}

fn rename(key: Uuid, title: &str) -> Change {
    edit_book(key, json!({"title": title}), json!({"title": "Old title"}))
}

fn edit_book(key: Uuid, data: Value, from: Value) -> Change {
    Change::update("books", key, object(data)).with_from(object(from))
}

/// The whole record that a copy of a book would start from.
fn copy_of(draft: &RefusedDraft) -> Value {
    json!(draft.deleted_record.as_ref().expect("a deleted record"))
}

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

/// When a book goes away, seen from the refusal that blocks an edit of it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Goes {
    Before,
    After,
    AfterItCameBack,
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

#[test]
fn a_kept_version_can_hold_an_empty_value_and_only_be_reviewed() {
    let mut computer = Computer::with_books();
    let version = json!({"id": VERSION, "workspace_id": WORKSPACE, "value": null,
        "reviewed_at": null});
    computer.download(&[("versions", vec![version])], &[]);
    let versions = Read::table("versions");
    let row = computer.core().read(versions).expect("read").pop();
    assert_eq!(row.expect("a kept version")["value"], Value::Null);

    let time = "2027-01-01T10:00:00+00:00";
    let review = Change::update("versions", VERSION, object(json!({"reviewed_at": time})))
        .with_from(object(json!({"reviewed_at": null})));
    computer.save(vec![review]);

    let data = object(json!({"reviewed_at": time}));
    let create = Change::insert("versions", id(31), data);
    let create = Operation::new(Uuid::new_v4(), Some(WORKSPACE), vec![create]);
    let result = computer.core().submit(create);
    assert!(
        matches!(&result, Err(SyncError::ColumnNotWritable { column, .. }) if column == "reviewed_at"),
        "{result:?}"
    );
}

#[test]
fn a_version_without_a_workspace_never_reaches_a_workspace_store() {
    let mut computer = Computer::with_books();
    let version = json!({"id": VERSION, "workspace_id": null, "value": "Kept",
        "reviewed_at": null});
    let server = Answers(|_: &Value| {
        let rows = json!([{"key": VERSION, "version": "9", "row": version}]);
        json!({"serverId": SERVER, "changes": {"versions": rows}, "gone": {}, "more": {},
            "complete": true})
    });
    let error = pull(computer.core(), &server).expect_err("a row of no workspace");
    assert!(matches!(error, SyncError::InvalidValue { .. }), "{error:?}");
    let rows = computer.core().read(Read::table("versions"));
    assert_eq!(rows.expect("read"), Vec::<Row>::new());
}
