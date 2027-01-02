//! The starting values of later edits when an edit leaves the line or returns to
//! it.

use OperationState::Waiting;

use super::*;

const NOTES: [Uuid; 3] = [NOTE, id(11), id(12)];
const COMMENTS: [Uuid; 3] = [COMMENT, id(31), id(32)];

/// An update of one field that the person saw as `from`.
fn change(table: &str, key: Uuid, field: &str, [from, to]: [&str; 2]) -> Change {
    Change::update(table, key, object(json!({field: to}))).with_from(object(json!({field: from})))
}

fn change_title_of(note: Uuid, values: [&str; 2]) -> Change {
    change("notes", note, "title", values)
}

fn save_all(core: &mut Core, changes: Vec<Change>) -> Uuid {
    save(
        core,
        Operation::new(Uuid::new_v4(), Some(WORKSPACE), changes),
    )
}

/// A computer that has downloaded the notes, and a server that holds them.
fn computer_with_notes() -> (Core, Computer, SavedRows) {
    let (mut core, computer) = downloaded_core();
    let note = |key| json!({"id": key, "workspace_id": WORKSPACE, "title": "on the server"});
    let changes = NOTES.map(|key| json!({"key": key, "version": "2", "row": note(key)}));
    download(&mut core, &json!({"notes": changes}));
    let server = SavedRows::holding(&NOTES.map(|key| ("notes", note(key))));
    (core, computer, server)
}

/// The value of `field` that each change of a saved edit names.
fn seen_values(core: &Core, edit: Uuid, field: &str) -> Vec<Value> {
    let operations = core.operations().expect("operations");
    let saved = operations.iter().find(|saved| saved.operation_id == edit);
    let bytes = &saved.expect("an edit in the line").request_bytes;
    let request: Value = serde_json::from_slice(bytes).expect("request JSON");
    let changes = request["changes"].as_array().expect("changes").iter();
    changes
        .map(|change| change["from"][field].clone())
        .collect()
}

/// Notes from now on each time that the store replaces the request of an edit.
struct Rewrites(Connection);

impl Rewrites {
    fn watch(computer: &Computer) -> Self {
        let store = Connection::open(&computer.path).expect("open the store");
        store
            .execute_batch(
                "CREATE TABLE rewrites (operation_id TEXT NOT NULL);
                 CREATE TRIGGER note_rewrite AFTER UPDATE OF request_bytes ON operations
                 BEGIN INSERT INTO rewrites VALUES (new.operation_id); END",
            )
            .expect("watch the requests");
        Self(store)
    }

    /// The edit of each rewrite, in order.
    fn edits(&self) -> Vec<Uuid> {
        let sql = "SELECT operation_id FROM rewrites ORDER BY rowid";
        let mut statement = self.0.prepare(sql).expect("a query");
        let ids = statement
            .query_map([], |row| row.get::<_, String>(0))
            .expect("rewrites");
        ids.map(|id| Uuid::parse_str(&id.expect("an ID")).expect("a UUID"))
            .collect()
    }
}

#[test]
fn each_later_edit_is_rewritten_once_when_an_edit_of_several_records_leaves() {
    for is_refused in [false, true] {
        let (mut core, computer, server) = computer_with_notes();
        let [a, b, c] = NOTES;
        let first = NOTES.map(|note| change_title_of(note, ["on the server", "first"]));
        let first = save_all(&mut core, first.to_vec());
        let second = [a, b].map(|note| change_title_of(note, ["first", "second"]));
        let second = save_all(&mut core, second.to_vec());
        let third = vec![
            change_title_of(b, ["second", "third"]),
            change_title_of(c, ["first", "third"]),
        ];
        let third = save_all(&mut core, third);
        let rewrites = Rewrites::watch(&computer);

        if is_refused {
            refuse_next(&mut core, "constraint_violation");
        } else {
            core.undo(first, &[]).expect("undo");
        }

        let titles = |edit| seen_values(&core, edit, "title");
        assert_eq!(titles(second), ["on the server", "on the server"]);
        assert_eq!(titles(third), ["second", "on the server"]);
        assert_eq!(rewrites.edits(), [second, third], "refused: {is_refused}");
        assert!(server.take_all(&mut core).is_empty());
    }
}

