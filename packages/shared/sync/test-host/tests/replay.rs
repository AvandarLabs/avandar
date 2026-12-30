#![forbid(unsafe_code)]

use std::collections::BTreeMap;
use std::fmt::Write as _;
use std::fs;
use std::io::{BufRead, BufReader, Read as IoRead, Write as IoWrite};
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant};

use postgres::config::Host as PgHost;
use postgres::{Client, Config, NoTls};
use serde_json::{Value, json};
use tempfile::TempDir;
use url::Url;
use uuid::Uuid;

const SIGNALS_SEQUENCE: &[&str] = &[
    "start",
    "foreground",
    "wake",
    "network",
    "beforeClose",
    "beforeUpdate",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[allow(clippy::enum_variant_names)]
enum CrashPoint {
    AfterLocalCommit,
    AfterDispatch,
    AfterServerCommit,
}

impl CrashPoint {
    const fn env_value(self) -> &'static str {
        match self {
            Self::AfterLocalCommit => "after_local_commit",
            Self::AfterDispatch => "after_dispatch",
            Self::AfterServerCommit => "after_server_commit",
        }
    }
}

struct ReplayRun {
    comment_count: i64,
    created_events: i64,
    pending_count: usize,
    dispatch_apply_digests: Vec<ApplyDispatchDigest>,
    local_comment_text: String,
    local_event_kind: String,
    local_event_actor: String,
}

impl ReplayRun {
    const fn comment_count(&self) -> i64 {
        self.comment_count
    }

    const fn created_events(&self) -> i64 {
        self.created_events
    }

    const fn pending_count(&self) -> usize {
        self.pending_count
    }
}

struct LocalDbFixture {
    db_url: String,
    author_id: Uuid,
    workspace_id: Uuid,
    individual_id: Uuid,
}

impl LocalDbFixture {
    fn create() -> Self {
        let db_url = discover_local_db_url();
        let mut client = Client::connect(&db_url, NoTls).expect("connect to local supabase db");

        let author_id = Uuid::new_v4();
        let workspace_id = Uuid::new_v4();
        let membership_id = Uuid::new_v4();
        let concept_id = Uuid::new_v4();
        let status_id = Uuid::new_v4();
        let individual_id = Uuid::new_v4();

        let slug = format!("sync-replay-{}", author_id.simple());
        let email = format!("sync-replay-{}@test.dev", author_id.simple());

        let mut tx = client.transaction().expect("begin fixture tx");
        tx.execute(
            "INSERT INTO auth.users (id, email, aud, role)
             VALUES ($1, $2, 'authenticated', 'authenticated')",
            &[&author_id, &email],
        )
        .expect("insert test auth user");

        tx.execute(
            "INSERT INTO public.workspaces (id, owner_id, name, slug)
             VALUES ($1, $2, 'Sync Replay Workspace', $3)",
            &[&workspace_id, &author_id, &slug],
        )
        .expect("insert test workspace");

        tx.execute(
            "INSERT INTO public.workspace_memberships (id, workspace_id, user_id, role_group_id)
             VALUES (
               $1,
               $2,
               $3,
               (SELECT id FROM public.role_groups WHERE workspace_id = $2 AND name = 'Global Admin')
             )
             ON CONFLICT (workspace_id, user_id) DO NOTHING",
            &[&membership_id, &workspace_id, &author_id],
        )
        .expect("insert test membership");

        tx.execute(
            "INSERT INTO public.concepts (
               id, owner_id, workspace_id, name, allow_manual_creation, default_status_id
             )
             VALUES ($1, $2, $3, 'Sync Replay Case Type', true, $4)",
            &[&concept_id, &author_id, &workspace_id, &status_id],
        )
        .expect("insert test concept");

        tx.execute(
            "INSERT INTO public.concept_statuses (id, workspace_id, concept_id, name, color, position)
             VALUES ($1, $2, $3, 'Open', '#40c057', 0)",
            &[&status_id, &workspace_id, &concept_id],
        )
        .expect("insert test status");

        tx.execute(
            "INSERT INTO public.individuals (id, workspace_id, name, concept_id, external_id, status_id)
             VALUES ($1, $2, 'Replay Case Record', $3, $4, $5)",
            &[
                &individual_id,
                &workspace_id,
                &concept_id,
                &format!("replay-ext-{}", individual_id.simple()),
                &status_id,
            ],
        )
        .expect("insert test individual");

        tx.commit().expect("commit fixture tx");

        Self {
            db_url,
            author_id,
            workspace_id,
            individual_id,
        }
    }

    fn idle_in_transaction_count(&self) -> i64 {
        let mut client =
            Client::connect(&self.db_url, NoTls).expect("connect for pg_stat_activity");
        let app_name = format!("sync-test-host-{}", self.author_id.simple());
        client
            .query_one(
                "SELECT COUNT(*)::bigint
                 FROM pg_stat_activity
                 WHERE application_name = $1
                   AND state = 'idle in transaction'",
                &[&app_name],
            )
            .expect("query pg_stat_activity")
            .get(0)
    }

    fn comment_count(&self, comment_id: Uuid) -> i64 {
        let mut client = Client::connect(&self.db_url, NoTls).expect("connect for count");
        client
            .query_one(
                "SELECT COUNT(*)::bigint FROM public.comments WHERE id = $1",
                &[&comment_id],
            )
            .expect("query comment count")
            .get(0)
    }

    fn created_events_count(&self, comment_id: Uuid) -> i64 {
        let mut client = Client::connect(&self.db_url, NoTls).expect("connect for event count");
        client
            .query_one(
                "SELECT COUNT(*)::bigint
                 FROM public.activity_events
                 WHERE comment_id = $1
                   AND kind = 'comment_created'
                   AND source = 'avandar'
                   AND actor_user_id = $2
                   AND payload = '{}'::jsonb",
                &[&comment_id, &self.author_id],
            )
            .expect("query activity event count")
            .get(0)
    }
}

impl Drop for LocalDbFixture {
    fn drop(&mut self) {
        if let Ok(mut client) = Client::connect(&self.db_url, NoTls) {
            let _ = client.execute(
                "DELETE FROM public.workspaces WHERE id = $1",
                &[&self.workspace_id],
            );
            let _ = client.execute(
                "DELETE FROM private.sync_receipts WHERE user_id = $1",
                &[&self.author_id],
            );
            let _ = client.execute("DELETE FROM auth.users WHERE id = $1", &[&self.author_id]);
        }
    }
}

struct SpawnedHost {
    child: Child,
    port: u16,
    page_token: String,
    control_token: String,
}

struct HostSpawnSpec<'a> {
    db_url: &'a str,
    db_path: &'a Path,
    workspace_id: Uuid,
    person_id: Uuid,
    page_token: &'a str,
    control_token: &'a str,
    port: u16,
    dispatch_log: &'a Path,
    barrier: Option<(CrashPoint, &'a Path)>,
    start_disconnected: bool,
}

impl SpawnedHost {
    fn spawn(spec: &HostSpawnSpec<'_>) -> Self {
        let bin = env!("CARGO_BIN_EXE_sync-test-host");
        let mut cmd = Command::new(bin);
        cmd.args([
            "--db-path",
            spec.db_path.to_str().expect("utf8 db path"),
            "--workspace-id",
            &spec.workspace_id.to_string(),
            "--person-id",
            &spec.person_id.to_string(),
            "--port",
            &spec.port.to_string(),
        ])
        .env("SYNC_TEST_HOST_DB_URL", spec.db_url)
        .env("SYNC_TEST_HOST_PAGE_TOKEN", spec.page_token)
        .env("SYNC_TEST_HOST_CONTROL_TOKEN", spec.control_token)
        .env("SYNC_TEST_HOST_DISPATCH_LOG", spec.dispatch_log)
        .env("SYNC_TEST_HOST_POLL_INTERVAL_MS", "0")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

        if spec.start_disconnected {
            cmd.arg("--start-disconnected");
        }
        if let Some((point, barrier_dir)) = spec.barrier {
            cmd.env("SYNC_TEST_HOST_BARRIER_POINT", point.env_value())
                .env("SYNC_TEST_HOST_BARRIER_DIR", barrier_dir);
        }

        let mut child = cmd.spawn().expect("spawn sync-test-host binary");
        let stdout = child.stdout.take().expect("capture host stdout");
        let mut reader = BufReader::new(stdout);
        let mut ready_line = String::new();
        let bytes_read = reader
            .read_line(&mut ready_line)
            .expect("read host ready line");

        if bytes_read == 0 {
            let mut stderr_buf = String::new();
            if let Some(mut stderr) = child.stderr.take() {
                let _ = stderr.read_to_string(&mut stderr_buf);
            }
            let status = child.wait().expect("wait failed host");
            panic!("sync-test-host exited before reporting ready (status={status}): {stderr_buf}");
        }

        let ready: Value = serde_json::from_str(ready_line.trim())
            .unwrap_or_else(|err| panic!("invalid host ready JSON `{ready_line}`: {err}"));
        let bound_port = u16::try_from(
            ready
                .get("port")
                .and_then(Value::as_u64)
                .expect("ready JSON must include numeric port"),
        )
        .expect("port must fit u16");

        Self {
            child,
            port: bound_port,
            page_token: spec.page_token.to_owned(),
            control_token: spec.control_token.to_owned(),
        }
    }

    fn kill_hard(mut self) {
        let _ = self.child.kill();
        let status = self.child.wait().expect("wait after SIGKILL");
        assert!(!status.success(), "killed host must not report exit 0");
    }

    fn shutdown(mut self) {
        let _ = http_json(
            self.port,
            "POST",
            "/control/shutdown",
            &[("X-Sync-Control-Token", &self.control_token)],
            None,
        );
        let deadline = Instant::now() + Duration::from_secs(3);
        loop {
            if let Ok(Some(_)) = self.child.try_wait() {
                return;
            }
            if Instant::now() >= deadline {
                let _ = self.child.kill();
                let _ = self.child.wait();
                return;
            }
            thread::sleep(Duration::from_millis(20));
        }
    }

    fn page_request(&self, body: &Value) -> (u16, Value) {
        http_json(
            self.port,
            "POST",
            "/request",
            &[("X-Sync-Host-Token", &self.page_token)],
            Some(body),
        )
    }

