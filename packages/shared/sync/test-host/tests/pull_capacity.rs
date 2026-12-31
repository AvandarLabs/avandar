#![forbid(unsafe_code)]

//! Cost of keeping a workspace of 100,000 rows up to date.
//!
//! Prints its measurements, so run it with `--nocapture` on an otherwise idle
//! computer. `Cargo.toml` optimizes the core and `SQLite` for tests, because the
//! limits are those of a shipped build.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::Path;
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, Instant};

use postgres::config::Host;
use postgres::{Client, Config, NoTls};
use serde_json::{Value, json};
use sync_core::pull::{self, PullRequestState, PullResponse, PullStep};
use sync_core::{Catalog, Change, Core, Operation, Read, Row, SyncError};
use tempfile::TempDir;
use uuid::Uuid;

/// Each dataset also has one row of file settings. The rest are columns.
const DATASET_COUNT: i64 = 1_000;
const COLUMN_COUNT: i64 = 98_000;
const TOTAL_ROWS: i64 = 2 * DATASET_COUNT + COLUMN_COUNT;

const MAX_REQUEST_TIME: Duration = Duration::from_secs(4);
const MAX_UNCHANGED_TIME: Duration = Duration::from_secs(1);
/// Longest that one local read or save may take while a computer with a complete
/// copy pulls. An install of 100,000 rows holds the core for up to a second,
/// and a busy computer needs some room above that. This shows that the store
/// answers again soon, not that a window keeps painting: no window takes part.
const MAX_LOCAL_WAIT: Duration = Duration::from_secs(2);
/// The same during the first download, whose install takes up to twice as long
/// on a busy computer. Until it ends, a read has no rows to return.
const MAX_FIRST_DOWNLOAD_WAIT: Duration = Duration::from_secs(4);
const MEBIBYTE: usize = 1024 * 1024;

/// Workspace on the local server, and a colleague who may read all of it
/// through a Viewer role instead of owning it.
struct Server {
    db_url: String,
    workspace_id: Uuid,
    owner_id: Uuid,
    person_id: Uuid,
}

impl Server {
    fn create() -> Self {
        let server = Self {
            db_url: discover_local_db_url(),
            workspace_id: Uuid::new_v4(),
            owner_id: Uuid::new_v4(),
            person_id: Uuid::new_v4(),
        };
        let slug = format!("sync-capacity-{}", server.workspace_id.simple());
        server.run_as_replica(&format!(
            "INSERT INTO auth.users (id, email, aud, role)
             SELECT id::uuid, id || '@test.dev', 'authenticated', 'authenticated'
             FROM (VALUES ('{owner}'), ('{person}')) AS people (id);
             INSERT INTO public.workspaces (id, owner_id, name, slug)
             VALUES ('{workspace}', '{owner}', 'Sync capacity', '{slug}');
             INSERT INTO public.role_groups (id, workspace_id, name, is_builtin)
             VALUES ('{person}', '{workspace}', 'Global Viewer', true);
             INSERT INTO public.role_group_app_roles (role_group_id, app, role)
             VALUES ('{person}', 'data_sources', 'viewer');
             INSERT INTO public.workspace_memberships (workspace_id, user_id, role_group_id)
             VALUES ('{workspace}', '{owner}', NULL), ('{workspace}', '{person}', '{person}');
             INSERT INTO public.datasets
               (id, workspace_id, owner_id, owner_profile_id, name, source_type)
             SELECT gen_random_uuid(), '{workspace}', '{owner}', '{owner}', 'Dataset ' || n, 'csv_file'
             FROM generate_series(1, {DATASET_COUNT}) n;
             INSERT INTO public.datasets__csv_file
               (dataset_id, workspace_id, size_in_bytes, delimiter)
             SELECT id, workspace_id, 1, ',' FROM public.datasets WHERE workspace_id = '{workspace}';
             INSERT INTO public.dataset_columns (
               dataset_id, workspace_id, original_name, name, original_data_type,
               detected_data_type, data_type, column_idx
             )
             SELECT id, workspace_id, 'column_' || n, 'column_' || n, 'VARCHAR', 'VARCHAR', 'varchar', n
             FROM public.datasets, generate_series(1, {columns}) n WHERE workspace_id = '{workspace}';
             ANALYZE public.datasets; ANALYZE public.dataset_columns; ANALYZE public.datasets__csv_file;",
            owner = server.owner_id,
            person = server.person_id,
            workspace = server.workspace_id,
            columns = COLUMN_COUNT / DATASET_COUNT,
        ));
        server
    }

