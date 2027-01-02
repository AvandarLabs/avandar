use OperationState::{Accepted, Blocked, Refused, Waiting};
use rusqlite::Connection;
use sync_core::pull::{install, prepare};
use sync_core::{PullResponse, SyncError};

use super::*;

const TASK: Uuid = id(50);
const RETRY: Uuid = id(110);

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

#[test]
fn an_edit_with_an_unknown_delivery_goes_before_an_older_waiting_one() {
    let (mut core, computer) = downloaded_core();
    core.submit(edit_title(NOTE, "older")).expect("save");
    core.submit(insert_comment(COMMENT)).expect("save");
    Connection::open(&computer.path)
        .expect("open the store")
        .execute("UPDATE operations SET state = 'sending' WHERE seq = 2", [])
        .expect("leave the delivery unknown");
    let attempt = claimed(&mut core, Instant::now());
    assert_eq!(attempt.operation_id(), COMMENT_OPERATION);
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
fn an_edit_of_a_refused_or_blocked_record_is_kept_and_stays_hidden() {
    let (mut core, computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    core.submit(insert_reaction(REACTION, COMMENT))
        .expect("save");
    refuse_next(&mut core, "forbidden");

    let edits = [
        update("comments", COMMENT, json!({"body_text": "Called twice"})),
        update("comments", COMMENT, json!({"individual_id": null})),
        update("comment_reactions", REACTION, json!({"kind": "love"})),
    ];
    let saved = edits.map(|edit| core.submit(edit).expect("keep the edit").rows);

    // Each receipt has the record with every edit up to its own.
    let texts = [&saved[0][0]["body_text"], &saved[1][0]["body_text"]];
    assert_eq!(texts, ["Called twice", "Called twice"]);
    assert_eq!(saved[0][0]["individual_id"], json!(OTHER));
    assert_eq!(saved[1][0]["individual_id"], Value::Null);
    assert_eq!(saved[2][0]["kind"], "love");
    assert_eq!(saved[2][0]["comment_id"], json!(COMMENT));

    drop(core);
    let core = computer.open();
    assert_eq!(states(&core), [Refused, Blocked, Blocked, Blocked, Blocked]);
    let comment = Some(COMMENT_OPERATION);
    assert_eq!(blockers(&core), [None, comment, comment, comment, comment]);
    assert_eq!(row(&core, "comments", COMMENT), None);
    assert_eq!(row(&core, "comment_reactions", REACTION), None);
}

#[test]
fn a_blocked_edit_of_a_record_that_does_not_exist_is_not_kept() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    refuse_next(&mut core, "forbidden");
    let edit = update(
        "comment_reactions",
        REACTION,
        json!({"comment_id": COMMENT}),
    );
    let result = core.submit(edit);
    assert!(
        matches!(result, Err(SyncError::RowNotFound { .. })),
        "{result:?}"
    );
    assert_eq!(states(&core), [Refused]);
}

#[test]
fn a_repeated_save_that_is_blocked_returns_the_same_rows_and_stays_hidden() {
    const SHOWN: Uuid = id(41);
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    refuse_next(&mut core, "forbidden");
    let shown = json!({"kind": "like"});
    core.submit(insert(Uuid::new_v4(), "comment_reactions", SHOWN, shown))
        .expect("save");

    let saves = [
        insert_reaction(REACTION, COMMENT),
        update("comments", COMMENT, json!({"body_text": "Called twice"})),
        update("comments", COMMENT, json!({"body_text": "Called again"})),
        update("comment_reactions", SHOWN, json!({"comment_id": COMMENT})),
    ];
    let first = saves
        .clone()
        .map(|save| core.submit(save).expect("keep the edit"));
    let change_seq = core.change_seq();
    for (save, first) in saves.into_iter().zip(first) {
        let repeated = core.submit(save).expect("the same edit again");
        assert_eq!(first.state, Blocked);
        assert_eq!(first.rows.len(), 1);
        assert_eq!((repeated.state, repeated.rows), (Blocked, first.rows));
    }
    assert_eq!(core.change_seq(), change_seq);

    assert_eq!(row(&core, "comments", COMMENT), None);
    assert_eq!(row(&core, "comment_reactions", REACTION), None);
    let shown = row(&core, "comment_reactions", SHOWN).expect("a visible reaction");
    assert_eq!(shown["comment_id"], Value::Null);
}

#[test]
fn a_repeated_save_that_was_refused_returns_no_row_and_stays_refused() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    refuse_next(&mut core, "forbidden");
    let before = core.operations().expect("operations");

    let repeated = core.submit(insert_comment(COMMENT)).expect("the same edit");

    assert_eq!((repeated.state, repeated.rows), (Refused, vec![]));
    assert_eq!(core.operations().expect("operations"), before);
    assert_eq!(
        claim_id(&mut core),
        None,
        "a refused edit is not sent again"
    );
}