    fn control_post(&self, path: &str) -> (u16, Value) {
        http_json(
            self.port,
            "POST",
            path,
            &[("X-Sync-Control-Token", &self.control_token)],
            Some(&json!({})),
        )
    }

    fn control_get(&self, path: &str) -> (u16, Value) {
        http_json(
            self.port,
            "GET",
            path,
            &[("X-Sync-Control-Token", &self.control_token)],
            None,
        )
    }
}

impl Drop for SpawnedHost {
    fn drop(&mut self) {
        if matches!(self.child.try_wait(), Ok(None)) {
            let _ = self.child.kill();
            let _ = self.child.wait();
        }
    }
}

fn repo_root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../..")
        .canonicalize()
        .expect("resolve repo root")
}

fn discover_local_db_url() -> String {
    if let Some(env_url) = std::env::var("SUPABASE_POSTGRES_URL")
        .ok()
        .filter(|url| !url.trim().is_empty())
    {
        assert_loopback_postgres_url(&env_url);
        return env_url;
    }

    let output = Command::new("supabase")
        .args(["status", "-o", "json"])
        .current_dir(repo_root())
        .output()
        .expect("run `supabase status -o json` to locate local switched database");

    assert!(
        output.status.success(),
        "local supabase stack must be running for replay tests"
    );

    let parsed: Value =
        serde_json::from_slice(&output.stdout).expect("parse `supabase status -o json` stdout");
    let db_url = parsed
        .get("DB_URL")
        .and_then(Value::as_str)
        .expect("supabase status JSON must include DB_URL")
        .to_owned();
    assert_loopback_postgres_url(&db_url);
    db_url
}

fn assert_loopback_postgres_url(raw: &str) {
    let parsed = Url::parse(raw).expect("valid postgres URL");
    assert!(
        matches!(parsed.scheme(), "postgres" | "postgresql"),
        "expected postgres URL scheme"
    );
    let host = parsed.host_str().expect("postgres URL must have host");
    assert!(
        matches!(
            host.to_ascii_lowercase().as_str(),
            "127.0.0.1" | "localhost" | "[::1]" | "::1"
        ),
        "refusing non-loopback database host `{host}`"
    );
    assert!(
        !parsed
            .query_pairs()
            .any(|(k, _)| k.eq_ignore_ascii_case("host") || k.eq_ignore_ascii_case("hostaddr")),
        "refusing database URL with host/hostaddr query parameter"
    );
    let config: Config = raw.parse().expect("valid postgres config");
    assert!(!config.get_hosts().is_empty(), "postgres config needs host");
    for pg_host in config.get_hosts() {
        match pg_host {
            PgHost::Tcp(h) => assert!(
                matches!(
                    h.to_ascii_lowercase().as_str(),
                    "127.0.0.1" | "localhost" | "[::1]" | "::1"
                ),
                "refusing non-loopback parsed postgres host `{h}`"
            ),
            PgHost::Unix(_) => panic!("refusing non-TCP postgres host"),
        }
    }
    for ip in config.get_hostaddrs() {
        assert!(ip.is_loopback(), "refusing non-loopback hostaddr `{ip}`");
    }
}

fn http_json(
    port: u16,
    method: &str,
    path: &str,
    headers: &[(&str, &str)],
    body: Option<&Value>,
) -> (u16, Value) {
    let mut stream =
        TcpStream::connect(("127.0.0.1", port)).expect("connect to loopback sync-test-host");
    stream
        .set_read_timeout(Some(Duration::from_secs(15)))
        .expect("set read timeout");
    stream
        .set_write_timeout(Some(Duration::from_secs(5)))
        .expect("set write timeout");

    let body_bytes = body.map_or_else(Vec::new, |v| {
        serde_json::to_vec(v).expect("serialize JSON request body")
    });

    let mut req =
        format!("{method} {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n");
    for (k, v) in headers {
        req.push_str(k);
        req.push_str(": ");
        req.push_str(v);
        req.push_str("\r\n");
    }
    if body.is_some() {
        req.push_str("Content-Type: application/json\r\n");
        let _ = write!(req, "Content-Length: {}\r\n", body_bytes.len());
    }
    req.push_str("\r\n");

    stream
        .write_all(req.as_bytes())
        .expect("write HTTP request headers");
    if !body_bytes.is_empty() {
        stream
            .write_all(&body_bytes)
            .expect("write HTTP request body");
    }
    stream.flush().expect("flush HTTP request");

    let mut raw = Vec::new();
    stream
        .read_to_end(&mut raw)
        .expect("read HTTP response bytes");

    let sep = raw
        .windows(4)
        .position(|w| w == b"\r\n\r\n")
        .expect("HTTP response must contain header separator");
    let head = std::str::from_utf8(&raw[..sep]).expect("UTF-8 HTTP headers");
    let status_line = head.lines().next().expect("HTTP status line");
    let status_code: u16 = status_line
        .split_whitespace()
        .nth(1)
        .expect("HTTP status code")
        .parse()
        .expect("numeric HTTP status code");

    let mut header_map = BTreeMap::new();
    for line in head.lines().skip(1) {
        if let Some((k, v)) = line.split_once(':') {
            header_map.insert(k.trim().to_ascii_lowercase(), v.trim().to_owned());
        }
    }

    let raw_body = &raw[sep + 4..];
    let decoded_body = if header_map
        .get("transfer-encoding")
        .is_some_and(|v| v.to_ascii_lowercase().contains("chunked"))
    {
        decode_chunked_body(raw_body)
    } else {
        raw_body.to_vec()
    };

    let json_body = if decoded_body.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&decoded_body).unwrap_or_else(|err| {
            panic!(
                "response body was not valid JSON (status {status_code}): {err}: {}",
                String::from_utf8_lossy(&decoded_body)
            )
        })
    };

    (status_code, json_body)
}

fn decode_chunked_body(mut input: &[u8]) -> Vec<u8> {
    let mut out = Vec::new();
    while let Some(pos) = input.windows(2).position(|w| w == b"\r\n") {
        let size_str = std::str::from_utf8(&input[..pos])
            .expect("chunk size utf8")
            .split(';')
            .next()
            .unwrap_or("")
            .trim();
        let size = usize::from_str_radix(size_str, 16).expect("hex chunk size");
        input = &input[pos + 2..];
        if size == 0 {
            break;
        }
        out.extend_from_slice(&input[..size]);
        input = &input[size + 2..];
    }
    out
}

fn wait_for_barrier(barrier_dir: &Path, child: &mut Child) {
    let reached = barrier_dir.join("reached");
    let deadline = Instant::now() + Duration::from_secs(15);
    loop {
        if reached.exists() {
            return;
        }
        if let Ok(Some(status)) = child.try_wait() {
            panic!("sync-test-host exited prematurely before barrier: {status}");
        }
        assert!(
            Instant::now() < deadline,
            "timed out waiting for barrier file {}",
            reached.display()
        );
        thread::sleep(Duration::from_millis(10));
    }
}

