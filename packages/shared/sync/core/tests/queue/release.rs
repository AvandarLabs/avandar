//! Blocked edits that wait again once a pull brings what they need.

use OperationState::{Accepted, Blocked, Refused, Waiting};
use sync_core::PullResponse;
use sync_core::pull::{install, prepare};

use super::dependencies::{TASK, catalog_with_tasks};
use super::*;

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
