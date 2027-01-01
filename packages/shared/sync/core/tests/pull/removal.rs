use std::time::Instant;

use rusqlite::Connection;
use sync_core::pull::{PullResponse, install, prepare};
use sync_core::send::{claim, settle as settle_attempt};

use super::*;

fn assert_removed(core: &mut Core, server: &ComparisonServer) {
    let read = core.read(Read::table("folders"));
    assert!(matches!(read, Err(SyncError::StoreRemoved)), "{read:?}");
    let save = core.submit(edit("folders", 1, "title", "too late"));
    assert!(matches!(save, Err(SyncError::StoreRemoved)), "{save:?}");
    let send = send_next(core, &Script::new([]));
    assert!(matches!(send, Err(SyncError::StoreRemoved)), "{send:?}");
    let claimed = claim(core, Instant::now());
    assert!(
        matches!(claimed, Err(SyncError::StoreRemoved)),
        "{claimed:?}"
    );
    let pulled = pull(core, server);
    assert!(matches!(pulled, Err(SyncError::StoreRemoved)), "{pulled:?}");
    let operations = core.operations();
    assert!(
        matches!(operations, Err(SyncError::StoreRemoved)),
        "{operations:?}"
    );
    let next = core.next_pending_bytes();
    assert!(matches!(next, Err(SyncError::StoreRemoved)), "{next:?}");
    let status = core.status();
    assert!(matches!(status, Err(SyncError::StoreRemoved)), "{status:?}");
}

#[test]
fn removal_with_a_waiting_edit_reports_the_count_and_changes_nothing() {
    let (mut core, server, computer) = downloaded();
    core.submit(edit("folders", 1, "title", "unsent"))
        .expect("save");
    let result = core.prepare_removal(false);
    assert!(
        matches!(result, Err(SyncError::UnsentEdits { count: 1 })),
        "{result:?}"
    );
    drop(core);
    let mut core = computer.open();
    assert_eq!(rows(&core, "folders")[0]["title"], "unsent");
    assert_eq!(core.operations().expect("operations").len(), 1);
    pull(&mut core, &server).expect("pulls still work");
}

#[test]
fn removal_counts_refused_and_blocked_edits_but_not_accepted_ones() {
    let (mut core, _server, _computer) = downloaded();
    core.submit(edit("labels", 11, "text", "accepted"))
        .expect("save");
    settle(&mut core, "accepted");
    let folder = Change::insert(
        "folders",
        uuid(&id(3)),
        Map::from_iter([("title".to_owned(), json!("refused"))]),
    );
    core.submit(Operation::new(
        Uuid::new_v4(),
        Some(uuid(WORKSPACE_ID)),
        vec![folder],
    ))
    .expect("save");
    core.submit(edit("folders", 3, "title", "blocked"))
        .expect("save");
    settle(&mut core, "refused");
    let states: Vec<_> = core
        .operations()
        .expect("operations")
        .iter()
        .map(|operation| operation.state)
        .collect();
    assert_eq!(
        states,
        [
            OperationState::Accepted,
            OperationState::Refused,
            OperationState::Blocked
        ]
    );
    let result = core.prepare_removal(false);
    assert!(
        matches!(result, Err(SyncError::UnsentEdits { count: 2 })),
        "{result:?}"
    );
}

#[test]
fn removal_during_a_held_pull_drops_the_late_reply_and_survives_a_restart() {
    let (mut core, server, computer) = downloaded();
    server.edit(|rows| {
        rows.max_changes = 1000;
        rows.put("folders", folder(1, "late"));
    });
    core.submit(edit("folders", 1, "title", "discarded"))
        .expect("save");
    let state = prepare(&mut core).expect("pull");
    let bytes = server
        .request(Route::Pull, state.request_bytes())
        .expect("held answer");
    let seq = core.change_seq();

    core.prepare_removal(true).expect("discard and remove");
    let late = install(
        &mut core,
        state,
        PullResponse::parse(&bytes).expect("answer"),
    );
    assert!(matches!(late, Err(SyncError::StoreRemoved)));
    assert_eq!(core.change_seq(), seq);
    assert_removed(&mut core, &server);

    drop(core);
    let mut core = computer.open();
    assert_removed(&mut core, &server);
    core.prepare_removal(false)
        .expect("a removal interrupted before the files went can finish");
}