fn read_apply_dispatches(dispatch_log: &Path) -> Vec<ApplyDispatchDigest> {
    if !dispatch_log.exists() {
        return Vec::new();
    }
    let contents = fs::read_to_string(dispatch_log).expect("read dispatch log");
    contents
        .lines()
        .filter(|line| !line.trim().is_empty())
        .filter_map(|line| {
            let entry: Value = serde_json::from_str(line).expect("parse dispatch log entry");
            if entry.get("route").and_then(Value::as_str) != Some("apply") {
                return None;
            }
            Some(ApplyDispatchDigest::from_entry(&entry))
        })
        .collect()
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ApplyDispatchDigest {
    byte_len: usize,
    sha256: String,
}

impl ApplyDispatchDigest {
    fn from_entry(entry: &Value) -> Self {
        assert!(entry.get("bytesHex").is_none(), "dispatch logged bytesHex");
        let byte_len = entry
            .get("byteLen")
            .and_then(Value::as_u64)
            .and_then(|length| usize::try_from(length).ok())
            .expect("dispatch entry must include byteLen");
        assert!(byte_len > 0, "dispatch logged an empty request");
        let sha256 = entry
            .get("sha256")
            .and_then(Value::as_str)
            .expect("dispatch entry must include sha256");
        assert!(
            sha256.len() == 64
                && sha256
                    .bytes()
                    .all(|byte| byte.is_ascii_digit() || matches!(byte, b'a'..=b'f')),
            "dispatch digest must be 64 lowercase hex characters"
        );
        Self {
            byte_len,
            sha256: sha256.to_owned(),
        }
    }
}

fn comment_insert_operation(
    workspace_id: Uuid,
    individual_id: Uuid,
    operation_id: Uuid,
    comment_id: Uuid,
    text: &str,
) -> Value {
    json!({
        "operationId": operation_id.to_string(),
        "workspaceId": workspace_id.to_string(),
        "changes": [
            {
                "table": "comments",
                "key": comment_id.to_string(),
                "kind": "insert",
                "data": {
                    "id": comment_id.to_string(),
                    "workspace_id": workspace_id.to_string(),
                    "individual_id": individual_id.to_string(),
                    "body": {
                        "type": "doc",
                        "content": [
                            {
                                "type": "paragraph",
                                "content": [
                                    { "type": "text", "text": text }
                                ]
                            }
                        ]
                    },
                    "body_text": text,
                    "body_schema_version": 1
                }
            }
        ]
    })
}

fn trigger_crash_at_barrier(
    fixture: &LocalDbFixture,
    mut first_host: SpawnedHost,
    point: CrashPoint,
    barrier_dir: &Path,
    comment_id: Uuid,
    op: Value,
) -> u16 {
    let host_port = first_host.port;
    let page_token = first_host.page_token.clone();
    let control_token = first_host.control_token.clone();

    match point {
        CrashPoint::AfterLocalCommit => {
            let (tx, rx) = mpsc::channel();
            let handle = thread::spawn(move || {
                let res = std::panic::catch_unwind(|| {
                    http_json(
                        host_port,
                        "POST",
                        "/request",
                        &[("X-Sync-Host-Token", &page_token)],
                        Some(&op),
                    )
                });
                let _ = tx.send(res);
            });

            wait_for_barrier(barrier_dir, &mut first_host.child);
            assert_eq!(
                fixture.comment_count(comment_id),
                0,
                "server must still have 0 rows at AfterLocalCommit"
            );
            first_host.kill_hard();
            let _ = rx.recv_timeout(Duration::from_secs(5));
            let _ = handle.join();
        }
        CrashPoint::AfterDispatch | CrashPoint::AfterServerCommit => {
            let (submit_status, receipt) = first_host.page_request(&op);
            assert_eq!(
                submit_status, 200,
                "local commit before sync must succeed: {receipt}"
            );

            let (tx, rx) = mpsc::channel();
            let handle = thread::spawn(move || {
                let res = std::panic::catch_unwind(|| {
                    http_json(
                        host_port,
                        "POST",
                        "/control/sync",
                        &[("X-Sync-Control-Token", &control_token)],
                        Some(&json!({})),
                    )
                });
                let _ = tx.send(res);
            });

            wait_for_barrier(barrier_dir, &mut first_host.child);

            if point == CrashPoint::AfterDispatch {
                assert_eq!(
                    fixture.idle_in_transaction_count(),
                    1,
                    "Postgres must hold an open idle-in-transaction backend for this host at AfterDispatch"
                );
                assert_eq!(
                    fixture.comment_count(comment_id),
                    0,
                    "server must have 0 committed rows when killed at AfterDispatch"
                );
            } else {
                assert_eq!(
                    fixture.comment_count(comment_id),
                    1,
                    "server must already have committed 1 row at AfterServerCommit"
                );
                assert_eq!(
                    fixture.created_events_count(comment_id),
                    1,
                    "server trigger must already have written 1 creation event at AfterServerCommit"
                );
            }

            first_host.kill_hard();
            let _ = rx.recv_timeout(Duration::from_secs(5));
            let _ = handle.join();
        }
    }

    host_port
}

fn assert_pending_after_restart(restarted: &SpawnedHost, point: CrashPoint, operation_id: Uuid) {
    let (ops_status, ops_before_sync) = restarted.control_get("/control/operations");
    assert_eq!(ops_status, 200, "list operations after restart");
    let ops_arr = ops_before_sync
        .as_array()
        .expect("operations response must be an array");
    assert_eq!(
        ops_arr.len(),
        1,
        "restarted host must retain the single uncommitted operation"
    );
    let expected_state = match point {
        CrashPoint::AfterLocalCommit => "waiting",
        CrashPoint::AfterDispatch | CrashPoint::AfterServerCommit => "sending",
    };
    let expected_outcome = match point {
        CrashPoint::AfterLocalCommit => "queued_local",
        CrashPoint::AfterDispatch | CrashPoint::AfterServerCommit => "unconfirmed_send",
    };
    assert_eq!(
        ops_arr[0].get("operationId").and_then(Value::as_str),
        Some(operation_id.to_string().as_str()),
        "restarted host must preserve exact operationId for {point:?}"
    );
    assert_eq!(
        ops_arr[0].get("state").and_then(Value::as_str),
        Some(expected_state),
        "persisted queue state after restart must match crash point {point:?}"
    );
    assert_eq!(
        ops_arr[0].get("outcome").and_then(Value::as_str),
        Some(expected_outcome),
        "persisted typed outcome after restart must match crash point {point:?}"
    );

    let (page_status_code, page_status_body) = http_json(
        restarted.port,
        "GET",
        "/status",
        &[("X-Sync-Host-Token", &restarted.page_token)],
        None,
    );
    assert_eq!(
        page_status_code, 200,
        "page /status must succeed after restart"
    );
    let pending_outcomes = page_status_body
        .get("pendingOutcomes")
        .and_then(Value::as_array)
        .expect("page /status must include pendingOutcomes array");
    assert_eq!(pending_outcomes.len(), 1);
    assert_eq!(
        pending_outcomes[0]
            .get("operationId")
            .and_then(Value::as_str),
        Some(operation_id.to_string().as_str())
    );
    assert_eq!(
        pending_outcomes[0].get("outcome").and_then(Value::as_str),
        Some(expected_outcome)
    );

    if matches!(
        point,
        CrashPoint::AfterDispatch | CrashPoint::AfterServerCommit
    ) {
        let (pull_status, pull_err) = restarted.control_post("/control/pull");
        assert_eq!(
            pull_status, 409,
            "pull must be refused while an operation is in unknown sending state: {pull_err}"
        );
        assert_eq!(
            pull_err.get("code").and_then(Value::as_str),
            Some("unconfirmed_send"),
            "pull refusal must expose stable typed code unconfirmed_send: {pull_err}"
        );
    }
}

fn total_operation_count(core_status: &Value) -> usize {
    let count_field = |key: &str| {
        usize::try_from(core_status.get(key).and_then(Value::as_u64).expect(key))
            .expect("count fits usize")
    };
    count_field("waitingCount")
        + count_field("sendingCount")
        + count_field("acceptedCount")
        + count_field("refusedCount")
        + count_field("blockedCount")
}

#[test]
fn total_operation_count_includes_refused_and_blocked() {
    let refused_status = json!({
        "waitingCount": 0,
        "sendingCount": 0,
        "acceptedCount": 0,
        "refusedCount": 1,
        "blockedCount": 0,
    });
    let blocked_status = json!({
        "waitingCount": 0,
        "sendingCount": 0,
        "acceptedCount": 0,
        "refusedCount": 0,
        "blockedCount": 1,
    });
    assert_eq!(
        total_operation_count(&refused_status),
        1,
        "refused operation"
    );
    assert_eq!(
        total_operation_count(&blocked_status),
        1,
        "blocked operation"
    );
}

#[test]
fn empty_operations_queue_assertion_redacts_stored_request_bytes() {
    assert_empty_operations_queue(&json!([]));

    let marker = "TEST_QUEUE_MARKER_ALPHA";
    let request_bytes = marker.as_bytes();
    let retained_ops = json!([{
        "lastError": marker,
        "refusalReason": marker,
        "requestBytes": request_bytes,
    }]);
    let panic = std::panic::catch_unwind(|| {
        assert_empty_operations_queue(&retained_ops);
    })
    .expect_err("a retained operation must fail the empty queue assertion");
    let message = panic
        .downcast_ref::<String>()
        .map(String::as_str)
        .or_else(|| panic.downcast_ref::<&str>().copied())
        .expect("the empty queue assertion must panic with a message");

    let compact_bytes = request_bytes
        .iter()
        .map(u8::to_string)
        .collect::<Vec<_>>()
        .join(",");
    let debug_bytes = format!("{request_bytes:?}");
    let mut lowercase_hex = String::new();
    for byte in request_bytes {
        write!(lowercase_hex, "{byte:02x}").expect("format request byte as hex");
    }
    let uppercase_hex = lowercase_hex.to_ascii_uppercase();

    assert!(message.contains("queue must be empty after pull"));
    assert!(message.contains("found 1 operations"));
    for representation in [
        marker,
        &compact_bytes,
        &debug_bytes,
        &lowercase_hex,
        &uppercase_hex,
    ] {
        assert!(
            !message.contains(representation),
            "queue assertion exposed stored request data"
        );
    }
}

fn assert_empty_operations_queue(ops_body: &Value) {
    let operations = ops_body
        .as_array()
        .expect("operations response must be a JSON array");
    assert_eq!(
        operations.len(),
        0,
        "queue must be empty after pull (found {} operations)",
        operations.len()
    );
}

fn collect_settled_run(
    fixture: &LocalDbFixture,
    restarted: SpawnedHost,
    comment_id: Uuid,
    dispatch_log: &Path,
) -> ReplayRun {
    let (send_status, send_body) = restarted.control_post("/control/send-next");
    assert_eq!(send_status, 200, "restarted host must replay the operation");
    let send_core_status = &send_body["status"];
    assert_eq!(send_core_status["waitingCount"], 0);
    assert_eq!(send_core_status["sendingCount"], 0);
    assert_eq!(send_core_status["acceptedCount"], 1);
    assert_eq!(send_core_status["refusedCount"], 0);
    assert_eq!(send_core_status["blockedCount"], 0);

    let (ops_status, ops_body) = restarted.control_get("/control/operations");
    assert_eq!(ops_status, 200, "list operations after replay");
    let operations = ops_body
        .as_array()
        .expect("operations response must be an array");
    assert_eq!(operations.len(), 1, "one operation must await pull");
    assert_eq!(operations[0]["state"], "accepted");
    assert_eq!(operations[0].get("refusalReason"), Some(&Value::Null));

    let (pull_status, _) = restarted.control_post("/control/pull");
    assert_eq!(
        pull_status, 200,
        "restarted host must settle the accepted operation"
    );

    let (status_code, status_body) = restarted.control_get("/control/status");
    assert_eq!(status_code, 200);
    let core_status = status_body
        .get("status")
        .expect("control status must include core status");
    assert_eq!(
        core_status["refusedCount"], 0,
        "no operations may be refused after settled replay"
    );
    assert_eq!(
        core_status["blockedCount"], 0,
        "no operations may be blocked after settled replay"
    );
    let pending_count = total_operation_count(core_status);

    let (ops_status, ops_body) = restarted.control_get("/control/operations");
    assert_eq!(ops_status, 200, "list operations after pull");
    assert_empty_operations_queue(&ops_body);

    let (read_comments_status, read_comments) = restarted.page_request(&json!({
        "table": "comments",
        "filters": [
            { "column": "id", "op": { "type": "eq", "value": comment_id.to_string() } }
        ]
    }));
    assert_eq!(read_comments_status, 200);
    let comments = read_comments
        .as_array()
        .expect("comments read must return JSON array");
    assert_eq!(
        comments.len(),
        1,
        "local store must hold exactly one comment"
    );
    let local_comment_text = comments[0]
        .get("body_text")
        .and_then(Value::as_str)
        .expect("comment body_text")
        .to_owned();

    let (read_events_status, read_events) = restarted.page_request(&json!({
        "table": "activity_events",
        "filters": [
            { "column": "comment_id", "op": { "type": "eq", "value": comment_id.to_string() } }
        ]
    }));
    assert_eq!(read_events_status, 200);
    let events = read_events
        .as_array()
        .expect("activity_events read must return JSON array");
    assert_eq!(
        events.len(),
        1,
        "pulled local activity_events must hold the single server trigger event"
    );
    let local_event_kind = events[0]
        .get("kind")
        .and_then(Value::as_str)
        .expect("event kind")
        .to_owned();
    let local_event_actor = events[0]
        .get("actor_user_id")
        .and_then(Value::as_str)
        .expect("event actor_user_id")
        .to_owned();
    assert_eq!(local_event_actor, fixture.author_id.to_string());

    let comment_count = fixture.comment_count(comment_id);
    let created_events = fixture.created_events_count(comment_id);
    let dispatch_apply_digests = read_apply_dispatches(dispatch_log);
    restarted.shutdown();

    ReplayRun {
        comment_count,
        created_events,
        pending_count,
        dispatch_apply_digests,
        local_comment_text,
        local_event_kind,
        local_event_actor,
    }
}

fn restart_at(point: CrashPoint) -> ReplayRun {
    let fixture = LocalDbFixture::create();
    let dir = TempDir::new().expect("create isolated test dir");
    let db_path = dir.path().join("workspace.sqlite");
    let barrier_dir = dir.path().join("barrier");
    let dispatch_log = dir.path().join("dispatch.jsonl");
    fs::create_dir_all(&barrier_dir).expect("create barrier dir");

    let page_token = format!("page-{}", Uuid::new_v4().simple());
    let control_token = format!("ctrl-{}", Uuid::new_v4().simple());
    let operation_id = Uuid::new_v4();
    let comment_id = Uuid::new_v4();
    let body_text = format!("crash recovery at {}", point.env_value());
    let op = comment_insert_operation(
        fixture.workspace_id,
        fixture.individual_id,
        operation_id,
        comment_id,
        &body_text,
    );

    let first_host = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &db_path,
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &page_token,
        control_token: &control_token,
        port: 0,
        dispatch_log: &dispatch_log,
        barrier: Some((point, &barrier_dir)),
        start_disconnected: false,
    });
    let host_port =
        trigger_crash_at_barrier(&fixture, first_host, point, &barrier_dir, comment_id, op);

    let restarted = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &db_path,
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &page_token,
        control_token: &control_token,
        port: host_port,
        dispatch_log: &dispatch_log,
        barrier: None,
        start_disconnected: false,
    });
    assert_pending_after_restart(&restarted, point, operation_id);
    collect_settled_run(&fixture, restarted, comment_id, &dispatch_log)
}

