use std::sync::mpsc::{Receiver, Sender, channel};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use sync_core::pull::{PullRequestState, PullResponse, PullStep, install, prepare};

use super::*;

/// Runs one pull the way a host does, with the core free during requests.
fn pull_beside_other_work(core: &Mutex<Core>, transport: &dyn Transport) -> Result<(), SyncError> {
    let mut state = prepare(&mut core.lock().expect("core"))?;
    loop {
        let bytes = transport.request(Route::Pull, state.request_bytes())?;
        let response = PullResponse::parse(&bytes)?;
        let step = install(&mut core.lock().expect("core"), state, response)?;
        match step {
            PullStep::Continue(next) => state = next,
            PullStep::Installed => return Ok(()),
        }
    }
}

/// Holds the server's next answer until the test releases it.
fn hold_next_answer(server: &ComparisonServer) -> (Receiver<()>, Sender<()>) {
    let (arrived, has_arrived) = channel();
    let (release, released) = channel();
    let mut held = Some(released);
    server.before_answer(move |_, _| {
        if let Some(released) = held.take() {
            arrived.send(()).expect("report the request");
            released.recv().expect("wait for the release");
        }
        Ok(())
    });
    (has_arrived, release)
}

fn assert_quick<T>(label: &str, work: impl FnOnce() -> T) -> T {
    let started = Instant::now();
    let result = work();
    let elapsed = started.elapsed();
    assert!(elapsed < Duration::from_millis(250), "{label}: {elapsed:?}");
    result
}

#[test]
fn reads_and_saves_finish_while_the_server_delays_a_pull() {
    let (core, server, _computer) = downloaded();
    server.edit(|rows| rows.put("folders", folder(1, "server title")));
    let core = Arc::new(Mutex::new(core));
    let server = Arc::new(server);
    let (arrived, release) = hold_next_answer(&server);
    let puller = {
        let (core, server) = (Arc::clone(&core), Arc::clone(&server));
        thread::spawn(move || pull_beside_other_work(&core, &*server))
    };
    arrived.recv().expect("the pull reaches the server");

    let titles = assert_quick("read", || rows(&core.lock().expect("core"), "folders"));
    assert_eq!(titles[0]["title"], "folder 1");
    assert_quick("save", || {
        for operation in [
            edit("folders", 1, "title", "saved during the pull"),
            edit("labels", 11, "text", "also saved"),
        ] {
            let saved = core.lock().expect("core").submit(operation);
            saved.expect("save during the pull");
        }
    });

    release.send(()).expect("release the answer");
    puller.join().expect("pull thread").expect("complete pull");
    let core = core.lock().expect("core");
    assert_eq!(rows(&core, "folders")[0]["title"], "saved during the pull");
    assert_eq!(rows(&core, "labels")[0]["text"], "also saved");
    let operations = core.operations().expect("operations");
    drop(core);
    assert_eq!(operations.len(), 2);
}

fn answer(server: &ComparisonServer, state: &PullRequestState) -> PullResponse {
    let bytes = server
        .request(Route::Pull, state.request_bytes())
        .expect("server answer");
    PullResponse::parse(&bytes).expect("valid answer")
}

#[test]
fn a_superseded_pull_cannot_install_or_publish() {
    let (mut core, server, computer) = downloaded();
    server.edit(|rows| rows.max_changes = 1000);
    let superseded = prepare(&mut core).expect("first pull");
    let old_answer = answer(&server, &superseded);
    server.edit(|rows| rows.put("folders", folder(1, "newer")));
    pull(&mut core, &server).expect("second pull");
    let seq = core.change_seq();

    let result = install(&mut core, superseded, old_answer);
    assert!(matches!(result, Err(SyncError::PullSuperseded)));
    assert_eq!(core.change_seq(), seq);
    assert_matches_server(&core, &server);

    let before_restart = prepare(&mut core).expect("third pull");
    let late_answer = answer(&server, &before_restart);
    drop(core);
    let mut core = computer.open();
    let result = install(&mut core, before_restart, late_answer);
    assert!(matches!(result, Err(SyncError::PullSuperseded)));
}

#[test]
fn an_edit_accepted_after_the_pull_started_stays_until_the_next_pull() {
    let (mut core, server, _computer) = downloaded();
    server.edit(|rows| rows.max_changes = 1000);
    core.submit(edit("folders", 1, "title", "accepted late"))
        .expect("save");
    let state = prepare(&mut core).expect("pull started before the send");
    let old_answer = answer(&server, &state);
    settle(&mut core, "accepted");
    let step = install(&mut core, state, old_answer).expect("install");
    assert!(matches!(step, PullStep::Installed));
    assert_eq!(rows(&core, "folders")[0]["title"], "accepted late");

    server.edit(|rows| rows.put("folders", folder(1, "accepted late")));
    pull(&mut core, &server).expect("pull that contains the edit");
    assert!(core.operations().expect("operations").is_empty());
    assert_matches_server(&core, &server);
}

#[test]
fn an_edit_with_an_unknown_outcome_blocks_the_install() {
    struct LostReply;
    impl Transport for LostReply {
        fn request(&self, _: Route, _: &[u8]) -> Result<Vec<u8>, DeliveryError> {
            Err(DeliveryError::unknown("reply lost"))
        }
    }

    let (mut core, server, _computer) = downloaded();
    server.edit(|rows| rows.max_changes = 1000);
    core.submit(edit("folders", 1, "title", "unknown outcome"))
        .expect("save");
    let state = prepare(&mut core).expect("pull");
    let old_answer = answer(&server, &state);
    send_next(&mut core, &LostReply).expect_err("reply lost");
    server.edit(|rows| rows.put("folders", folder(2, "unseen")));
    let result = install(&mut core, state, old_answer);
    assert!(matches!(
        result,
        Err(SyncError::UnknownOperationInFlight { .. })
    ));
    assert_eq!(rows(&core, "folders")[1]["title"], "folder 2");
}