/// Opens a copy of the main database file without its write-ahead log.
fn open_main_file_alone(computer: &Computer) -> Computer {
    let copy = Computer::new(computer.catalog.clone());
    std::fs::copy(&computer.path, &copy.path).expect("copy the main file");
    copy
}

#[test]
fn a_removal_is_recorded_in_the_main_file_alone() {
    let (mut core, server, computer) = downloaded();
    core.prepare_removal(false).expect("remove");

    // The core stays open, because closing it would empty the log anyway.
    let copy = open_main_file_alone(&computer);
    assert_removed(&mut copy.open(), &server);
}

#[test]
fn a_removal_that_cannot_reach_the_main_file_fails_and_finishes_when_repeated() {
    let (mut core, server, computer) = downloaded();
    let reader = Connection::open(&computer.path).expect("open a reader");
    reader
        .execute_batch("BEGIN; SELECT count(*) FROM folders;")
        .expect("keep reading the old snapshot");

    let result = core.prepare_removal(false);
    assert!(matches!(result, Err(SyncError::Storage(_))), "{result:?}");
    assert_removed(&mut core, &server);

    reader.execute_batch("COMMIT").expect("stop reading");
    core.prepare_removal(false).expect("finish the removal");
    let copy = open_main_file_alone(&computer);
    assert_removed(&mut copy.open(), &server);
}

#[test]
fn removal_during_a_send_drops_the_late_reply() {
    struct RemoveDuringSend(PathBuf);
    impl Transport for RemoveDuringSend {
        fn request(&self, _: Route, bytes: &[u8]) -> Result<Vec<u8>, DeliveryError> {
            Core::open(&self.0, catalog_from(&catalog_json()))
                .and_then(|mut core| core.prepare_removal(true))
                .expect("remove while the server answers");
            let request: Value = serde_json::from_slice(bytes).expect("request");
            let reply = json!({"operationId": request["operationId"], "status": "accepted"});
            Ok(serde_json::to_vec(&reply).expect("reply"))
        }
    }
    let (mut core, _server, computer) = downloaded();
    core.submit(edit("folders", 1, "title", "sent"))
        .expect("save");
    let result = send_next(&mut core, &RemoveDuringSend(computer.path));
    assert!(matches!(result, Err(SyncError::StoreRemoved)), "{result:?}");
}

#[test]
fn a_reply_that_arrives_after_the_removal_reports_the_removed_store() {
    let (mut core, server, _computer) = downloaded();
    core.submit(edit("folders", 1, "title", "sent"))
        .expect("save");
    let now = Instant::now();
    let attempt = claim(&mut core, now).expect("claim");
    let attempt = attempt.expect("an edit to send");
    core.prepare_removal(true).expect("discard and remove");

    let reply = json!({"operationId": attempt.operation_id(), "status": "accepted"});
    let late = settle_attempt(&mut core, attempt, Ok(reply.to_string().into_bytes()), now);

    assert!(matches!(late, Err(SyncError::StoreRemoved)), "{late:?}");
    assert_removed(&mut core, &server);
}

#[test]
fn a_store_opened_again_after_its_files_are_deleted_starts_undownloaded() {
    let (mut core, server, computer) = downloaded();
    core.prepare_removal(false).expect("nothing unsent");
    drop(core);
    for suffix in ["", "-wal", "-shm"] {
        let mut path = computer.path.clone().into_os_string();
        path.push(suffix);
        let _ = std::fs::remove_file(path);
    }
    let mut core = computer.open();
    let read = core.read(Read::table("folders"));
    assert!(matches!(read, Err(SyncError::NotDownloaded)), "{read:?}");
    pull(&mut core, &server).expect("download again");
    assert_matches_server(&core, &server);
}