#[test]
fn lost_reply_reuses_exact_bytes() {
    for point in [
        CrashPoint::AfterLocalCommit,
        CrashPoint::AfterDispatch,
        CrashPoint::AfterServerCommit,
    ] {
        let run = restart_at(point);
        assert_eq!(run.comment_count(), 1, "one comment row for {point:?}");
        assert_eq!(
            run.created_events(),
            1,
            "one server comment_created event for {point:?}"
        );
        assert_eq!(
            run.pending_count(),
            0,
            "no pending queue entries remaining for {point:?}"
        );
        assert_eq!(
            run.local_comment_text,
            format!("crash recovery at {}", point.env_value())
        );
        assert_eq!(run.local_event_kind, "comment_created");
        assert!(!run.local_event_actor.is_empty());

        match point {
            CrashPoint::AfterLocalCommit => {
                assert_eq!(
                    run.dispatch_apply_digests.len(),
                    1,
                    "AfterLocalCommit dispatches once after restart"
                );
            }
            CrashPoint::AfterDispatch | CrashPoint::AfterServerCommit => {
                assert_eq!(
                    run.dispatch_apply_digests.len(),
                    2,
                    "{point:?} must record both initial dispatch and retry"
                );
                assert_eq!(
                    run.dispatch_apply_digests[0], run.dispatch_apply_digests[1],
                    "retry after {point:?} must reuse byte-for-byte identical request bytes"
                );
            }
        }
    }
}

#[test]
fn dispatch_log_and_failure_text_never_contain_request_body_or_hex() {
    const MARKER: &str = "PRIVATE_DISPATCH_BODY_MARKER_44219";
    let fixture = LocalDbFixture::create();
    let dir = TempDir::new().expect("tempdir");
    let dispatch_log = dir.path().join("dispatch.jsonl");
    let page_token = format!("page-{}", Uuid::new_v4().simple());
    let control_token = format!("ctrl-{}", Uuid::new_v4().simple());
    let host = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &dir.path().join("dispatch.sqlite"),
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &page_token,
        control_token: &control_token,
        port: 0,
        dispatch_log: &dispatch_log,
        barrier: None,
        start_disconnected: false,
    });

    let comment_id = Uuid::new_v4();
    let operation = comment_insert_operation(
        fixture.workspace_id,
        fixture.individual_id,
        Uuid::new_v4(),
        comment_id,
        MARKER,
    );
    assert_eq!(host.page_request(&operation).0, 200);
    assert_eq!(host.control_post("/control/sync").0, 200);
    assert_eq!(fixture.comment_count(comment_id), 1);
    host.shutdown();

    let mut marker_hex_lower = String::with_capacity(MARKER.len() * 2);
    for byte in MARKER.bytes() {
        write!(&mut marker_hex_lower, "{byte:02x}").expect("encode test marker");
    }
    let marker_hex_upper = marker_hex_lower.to_ascii_uppercase();
    let raw_log = fs::read_to_string(&dispatch_log).expect("read dispatch log");
    assert!(!raw_log.is_empty(), "expected dispatch entries");
    assert!(
        !raw_log.contains(&marker_hex_lower),
        "dispatch log contains the lowercase hex request marker"
    );
    assert!(
        !raw_log.contains(&marker_hex_upper),
        "dispatch log contains the uppercase hex request marker"
    );
    assert!(
        !raw_log.contains(MARKER),
        "dispatch log contains the request marker"
    );

    let mut apply_digests = Vec::new();
    for line in raw_log.lines() {
        let entry: Value = serde_json::from_str(line).expect("parse dispatch log entry");
        let route = entry.get("route").and_then(Value::as_str);
        assert!(
            matches!(route, Some("apply" | "pull")),
            "invalid dispatch route"
        );
        let digest = ApplyDispatchDigest::from_entry(&entry);
        if route == Some("apply") {
            apply_digests.push(digest);
        }
    }
    assert!(!apply_digests.is_empty(), "expected an apply dispatch");
    let failure_text = format!("{apply_digests:?}");
    for marker in [MARKER, &marker_hex_lower, &marker_hex_upper] {
        assert!(
            !failure_text.contains(marker),
            "failure text contains the request marker"
        );
    }
}

#[test]
fn signals_stdio_observes_lifecycle_sequence_without_database() {
    let bin = env!("CARGO_BIN_EXE_sync-test-host");
    let mut child = Command::new(bin)
        .arg("--signals-stdio")
        .env_remove("SYNC_TEST_HOST_DB_URL")
        .env_remove("SUPABASE_POSTGRES_URL")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .expect("spawn sync-test-host --signals-stdio");

    let input = serde_json::to_vec(SIGNALS_SEQUENCE).expect("serialize signals input");
    {
        let mut stdin = child.stdin.take().expect("signals stdin");
        stdin.write_all(&input).expect("write signals JSON");
    }

    let output = child.wait_with_output().expect("wait signals-stdio");
    assert!(
        output.status.success(),
        "--signals-stdio must succeed without a database connection: {}",
        String::from_utf8_lossy(&output.stderr)
    );

    let observed: Vec<String> = serde_json::from_slice(&output.stdout).unwrap_or_else(|err| {
        panic!(
            "stdout must be valid JSON signal array: {err}; raw={}",
            String::from_utf8_lossy(&output.stdout)
        )
    });
    assert_eq!(observed, SIGNALS_SEQUENCE);
}

fn assert_startup_rejects_bad_endpoints(bin: &str, db_path: &Path) {
    let ws = Uuid::new_v4().to_string();
    let person = Uuid::new_v4().to_string();

    for bad_db_url in [
        "postgresql://postgres:postgres@192.0.2.10:5432/postgres",
        "postgresql://postgres:postgres@127.0.0.1:54322/postgres?host=192.0.2.10",
        "postgresql://postgres:postgres@127.0.0.1:54322/postgres?hostaddr=192.0.2.10",
        "postgresql://postgres:postgres@127.0.0.1:54322/postgres?HOST=192.0.2.10",
        "postgresql://postgres:postgres@127.0.0.1:54322/postgres?HostAddr=192.0.2.10",
    ] {
        let bad_db = Command::new(bin)
            .args([
                "--db-path",
                db_path.to_str().expect("utf8 path"),
                "--workspace-id",
                &ws,
                "--person-id",
                &person,
            ])
            .env("SYNC_TEST_HOST_DB_URL", bad_db_url)
            .env("SYNC_TEST_HOST_PAGE_TOKEN", "page-tok")
            .env("SYNC_TEST_HOST_CONTROL_TOKEN", "ctrl-tok")
            .output()
            .expect("spawn host with remote db url");
        assert!(
            !bad_db.status.success(),
            "host must refuse non-loopback or overridden database URL: {bad_db_url}"
        );
    }

    for bad_bind_addr in ["0.0.0.0", "127.0.0.2"] {
        let bad_bind = Command::new(bin)
            .args([
                "--db-path",
                db_path.to_str().expect("utf8 path"),
                "--workspace-id",
                &ws,
                "--person-id",
                &person,
                "--bind",
                bad_bind_addr,
            ])
            .env(
                "SYNC_TEST_HOST_DB_URL",
                "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
            )
            .env("SYNC_TEST_HOST_PAGE_TOKEN", "page-tok")
            .env("SYNC_TEST_HOST_CONTROL_TOKEN", "ctrl-tok")
            .arg("--start-disconnected")
            .output()
            .expect("spawn host with non-127.0.0.1 bind");
        assert!(
            !bad_bind.status.success(),
            "host must refuse bind address `{bad_bind_addr}`"
        );
    }
}

