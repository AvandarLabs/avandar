//! What an edit names of the values that the server computes.

use OperationState::Refused;

use super::delete_children::{CHANGED_AT, deletable, delete};
use super::*;

const FOLDER: Uuid = id(76);

/// Folders with a label that the server computes from the name.
fn folder_catalog() -> Catalog {
    let server_time = |name| {
        let mut time = column(name, "timestamp", "insert_optional");
        time["defaultValue"] = json!({"kind": "submitted_at"});
        time
    };
    let columns = vec![
        column("name", "text", "insert_optional_updatable"),
        column("label", "text", "read_only"),
        server_time("created_at"),
        server_time("updated_at"),
    ];
    let folders = table("folders", &[], columns);
    catalog_with(vec![deletable(folders, Some("updated_at"))])
}

/// The folder as the server stores it.
fn stored_folder(name: &str) -> Value {
    json!({"id": FOLDER, "workspace_id": WORKSPACE, "name": name, "label": name.to_uppercase(),
        "created_at": CHANGED_AT, "updated_at": CHANGED_AT})
}

fn download_folder(core: &mut Core, name: &str) {
    let folder = json!({"key": FOLDER, "version": name, "row": stored_folder(name)});
    download(core, &json!({"folders": [folder]}));
}

fn computer_with_downloaded_folder() -> (Core, Computer) {
    let computer = Computer::new(folder_catalog());
    let mut core = computer.download();
    download_folder(&mut core, "Cases");
    (core, computer)
}

/// A computer that has created the folder and sent nothing yet.
fn computer_with_new_folder() -> (Core, Computer) {
    let computer = Computer::new(folder_catalog());
    let mut core = computer.download();
    let create = insert(id(106), "folders", FOLDER, json!({"name": "Cases"}));
    save(&mut core, create);
    (core, computer)
}

fn rename_folder(core: &Core, name: &str) -> Change {
    let seen = row(core, "folders", FOLDER).expect("a visible folder");
    let from = json!({"name": seen["name"]});
    Change::update("folders", FOLDER, object(json!({"name": name}))).with_from(object(from))
}

/// Renames the folder unless somebody changed anything in it.
fn rename_folder_if_unchanged(core: &Core, name: &str) -> Change {
    let seen = row(core, "folders", FOLDER).expect("a visible folder");
    rename_folder(core, name)
        .with_from(seen)
        .only_if_unchanged()
}

/// Sends the first edit, after which the server holds the folder with this name.
/// Then sends the others, and returns what did not match.
fn send_to_server_with_folder(core: &mut Core, name: &str) -> (Vec<String>, SavedRows) {
    accept_next(core);
    let server = SavedRows::holding(&[("folders", stored_folder(name))]);
    (server.take_all(core), server)
}

/// The columns that the last change of a saved edit names.
fn named_columns(core: &Core, edit: Uuid) -> Vec<String> {
    let operations = core.operations().expect("operations");
    let saved = operations.iter().find(|saved| saved.operation_id == edit);
    let bytes = &saved.expect("an edit in the line").request_bytes;
    let request: Value = serde_json::from_slice(bytes).expect("request JSON");
    let change = request["changes"].as_array().and_then(|all| all.last());
    let from = change.expect("a change")["from"].as_object();
    from.expect("named values").keys().cloned().collect()
}

#[test]
fn a_delete_of_a_record_that_was_just_created_is_no_conflict() {
    let (mut core, _computer) = computer_with_new_folder();
    delete(&mut core, "folders", FOLDER);

    let (conflicts, server) = send_to_server_with_folder(&mut core, "Cases");

    assert_eq!(conflicts, [""; 0]);
    assert_eq!(server.value("folders", FOLDER, "name"), None);
}

#[test]
fn a_strict_edit_of_a_record_that_was_just_created_is_accepted() {
    let (mut core, _computer) = computer_with_new_folder();
    let rename = rename_folder_if_unchanged(&core, "Renamed");
    save(&mut core, edit(rename));

    let (_, server) = send_to_server_with_folder(&mut core, "Cases");

    assert_eq!(states(&core), [OperationState::Accepted; 2]);
    let name = server.value("folders", FOLDER, "name");
    assert_eq!(name, Some(json!("Renamed")));
}