#[test]
fn another_create_of_a_refused_record_is_blocked() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    refuse_next(&mut core, "forbidden");
    let again = json!({"body_text": "Called again"});
    core.submit(insert(Uuid::new_v4(), "comments", COMMENT, again))
        .expect("keep the edit");
    assert_eq!(states(&core), [Refused, Blocked]);
    assert_eq!(blockers(&core), [None, Some(COMMENT_OPERATION)]);
    assert_eq!(row(&core, "comments", COMMENT), None);
}

#[test]
fn a_refused_create_blocks_no_later_save_once_the_server_has_the_record() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    refuse_next(&mut core, "conflict");
    download_comment(&mut core);

    core.submit(update("comments", COMMENT, json!({"body_text": "Edited"})))
        .expect("save");
    core.submit(insert_reaction(REACTION, COMMENT))
        .expect("save");

    assert_eq!(states(&core), [Refused, Waiting, Waiting]);
    let comment = row(&core, "comments", COMMENT).expect("a visible comment");
    assert_eq!(comment["body_text"], "Edited");
}

#[test]
fn a_refusal_blocks_no_waiting_edit_of_a_record_that_the_server_has() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    core.submit(update("comments", COMMENT, json!({"body_text": "Edited"})))
        .expect("save");
    core.submit(insert_reaction(REACTION, COMMENT))
        .expect("save");
    download_comment(&mut core);

    refuse_next(&mut core, "conflict");

    assert_eq!(states(&core), [Refused, Waiting, Waiting]);
    let comment = row(&core, "comments", COMMENT).expect("a visible comment");
    assert_eq!(comment["body_text"], "Edited");
    assert_eq!(comment["individual_id"], Value::Null, "the server's value");
}

#[test]
fn a_pull_that_brings_the_record_sends_the_edits_that_were_blocked_for_it() {
    for has_restart in [false, true] {
        let (mut core, computer) = core_with_refused_comment_and_blocked_reaction();
        let text = update("comments", COMMENT, json!({"body_text": "Edited"}));
        let text = save(&mut core, text);
        let other = save(&mut core, edit_individual(OTHER));
        let seq = core.change_seq();
        download_comment(&mut core);

        let event = core.changes_since(seq).pop().expect("one announced pull");
        assert_eq!(event.tables, ["comment_reactions", "comments"]);
        if has_restart {
            drop(core);
            core = computer.open();
        }
        assert_eq!(states(&core), [Refused, Waiting, Waiting, Waiting]);
        assert_eq!(blockers(&core), [None; 4]);
        let comment = row(&core, "comments", COMMENT).expect("a visible comment");
        assert_eq!(comment["body_text"], "Edited");
        assert!(row(&core, "comment_reactions", REACTION).is_some());
        assert_eq!(send_all(&mut core), [REACTION_OPERATION, text, other]);
    }
}

#[test]
fn a_pull_leaves_an_edit_blocked_that_needs_another_refused_create() {
    for has_restart in [false, true] {
        let (mut core, computer, person) = core_with_a_reaction_behind_two_refused_creates();
        assert_eq!(blockers(&core), [None, None, Some(person)]);
        let row_of_person = json!({"id": id(21), "workspace_id": WORKSPACE, "name": "Ana"});
        let changes = json!({"individuals": [{"key": id(21), "version": "1",
            "row": row_of_person}]});
        download(&mut core, &changes);
        if has_restart {
            drop(core);
            core = computer.open();
        }
        assert_eq!(states(&core), [Refused, Refused, Blocked]);
        assert_eq!(blockers(&core), [None, None, Some(COMMENT_OPERATION)]);
        assert_eq!(row(&core, "tagged_reactions", REACTION), None);

        download_comment(&mut core);
        assert_eq!(states(&core), [Refused, Refused, Waiting]);
        assert_eq!(send_all(&mut core), [REACTION_OPERATION]);
    }
}