#[test]
fn rejects_non_loopback_endpoints_and_forbidden_page_messages() {
    let bin = env!("CARGO_BIN_EXE_sync-test-host");
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("reject.sqlite");

    assert_startup_rejects_bad_endpoints(bin, &db_path);

    let fixture = LocalDbFixture::create();
    let page_token = format!("page-{}", Uuid::new_v4().simple());
    let control_token = format!("ctrl-{}", Uuid::new_v4().simple());
    let dispatch_log = dir.path().join("dispatch-sec.jsonl");
    let host = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &db_path,
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &page_token,
        control_token: &control_token,
        port: 0,
        dispatch_log: &dispatch_log,
        barrier: None,
        start_disconnected: false,
    });

    let (unauth_status, _) = http_json(
        host.port,
        "POST",
        "/request",
        &[],
        Some(&json!({ "table": "comments" })),
    );
    assert_eq!(unauth_status, 401, "missing page token must be rejected");

    let (wrong_ctrl_status, _) = http_json(
        host.port,
        "POST",
        "/control/disconnect",
        &[("X-Sync-Control-Token", &page_token)],
        Some(&json!({})),
    );
    assert_eq!(
        wrong_ctrl_status, 401,
        "page token must never authorize control endpoints"
    );

    for (key, forbidden) in [
        (
            "dbUrl",
            json!({ "table": "comments", "dbUrl": "postgresql://127.0.0.1:54322/postgres" }),
        ),
        (
            "personId",
            json!({ "table": "comments", "personId": Uuid::new_v4().to_string() }),
        ),
        (
            "bearer",
            json!({ "table": "comments", "bearer": "eyJfake" }),
        ),
        (
            "adminKey",
            json!({ "table": "comments", "adminKey": "secret" }),
        ),
        ("sql", json!({ "sql": "SELECT * FROM public.comments" })),
        (
            "serviceRoleKey",
            json!({ "operationId": Uuid::new_v4().to_string(), "changes": [], "serviceRoleKey": "secret-key" }),
        ),
    ] {
        let (status, body) = host.page_request(&forbidden);
        assert_eq!(status, 400, "page message with {key} must be rejected");
        assert_eq!(
            body.get("code").and_then(Value::as_str),
            Some("invalid_request"),
            "unexpected response for page message with {key}: {body}"
        );
        let value = forbidden[key].as_str().expect("string test value");
        let response = body.to_string();
        assert!(
            !response.contains(key) && !response.contains(value),
            "rejection must not echo the {key} field or its value"
        );
    }

    let secret_marker = "private-user-payload-never-echo";
    for bad_payload in [
        json!({ "table": "comments", "limit": secret_marker }),
        json!({ "operationId": Uuid::new_v4().to_string(), "changes": secret_marker }),
    ] {
        let (parse_err_status, parse_err_body) = host.page_request(&bad_payload);
        assert_eq!(parse_err_status, 400);
        let err_str = parse_err_body
            .get("error")
            .and_then(Value::as_str)
            .unwrap_or_default();
        assert!(
            !err_str.contains(secret_marker),
            "sanitized parse error must never echo user values: {err_str}"
        );
    }

    host.shutdown();
}

#[test]
fn unverified_caller_cannot_reconnect_or_execute_private_sql() {
    let fixture = LocalDbFixture::create();
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("unverified.sqlite");
    let dispatch_log = dir.path().join("dispatch-unverified.jsonl");
    let page_token = format!("page-{}", Uuid::new_v4().simple());
    let control_token = format!("ctrl-{}", Uuid::new_v4().simple());
    let unknown_person_id = Uuid::new_v4();

    let host = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &db_path,
        workspace_id: fixture.workspace_id,
        person_id: unknown_person_id,
        page_token: &page_token,
        control_token: &control_token,
        port: 0,
        dispatch_log: &dispatch_log,
        barrier: None,
        start_disconnected: true,
    });

    let comment_id = Uuid::new_v4();
    let op = comment_insert_operation(
        fixture.workspace_id,
        fixture.individual_id,
        Uuid::new_v4(),
        comment_id,
        "offline by unverified caller",
    );
    let (submit_status, _) = host.page_request(&op);
    assert_eq!(submit_status, 200);

    let (reconn_status, reconn_body) = host.control_post("/control/reconnect");
    assert_eq!(
        reconn_status, 403,
        "reconnect must reject unverified caller with 403: {reconn_body}"
    );
    assert_eq!(
        reconn_body.get("code").and_then(Value::as_str),
        Some("unverified_caller")
    );

    let (status_code, status_body) = host.control_get("/control/status");
    assert_eq!(status_code, 200);
    assert_eq!(
        status_body.get("connected").and_then(Value::as_bool),
        Some(false),
        "failed verification must leave connected: false"
    );

    let (sync_status, _) = host.control_post("/control/sync");
    assert_eq!(
        sync_status, 503,
        "sync must refuse to execute private SQL for an unverified caller"
    );
    assert_eq!(fixture.comment_count(comment_id), 0);

    host.shutdown();
}

#[test]
fn consecutive_offline_inserts_receive_distinct_timestamps() {
    let fixture = LocalDbFixture::create();
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("timestamps.sqlite");
    let dispatch_log = dir.path().join("dispatch-ts.jsonl");
    let page_token = format!("page-{}", Uuid::new_v4().simple());
    let control_token = format!("ctrl-{}", Uuid::new_v4().simple());

    let host = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &db_path,
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &page_token,
        control_token: &control_token,
        port: 0,
        dispatch_log: &dispatch_log,
        barrier: None,
        start_disconnected: true,
    });

    let first_id = Uuid::new_v4();
    let (s1, r1) = host.page_request(&comment_insert_operation(
        fixture.workspace_id,
        fixture.individual_id,
        Uuid::new_v4(),
        first_id,
        "first offline note",
    ));
    assert_eq!(s1, 200);
    thread::sleep(Duration::from_millis(5));
    let second_id = Uuid::new_v4();
    let (s2, r2) = host.page_request(&comment_insert_operation(
        fixture.workspace_id,
        fixture.individual_id,
        Uuid::new_v4(),
        second_id,
        "second offline note",
    ));
    assert_eq!(s2, 200);

    let ts1 = r1["rows"][0]["created_at"]
        .as_str()
        .expect("first created_at");
    let ts2 = r2["rows"][0]["created_at"]
        .as_str()
        .expect("second created_at");
    assert!(
        ts2 > ts1,
        "second offline insert must get a fresher timestamp than first ({ts1} vs {ts2})"
    );

    host.shutdown();
}

#[test]
fn disconnect_cuts_upstream_only_while_loopback_stays_reachable() {
    let fixture = LocalDbFixture::create();
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("offline.sqlite");
    let dispatch_log = dir.path().join("dispatch-offline.jsonl");
    let page_token = format!("page-{}", Uuid::new_v4().simple());
    let control_token = format!("ctrl-{}", Uuid::new_v4().simple());

    let host = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &db_path,
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &page_token,
        control_token: &control_token,
        port: 0,
        dispatch_log: &dispatch_log,
        barrier: None,
        start_disconnected: false,
    });

    let (disc_status, _) = host.control_post("/control/disconnect");
    assert_eq!(disc_status, 200);

    let comment_id = Uuid::new_v4();
    let op = comment_insert_operation(
        fixture.workspace_id,
        fixture.individual_id,
        Uuid::new_v4(),
        comment_id,
        "saved while disconnected",
    );
    let (submit_status, _) = host.page_request(&op);
    assert_eq!(
        submit_status, 200,
        "loopback local submit must stay reachable while upstream is disconnected"
    );

    let (sync_status, _) = host.control_post("/control/sync");
    assert_eq!(
        sync_status, 503,
        "sync must report upstream unavailable while disconnected"
    );
    assert_eq!(
        fixture.comment_count(comment_id),
        0,
        "no row may reach Supabase while disconnected"
    );

    let (read_status, rows) = host.page_request(&json!({
        "table": "comments",
        "filters": [
            { "column": "id", "op": { "type": "eq", "value": comment_id.to_string() } }
        ]
    }));
    assert_eq!(read_status, 200);
    assert_eq!(rows.as_array().map(Vec::len), Some(1));

    let (reconn_status, _) = host.control_post("/control/reconnect");
    assert_eq!(
        reconn_status, 200,
        "reconnect must flush queued comment and pull"
    );
    assert_eq!(fixture.comment_count(comment_id), 1);
    assert_eq!(fixture.created_events_count(comment_id), 1);

    host.shutdown();
}

fn assert_empty_local_state_after_restart(restarted: &SpawnedHost) {
    let (ops_status, ops) = restarted.control_get("/control/operations");
    assert_eq!(ops_status, 200);
    assert_eq!(
        ops.as_array().map(Vec::len),
        Some(0),
        "failed local commits must leave zero queued operations after restart"
    );

    let (rows_status, rows) = restarted.page_request(&json!({ "table": "comments" }));
    assert_eq!(rows_status, 200);
    assert_eq!(
        rows.as_array().map(Vec::len),
        Some(0),
        "failed local commits must leave zero visible rows after restart"
    );

    let (page_status_code, page_status) = http_json(
        restarted.port,
        "GET",
        "/status",
        &[("X-Sync-Host-Token", &restarted.page_token)],
        None,
    );
    assert_eq!(page_status_code, 200);
    assert_eq!(
        page_status
            .get("pendingOutcomes")
            .and_then(Value::as_array)
            .map(Vec::len),
        Some(0)
    );
}