    /// Runs statements without triggers and foreign keys, which would take
    /// longer than the measurements.
    fn run_as_replica(&self, statements: &str) {
        self.connect()
            .batch_execute(&format!(
                "BEGIN; SET LOCAL session_replication_role = replica; {statements} COMMIT;"
            ))
            .expect("change the fixture");
    }

    /// Connects again when an overloaded computer drops a new connection.
    fn connect(&self) -> Client {
        for attempt in 1..=20 {
            match Client::connect(&self.db_url, NoTls) {
                Ok(client) => return client,
                Err(error) => println!("connection attempt {attempt} failed: {error}"),
            }
            thread::sleep(Duration::from_millis(250));
        }
        panic!("the local database accepts no connection");
    }

    /// Renames random columns, as other people would while a pull runs.
    fn rename_columns(&self, count: i64) {
        self.connect()
            .execute(
                "UPDATE public.dataset_columns SET name = 'renamed_' || gen_random_uuid()
                 WHERE id IN (SELECT id FROM public.dataset_columns WHERE workspace_id = $1
                   ORDER BY random() LIMIT $2)",
                &[&self.workspace_id, &count],
            )
            .expect("rename columns");
    }

    /// Runs a query with the person's own rights.
    fn query_as_person(&self, query: &str, payload: &str) -> (Vec<postgres::Row>, QueryTime) {
        let started = Instant::now();
        let mut client = self.connect();
        let connect = started.elapsed();
        let started = Instant::now();
        let mut tx = client.transaction().expect("begin");
        let claims = json!({ "sub": self.person_id, "role": "authenticated" }).to_string();
        tx.execute(
            "SELECT set_config('request.jwt.claims', $1, true)",
            &[&claims],
        )
        .expect("set the claims");
        tx.batch_execute("SET LOCAL ROLE authenticated")
            .expect("take the person's role");
        let rows = tx.query(query, &[&payload]).expect("query as the person");
        let request = started.elapsed();
        (rows, QueryTime { connect, request })
    }

    /// Names by row ID in every table of the fixture.
    fn read_names(&self) -> Names {
        let (rows, _) = self.query_as_person(
            "SELECT 'dataset_columns', id::text, name FROM public.dataset_columns WHERE workspace_id = $1::text::uuid
             UNION ALL
             SELECT 'datasets', id::text, name FROM public.datasets WHERE workspace_id = $1::text::uuid
             UNION ALL
             SELECT 'datasets__csv_file', id::text, delimiter FROM public.datasets__csv_file
             WHERE workspace_id = $1::text::uuid",
            &self.workspace_id.to_string(),
        );
        rows.iter()
            .map(|row| {
                let table: &str = row.get(0);
                ((table.to_owned(), row.get(1)), row.get(2))
            })
            .collect()
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        let workspace = self.workspace_id;
        self.run_as_replica(&format!(
            "DELETE FROM public.dataset_columns WHERE workspace_id = '{workspace}';
             DELETE FROM public.datasets__csv_file WHERE workspace_id = '{workspace}';
             DELETE FROM public.datasets WHERE workspace_id = '{workspace}';
             DELETE FROM public.workspace_memberships WHERE workspace_id = '{workspace}';
             DELETE FROM public.role_group_app_roles WHERE role_group_id IN
               (SELECT id FROM public.role_groups WHERE workspace_id = '{workspace}');
             DELETE FROM public.role_groups WHERE workspace_id = '{workspace}';
             DELETE FROM public.workspaces WHERE id = '{workspace}';
             DELETE FROM auth.users WHERE id IN ('{}', '{}');",
            self.owner_id, self.person_id,
        ));
    }
}

/// How long one query of the person took.
struct QueryTime {
    /// Includes failed attempts.
    connect: Duration,
    /// Includes taking the person's role, as the API does for each request.
    request: Duration,
}

type Names = BTreeMap<(String, String), String>;

/// The person's computer. Like a host, it shares one core between the pull and
/// everything else, and never keeps it during a request.
struct Computer<'a> {
    server: &'a Server,
    dir: TempDir,
    core: Mutex<Core>,
}

impl<'a> Computer<'a> {
    fn new(server: &'a Server) -> Self {
        let dir = TempDir::new().expect("tempdir");
        let core = open_store(server, &dir.path().join("data.sqlite"));
        Self {
            server,
            dir,
            core: Mutex::new(core),
        }
    }