#[test]
fn a_released_edit_goes_behind_a_newer_one_that_was_sent() {
    let computer = Computer::new(catalog_with_tasks());
    let mut core = computer.download();
    let create = insert(id(102), "tasks", TASK, json!({"title": "Visit"}));
    save(&mut core, create);
    accept_next(&mut core);
    save(&mut core, insert_comment(COMMENT));
    refuse_next(&mut core, "forbidden");
    let both = json!({"comment_id": COMMENT, "title": "older"});
    let older = save(&mut core, update("tasks", TASK, both));
    let sent = save(&mut core, update("tasks", TASK, json!({"title": "newer"})));
    // The pull starts before this edit is accepted, so it stays in the line.
    let pull = prepare(&mut core).expect("start a pull");
    accept_next(&mut core);
    let newest = save(&mut core, edit_title(NOTE, "newest"));
    assert_eq!(states(&core)[2..], [Blocked, Accepted, Waiting]);

    let task = json!({"id": TASK, "workspace_id": WORKSPACE, "comment_id": null,
        "title": "Visit"});
    let comment = json!({"id": COMMENT, "workspace_id": WORKSPACE, "individual_id": null,
        "body_text": "on the server"});
    let changes = json!({"tasks": [{"key": TASK, "version": "1", "row": task}],
        "comments": [{"key": COMMENT, "version": "1", "row": comment}]});
    let page = json!({"serverId": SERVER, "changes": changes, "gone": {}, "more": {},
        "complete": true});
    let page = PullResponse::parse(page.to_string().as_bytes()).expect("a page");
    install(&mut core, pull, page).expect("install the pull");

    assert_eq!(line(&core)[1..], [sent, older, newest]);
    let title = |core: &Core| row(core, "tasks", TASK).expect("a visible task")["title"].clone();
    assert_eq!(title(&core), "older", "what the server will have");
    assert_eq!(send_all(&mut core), [older, newest]);
}

#[test]
fn a_released_edit_gives_its_value_to_the_edit_behind_it() {
    let computer = Computer::new(catalog_with_tasks());
    let mut core = computer.download();
    let task = json!({"id": TASK, "workspace_id": WORKSPACE, "comment_id": null,
        "title": "Visit"});
    let changes = json!({"tasks": [{"key": TASK, "version": "1", "row": task.clone()}]});
    download(&mut core, &changes);
    save(&mut core, insert_comment(COMMENT));
    refuse_next(&mut core, "forbidden");
    let edit_task = |data: Value, from: Value| {
        edit(Change::update("tasks", TASK, object(data)).with_from(object(from)))
    };
    let both = json!({"comment_id": COMMENT, "title": "older"});
    let seen = json!({"comment_id": null, "title": "Visit"});
    save(&mut core, edit_task(both, seen));
    let newer = edit_task(json!({"title": "newer"}), json!({"title": "Visit"}));
    save(&mut core, newer);

    download_comment(&mut core);

    let server = SavedRows::holding(&[("tasks", task)]);
    assert!(server.take_all(&mut core).is_empty());
    assert_eq!(server.value("tasks", TASK, "title"), Some(json!("newer")));
}

/// Sends the refused comment again with the same values, as a retry.
fn retry_refused_comment(core: &mut Core) {
    let retry = insert_comment_with(RETRY, COMMENT, "Called the family");
    core.resolve(COMMENT_OPERATION, Resolution::Fix(retry))
        .expect("retry the comment");
}

#[test]
fn a_refused_second_create_blocks_nothing_when_the_first_was_accepted() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    refuse_next(&mut core, "forbidden");
    let again = json!({"body_text": "Called again"});
    core.submit(insert(Uuid::new_v4(), "comments", COMMENT, again))
        .expect("keep the edit");
    let relink = update("comments", COMMENT, json!({"individual_id": null}));
    core.submit(relink).expect("keep the edit");
    retry_refused_comment(&mut core);
    accept_next(&mut core);

    refuse_next(&mut core, "conflict");
    core.submit(insert_reaction(REACTION, COMMENT))
        .expect("save");

    assert_eq!(states(&core), [Accepted, Refused, Waiting, Waiting]);
    let comment = row(&core, "comments", COMMENT).expect("a visible comment");
    assert_eq!(comment["body_text"], "Called the family");
    assert_eq!(comment["individual_id"], Value::Null);
}