#[test]
fn validation_errors_never_echo_unknown_tables_columns_or_invalid_operation_ids() {
    const MARKER: &str = "PRIVATE_PAGE_MARKER_84721";

    let fixture = LocalDbFixture::create();
    let dir = TempDir::new().expect("tempdir");
    let host = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &dir.path().join("validation.sqlite"),
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &format!("page-{}", Uuid::new_v4().simple()),
        control_token: &format!("ctrl-{}", Uuid::new_v4().simple()),
        port: 0,
        dispatch_log: &dir.path().join("dispatch-validation.jsonl"),
        barrier: None,
        start_disconnected: false,
    });

    for (label, read) in [
        ("unknown table", json!({ "table": MARKER })),
        (
            "unknown filter column",
            json!({
                "table": "comments",
                "filters": [{ "column": MARKER, "op": { "type": "is_null" } }]
            }),
        ),
        (
            "unknown orderBy column",
            json!({
                "table": "comments",
                "orderBy": [{ "column": MARKER, "direction": "asc" }]
            }),
        ),
    ] {
        let (status, body) = host.page_request(&read);
        assert_eq!(status, 400, "{label}: {body}");
        assert_eq!(body["code"], "invalid_read", "{label}: {body}");
        assert!(!body.to_string().contains(MARKER), "{label}: {body}");
    }

    let (status, body) = host.page_request(&json!({
        "operationId": MARKER,
        "changes": [{
            "table": "comments",
            "key": Uuid::new_v4().to_string(),
            "kind": "update",
            "data": { "body_text": "x" }
        }]
    }));
    assert_eq!(status, 422);
    assert_eq!(body["code"], "local_commit_failed");
    assert!(body.get("operationId").is_none(), "{body}");
    assert!(!body.to_string().contains(MARKER), "{body}");

    let valid_op_id = Uuid::new_v4().to_string();
    let (status, body) = host.page_request(&json!({
        "operationId": valid_op_id.to_ascii_uppercase(),
        "changes": [{
            "table": MARKER,
            "key": Uuid::new_v4().to_string(),
            "kind": "update",
            "data": { (MARKER): "x" }
        }]
    }));
    assert_eq!(status, 422);
    assert_eq!(body["operationId"], valid_op_id);
    assert!(!body.to_string().contains(MARKER), "{body}");

    let valid_op_id = Uuid::new_v4().to_string();
    let (status, body) = host.page_request(&json!({
        "operationId": valid_op_id,
        "changes": [{
            "table": "comments",
            "key": Uuid::new_v4().to_string(),
            "kind": "update",
            "data": { "body_text": "x" }
        }]
    }));
    assert_eq!(status, 422);
    assert_eq!(body["code"], "local_commit_failed");
    assert_eq!(body["operationId"], valid_op_id);
    assert_eq!(body["error"], "target row not found");

    host.shutdown();
}

#[test]
fn failed_local_commit_returns_typed_error_and_saves_nothing_through_restart() {
    let fixture = LocalDbFixture::create();
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("failed-commit.sqlite");
    let dispatch_log = dir.path().join("dispatch-failed.jsonl");
    let page_token = format!("page-{}", Uuid::new_v4().simple());
    let control_token = format!("ctrl-{}", Uuid::new_v4().simple());

    let host = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &db_path,
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &page_token,
        control_token: &control_token,
        port: 0,
        dispatch_log: &dispatch_log,
        barrier: None,
        start_disconnected: false,
    });
    let port = host.port;

    let bad_insert_op_id = Uuid::new_v4();
    let bad_comment_id = Uuid::new_v4();
    let bad_insert = json!({
        "operationId": bad_insert_op_id.to_string(),
        "workspaceId": fixture.workspace_id.to_string(),
        "changes": [{
            "table": "comments",
            "key": bad_comment_id.to_string(),
            "kind": "insert",
            "data": {
                "id": bad_comment_id.to_string(),
                "workspace_id": fixture.workspace_id.to_string(),
                "individual_id": fixture.individual_id.to_string(),
                "body": { "type": "doc", "content": [] },
                "body_text": "bad timestamp",
                "created_at": "2026-12-29T12:00:00Z"
            }
        }]
    });
    let (insert_status, insert_err) = host.page_request(&bad_insert);
    assert_eq!(insert_status, 422, "invalid insert must fail: {insert_err}");
    assert_eq!(
        insert_err.get("code").and_then(Value::as_str),
        Some("local_commit_failed")
    );
    assert_eq!(
        insert_err.get("operationId").and_then(Value::as_str),
        Some(bad_insert_op_id.to_string().as_str())
    );

    let missing_update_op_id = Uuid::new_v4();
    let (update_status, update_err) = host.page_request(&json!({
        "operationId": missing_update_op_id.to_string(),
        "workspaceId": fixture.workspace_id.to_string(),
        "changes": [{
            "table": "comments",
            "key": Uuid::new_v4().to_string(),
            "kind": "update",
            "data": { "body_text": "missing row" }
        }]
    }));
    assert_eq!(update_status, 422);
    assert_eq!(
        update_err.get("code").and_then(Value::as_str),
        Some("local_commit_failed")
    );
    assert_eq!(
        update_err.get("operationId").and_then(Value::as_str),
        Some(missing_update_op_id.to_string().as_str())
    );

    host.kill_hard();

    let restarted = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &db_path,
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &page_token,
        control_token: &control_token,
        port,
        dispatch_log: &dispatch_log,
        barrier: None,
        start_disconnected: false,
    });
    assert_empty_local_state_after_restart(&restarted);
    assert_eq!(fixture.comment_count(bad_comment_id), 0);
    restarted.shutdown();
}

fn assert_rejected_local_commit(host: &SpawnedHost, op: &Value, label: &str) {
    let (status, err) = host.page_request(op);
    assert_eq!(status, 422, "{label} must fail locally: {err}");
    assert_eq!(
        err.get("code").and_then(Value::as_str),
        Some("local_commit_failed")
    );
    let (ops_status, ops_body) = host.control_get("/control/operations");
    assert_eq!(ops_status, 200);
    assert_eq!(
        ops_body.as_array().map(Vec::len),
        Some(0),
        "{label} must leave operations empty"
    );
}

#[test]
fn nul_comment_is_rejected_locally_and_subsequent_valid_comment_syncs() {
    let fixture = LocalDbFixture::create();
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("nul-comment.sqlite");
    let dispatch_log = dir.path().join("dispatch-nul.jsonl");
    let page_token = format!("page-{}", Uuid::new_v4().simple());
    let control_token = format!("ctrl-{}", Uuid::new_v4().simple());

    let host = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &db_path,
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &page_token,
        control_token: &control_token,
        port: 0,
        dispatch_log: &dispatch_log,
        barrier: None,
        start_disconnected: false,
    });

    let bad_id = Uuid::new_v4();
    let bad_text_op = comment_insert_operation(
        fixture.workspace_id,
        fixture.individual_id,
        Uuid::new_v4(),
        bad_id,
        "bad\0text",
    );
    assert_rejected_local_commit(&host, &bad_text_op, "NUL text comment");
    assert_eq!(fixture.comment_count(bad_id), 0);

    let bad_key_id = Uuid::new_v4();
    let bad_key_op = json!({
        "operationId": Uuid::new_v4().to_string(),
        "workspaceId": fixture.workspace_id.to_string(),
        "changes": [{
            "table": "comments",
            "key": bad_key_id.to_string(),
            "kind": "insert",
            "data": {
                "id": bad_key_id.to_string(),
                "workspace_id": fixture.workspace_id.to_string(),
                "individual_id": fixture.individual_id.to_string(),
                "body": { "type": "doc", "meta": { "k\0x": "ok" } },
                "body_text": "clean text",
                "body_schema_version": 1
            }
        }]
    });
    assert_rejected_local_commit(&host, &bad_key_op, "NUL JSON key comment");
    assert_eq!(fixture.comment_count(bad_key_id), 0);

    let literal_escape = r"\u0000";
    let valid_id = Uuid::new_v4();
    let valid_op = comment_insert_operation(
        fixture.workspace_id,
        fixture.individual_id,
        Uuid::new_v4(),
        valid_id,
        literal_escape,
    );
    let (valid_status, valid_body) = host.page_request(&valid_op);
    assert_eq!(
        valid_status, 200,
        "literal \\u0000 comment must commit locally: {valid_body}"
    );

    let (sync_status, sync_body) = host.control_post("/control/sync");
    assert_eq!(
        sync_status, 200,
        "subsequent valid comment must sync cleanly: {sync_body}"
    );
    assert_eq!(fixture.comment_count(valid_id), 1);
    assert_eq!(fixture.created_events_count(valid_id), 1);

    let (read_status, rows) = host.page_request(&json!({
        "table": "comments",
        "filters": [
            { "column": "id", "op": { "type": "eq", "value": valid_id.to_string() } }
        ]
    }));
    assert_eq!(read_status, 200);
    let comments = rows.as_array().expect("comments read must return array");
    assert_eq!(comments.len(), 1);
    assert_eq!(
        comments[0].get("body_text").and_then(Value::as_str),
        Some(literal_escape)
    );

    host.shutdown();
}

struct SeededOrderingComments {
    edited_earlier_id: Uuid,
    edited_later_id: Uuid,
    unedited_ids: [Uuid; 2],
}

fn seed_comments_for_ordering(fixture: &LocalDbFixture) -> SeededOrderingComments {
    let mut client = Client::connect(&fixture.db_url, NoTls).expect("connect for ordering seed");
    let seeded = SeededOrderingComments {
        edited_earlier_id: Uuid::new_v4(),
        edited_later_id: Uuid::new_v4(),
        unedited_ids: [Uuid::new_v4(), Uuid::new_v4()],
    };
    let body_for = |text: &str| {
        json!({
            "type": "doc",
            "content": [
                {
                    "type": "paragraph",
                    "content": [{ "type": "text", "text": text }]
                }
            ]
        })
        .to_string()
    };

    for (comment_id, text) in [
        (seeded.unedited_ids[0], "unedited one"),
        (seeded.edited_earlier_id, "edited earlier"),
        (seeded.edited_later_id, "edited later"),
        (seeded.unedited_ids[1], "unedited two"),
    ] {
        client
            .execute(
                "INSERT INTO public.comments (
                   id, workspace_id, individual_id, author_user_id, body, body_text, body_schema_version
                 )
                 VALUES ($1, $2, $3, $4, $5::text::jsonb, $6, 1)",
                &[
                    &comment_id,
                    &fixture.workspace_id,
                    &fixture.individual_id,
                    &fixture.author_id,
                    &body_for(text),
                    &text,
                ],
            )
            .expect("seed comment row for ordering parity");
    }

    let mut edit_comment = |comment_id: Uuid, text: &str| {
        client
            .execute(
                "UPDATE public.comments SET body = $2::text::jsonb, body_text = $3 WHERE id = $1",
                &[&comment_id, &body_for(text), &text],
            )
            .expect("edit seeded comment for ordering parity");
    };
    // Separate autocommit updates give the revision trigger distinct now() values.
    edit_comment(seeded.edited_earlier_id, "edited earlier updated");
    thread::sleep(Duration::from_millis(25));
    edit_comment(seeded.edited_later_id, "edited later updated");

    seeded
}

