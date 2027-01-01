//! The starting values of later edits when an edit of several records leaves the
//! line or returns to it.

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