    fn core(&self) -> MutexGuard<'_, Core> {
        self.core.lock().expect("core lock")
    }

    fn read_names(&self) -> Names {
        read_names(&self.core()).expect("read the complete copy")
    }

    /// Opens the store as it would be found if the core stopped right now.
    fn read_after_stopping_here(&self) -> Result<Names, SyncError> {
        let copy = TempDir::new().expect("tempdir");
        for name in ["data.sqlite", "data.sqlite-wal"] {
            fs::copy(self.dir.path().join(name), copy.path().join(name)).expect("copy the store");
        }
        read_names(&open_store(self.server, &copy.path().join("data.sqlite")))
    }

    /// Pulls until the copy is complete. `before_request` runs ahead of each
    /// request with the number of replies so far.
    fn pull(&self, before_request: impl FnMut(usize)) -> Measurements {
        self.measure_pull(Measurements::default(), before_request)
    }

    /// Pulls everything again, as after the server was restored from a backup.
    /// A read and a save arrive while the last reply is installed.
    fn replace_all(&self) -> Measurements {
        let updated = rusqlite::Connection::open(self.dir.path().join("data.sqlite"))
            .and_then(|store| {
                let other_server = Uuid::new_v4().to_string();
                store.execute("UPDATE state SET server_id = ?1", [other_server])
            })
            .expect("replace the known server");
        assert_eq!(updated, 1);
        let measured = Measurements {
            is_used_during_install: true,
            ..Measurements::default()
        };
        self.measure_pull(measured, |_| {})
    }

    fn measure_pull(
        &self,
        mut measured: Measurements,
        mut before_request: impl FnMut(usize),
    ) -> Measurements {
        let started = Instant::now();
        let mut state = {
            let mut core = self.core();
            pull::prepare(&mut core).expect("prepare")
        };
        measured.prepare = started.elapsed();
        loop {
            before_request(measured.request_count);
            let reply = measured.send(self.server, &state);
            let (step, install_time) = self.install(state, reply, &mut measured);
            measured.longest_install = measured.longest_install.max(install_time);
            match step {
                PullStep::Continue(next) => state = next,
                PullStep::Installed => return measured,
            }
        }
    }

    /// Installs one reply, and measures how long a read and a save that arrive
    /// meanwhile wait for the core.
    fn install(
        &self,
        state: PullRequestState,
        reply: PullResponse,
        measured: &mut Measurements,
    ) -> (PullStep, Duration) {
        let is_last = matches!(&reply, PullResponse::Page(page) if page.complete);
        let mut core = self.core();
        thread::scope(|scope| {
            let waiting = (is_last && measured.is_used_during_install).then(|| {
                (
                    scope.spawn(|| timed(|| self.read_one_dataset())),
                    scope.spawn(|| timed(|| self.save_one_dataset())),
                )
            });
            let started = Instant::now();
            let step = pull::install(&mut core, state, reply).expect("install");
            let install_time = started.elapsed();
            drop(core);
            if let Some((read, save)) = waiting {
                measured.read_wait = read.join().expect("read during the install");
                measured.save_wait = save.join().expect("save during the install");
            }
            (step, install_time)
        })
    }

    fn read_one_dataset(&self) {
        let read = Read::table("datasets__csv_file").filter_eq("delimiter", json!("none"));
        let result = self.core().read(read);
        match result {
            Ok(_) | Err(SyncError::NotDownloaded) => {}
            Err(error) => panic!("read while pulling: {error}"),
        }
    }

    fn save_one_dataset(&self) {
        let mut core = self.core();
        let dataset = &core.read(Read::table("datasets")).expect("datasets")[0];
        let key = dataset["id"].as_str().expect("ID").parse().expect("UUID");
        let edit = Row::from_iter([("description".to_owned(), json!("Edited offline"))]);
        core.submit(Operation::new(
            Uuid::new_v4(),
            self.server.workspace_id,
            vec![Change::update("datasets", key, edit)],
        ))
        .expect("save while pulling");
    }

    /// Reads at the rate of a screen until `work` ends. Returns the longest
    /// time that one of these reads took.
    fn with_heartbeat<T>(&self, work: impl FnOnce() -> T) -> (T, Duration) {
        let is_done = AtomicBool::new(false);
        thread::scope(|scope| {
            let heartbeat = scope.spawn(|| {
                let mut longest = Duration::ZERO;
                while !is_done.load(Ordering::SeqCst) {
                    longest = longest.max(timed(|| self.read_one_dataset()));
                    thread::sleep(Duration::from_millis(16));
                }
                longest
            });
            let result = {
                let _stop = StopOnDrop(&is_done);
                work()
            };
            (result, heartbeat.join().expect("heartbeat"))
        })
    }
}