#[test]
fn pull_succeeds_when_server_holds_infinity_and_five_digit_year_deleted_at() {
    let fixture = LocalDbFixture::create();
    let live_id = Uuid::new_v4();
    let inf_id = Uuid::new_v4();
    let future_id = Uuid::new_v4();

    let mut client = Client::connect(&fixture.db_url, NoTls).expect("connect to seed comments");
    let mut tx = client
        .transaction()
        .expect("begin comment seed transaction");
    tx.batch_execute("SET LOCAL ROLE authenticated")
        .expect("assume authenticated role");
    let claims = json!({ "sub": fixture.author_id, "role": "authenticated" });
    tx.query_one(
        "SELECT set_config('request.jwt.claims', $1, true)",
        &[&claims.to_string()],
    )
    .expect("set author claims");
    for id in [live_id, inf_id, future_id] {
        tx.execute(
            r#"INSERT INTO public.comments (
                 id, workspace_id, individual_id, author_user_id, body, body_text, body_schema_version
               )
               VALUES ($1, $2, $3, $4,
                 '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"seeded comment"}]}]}',
                 'seeded comment', 1)"#,
            &[&id, &fixture.workspace_id, &fixture.individual_id, &fixture.author_id],
        )
        .expect("insert live comment");
    }
    for (id, timestamp) in [(inf_id, "infinity"), (future_id, "10000-01-01T00:00:00Z")] {
        let updated = tx
            .execute(
                "UPDATE public.comments SET deleted_at = $2::text::timestamptz WHERE id = $1",
                &[&id, &timestamp],
            )
            .expect("soft-delete as the authenticated author");
        assert_eq!(updated, 1);
    }
    tx.commit().expect("commit seeded comments");

    let dir = TempDir::new().expect("tempdir");
    let host = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &dir.path().join("server-timestamps.sqlite"),
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &format!("page-{}", Uuid::new_v4().simple()),
        control_token: &format!("ctrl-{}", Uuid::new_v4().simple()),
        port: 0,
        dispatch_log: &dir.path().join("dispatch.jsonl"),
        barrier: None,
        start_disconnected: false,
    });

    let (pull_status, pull_body) = host.control_post("/control/pull");
    assert_eq!(
        pull_status, 200,
        "pull server-stored timestamps: {pull_body}"
    );

    let (read_status, read_body) = host.page_request(&json!({
        "table": "comments",
        "orderBy": [
            { "column": "deleted_at", "direction": "asc" },
            { "column": "id", "direction": "asc" }
        ]
    }));
    assert_eq!(read_status, 200, "read ordered timestamps: {read_body}");
    let rows = read_body.as_array().expect("comment rows");
    let expected = [
        (future_id, Some("10000-01-01T00:00:00+00:00")),
        (inf_id, Some("infinity")),
        (live_id, None),
    ];
    assert_eq!(rows.len(), expected.len());
    for (row, (id, deleted_at)) in rows.iter().zip(expected) {
        assert_eq!(row["id"], json!(id));
        assert_eq!(row["deleted_at"], json!(deleted_at));
    }
    host.shutdown();
}

fn assert_ordering_parity(
    host: &SpawnedHost,
    client: &mut Client,
    workspace_id: Uuid,
    direction: &str,
    pg_order: &str,
) -> Vec<String> {
    let pages: &[(Option<i64>, Option<i64>)] = &[
        (None, None),
        (Some(2), Some(0)),
        (Some(2), Some(1)),
        (Some(2), Some(2)),
    ];

    let mut full_ids = Vec::new();
    for &(limit, offset) in pages {
        let mut req = json!({
            "table": "comments",
            "orderBy": [
                { "column": "edited_at", "direction": direction },
                { "column": "id", "direction": "asc" }
            ]
        });
        if let Some(lim) = limit {
            req["limit"] = json!(lim);
        }
        if let Some(off) = offset {
            req["offset"] = json!(off);
        }

        let (status, body) = host.page_request(&req);
        assert_eq!(
            status, 200,
            "local read failed for direction={direction}, limit={limit:?}, offset={offset:?}: {body}"
        );
        let local_ids: Vec<String> = body
            .as_array()
            .expect("read response must be an array")
            .iter()
            .map(|row| {
                row.get("id")
                    .and_then(Value::as_str)
                    .expect("comment id must be string")
                    .to_owned()
            })
            .collect();

        let pg_rows = if let (Some(lim), Some(off)) = (limit, offset) {
            let sql = format!(
                "SELECT id::text FROM public.comments WHERE workspace_id = $1 ORDER BY edited_at {pg_order}, id ASC LIMIT $2 OFFSET $3"
            );
            client
                .query(&sql, &[&workspace_id, &lim, &off])
                .expect("query paged postgres order")
        } else {
            let sql = format!(
                "SELECT id::text FROM public.comments WHERE workspace_id = $1 ORDER BY edited_at {pg_order}, id ASC"
            );
            client
                .query(&sql, &[&workspace_id])
                .expect("query full postgres order")
        };
        let pg_ids: Vec<String> = pg_rows.into_iter().map(|r| r.get(0)).collect();

        assert_eq!(
            local_ids, pg_ids,
            "ordering mismatch for direction={direction}, limit={limit:?}, offset={offset:?}"
        );
        if limit.is_none() && offset.is_none() {
            full_ids = local_ids;
        }
    }
    full_ids
}

#[test]
fn nullable_edited_at_ordering_and_paging_matches_postgres() {
    let fixture = LocalDbFixture::create();
    let seeded = seed_comments_for_ordering(&fixture);

    let mut client =
        Client::connect(&fixture.db_url, NoTls).expect("connect to verify ordering seed");
    let counts = client
        .query_one(
            "SELECT
               COUNT(*)::bigint,
               COUNT(edited_at)::bigint,
               COUNT(DISTINCT edited_at)::bigint,
               COUNT(*) FILTER (WHERE edited_at IS NULL)::bigint
             FROM public.comments
             WHERE workspace_id = $1",
            &[&fixture.workspace_id],
        )
        .expect("count seeded edited_at values");
    assert_eq!(counts.get::<_, i64>(0), 4, "must seed four comments");
    assert_eq!(
        counts.get::<_, i64>(1),
        2,
        "exactly two seeded comments must have non-null edited_at before pull"
    );
    assert_eq!(
        counts.get::<_, i64>(2),
        2,
        "the two edited comments must have distinct edited_at timestamps"
    );
    assert_eq!(
        counts.get::<_, i64>(3),
        2,
        "exactly two seeded comments must have null edited_at before pull"
    );
    let timestamps_in_order: bool = client
        .query_one(
            "SELECT (SELECT edited_at FROM public.comments WHERE id = $1)
                  < (SELECT edited_at FROM public.comments WHERE id = $2)",
            &[&seeded.edited_earlier_id, &seeded.edited_later_id],
        )
        .expect("compare seeded edited_at timestamps")
        .get(0);
    assert!(
        timestamps_in_order,
        "the first edit must have an earlier edited_at than the second edit"
    );

    let dir = TempDir::new().expect("tempdir");
    let page_token = format!("page-{}", Uuid::new_v4().simple());
    let control_token = format!("ctrl-{}", Uuid::new_v4().simple());

    let host = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &dir.path().join("nullable-order-parity.sqlite"),
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &page_token,
        control_token: &control_token,
        port: 0,
        dispatch_log: &dir.path().join("dispatch-order-parity.jsonl"),
        barrier: None,
        start_disconnected: false,
    });

    let (pull_status, pull_body) = host.control_post("/control/pull");
    assert_eq!(pull_status, 200, "initial pull must succeed: {pull_body}");

    let full_asc_ids = assert_ordering_parity(
        &host,
        &mut client,
        fixture.workspace_id,
        "asc",
        "ASC NULLS LAST",
    );
    let full_desc_ids = assert_ordering_parity(
        &host,
        &mut client,
        fixture.workspace_id,
        "desc",
        "DESC NULLS FIRST",
    );

    let mut sorted_null_ids = seeded.unedited_ids.map(|id| id.to_string());
    sorted_null_ids.sort();
    assert_eq!(
        full_asc_ids,
        [
            seeded.edited_earlier_id.to_string(),
            seeded.edited_later_id.to_string(),
            sorted_null_ids[0].clone(),
            sorted_null_ids[1].clone(),
        ],
        "ascending order must place null edited_at values last"
    );
    assert_eq!(
        full_desc_ids,
        [
            sorted_null_ids[0].clone(),
            sorted_null_ids[1].clone(),
            seeded.edited_later_id.to_string(),
            seeded.edited_earlier_id.to_string(),
        ],
        "descending order must place null edited_at values first"
    );
    assert_ne!(full_asc_ids, full_desc_ids);

    host.shutdown();
}

fn read_comment_id_timestamps(host: &SpawnedHost, req: &Value) -> Vec<(String, String)> {
    let (status, body) = host.page_request(req);
    assert_eq!(status, 200, "comments read must succeed: {body}");
    body.as_array()
        .expect("comments read must return JSON array")
        .iter()
        .map(|row| {
            let id = row
                .get("id")
                .and_then(Value::as_str)
                .expect("comment id must be a string")
                .to_owned();
            let created_at = row
                .get("created_at")
                .and_then(Value::as_str)
                .expect("comment created_at must be a string")
                .to_owned();
            (id, created_at)
        })
        .collect()
}

