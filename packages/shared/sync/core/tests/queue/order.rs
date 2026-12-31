use OperationState::{Blocked, Refused, Waiting};

use super::*;

#[test]
fn a_refused_comment_blocks_its_reaction_and_nothing_else() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    core.submit(insert_reaction(REACTION, COMMENT))
        .expect("save");
    core.submit(edit_individual(OTHER)).expect("save");
    refuse_next(&mut core, "forbidden");
    assert_eq!(states(&core), [Refused, Blocked, Waiting]);
}

#[test]
fn a_refused_edit_does_not_block_the_next_edit_of_that_record() {
    let (mut core, _computer) = downloaded_core();
    core.submit(edit_title(NOTE, "first")).expect("save");
    core.submit(edit_title(NOTE, "second")).expect("save");
    refuse_next(&mut core, "constraint_violation");
    assert_eq!(states(&core), [Refused, Waiting]);
    assert_eq!(title(&core, NOTE), "second");
}

/// The operations that block each edit, in queue order.
fn blockers(core: &Core) -> Vec<Option<Uuid>> {
    let operations = core.operations().expect("operations");
    operations
        .iter()
        .map(|operation| operation.blocked_by)
        .collect()
}

#[test]
fn every_edit_behind_a_refused_comment_names_the_comment_and_is_hidden() {
    let (mut core, computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    core.submit(insert_reaction(REACTION, COMMENT))
        .expect("save");
    // This edit uses only the reaction, which the comment holds back.
    let change_kind = update("comment_reactions", REACTION, json!({"kind": "love"}));
    core.submit(change_kind).expect("save");
    refuse_next(&mut core, "forbidden");

    drop(core);
    let core = computer.open();
    assert_eq!(states(&core), [Refused, Blocked, Blocked]);
    let comment = Some(COMMENT_OPERATION);
    assert_eq!(blockers(&core), [None, comment, comment]);
    let reasons = core.operations().expect("operations");
    let reasons: Vec<_> = reasons.iter().map(|op| &op.refusal_reason).collect();
    assert_eq!(reasons, [&Some("forbidden".to_owned()), &None, &None]);
    assert_eq!(row(&core, "comments", COMMENT), None);
    assert_eq!(row(&core, "comment_reactions", REACTION), None);
}

#[test]
fn a_save_that_uses_a_refused_or_blocked_record_is_blocked_at_once() {
    const REPLY: Uuid = id(31);
    let replies = table(
        "replies",
        &[foreign_key(&["reaction_id"], "comment_reactions", &["id"])],
        vec![column("reaction_id", "uuid", "insert_optional")],
    );
    let computer = Computer::new(catalog_with(vec![replies]));
    let mut core = computer.download();
    core.submit(insert_comment(COMMENT)).expect("save");
    refuse_next(&mut core, "forbidden");

    let reaction = core
        .submit(insert_reaction(REACTION, COMMENT))
        .expect("keep the edit");
    let to_reaction = json!({"reaction_id": REACTION});
    core.submit(insert(Uuid::new_v4(), "replies", REPLY, to_reaction))
        .expect("keep the edit");

    assert_eq!(states(&core), [Refused, Blocked, Blocked]);
    let comment = Some(COMMENT_OPERATION);
    assert_eq!(blockers(&core), [None, comment, comment]);
    assert_eq!(row(&core, "comment_reactions", REACTION), None);
    assert_eq!(core.next_pending_bytes().expect("next bytes"), None);
    // A client counts the returned rows to know that its save was kept.
    assert_eq!(reaction.state, Blocked);
    assert_eq!(reaction.rows.len(), 1);
}

#[test]
fn a_blocked_edit_of_an_existing_record_leaves_its_other_edits_visible() {
    let moved = table(
        "tasks",
        &[foreign_key(&["comment_id"], "comments", &["id"])],
        vec![
            column("comment_id", "uuid", "insert_optional_updatable"),
            column("title", "text", "insert_optional_updatable"),
        ],
    );
    let task = id(50);
    let computer = Computer::new(catalog_with(vec![moved]));
    let mut core = computer.download();
    let create = insert(id(102), "tasks", task, json!({"title": "Visit"}));
    core.submit(insert_comment(COMMENT)).expect("save");
    core.submit(create).expect("save");
    refuse_next(&mut core, "forbidden");

    core.submit(update("tasks", task, json!({"comment_id": COMMENT})))
        .expect("keep the edit");
    core.submit(update("tasks", task, json!({"title": "Visit again"})))
        .expect("save");

    assert_eq!(states(&core), [Refused, Waiting, Blocked, Waiting]);
    let shown = row(&core, "tasks", task).expect("a visible task");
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
