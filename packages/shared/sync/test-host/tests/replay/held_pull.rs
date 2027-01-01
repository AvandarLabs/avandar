use super::*;

const PULL_REPLY: &str = "after_pull_reply";

/// One workspace store that several hosts open in turn.
pub struct Workspace {
    pub fixture: LocalDbFixture,
    pub dir: TempDir,
    page_token: String,
    control_token: String,
}

impl Workspace {
    pub fn new() -> Self {
        Self {
            fixture: LocalDbFixture::create(),
            dir: TempDir::new().expect("tempdir"),
            page_token: format!("page-{}", Uuid::new_v4().simple()),
            control_token: format!("ctrl-{}", Uuid::new_v4().simple()),
        }
    }

    pub fn downloaded() -> Self {
        let workspace = Self::new();
        let host = workspace.spawn(0, |_| {});
        host.download();
        host.shutdown();
        workspace
    }

    pub fn db_path(&self) -> PathBuf {
        self.dir.path().join("workspace.sqlite")
    }

    pub fn spawn(&self, poll_ms: u64, configure: impl FnOnce(&mut Command)) -> SpawnedHost {
        self.spawn_as(self.fixture.author_id, poll_ms, configure)
    }

    /// Starts a host for a person other than the workspace's owner.
    pub fn spawn_as(
        &self,
        person_id: Uuid,
        poll_ms: u64,
        configure: impl FnOnce(&mut Command),
    ) -> SpawnedHost {
        SpawnedHost::spawn_configured(
            &HostSpawnSpec {
                db_url: &self.fixture.db_url,
                db_path: &self.db_path(),
                workspace_id: self.fixture.workspace_id,
                person_id,
                page_token: &self.page_token,
                control_token: &self.control_token,
                port: 0,
                dispatch_log: &self.dispatch_log(),
                barrier: None,
                start_disconnected: false,
            },
            poll_ms,
            configure,
        )
    }

    /// Starts a host that waits for [`Self::release`] when it first reaches
    /// `point`.
    pub fn spawn_held_at(&self, point: &str, poll_ms: u64) -> SpawnedHost {
        self.spawn(poll_ms, |command| {
            command
                .env("SYNC_TEST_HOST_BARRIER_POINT", point)
                .env("SYNC_TEST_HOST_BARRIER_DIR", self.dir.path());
        })
    }

    pub fn release(&self) {
        fs::write(self.dir.path().join("release"), "").expect("release the held host");
    }

    pub fn dispatch_log(&self) -> PathBuf {
        self.dir.path().join("dispatch.jsonl")
    }

    pub fn rename_individual(&self, name: &str) {
        let mut client = Client::connect(&self.fixture.db_url, NoTls).expect("connect");
        client
            .execute(
                "UPDATE public.individuals SET name = $2 WHERE id = $1",
                &[&self.fixture.individual_id, &name],
            )
            .expect("rename on the server");
    }