#[test]
fn a_refused_create_blocks_an_edit_that_stands_before_a_second_create() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    refuse_next(&mut core, "forbidden");
    let edit = update("comments", COMMENT, json!({"body_text": "Edited"}));
    core.submit(edit).expect("keep the edit");
    let again = json!({"body_text": "Called again"});
    core.submit(insert(Uuid::new_v4(), "comments", COMMENT, again))
        .expect("keep the edit");
    retry_refused_comment(&mut core);

    refuse_next(&mut core, "forbidden");

    assert_eq!(states(&core), [Refused, Blocked, Blocked]);
    assert_eq!(blockers(&core), [None, Some(RETRY), Some(RETRY)]);
    assert_eq!(row(&core, "comments", COMMENT), None);
}

#[test]
fn a_blocked_edit_of_a_record_on_the_server_returns_no_value_of_the_refused_create() {
    const PERSON_IN_CASE: Uuid = id(21);
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    refuse_next(&mut core, "conflict");
    let name = json!({"name": "New"});
    core.submit(insert(id(103), "individuals", PERSON_IN_CASE, name))
        .expect("save");
    refuse_next(&mut core, "forbidden");
    download_comment(&mut core);

    let link = update(
        "comments",
        COMMENT,
        json!({"individual_id": PERSON_IN_CASE}),
    );
    let receipt = core.submit(link).expect("keep the edit");

    assert_eq!(receipt.state, Blocked);
    assert_eq!(receipt.rows[0]["individual_id"], json!(PERSON_IN_CASE));
    assert_eq!(receipt.rows[0]["body_text"], "on the server");
}

#[test]
fn a_blocked_save_returns_every_record_as_all_its_changes_leave_it() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    refuse_next(&mut core, "forbidden");
    let reaction = json!({"comment_id": COMMENT, "kind": "like"});
    let changes = vec![
        Change::insert("comment_reactions", REACTION, object(reaction)),
        Change::update("individuals", OTHER, object(json!({"name": "Edited"}))),
        Change::update("comments", COMMENT, object(json!({"body_text": "Edited"}))),
        Change::update(
            "comment_reactions",
            REACTION,
            object(json!({"kind": "love"})),
        ),
    ];
    let save = Operation::new(id(103), Some(WORKSPACE), changes);

    let first = core.submit(save.clone()).expect("keep the edit");
    let repeated = core.submit(save).expect("the same edit again");

    assert_eq!(first.state, Blocked);
    let kinds = [&first.rows[0]["kind"], &first.rows[3]["kind"]];
    assert_eq!(kinds, ["love", "love"]);
    assert_eq!(first.rows[1]["name"], "Edited");
    assert_eq!(first.rows[2]["body_text"], "Edited");
    assert_eq!(first.rows[2]["individual_id"], json!(OTHER));
    assert_eq!(repeated.rows, first.rows);
    let shown = row(&core, "individuals", OTHER).expect("a visible individual");
    assert_eq!(shown["name"], "on the server");
}

#[test]
fn a_blocked_save_that_creates_a_record_twice_is_not_kept() {
    let (mut core, _computer) = downloaded_core();
    core.submit(insert_comment(COMMENT)).expect("save");
    refuse_next(&mut core, "forbidden");
    let reaction = object(json!({"comment_id": COMMENT, "kind": "like"}));
    let create = Change::insert("comment_reactions", REACTION, reaction);
    let save = Operation::new(id(103), Some(WORKSPACE), vec![create.clone(), create]);

    let result = core.submit(save);

    assert!(
        matches!(result, Err(SyncError::RowAlreadyExists { .. })),
        "{result:?}"
    );
    assert_eq!(states(&core), [Refused]);
}

/// Tasks can belong to a comment.
fn catalog_with_tasks() -> Catalog {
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
