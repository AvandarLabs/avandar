//! A helper does not outlive a broker that fails it.

use super::*;

/// Takes the place of a broker that never ends an overdue run.
#[test]
fn a_helper_ends_itself_when_its_broker_lets_a_run_go_on() {
    let scratch = tempfile::tempdir().unwrap();
    let limits = run_time(Duration::from_millis(100));
    let mut helper = common::open_helper(scratch.path(), Vec::new(), limits, None);
    let pipes = &mut helper.pipes;
    let start = Request::Start {
        run: 1,
        sql: ENDLESS.to_owned(),
    };
    send(&mut pipes.input, &start).unwrap();

    let started = Instant::now();
    assert!(receive_reply(&mut pipes.output).is_err());
    assert!(started.elapsed() < Duration::from_secs(30));
}

/// An app that crashes cannot end its helpers itself.
#[cfg(unix)]
#[test]
fn a_helper_ends_when_its_broker_is_killed_during_a_query() {
    let root = tempfile::tempdir().unwrap();
    let mut app = Command::new(std::env::current_exe().unwrap())
        .args([
            "--exact",
            "abandoned_helpers::run_until_killed",
            "--ignored",
        ])
        .env(APP_FOLDER, root.path())
        .stdout(Stdio::null())
        .spawn()
        .unwrap();
    wait_until("the query never started", || {
        root.path().join("running").exists()
    });
    assert_eq!(helpers_in(root.path()).len(), 1);

    app.kill().unwrap();
    app.wait().unwrap();

    wait_until("the helper outlived its broker", || {
        helpers_in(root.path()).is_empty()
    });
}

const APP_FOLDER: &str = "APP_FOLDER";

/// Not a test of its own. The test above runs it in a separate process.
#[test]
#[ignore = "runs only inside the process that the test above kills"]
fn run_until_killed() {
    let folder = PathBuf::from(std::env::var_os(APP_FOLDER).unwrap());
    let helper = HelperProgram::new(HELPER).unwrap();
    let broker = Broker::new(helper, &folder.join("scratch")).unwrap();
    let id = broker.open(scope("a"), &[], memory(64)).unwrap();
    let session = Session {
        broker: &broker,
        id,
    };
    let started = session.scratch().join("started");
    let sql = format!(
        "COPY (SELECT 1) TO {}; {ENDLESS}",
        sql_literal_from_path(&started)
    );
    let query = session.start(&sql);
    wait_until("the query never started", || started.exists());
    fs::write(folder.join("running"), "").unwrap();
    let _ = session.next(query);
}