    pub fn pull_count(&self) -> usize {
        fs::read_to_string(self.dispatch_log())
            .expect("dispatch log")
            .lines()
            .filter(|line| line.contains(r#""route":"pull""#))
            .count()
    }
}

pub fn read_names(host: &SpawnedHost) -> Vec<Value> {
    let (status, rows) = host.page_request(&json!({ "table": "individuals" }));
    assert_eq!(status, 200, "read individuals: {rows}");
    let rows = rows.as_array().expect("rows");
    rows.iter().map(|row| row["name"].clone()).collect()
}

/// Waits for the next change after `since` and returns its response.
pub fn wait_for_change(host: &SpawnedHost, since: u64) -> Value {
    let path = format!("/changes?since={since}&waitMs=10000");
    let token = [("X-Sync-Host-Token", host.page_token.as_str())];
    let (status, body) = http_json(host.port, "GET", &path, &token, None);
    assert_eq!(status, 200, "wait for a change: {body}");
    assert_ne!(body["events"], json!([]), "no change arrived");
    body
}

pub fn change_seq(host: &SpawnedHost) -> u64 {
    get_changes(host, 0)["changeSeq"]
        .as_u64()
        .expect("change sequence")
}

pub fn post_in_background(
    host: &SpawnedHost,
    path: &'static str,
) -> thread::JoinHandle<(u16, Value)> {
    let (port, token) = (host.port, host.control_token.clone());
    thread::spawn(move || {
        let headers = [("X-Sync-Control-Token", token.as_str())];
        http_json(port, "POST", path, &headers, Some(&json!({})))
    })
}

pub fn assert_quick<T>(label: &str, work: impl FnOnce() -> T) -> T {
    let started = Instant::now();
    let result = work();
    let elapsed = started.elapsed();
    assert!(elapsed < Duration::from_millis(250), "{label}: {elapsed:?}");
    result
}

#[test]
fn reads_and_saves_finish_while_the_server_delays_a_pull() {
    for trigger in ["poll loop", "/control/pull", "/control/sync"] {
        let workspace = Workspace::downloaded();
        workspace.rename_individual("Renamed on the server");
        let is_polling = trigger == "poll loop";
        let mut host = workspace.spawn_held_at(PULL_REPLY, if is_polling { 50 } else { 0 });
        let request = (!is_polling).then(|| post_in_background(&host, trigger));
        wait_for_barrier(workspace.dir.path(), &mut host.child);

        let names = assert_quick("read during a pull", || read_names(&host));
        assert_eq!(names, ["Replay Case Record"], "{trigger}");
        let fixture = &workspace.fixture;
        let comment_id = assert_quick("save during a pull", || {
            submit_comment(&host, fixture, fixture.individual_id)
        });
        let since = change_seq(&host);

        workspace.release();
        wait_for_change(&host, since);
        if let Some(request) = request {
            let (status, body) = request.join().expect("request thread");
            assert_eq!(status, 200, "{trigger}: {body}");
        }
        assert_eq!(read_names(&host), ["Renamed on the server"], "{trigger}");
        assert_only_surviving_comment(&host, Some(comment_id), trigger);
        host.shutdown();
    }
}

pub fn assert_code(response: &(u16, Value), status: u16, code: &str) {
    assert_eq!(response.0, status, "{}", response.1);
    assert_eq!(response.1["code"], code, "{}", response.1);
}

#[test]
fn a_workspace_removed_during_a_held_pull_ignores_the_late_reply() {
    let workspace = Workspace::downloaded();
    workspace.rename_individual("Late");
    let mut host = workspace.spawn_held_at(PULL_REPLY, 0);
    submit_comment(&host, &workspace.fixture, workspace.fixture.individual_id);
    let request = post_in_background(&host, "/control/pull");
    wait_for_barrier(workspace.dir.path(), &mut host.child);

    let refused = host.control_post("/control/remove");
    assert_code(&refused, 409, "unsent_edits");
    assert_eq!(refused.1["count"], 1);
    assert_eq!(read_names(&host), ["Replay Case Record"]);

    let since = change_seq(&host);
    let discard = json!({ "discardUnsent": true });
    let (status, body) = host.control_post_body("/control/remove", &discard);
    assert_eq!(status, 200, "remove: {body}");
    workspace.release();

    let late = request.join().expect("request thread");
    assert_code(&late, 410, "store_removed");
    assert_eq!(get_changes(&host, since)["events"], json!([]));
    let read = host.page_request(&json!({ "table": "individuals" }));
    assert_code(&read, 410, "store_removed");
    let save = host.page_request(&comment_insert_operation(
        workspace.fixture.workspace_id,
        workspace.fixture.individual_id,
        Uuid::new_v4(),
        Uuid::new_v4(),
        "too late",
    ));
    assert_code(&save, 410, "store_removed");
    assert_code(&host.control_post("/control/sync"), 410, "store_removed");
    for suffix in ["", "-wal", "-shm"] {
        let mut path = workspace.db_path().into_os_string();
        path.push(suffix);
        assert!(!Path::new(&path).exists(), "{} remains", path.display());
    }
    host.shutdown();

    let reopened = workspace.spawn(0, |_| {});
    let reload = &get_changes(&reopened, since)["events"][0];
    assert_eq!(
        reload["tables"],
        json!(["activity_events", "comments", "individuals"])
    );
    let read = reopened.page_request(&json!({ "table": "individuals" }));
    assert_code(&read, 409, "not_downloaded");
    reopened.download();
    assert_eq!(read_names(&reopened), ["Late"]);
    reopened.shutdown();
}

#[test]
fn polling_stops_once_the_workspace_is_removed() {
    let workspace = Workspace::downloaded();
    let host = workspace.spawn(20, |_| {});
    let before = workspace.pull_count();
    let deadline = Instant::now() + Duration::from_secs(10);
    while workspace.pull_count() < before + 2 {
        assert!(Instant::now() < deadline, "the host does not poll");
        thread::sleep(Duration::from_millis(10));
    }
    assert_eq!(host.control_post("/control/remove").0, 200);
    // A pull that was already on its way may still reach the server.
    let settled = workspace.pull_count() + 1;
    thread::sleep(Duration::from_millis(300));
    assert!(workspace.pull_count() <= settled, "polling continued");
    host.shutdown();
}