/// Ends the heartbeat also when an assertion fails, which would otherwise wait
/// for it forever.
struct StopOnDrop<'a>(&'a AtomicBool);

impl Drop for StopOnDrop<'_> {
    fn drop(&mut self) {
        self.0.store(true, Ordering::SeqCst);
    }
}

fn timed(work: impl FnOnce()) -> Duration {
    let started = Instant::now();
    work();
    started.elapsed()
}

fn open_store(server: &Server, path: &Path) -> Core {
    let catalog = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../..")
        .join("shared/sync/catalog.gen.json");
    let bytes = fs::read(catalog).expect("generated catalog");
    let catalog = Catalog::parse(&bytes, server.workspace_id, server.person_id).expect("catalog");
    Core::open(path, catalog.for_workspace()).expect("open the store")
}

fn read_names(core: &Core) -> Result<Names, SyncError> {
    let mut names = Names::new();
    for (table, column) in [
        ("dataset_columns", "name"),
        ("datasets", "name"),
        ("datasets__csv_file", "delimiter"),
    ] {
        for row in core.read(Read::table(table))? {
            let text = |name: &str| row[name].as_str().expect("text").to_owned();
            names.insert((table.to_owned(), text("id")), text(column));
        }
    }
    Ok(names)
}

/// What one pull cost.
#[derive(Debug, Default)]
struct Measurements {
    request_count: usize,
    changed_rows: usize,
    prepare: Duration,
    longest_connect: Duration,
    longest_request: Duration,
    largest_request: usize,
    sent_bytes: usize,
    received_bytes: usize,
    /// Most column keys that one request listed.
    listed_columns: usize,
    longest_install: Duration,
    /// Whether to read and save while the last reply is installed.
    is_used_during_install: bool,
    read_wait: Duration,
    save_wait: Duration,
}

impl Measurements {
    fn send(&mut self, server: &Server, state: &PullRequestState) -> PullResponse {
        let request = std::str::from_utf8(state.request_bytes()).expect("UTF-8");
        let (rows, time) =
            server.query_as_person("SELECT public.sync_pull($1::text::jsonb)::text", request);
        let elapsed = time.request;
        assert!(elapsed < MAX_REQUEST_TIME, "one request took {elapsed:?}");
        assert!(request.len() <= 16 * MEBIBYTE, "{} bytes", request.len());
        let reply: &str = rows[0].get(0);
        self.request_count += 1;
        self.longest_connect = self.longest_connect.max(time.connect);
        self.longest_request = self.longest_request.max(elapsed);
        self.largest_request = self.largest_request.max(request.len());
        self.sent_bytes += request.len();
        self.received_bytes += reply.len();
        let request: Value = serde_json::from_str(request).expect("request JSON");
        let listed = request["keys"]["dataset_columns"].as_object();
        self.listed_columns = self
            .listed_columns
            .max(listed.map_or(0, serde_json::Map::len));
        let reply = PullResponse::parse(reply.as_bytes()).expect("reply");
        if let PullResponse::Page(page) = &reply {
            self.changed_rows += page.changes.values().map(Vec::len).sum::<usize>();
        }
        reply
    }

    fn report(&self, label: &str) {
        println!(
            "{label}: prepare {} ms, {} requests, longest connect {} ms, longest request {} ms, \
             largest {} bytes, sent {} bytes, received {} bytes, {} rows, longest install {} ms",
            self.prepare.as_millis(),
            self.request_count,
            self.longest_connect.as_millis(),
            self.longest_request.as_millis(),
            self.largest_request,
            self.sent_bytes,
            self.received_bytes,
            self.changed_rows,
            self.longest_install.as_millis(),
        );
    }
}