fn assert_waiting_comment_paging(
    host: &SpawnedHost,
    first_id: Uuid,
    second_id: Uuid,
    ts1: &str,
    ts2: &str,
) {
    assert_eq!(
        read_comment_id_timestamps(
            host,
            &json!({
                "table": "comments",
                "orderBy": [{ "column": "created_at", "direction": "desc" }],
                "limit": 1,
                "offset": 0
            })
        ),
        vec![(second_id.to_string(), ts2.to_owned())],
        "first page (limit 1, offset 0) must return second_id with ts2"
    );
    assert_eq!(
        read_comment_id_timestamps(
            host,
            &json!({
                "table": "comments",
                "orderBy": [{ "column": "created_at", "direction": "desc" }],
                "limit": 1,
                "offset": 1
            })
        ),
        vec![(first_id.to_string(), ts1.to_owned())],
        "second page (limit 1, offset 1) must return first_id with ts1"
    );
    assert_eq!(
        read_comment_id_timestamps(
            host,
            &json!({
                "table": "comments",
                "filters": [
                    { "column": "created_at", "op": { "type": "lt", "value": ts2 } }
                ],
                "orderBy": [{ "column": "created_at", "direction": "desc" }],
                "limit": 1
            })
        ),
        vec![(first_id.to_string(), ts1.to_owned())],
        "cursor filter created_at < ts2 must return first_id with ts1"
    );
}

#[test]
fn waiting_inserts_preserve_timestamps_and_paging_across_pull_and_restart() {
    let fixture = LocalDbFixture::create();
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("waiting-timestamps.sqlite");
    let dispatch_log = dir.path().join("dispatch-waiting-ts.jsonl");
    let page_token = format!("page-{}", Uuid::new_v4().simple());
    let control_token = format!("ctrl-{}", Uuid::new_v4().simple());

    let host = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &db_path,
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &page_token,
        control_token: &control_token,
        port: 0,
        dispatch_log: &dispatch_log,
        barrier: None,
        start_disconnected: false,
    });

    let (init_pull_status, init_pull_body) = host.control_post("/control/pull");
    assert_eq!(
        init_pull_status, 200,
        "initial pull must succeed: {init_pull_body}"
    );

    let first_id = Uuid::new_v4();
    let (s1, r1) = host.page_request(&comment_insert_operation(
        fixture.workspace_id,
        fixture.individual_id,
        Uuid::new_v4(),
        first_id,
        "first waiting comment",
    ));
    assert_eq!(s1, 200, "first local insert must succeed: {r1}");
    let ts1 = r1["rows"][0]["created_at"]
        .as_str()
        .expect("first created_at")
        .to_owned();

    let second_id = Uuid::new_v4();
    let (s2, r2) = host.page_request(&comment_insert_operation(
        fixture.workspace_id,
        fixture.individual_id,
        Uuid::new_v4(),
        second_id,
        "second waiting comment",
    ));
    assert_eq!(s2, 200, "second local insert must succeed: {r2}");
    let ts2 = r2["rows"][0]["created_at"]
        .as_str()
        .expect("second created_at")
        .to_owned();

    assert!(
        ts2 > ts1,
        "second insert must have strictly newer created_at ({ts1} vs {ts2})"
    );

    let expected = vec![
        (second_id.to_string(), ts2.clone()),
        (first_id.to_string(), ts1.clone()),
    ];
    let desc_query = json!({
        "table": "comments",
        "orderBy": [{ "column": "created_at", "direction": "desc" }]
    });

    let (pull_before_send_status, pull_before_send_body) = host.control_post("/control/pull");
    assert_eq!(
        pull_before_send_status, 200,
        "pull while waiting must succeed: {pull_before_send_body}"
    );
    assert_eq!(
        read_comment_id_timestamps(&host, &desc_query),
        expected,
        "pull before send must preserve waiting insert timestamps and DESC order"
    );

    host.kill_hard();

    let restarted = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &db_path,
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &page_token,
        control_token: &control_token,
        port: 0,
        dispatch_log: &dispatch_log,
        barrier: None,
        start_disconnected: false,
    });
    thread::sleep(Duration::from_millis(10));

    let (pull_after_restart_status, pull_after_restart_body) =
        restarted.control_post("/control/pull");
    assert_eq!(
        pull_after_restart_status, 200,
        "pull after restart while waiting must succeed: {pull_after_restart_body}"
    );
    assert_eq!(
        read_comment_id_timestamps(&restarted, &desc_query),
        expected,
        "pull after restart must preserve exact waiting insert timestamps and DESC order"
    );

    assert_waiting_comment_paging(&restarted, first_id, second_id, &ts1, &ts2);
    restarted.shutdown();
}

fn get_changes(host: &SpawnedHost, since: u64) -> Value {
    let (status, body) = http_json(
        host.port,
        "GET",
        &format!("/changes?since={since}"),
        &[("X-Sync-Host-Token", &host.page_token)],
        None,
    );
    assert_eq!(status, 200, "read change feed: {body}");
    body
}

fn submit_comment(host: &SpawnedHost, fixture: &LocalDbFixture, individual_id: Uuid) -> Uuid {
    let comment_id = Uuid::new_v4();
    let (status, body) = host.page_request(&comment_insert_operation(
        fixture.workspace_id,
        individual_id,
        Uuid::new_v4(),
        comment_id,
        "queued comment",
    ));
    assert_eq!(status, 200, "submit comment: {body}");
    comment_id
}

fn assert_refusal_change_published(host: &SpawnedHost, since: u64, scenario: &str) {
    let changes = get_changes(host, since);
    assert!(
        changes["events"]
            .as_array()
            .expect("change events")
            .iter()
            .any(|event| {
                event["seq"].as_u64().is_some_and(|seq| seq > since)
                    && event["tables"]
                        .as_array()
                        .is_some_and(|tables| tables.contains(&json!("comments")))
            }),
        "{scenario}: refusal must publish a comments change after sequence {since}: {changes}"
    );
}

fn assert_only_surviving_comment(host: &SpawnedHost, surviving_id: Option<Uuid>, scenario: &str) {
    let (status, rows) = host.page_request(&json!({ "table": "comments" }));
    assert_eq!(status, 200, "{scenario}: {rows}");
    let comment_ids: Vec<_> = rows
        .as_array()
        .expect("local rows")
        .iter()
        .map(|row| row["id"].clone())
        .collect();
    assert_eq!(
        comment_ids,
        surviving_id
            .map(|id| json!(id))
            .into_iter()
            .collect::<Vec<_>>(),
        "{scenario}"
    );
}

#[test]
fn refusal_publishes_change_event_on_send_next_and_when_later_send_or_pull_fails() {
    let fixture = LocalDbFixture::create();
    for (scenario, control_path, queue_second) in [
        ("direct send", "/control/send-next", false),
        ("failed next send", "/control/sync", true),
        ("failed pull", "/control/sync", false),
    ] {
        let dir = TempDir::new().expect("tempdir");
        let host = SpawnedHost::spawn(&HostSpawnSpec {
            db_url: &fixture.db_url,
            db_path: &dir.path().join("refusal.sqlite"),
            workspace_id: fixture.workspace_id,
            person_id: fixture.author_id,
            page_token: &format!("page-{}", Uuid::new_v4().simple()),
            control_token: &format!("ctrl-{}", Uuid::new_v4().simple()),
            port: 0,
            dispatch_log: &dir.path().join("dispatch.jsonl"),
            barrier: None,
            start_disconnected: false,
        });

        submit_comment(&host, &fixture, Uuid::new_v4());
        let surviving_id =
            queue_second.then(|| submit_comment(&host, &fixture, fixture.individual_id));
        let since = get_changes(&host, 0)["changeSeq"]
            .as_u64()
            .expect("submit sequence");
        if control_path == "/control/sync" {
            assert_eq!(
                host.control_post("/control/disconnect-after-apply"),
                (200, json!({ "armed": true }))
            );
        }
        let (status, response) = host.control_post(control_path);
        if control_path == "/control/send-next" {
            assert_eq!(status, 200, "{scenario}: {response}");
            assert_eq!(response["status"]["refusedCount"], 1);
        } else {
            assert_eq!(status, 503, "{scenario}: {response}");
            assert_eq!(response["code"], "upstream_disconnected");
        }

        assert_refusal_change_published(&host, since, scenario);
        assert_only_surviving_comment(&host, surviving_id, scenario);
        host.shutdown();
    }
}

#[test]
fn restarted_host_returns_reload_event_for_lagging_cursor_without_waiting() {
    let fixture = LocalDbFixture::create();
    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("restart-cursor.sqlite");
    let dispatch_log = dir.path().join("dispatch-restart-cursor.jsonl");
    let page_token = format!("page-{}", Uuid::new_v4().simple());
    let control_token = format!("ctrl-{}", Uuid::new_v4().simple());

    let first_host = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &db_path,
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &page_token,
        control_token: &control_token,
        port: 0,
        dispatch_log: &dispatch_log,
        barrier: None,
        start_disconnected: true,
    });
    submit_comment(&first_host, &fixture, fixture.individual_id);
    let saved_seq = get_changes(&first_host, 0)["changeSeq"]
        .as_u64()
        .expect("saved changeSeq after local commit");
    assert!(saved_seq >= 1, "local commit must advance changeSeq");
    first_host.shutdown();

    let restarted = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &db_path,
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &page_token,
        control_token: &control_token,
        port: 0,
        dispatch_log: &dispatch_log,
        barrier: None,
        start_disconnected: true,
    });

    let started_at = Instant::now();
    let (lagging_status, lagging_body) = http_json(
        restarted.port,
        "GET",
        &format!("/changes?since={}&waitMs=5000", saved_seq - 1),
        &[("X-Sync-Host-Token", &page_token)],
        None,
    );
    let elapsed = started_at.elapsed();
    assert_eq!(lagging_status, 200);
    assert!(
        elapsed < Duration::from_secs(2),
        "lagging cursor after restart must return reload event without waiting full waitMs (took {elapsed:?})"
    );
    assert_eq!(lagging_body["changeSeq"], json!(saved_seq));
    assert_eq!(
        lagging_body["events"],
        json!([{
            "seq": saved_seq,
            "tables": ["activity_events", "comments", "individuals"]
        }])
    );

    let (current_status, current_body) = http_json(
        restarted.port,
        "GET",
        &format!("/changes?since={saved_seq}&waitMs=50"),
        &[("X-Sync-Host-Token", &page_token)],
        None,
    );
    assert_eq!(current_status, 200);
    assert_eq!(current_body["changeSeq"], json!(saved_seq));
    assert_eq!(current_body["events"], json!([]));

    restarted.shutdown();
}