#[test]
fn a_strict_edit_behind_a_refused_create_is_accepted_after_the_correction() {
    let (mut core, _computer) = computer_with_new_folder();
    let rename = rename_folder_if_unchanged(&core, "Renamed");
    refuse_next(&mut core, "constraint_violation");
    save(&mut core, edit(rename));
    assert_eq!(states(&core), [Refused, OperationState::Blocked]);
    let create = insert(FIXED, "folders", FOLDER, json!({"name": "Cases"}));
    fix(&mut core, id(106), create).expect("fix");

    send_to_server_with_folder(&mut core, "Cases");

    assert_eq!(states(&core), [OperationState::Accepted; 2]);
}

#[test]
fn a_rename_by_somebody_else_before_the_delete_of_a_new_record_is_a_conflict() {
    let (mut core, _computer) = computer_with_new_folder();
    delete(&mut core, "folders", FOLDER);

    let (conflicts, _) = send_to_server_with_folder(&mut core, "Renamed");

    assert_eq!(conflicts, ["name"]);
}

#[test]
fn a_delete_after_an_edit_that_changes_a_computed_value_is_no_conflict() {
    let (mut core, _computer) = computer_with_downloaded_folder();
    let rename = rename_folder(&core, "Renamed");
    save(&mut core, edit(rename));
    let delete = delete(&mut core, "folders", FOLDER);
    let named = named_columns(&core, delete);
    assert_eq!(named, ["created_at", "id", "name", "workspace_id"]);

    let (conflicts, _) = send_to_server_with_folder(&mut core, "Renamed");

    assert_eq!(conflicts, [""; 0]);
}

#[test]
fn a_delete_in_the_same_edit_as_a_change_of_the_record_names_no_computed_value() {
    let (mut core, _computer) = computer_with_downloaded_folder();
    let rename = rename_folder(&core, "Renamed");
    let mut seen = row(&core, "folders", FOLDER).expect("a visible folder");
    seen.insert("name".to_owned(), json!("Renamed"));
    let delete = Change::delete("folders", FOLDER, seen);
    let both = Operation::new(Uuid::new_v4(), Some(WORKSPACE), vec![rename, delete]);
    let both = save(&mut core, both);
    let named = named_columns(&core, both);
    assert_eq!(named, ["created_at", "id", "name", "workspace_id"]);
}

#[test]
fn a_delete_of_a_record_without_own_edits_names_what_the_server_set() {
    let all = ["created_at", "id", "label", "name", "workspace_id"];
    let (mut core, _computer) = computer_with_downloaded_folder();
    let of_downloaded = delete(&mut core, "folders", FOLDER);
    assert_eq!(named_columns(&core, of_downloaded), all);

    let (mut core, _computer) = computer_with_new_folder();
    accept_next(&mut core);
    download_folder(&mut core, "Cases");
    let of_new = delete(&mut core, "folders", FOLDER);
    assert_eq!(named_columns(&core, of_new), all, "the pull brought it");
}

#[test]
fn a_blocked_strict_edit_of_a_record_without_own_edits_names_what_the_server_set() {
    let (mut core, _computer) = computer_with_downloaded_folder();
    save(&mut core, insert_comment(COMMENT));
    refuse_next(&mut core, "constraint_violation");
    let mut changes = insert_reaction(REACTION, COMMENT).changes;
    changes.push(rename_folder_if_unchanged(&core, "Renamed"));
    let strict = Operation::new(Uuid::new_v4(), Some(WORKSPACE), changes);
    let strict = save(&mut core, strict);

    assert_eq!(states(&core), [Refused, OperationState::Blocked]);
    let named = named_columns(&core, strict);
    let all = [
        "created_at",
        "id",
        "label",
        "name",
        "updated_at",
        "workspace_id",
    ];
    assert_eq!(named, all);
}