/// Address of this checkout's own database. Any other computer is refused.
fn discover_local_db_url() -> String {
    let db_url = std::env::var("SUPABASE_POSTGRES_URL").unwrap_or_else(|_| {
        let status = Command::new("supabase")
            .args(["status", "-o", "json"])
            .current_dir(concat!(env!("CARGO_MANIFEST_DIR"), "/../../../.."))
            .output()
            .expect("run `supabase status -o json`");
        let status: Value = serde_json::from_slice(&status.stdout).expect("a running local stack");
        status["DB_URL"].as_str().expect("DB_URL").to_owned()
    });
    let config: Config = db_url.parse().expect("database address");
    let is_local = config.get_hosts().iter().all(|host| {
        matches!(host, Host::Tcp(name) if matches!(name.as_str(), "127.0.0.1" | "localhost"))
    });
    assert!(
        is_local && config.get_hostaddrs().is_empty(),
        "not a local database"
    );
    db_url
}

/// Whether to stop the core before this request.
fn is_stopping_point(reply_count: usize) -> bool {
    const POINTS: [usize; 6] = [1, 2, 3, 5, 20, 90];
    POINTS.contains(&reply_count)
}

/// How busy the computer is, as `uptime` reports it.
fn read_load() -> String {
    let output = Command::new("uptime").output().expect("run `uptime`");
    String::from_utf8_lossy(&output.stdout).trim().to_owned()
}

fn assert_responsive(action: &str, longest: Duration, limit: Duration) {
    println!("longest {action} meanwhile: {} ms", longest.as_millis());
    assert!(
        longest < limit,
        "a {action} during the pull took {longest:?}"
    );
}

#[test]
fn a_workspace_of_100_000_rows_stays_within_the_limits() {
    let server = Server::create();
    let computer = Computer::new(&server);
    println!("{TOTAL_ROWS} rows in {DATASET_COUNT} datasets");

    let (first, heartbeat) = computer.with_heartbeat(|| {
        computer.pull(|reply_count| {
            if is_stopping_point(reply_count) {
                assert!(matches!(
                    computer.read_after_stopping_here(),
                    Err(SyncError::NotDownloaded)
                ));
            }
            server.rename_columns(50);
        })
    });
    first.report("empty computer, 50 rows written before each request");
    assert_responsive("read", heartbeat, MAX_FIRST_DOWNLOAD_WAIT);
    assert!(first.sent_bytes <= 64 * MEBIBYTE, "{}", first.sent_bytes);
    computer.pull(|_| {});
    assert_eq!(computer.read_names(), server.read_names());

    let unchanged: BTreeSet<Duration> = (0..5)
        .map(|_| {
            println!("{}", read_load());
            let started = Instant::now();
            let unchanged = computer.pull(|_| {});
            let elapsed = started.elapsed();
            assert_eq!((unchanged.request_count, unchanged.changed_rows), (1, 0));
            unchanged.report("unchanged");
            // Only tests open a PostgreSQL connection for each request. The API
            // that the app calls keeps its database connections open.
            let counted = elapsed.saturating_sub(unchanged.longest_connect);
            println!(
                "whole unchanged check: {} ms, without connecting {} ms",
                elapsed.as_millis(),
                counted.as_millis()
            );
            counted
        })
        .collect();
    println!("unchanged checks: {unchanged:?}");
    let slowest = unchanged.last().expect("five checks");
    assert!(
        *slowest < MAX_UNCHANGED_TIME,
        "an unchanged check took {slowest:?} without connecting"
    );

    server.rename_columns(3_000);
    let before = computer.read_names();
    let (changed, heartbeat) = computer.with_heartbeat(|| {
        computer.pull(|reply_count| {
            if reply_count > 0 {
                let stopped = computer.read_after_stopping_here().expect("complete copy");
                assert!(stopped == before, "a stopped pull left part of its rows");
                server.rename_columns(300);
            }
        })
    });
    changed.report("3,000 rows changed, 300 more before each request");
    assert_responsive("read", heartbeat, MAX_LOCAL_WAIT);
    let column_count = usize::try_from(COLUMN_COUNT).expect("count");
    assert_eq!(changed.listed_columns, column_count, "it lists every key");
    assert!(changed.request_count <= 10, "{}", changed.request_count);
    computer.pull(|_| {});
    assert_eq!(computer.read_names(), server.read_names());

    let replaced = computer.replace_all();
    replaced.report("server restored from a backup");
    assert_responsive("read", replaced.read_wait, MAX_LOCAL_WAIT);
    assert_responsive("save", replaced.save_wait, MAX_LOCAL_WAIT);
    assert_eq!(computer.read_names(), server.read_names());
}