#[test]
fn a_later_edit_is_rewritten_once_when_a_create_of_several_records_is_corrected() {
    let (mut core, computer) = downloaded_core();
    let create = |operation, text: &str| {
        let data = object(json!({"individual_id": OTHER, "body_text": text}));
        let changes = COMMENTS.map(|key| Change::insert("comments", key, data.clone()));
        Operation::new(operation, Some(WORKSPACE), changes.to_vec())
    };
    save(&mut core, create(REFUSED, "first"));
    let second = COMMENTS.map(|key| change("comments", key, "body_text", ["first", "second"]));
    let second = save_all(&mut core, second.to_vec());
    refuse_next(&mut core, "constraint_violation");
    let rewrites = Rewrites::watch(&computer);

    fix(&mut core, REFUSED, create(FIXED, "corrected")).expect("fix");

    let texts = seen_values(&core, second, "body_text");
    assert_eq!(texts, ["corrected", "corrected", "corrected"]);
    assert_eq!(rewrites.edits(), [second]);
    assert!(SavedRows::default().take_all(&mut core).is_empty());
}

/// Saves an edit that is blocked, because it refers to the refused comment.
fn save_blocked(core: &mut Core, mut changes: Vec<Change>) {
    save(core, insert_comment(COMMENT));
    refuse_next(core, "constraint_violation");
    changes.extend(insert_reaction(REACTION, COMMENT).changes);
    save_all(core, changes);
    assert_eq!(states(core), [Refused, Blocked]);
}

#[test]
fn a_later_edit_is_rewritten_once_when_an_edit_of_several_records_is_released() {
    let (mut core, computer, server) = computer_with_notes();
    let older = NOTES.map(|note| change_title_of(note, ["on the server", "older"]));
    save_blocked(&mut core, older.to_vec());
    let newer = NOTES.map(|note| change_title_of(note, ["on the server", "newer"]));
    let newer = save_all(&mut core, newer.to_vec());
    let rewrites = Rewrites::watch(&computer);

    download_comment(&mut core);

    assert_eq!(states(&core), [Refused, Waiting, Waiting]);
    let titles = seen_values(&core, newer, "title");
    assert_eq!(titles, ["older", "older", "older"]);
    assert_eq!(rewrites.edits(), [newer]);
    assert!(server.take_all(&mut core).is_empty());
}

/// Changes the title of the note twice in the same edit.
fn change_title_twice() -> Vec<Change> {
    let values = [["on the server", "draft"], ["draft", "final"]];
    values.map(|values| change_title_of(NOTE, values)).to_vec()
}

#[test]
fn the_edit_behind_a_refused_one_names_the_value_before_both_changes_of_a_field() {
    let (mut core, _computer, server) = computer_with_notes();
    save_all(&mut core, change_title_twice());
    let later = save(&mut core, change_title("final", "later"));

    refuse_next(&mut core, "constraint_violation");

    assert_eq!(seen_values(&core, later, "title"), ["on the server"]);
    assert!(server.take_all(&mut core).is_empty());
}

#[test]
fn the_edit_behind_a_released_one_names_the_value_after_both_changes_of_a_field() {
    let (mut core, _computer, server) = computer_with_notes();
    save_blocked(&mut core, change_title_twice());
    let later = save(&mut core, change_title("on the server", "later"));

    download_comment(&mut core);

    assert_eq!(seen_values(&core, later, "title"), ["final"]);
    assert!(server.take_all(&mut core).is_empty());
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
fn a_starting_value_that_differs_only_in_empty_names_is_still_replaced_after_a_refusal() {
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
