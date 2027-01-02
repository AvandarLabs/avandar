//! Which edits a refused one blocks.

use OperationState::{Accepted, Blocked, Refused, Waiting};
use sync_core::SyncError;

use super::*;

pub const TASK: Uuid = id(50);

/// Tasks can belong to a comment.
pub fn catalog_with_tasks() -> Catalog {
    let tasks = table(
        "tasks",
        &[foreign_key(&["comment_id"], "comments", &["id"])],
        vec![
            column("comment_id", "uuid", "insert_optional_updatable"),
            column("title", "text", "insert_optional_updatable"),
        ],
    );
    catalog_with(vec![tasks])
}

#[test]
fn a_refusal_blocks_the_edit_that_links_a_record_and_not_its_other_edits() {
    let computer = Computer::new(catalog_with_tasks());
    let mut core = computer.download();
    let create = insert(id(102), "tasks", TASK, json!({"title": "Visit"}));
    core.submit(insert_comment(COMMENT)).expect("save");
    core.submit(create).expect("save");
    core.submit(update("tasks", TASK, json!({"comment_id": COMMENT})))
        .expect("save");
    core.submit(update("tasks", TASK, json!({"title": "Visit again"})))
        .expect("save");

    refuse_next(&mut core, "forbidden");

    assert_eq!(states(&core), [Refused, Waiting, Blocked, Waiting]);
    let shown = row(&core, "tasks", TASK).expect("a visible task");
    assert_eq!(shown["title"], "Visit again");
    assert_eq!(shown["comment_id"], Value::Null);
}

#[test]
fn a_blocked_edit_of_an_existing_record_leaves_its_other_edits_visible() {
    let computer = Computer::new(catalog_with_tasks());
    let mut core = computer.download();
    let create = insert(id(102), "tasks", TASK, json!({"title": "Visit"}));
    core.submit(insert_comment(COMMENT)).expect("save");
    core.submit(create).expect("save");
    refuse_next(&mut core, "forbidden");

    accept_next(&mut core);
    core.submit(update("tasks", TASK, json!({"title": "refused"})))
        .expect("save");
    refuse_next(&mut core, "forbidden");

    let link = core
        .submit(update("tasks", TASK, json!({"comment_id": COMMENT})))
        .expect("keep the edit");
    core.submit(update("tasks", TASK, json!({"title": "Visit again"})))
        .expect("save");

    assert_eq!(link.rows[0]["comment_id"], json!(COMMENT));
    assert_eq!(link.rows[0]["title"], "Visit");
    assert_eq!(
        states(&core),
        [Refused, Accepted, Refused, Blocked, Waiting]
    );
    let shown = row(&core, "tasks", TASK).expect("a visible task");
    assert_eq!(shown["title"], "Visit again");
    assert_eq!(shown["comment_id"], Value::Null);
}

#[test]
fn only_a_key_to_the_primary_key_of_a_table_in_the_store_makes_an_edit_depend() {
    let in_auth = |mut key: Value| {
        key["schema"] = json!("auth");
        key
    };
    let to_id = foreign_key(&["first"], "comments", &["id"]);
    let cases = [
        (to_id.clone(), Blocked),
        (
            foreign_key(&["second", "first"], "comments", &["workspace_id", "id"]),
            Blocked,
        ),
        (
            foreign_key(&["first", "second"], "comments", &["workspace_id", "id"]),
            Waiting,
        ),
        (
            foreign_key(&["first"], "comments", &["individual_id"]),
            Waiting,
        ),
        (foreign_key(&["first"], "users", &["id"]), Waiting),
        (in_auth(to_id), Waiting),
    ];
    for (key, expected) in cases {
        let description = key.to_string();
        let columns = ["first", "second"].map(|name| column(name, "uuid", "insert_optional"));
        let links = table("links", &[key], columns.to_vec());
        let computer = Computer::new(catalog_with(vec![links]));
        let mut core = computer.download();
        core.submit(insert_comment(COMMENT)).expect("save");
        refuse_next(&mut core, "forbidden");
        let link = insert(Uuid::new_v4(), "links", id(60), json!({"first": COMMENT}));
        let receipt = core.submit(link).expect("save");
        assert_eq!(receipt.state, expected, "{description}");
    }
}

#[test]
fn the_generated_catalog_links_a_reaction_to_its_comment() {
    let generated = include_str!("../../../../../../shared/sync/catalog.gen.json");
    let computer = Computer::new(parse_catalog(generated).for_workspace());
    let mut core = computer.open();
    core.submit(insert_comment(COMMENT)).expect("save");
    core.submit(insert_reaction(REACTION, COMMENT))
        .expect("save");
    refuse_next(&mut core, "forbidden");
    assert_eq!(states(&core), [Refused, Blocked]);
}

#[test]
fn the_generated_catalog_refuses_a_change_of_seats_and_keeps_no_edit() {
    let generated = include_str!("../../../../../../shared/sync/catalog.gen.json");
    let computer = Computer::new(parse_catalog(generated).for_workspace());
    let mut core = computer.open();
    let seats = json!({"max_seats_allowed": 99});

    let result = core.submit(update("subscriptions", id(70), seats));

    assert!(
        matches!(result, Err(SyncError::TableNotWritable { .. })),
        "{result:?}"
    );
    assert_eq!(core.operations().expect("operations"), vec![]);
}
