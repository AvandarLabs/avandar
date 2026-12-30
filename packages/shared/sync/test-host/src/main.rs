#![forbid(unsafe_code)]

//! Loopback-only local sync test host binary.
//!
//! Supports two modes:
//! - `--signals-stdio`: reads a JSON array of lifecycle signal names on stdin,
//!   feeds them through `sync-core`'s `Signals` port, and writes the observed
//!   JSON array on stdout without touching any database.
//! - Server mode: hosts `sync-core` over an authenticated loopback-only HTTP
//!   transport wired to this worktree's local Supabase `PostgreSQL` instance.

mod local_transport;

use std::collections::VecDeque;
use std::io::{self, Read as IoRead, Write as IoWrite};
use std::net::Ipv4Addr;
use std::path::PathBuf;
use std::process::ExitCode;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use sync_core::{
    Catalog, Change, ChangeEvent, ColumnDefault, ColumnSpec, ColumnType, ColumnWritePolicy, Core,
    DeliveryError, Filter, Host, HostStatus, Operation, OperationRecord, OperationState, OrderBy,
    Read, SignalControl, SignalKind, SyncError, TableSpec, observe_signals, pull, send_next,
};
use tiny_http::{Header, Method, Request, Response, Server, StatusCode};
use uuid::Uuid;

use crate::local_transport::{
    BarrierHook, BarrierPoint, LocalPostgresTransport, validate_loopback_bind_addr,
    validate_loopback_origin,
};

const MAX_WAIT_MS: u64 = 15_000;
const MAX_RETAINED_CHANGE_EVENTS: usize = 256;
const MAX_REQUEST_BODY_BYTES: usize = 2 * 1024 * 1024;

struct ServerConfig {
    db_path: PathBuf,
    workspace_id: Uuid,
    person_id: Uuid,
    bind_ip: Ipv4Addr,
    port: u16,
    start_disconnected: bool,
    db_url: String,
    page_token: String,
    control_token: String,
    allowed_origin: Option<String>,
    dispatch_log: Option<PathBuf>,
    barrier: Option<Arc<BarrierHook>>,
    poll_interval_ms: u64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct PageReadInput {
    table: String,
    #[serde(default)]
    filters: Vec<Filter>,
    #[serde(default)]
    order_by: Vec<OrderBy>,
    #[serde(default)]
    limit: Option<u64>,
    #[serde(default)]
    offset: Option<u64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct PageOperationInput {
    operation_id: String,
    #[serde(default)]
    workspace_id: Option<String>,
    changes: Vec<Change>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct PendingOutcomeSummary {
    operation_id: String,
    state: OperationState,
    outcome: &'static str,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct OperationRecordPayload {
    seq: i64,
    operation_id: String,
    workspace_id: String,
    state: OperationState,
    outcome: &'static str,
    request_bytes: Vec<u8>,
    attempts: i64,
    last_error: Option<String>,
    refusal_reason: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct StatusResponsePayload {
    connected: bool,
    status: HostStatus,
    pending_outcomes: Vec<PendingOutcomeSummary>,
}

struct ChangeFeed {
    change_seq: u64,
    evicted_through_seq: u64,
    events: VecDeque<ChangeEvent>,
}

impl ChangeFeed {
    const fn new(initial_seq: u64) -> Self {
        Self {
            change_seq: initial_seq,
            evicted_through_seq: initial_seq,
            events: VecDeque::new(),
        }
    }

    fn push(&mut self, event: ChangeEvent) {
        if self.events.len() >= MAX_RETAINED_CHANGE_EVENTS {
            if let Some(evicted) = self.events.pop_front() {
                self.evicted_through_seq = self.evicted_through_seq.max(evicted.seq);
            }
        }
        self.change_seq = self.change_seq.max(event.seq);
        self.events.push_back(event);
    }

    fn has_events_since(&self, since: u64) -> bool {
        self.has_gap_since(since) || self.events.iter().any(|ev| ev.seq > since)
    }

    const fn has_gap_since(&self, since: u64) -> bool {
        since < self.evicted_through_seq && since < self.change_seq
    }

    fn events_since(&self, since: u64) -> Vec<ChangeEvent> {
        if self.has_gap_since(since) {
            return vec![ChangeEvent {
                seq: self.change_seq,
                tables: ["activity_events", "comments", "individuals"]
                    .map(str::to_owned)
                    .to_vec(),
            }];
        }
        self.events
            .iter()
            .filter(|ev| ev.seq > since)
            .cloned()
            .collect()
    }
}

struct HostState {
    core: Mutex<Core>,
    transport: LocalPostgresTransport,
    page_token: String,
    control_token: String,
    allowed_origin: Option<String>,
    barrier: Option<Arc<BarrierHook>>,
    change_feed: Mutex<ChangeFeed>,
    change_cond: Condvar,
    shutdown: AtomicBool,
}

impl HostState {
    // The caller holds the core lock so committed events reach the feed in order.
    fn publish_core_changes(&self, core: &Core) {
        let Ok(mut feed) = self.change_feed.lock() else {
            return;
        };
        let new_events = core.changes_since(feed.change_seq);
        let has_new_events = !new_events.is_empty();
        for event in new_events {
            feed.push(event);
        }
        feed.change_seq = feed.change_seq.max(core.change_seq());
        if has_new_events {
            self.change_cond.notify_all();
        }
    }

    fn status_payload(&self, core: &Core) -> Result<StatusResponsePayload, SyncError> {
        let status = core.status()?;
        let operations = core.list_operations()?;
        let pending_outcomes = operations
            .iter()
            .map(|op| PendingOutcomeSummary {
                operation_id: op.operation_id.to_string(),
                state: op.state,
                outcome: outcome_for_state(op.state),
            })
            .collect();
        Ok(StatusResponsePayload {
            connected: self.transport.is_connected(),
            status,
            pending_outcomes,
        })
    }

    fn sync_cycle(&self) -> Result<StatusResponsePayload, SyncError> {
        let mut core = self.core.lock().map_err(|_| SyncError::CorruptState {
            detail: "core lock poisoned".to_owned(),
        })?;
        let max_sends = core.list_operations()?.len().saturating_add(4);
        for _ in 0..max_sends {
            let has_sendable = core
                .list_operations()?
                .iter()
                .any(|op| matches!(op.state, OperationState::Sending | OperationState::Waiting));
            if !has_sendable {
                break;
            }
            let send_result = send_next(&mut core, &self.transport);
            self.publish_core_changes(&core);
            send_result?;
        }

        let pull_result = pull(&mut core, &self.transport);
        self.publish_core_changes(&core);
        pull_result?;
        let payload = self.status_payload(&core);
        drop(core);
        payload
    }
}

const fn outcome_for_state(state: OperationState) -> &'static str {
    match state {
        OperationState::Waiting => "queued_local",
        OperationState::Sending => "unconfirmed_send",
        OperationState::Accepted => "confirmed_pending_pull",
        OperationState::Refused => "refused",
        OperationState::Blocked => "blocked",
    }
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.iter().any(|arg| arg == "--signals-stdio") {
        return run_signals_stdio();
    }

    match parse_server_config(&args) {
        Ok(config) => match run_server(config) {
            Ok(()) => ExitCode::SUCCESS,
            Err(err) => {
                eprintln!("sync-test-host error: {err}");
                ExitCode::FAILURE
            }
        },
        Err(err) => {
            eprintln!("sync-test-host configuration error: {err}");
            ExitCode::FAILURE
        }
    }
}

fn run_signals_stdio() -> ExitCode {
    let mut input = Vec::new();
    if let Err(err) = io::stdin().read_to_end(&mut input) {
        eprintln!("failed reading signals from stdin: {err}");
        return ExitCode::FAILURE;
    }

    let signals: Vec<SignalKind> = match serde_json::from_slice(&input) {
        Ok(parsed) => parsed,
        Err(err) => {
            eprintln!("invalid signals JSON array on stdin: {err}");
            return ExitCode::FAILURE;
        }
    };

    let mut control = SignalControl::from_events(signals);
    let observed = observe_signals(&mut control);

    let mut stdout = io::stdout().lock();
    if let Err(err) = serde_json::to_writer(&mut stdout, &observed) {
        eprintln!("failed serializing observed signals: {err}");
        return ExitCode::FAILURE;
    }
    if let Err(err) = writeln!(stdout) {
        eprintln!("failed writing trailing newline: {err}");
        return ExitCode::FAILURE;
    }
    let _ = stdout.flush();
    ExitCode::SUCCESS
}

fn parse_server_config(args: &[String]) -> Result<ServerConfig, String> {
    let mut db_path: Option<PathBuf> = None;
    let mut workspace_id: Option<Uuid> = None;
    let mut person_id: Option<Uuid> = None;
    let mut bind_host = "127.0.0.1".to_owned();
    let mut port: u16 = 0;
    let mut start_disconnected = false;

    let mut idx = 0;
    while idx < args.len() {
        match args[idx].as_str() {
            "--db-path" => {
                let value = next_arg_value(args, &mut idx, "--db-path")?;
                db_path = Some(PathBuf::from(value));
            }
            "--workspace-id" => {
                let value = next_arg_value(args, &mut idx, "--workspace-id")?;
                workspace_id = Some(
                    Uuid::parse_str(value).map_err(|_| "invalid --workspace-id UUID".to_owned())?,
                );
            }
            "--person-id" => {
                let value = next_arg_value(args, &mut idx, "--person-id")?;
                person_id = Some(
                    Uuid::parse_str(value).map_err(|_| "invalid --person-id UUID".to_owned())?,
                );
            }
            "--bind" => {
                next_arg_value(args, &mut idx, "--bind")?.clone_into(&mut bind_host);
            }
            "--port" => {
                let value = next_arg_value(args, &mut idx, "--port")?;
                port = value
                    .parse::<u16>()
                    .map_err(|_| "invalid --port value".to_owned())?;
            }
            "--start-disconnected" => {
                start_disconnected = true;
            }
            other => {
                return Err(format!("unknown argument: {other}"));
            }
        }
        idx += 1;
    }

    let bind_ip = validate_loopback_bind_addr(&bind_host).map_err(|err| err.to_string())?;
    let db_url = std::env::var("SYNC_TEST_HOST_DB_URL")
        .map_err(|_| "SYNC_TEST_HOST_DB_URL is required".to_owned())?;
    let page_token = std::env::var("SYNC_TEST_HOST_PAGE_TOKEN")
        .ok()
        .filter(|v| !v.is_empty())
        .ok_or_else(|| "SYNC_TEST_HOST_PAGE_TOKEN is required".to_owned())?;
    let control_token = std::env::var("SYNC_TEST_HOST_CONTROL_TOKEN")
        .ok()
        .filter(|v| !v.is_empty())
        .ok_or_else(|| "SYNC_TEST_HOST_CONTROL_TOKEN is required".to_owned())?;
    if constant_time_eq(&page_token, &control_token) {
        return Err("page token and control token must be distinct".to_owned());
    }

    let allowed_origin = match std::env::var("SYNC_TEST_HOST_ALLOWED_ORIGIN") {
        Ok(raw) if !raw.trim().is_empty() => {
            Some(validate_loopback_origin(&raw).map_err(|err| err.to_string())?)
        }
        _ => None,
    };

    let dispatch_log = std::env::var("SYNC_TEST_HOST_DISPATCH_LOG")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .map(PathBuf::from);

    let barrier = match (
        std::env::var("SYNC_TEST_HOST_BARRIER_POINT").ok(),
        std::env::var("SYNC_TEST_HOST_BARRIER_DIR").ok(),
    ) {
        (Some(point_raw), Some(dir_raw))
            if !point_raw.trim().is_empty() && !dir_raw.trim().is_empty() =>
        {
            let point = BarrierPoint::from_env_value(&point_raw)
                .ok_or_else(|| format!("unknown barrier point: {point_raw}"))?;
            Some(Arc::new(BarrierHook::new(point, PathBuf::from(dir_raw))))
        }
        _ => None,
    };

    let poll_interval_ms = std::env::var("SYNC_TEST_HOST_POLL_INTERVAL_MS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(0);

    Ok(ServerConfig {
        db_path: db_path.ok_or_else(|| "--db-path is required".to_owned())?,
        workspace_id: workspace_id.ok_or_else(|| "--workspace-id is required".to_owned())?,
        person_id: person_id.ok_or_else(|| "--person-id is required".to_owned())?,
        bind_ip,
        port,
        start_disconnected,
        db_url,
        page_token,
        control_token,
        allowed_origin,
        dispatch_log,
        barrier,
        poll_interval_ms,
    })
}

fn next_arg_value<'a>(args: &'a [String], idx: &mut usize, flag: &str) -> Result<&'a str, String> {
    *idx += 1;
    args.get(*idx)
        .map(String::as_str)
        .ok_or_else(|| format!("missing value for {flag}"))
}

fn run_server(config: ServerConfig) -> Result<(), String> {
    let transport = LocalPostgresTransport::new(
        &config.db_url,
        config.person_id,
        !config.start_disconnected,
        config.dispatch_log,
        config.barrier.clone(),
    )
    .map_err(|err| err.to_string())?;

    if !config.start_disconnected {
        transport
            .verify_caller_identity()
            .map_err(|err| err.to_string())?;
    }

    let catalog = build_case_comment_catalog(config.workspace_id, config.person_id);
    let core = Core::open(&config.db_path, catalog).map_err(|err| err.to_string())?;
    let initial_seq = core.change_seq();

    let server = Arc::new(
        Server::http((config.bind_ip, config.port))
            .map_err(|err| format!("failed binding loopback HTTP server: {err}"))?,
    );
    let bound_port = server
        .server_addr()
        .to_ip()
        .map(|addr| addr.port())
        .ok_or_else(|| "loopback server did not report an IP socket address".to_owned())?;

    let state = Arc::new(HostState {
        core: Mutex::new(core),
        transport,
        page_token: config.page_token,
        control_token: config.control_token,
        allowed_origin: config.allowed_origin,
        barrier: config.barrier,
        change_feed: Mutex::new(ChangeFeed::new(initial_seq)),
        change_cond: Condvar::new(),
        shutdown: AtomicBool::new(false),
    });

    if config.poll_interval_ms > 0 {
        let poll_state = Arc::clone(&state);
        let interval = Duration::from_millis(config.poll_interval_ms);
        thread::spawn(move || {
            while !poll_state.shutdown.load(Ordering::SeqCst) {
                thread::sleep(interval);
                if poll_state.shutdown.load(Ordering::SeqCst) {
                    break;
                }
                if poll_state.transport.is_connected() {
                    let _ = poll_state.sync_cycle();
                }
            }
        });
    }

    {
        let mut stdout = io::stdout().lock();
        let ready = json!({
            "port": bound_port,
            "url": format!("http://127.0.0.1:{bound_port}"),
        });
        let _ = writeln!(stdout, "{ready}");
        let _ = stdout.flush();
    }

    for request in server.incoming_requests() {
        if state.shutdown.load(Ordering::SeqCst) {
            break;
        }
        let req_state = Arc::clone(&state);
        let req_server = Arc::clone(&server);
        thread::spawn(move || {
            handle_http_request(&req_state, &req_server, request);
        });
    }

    Ok(())
}

fn handle_http_request(state: &HostState, server: &Server, request: Request) {
    let origin_header = header_value(&request, "origin");
    let cors_origin = match resolve_cors_origin(origin_header, state.allowed_origin.as_deref()) {
        Ok(origin) => origin,
        Err(err_msg) => {
            let _ = respond_json(
                request,
                403,
                &json!({ "code": "forbidden_origin", "error": err_msg }),
                None,
            );
            return;
        }
    };

    if *request.method() == Method::Options {
        let mut resp = Response::empty(StatusCode(204));
        if let Some(origin) = cors_origin {
            attach_cors_headers(&mut resp, &origin);
        }
        let _ = request.respond(resp);
        return;
    }

    let raw_url = request.url().to_owned();
    let (path, query_str) = raw_url.split_once('?').unwrap_or((raw_url.as_str(), ""));
    let method = request.method().clone();

    if path.starts_with("/control/") {
        let supplied = header_value(&request, "x-sync-control-token").unwrap_or_default();
        if !constant_time_eq(&supplied, &state.control_token) {
            let _ = respond_json(
                request,
                401,
                &json!({ "code": "unauthorized", "error": "invalid control token" }),
                cors_origin.as_deref(),
            );
            return;
        }
        handle_control_route(
            state,
            server,
            request,
            &method,
            path,
            cors_origin.as_deref(),
        );
        return;
    }

    let supplied = header_value(&request, "x-sync-host-token").unwrap_or_default();
    if !constant_time_eq(&supplied, &state.page_token) {
        let _ = respond_json(
            request,
            401,
            &json!({ "code": "unauthorized", "error": "invalid host token" }),
            cors_origin.as_deref(),
        );
        return;
    }

    match (method, path) {
        (Method::Post, "/request") => {
            handle_page_request(state, request, cors_origin.as_deref());
        }
        (Method::Get, "/status") => {
            handle_status(state, request, cors_origin.as_deref());
        }
        (Method::Get, "/changes") => {
            handle_changes(state, request, query_str, cors_origin.as_deref());
        }
        _ => {
            let _ = respond_json(
                request,
                404,
                &json!({ "code": "not_found", "error": "unknown endpoint" }),
                cors_origin.as_deref(),
            );
        }
    }
}

fn handle_control_route(
    state: &HostState,
    server: &Server,
    request: Request,
    method: &Method,
    path: &str,
    cors_origin: Option<&str>,
) {
    match (method, path) {
        (Method::Post, "/control/disconnect") => {
            state.transport.set_connected(false);
            let _ = respond_json(request, 200, &json!({ "connected": false }), cors_origin);
        }
        (Method::Post, "/control/disconnect-after-apply") => {
            state.transport.disconnect_after_next_apply();
            let _ = respond_json(request, 200, &json!({ "armed": true }), cors_origin);
        }
        (Method::Post, "/control/reconnect") => {
            let verification = if state.transport.is_caller_verified() {
                Ok(())
            } else {
                state.transport.verify_caller_identity()
            };
            if let Err(err) = verification {
                let _ = respond_json(
                    request,
                    403,
                    &json!({ "code": "unverified_caller", "error": err.to_string() }),
                    cors_origin,
                );
                return;
            }
            state.transport.set_connected(true);
            respond_sync_result(request, state.sync_cycle(), cors_origin);
        }
        (Method::Post, "/control/sync") => {
            respond_sync_result(request, state.sync_cycle(), cors_origin);
        }
        (Method::Post, "/control/send-next" | "/control/pull") => {
            let res = state
                .core
                .lock()
                .map_err(|_| SyncError::CorruptState {
                    detail: "core lock poisoned".to_owned(),
                })
                .and_then(|mut core| {
                    let result = if path == "/control/send-next" {
                        send_next(&mut core, &state.transport)
                    } else {
                        pull(&mut core, &state.transport)
                    };
                    state.publish_core_changes(&core);
                    result?;
                    state.status_payload(&core)
                });
            respond_sync_result(request, res, cors_origin);
        }
        (Method::Get, "/control/operations") => {
            let result = state
                .core
                .lock()
                .map_err(|_| SyncError::CorruptState {
                    detail: "core lock poisoned".to_owned(),
                })
                .and_then(|core| core.list_operations());
            match result {
                Ok(ops) => {
                    let payload: Vec<OperationRecordPayload> =
                        ops.into_iter().map(to_operation_payload).collect();
                    let _ = respond_json(request, 200, &payload, cors_origin);
                }
                Err(err) => {
                    let _ = respond_json(
                        request,
                        500,
                        &json!({ "code": "storage_error", "error": safe_sync_error_detail(&err) }),
                        cors_origin,
                    );
                }
            }
        }
        (Method::Get, "/control/status") => {
            handle_status(state, request, cors_origin);
        }
        (Method::Post, "/control/shutdown") => {
            state.shutdown.store(true, Ordering::SeqCst);
            state.change_cond.notify_all();
            let _ = respond_json(request, 200, &json!({ "ok": true }), cors_origin);
            server.unblock();
        }
        _ => {
            let _ = respond_json(
                request,
                404,
                &json!({ "code": "not_found", "error": "unknown control endpoint" }),
                cors_origin,
            );
        }
    }
}

fn handle_page_request(state: &HostState, mut request: Request, cors_origin: Option<&str>) {
    let body = match read_request_body(&mut request) {
        Ok(bytes) => bytes,
        Err(msg) => {
            let _ = respond_json(
                request,
                400,
                &json!({ "code": "invalid_request", "error": msg }),
                cors_origin,
            );
            return;
        }
    };

    let Ok(raw_value) = serde_json::from_slice::<Value>(&body) else {
        let _ = respond_json(
            request,
            400,
            &json!({ "code": "invalid_request", "error": "request body must be valid JSON" }),
            cors_origin,
        );
        return;
    };

    let Some(obj) = raw_value.as_object() else {
        let _ = respond_json(
            request,
            400,
            &json!({ "code": "invalid_request", "error": "request body must be a JSON object" }),
            cors_origin,
        );
        return;
    };

    let has_changes = obj.contains_key("changes");
    let has_table = obj.contains_key("table");

    if has_changes && !has_table {
        handle_page_operation(state, request, raw_value, cors_origin);
        return;
    }

    if has_table && !has_changes {
        handle_page_read(state, request, raw_value, cors_origin);
        return;
    }

    let _ = respond_json(
        request,
        400,
        &json!({
            "code": "invalid_request",
            "error": "request must be either a Read or an Operation",
        }),
        cors_origin,
    );
}

fn sanitized_json_parse_error(err: &serde_json::Error) -> String {
    format!(
        "invalid request JSON ({:?} at line {}, column {})",
        err.classify(),
        err.line(),
        err.column()
    )
}

const fn safe_sync_error_detail(err: &SyncError) -> &'static str {
    match err {
        SyncError::InvalidCatalog { .. } => "invalid catalog",
        SyncError::IdentityMismatch { .. } => "database identity mismatch",
        SyncError::CorruptState { .. } => "corrupt local state",
        SyncError::InvalidUuid { .. } => "invalid UUID value",
        SyncError::WorkspaceMismatch { .. } => "operation workspace mismatch",
        SyncError::EmptyChanges => "operation must include at least one change",
        SyncError::EmptyUpdate => "update must include at least one writable column",
        SyncError::UnknownTable { .. } => "unknown catalog table",
        SyncError::TableNotWritable { .. } => "table is not writable",
        SyncError::UnknownColumn { .. } => "unknown catalog column",
        SyncError::ColumnNotWritable { .. } => "column is not writable",
        SyncError::MissingRequiredColumn { .. } => "missing required column",
        SyncError::InvalidValue { .. } => "invalid column value",
        SyncError::KeyMismatch { .. } => "change key mismatch",
        SyncError::RowAlreadyExists { .. } => "target row already exists",
        SyncError::RowNotFound { .. } => "target row not found",
        SyncError::OperationIdReused { .. } => "operation ID reused with different request payload",
        SyncError::UnknownOperationInFlight { .. } => {
            "cannot pull while an operation has an unconfirmed delivery outcome"
        }
        SyncError::IncompletePull { .. } => "incomplete pull response",
        SyncError::Delivery(DeliveryError::NeverSent { .. }) => "upstream request not sent",
        SyncError::Delivery(DeliveryError::Unknown { .. }) => "upstream delivery outcome unknown",
        SyncError::InvalidResponse { .. } => "invalid server response",
        SyncError::Storage(_) => "local storage error",
        SyncError::Json(_) => "JSON encoding error",
    }
}

fn handle_page_operation(
    state: &HostState,
    request: Request,
    raw_value: Value,
    cors_origin: Option<&str>,
) {
    let parsed: PageOperationInput = match serde_json::from_value(raw_value) {
        Ok(op) => op,
        Err(err) => {
            let _ = respond_json(
                request,
                400,
                &json!({ "code": "invalid_request", "error": sanitized_json_parse_error(&err) }),
                cors_origin,
            );
            return;
        }
    };
    let validated_op_id = Uuid::parse_str(&parsed.operation_id)
        .ok()
        .map(|id| id.to_string());
    let submit_result = state
        .core
        .lock()
        .map_err(|_| SyncError::CorruptState {
            detail: "core lock poisoned".to_owned(),
        })
        .and_then(|mut core| {
            let ws_id = match parsed.workspace_id {
                Some(ws) if !ws.trim().is_empty() => ws,
                _ => core.catalog().workspace_id.to_string(),
            };
            let op = Operation {
                operation_id: parsed.operation_id,
                workspace_id: ws_id,
                changes: parsed.changes,
            };
            let receipt = core.submit(op)?;
            state.publish_core_changes(&core);
            Ok(receipt)
        });

    match submit_result {
        Ok(receipt) => {
            if let Some(barrier) = &state.barrier {
                barrier.trigger_if(BarrierPoint::AfterLocalCommit);
            }
            let _ = respond_json(request, 200, &receipt, cors_origin);
        }
        Err(err) => {
            let mut body = Map::from_iter([
                ("code".to_owned(), Value::from("local_commit_failed")),
                (
                    "error".to_owned(),
                    Value::from(safe_sync_error_detail(&err)),
                ),
            ]);
            if let Some(valid_id) = validated_op_id {
                body.insert("operationId".to_owned(), Value::from(valid_id));
            }
            let _ = respond_json(request, 422, &body, cors_origin);
        }
    }
}

fn handle_page_read(
    state: &HostState,
    request: Request,
    raw_value: Value,
    cors_origin: Option<&str>,
) {
    let parsed: PageReadInput = match serde_json::from_value(raw_value) {
        Ok(read) => read,
        Err(err) => {
            let _ = respond_json(
                request,
                400,
                &json!({ "code": "invalid_request", "error": sanitized_json_parse_error(&err) }),
                cors_origin,
            );
            return;
        }
    };
    let read = Read {
        table: parsed.table,
        filters: parsed.filters,
        order_by: parsed.order_by,
        limit: parsed.limit,
        offset: parsed.offset,
    };
    let read_result = state
        .core
        .lock()
        .map_err(|_| SyncError::CorruptState {
            detail: "core lock poisoned".to_owned(),
        })
        .and_then(|core| core.read(read));

    match read_result {
        Ok(rows) => {
            let _ = respond_json(request, 200, &rows, cors_origin);
        }
        Err(err) => {
            let _ = respond_json(
                request,
                400,
                &json!({ "code": "invalid_read", "error": safe_sync_error_detail(&err) }),
                cors_origin,
            );
        }
    }
}

fn handle_status(state: &HostState, request: Request, cors_origin: Option<&str>) {
    let result = state
        .core
        .lock()
        .map_err(|_| SyncError::CorruptState {
            detail: "core lock poisoned".to_owned(),
        })
        .and_then(|core| state.status_payload(&core));

    match result {
        Ok(payload) => {
            let _ = respond_json(request, 200, &payload, cors_origin);
        }
        Err(err) => {
            let _ = respond_json(
                request,
                500,
                &json!({ "code": "storage_error", "error": safe_sync_error_detail(&err) }),
                cors_origin,
            );
        }
    }
}

fn handle_changes(state: &HostState, request: Request, query_str: &str, cors_origin: Option<&str>) {
    let since = query_param_u64(query_str, "since").unwrap_or(0);
    let wait_ms = query_param_u64(query_str, "waitMs")
        .unwrap_or(0)
        .min(MAX_WAIT_MS);

    let Ok(mut feed) = state.change_feed.lock() else {
        let _ = respond_json(
            request,
            500,
            &json!({ "code": "internal_error", "error": "change feed lock poisoned" }),
            cors_origin,
        );
        return;
    };

    if wait_ms > 0 && !feed.has_events_since(since) && !state.shutdown.load(Ordering::SeqCst) {
        let timeout = Duration::from_millis(wait_ms);
        if let Ok((guard, _)) = state.change_cond.wait_timeout_while(feed, timeout, |f| {
            !state.shutdown.load(Ordering::SeqCst) && !f.has_events_since(since)
        }) {
            feed = guard;
        } else {
            let _ = respond_json(
                request,
                500,
                &json!({ "code": "internal_error", "error": "change wait failed" }),
                cors_origin,
            );
            return;
        }
    }

    let events = feed.events_since(since);
    let change_seq = feed.change_seq;
    drop(feed);

    let _ = respond_json(
        request,
        200,
        &json!({ "changeSeq": change_seq, "events": events }),
        cors_origin,
    );
}

fn respond_sync_result(
    request: Request,
    result: Result<StatusResponsePayload, SyncError>,
    cors_origin: Option<&str>,
) {
    match result {
        Ok(payload) => {
            let _ = respond_json(request, 200, &payload, cors_origin);
        }
        Err(err @ SyncError::UnknownOperationInFlight { operation_id }) => {
            let _ = respond_json(
                request,
                409,
                &json!({
                    "code": "unconfirmed_send",
                    "operationId": operation_id.to_string(),
                    "error": safe_sync_error_detail(&err),
                }),
                cors_origin,
            );
        }
        Err(err @ SyncError::Delivery(DeliveryError::NeverSent { .. })) => {
            let _ = respond_json(
                request,
                503,
                &json!({ "code": "upstream_disconnected", "error": safe_sync_error_detail(&err) }),
                cors_origin,
            );
        }
        Err(err @ SyncError::Delivery(DeliveryError::Unknown { .. })) => {
            let _ = respond_json(
                request,
                502,
                &json!({ "code": "unconfirmed_send", "error": safe_sync_error_detail(&err) }),
                cors_origin,
            );
        }
        Err(err) => {
            let _ = respond_json(
                request,
                500,
                &json!({ "code": "sync_failed", "error": safe_sync_error_detail(&err) }),
                cors_origin,
            );
        }
    }
}

fn to_operation_payload(record: OperationRecord) -> OperationRecordPayload {
    OperationRecordPayload {
        seq: record.seq,
        operation_id: record.operation_id.to_string(),
        workspace_id: record.workspace_id.to_string(),
        state: record.state,
        outcome: outcome_for_state(record.state),
        request_bytes: record.request_bytes,
        attempts: record.attempts,
        last_error: record.last_error,
        refusal_reason: record.refusal_reason,
    }
}

fn read_request_body(request: &mut Request) -> Result<Vec<u8>, String> {
    let mut buf = Vec::new();
    let mut limited = request
        .as_reader()
        .take((MAX_REQUEST_BODY_BYTES + 1) as u64);
    limited
        .read_to_end(&mut buf)
        .map_err(|_| "failed reading request body".to_owned())?;
    if buf.len() > MAX_REQUEST_BODY_BYTES {
        return Err("request body exceeds size limit".to_owned());
    }
    Ok(buf)
}

fn header_value(request: &Request, name: &str) -> Option<String> {
    request.headers().iter().find_map(|h| {
        if h.field.as_str().as_str().eq_ignore_ascii_case(name) {
            Some(h.value.as_str().trim().to_owned())
        } else {
            None
        }
    })
}

fn query_param_u64(query: &str, key: &str) -> Option<u64> {
    query.split('&').find_map(|pair| {
        let (k, v) = pair.split_once('=')?;
        if k == key {
            v.parse::<u64>().ok()
        } else {
            None
        }
    })
}

fn resolve_cors_origin(
    origin_header: Option<String>,
    allowed_origin: Option<&str>,
) -> Result<Option<String>, &'static str> {
    let Some(raw_origin) = origin_header else {
        return Ok(None);
    };
    let normalized =
        validate_loopback_origin(&raw_origin).map_err(|_| "origin must be a loopback URL")?;
    if allowed_origin.is_some_and(|expected| normalized != expected) {
        return Err("origin does not match configured loopback origin");
    }
    Ok(Some(normalized))
}

fn attach_cors_headers<R: IoRead>(response: &mut Response<R>, origin: &str) {
    for (name, val) in [
        ("Access-Control-Allow-Origin", origin),
        ("Access-Control-Allow-Methods", "GET, POST, OPTIONS"),
        (
            "Access-Control-Allow-Headers",
            "Content-Type, X-Sync-Host-Token",
        ),
        ("Vary", "Origin"),
    ] {
        if let Ok(header) = Header::from_bytes(name.as_bytes(), val.as_bytes()) {
            response.add_header(header);
        }
    }
}

fn respond_json<T: Serialize>(
    request: Request,
    status: u16,
    body: &T,
    cors_origin: Option<&str>,
) -> io::Result<()> {
    let bytes = serde_json::to_vec(body).unwrap_or_else(|_| b"{}".to_vec());
    let mut response = Response::from_data(bytes).with_status_code(StatusCode(status));
    if let Ok(ct) = Header::from_bytes("Content-Type", "application/json") {
        response.add_header(ct);
    }
    if let Some(origin) = cors_origin {
        attach_cors_headers(&mut response, origin);
    }
    request.respond(response)
}

fn constant_time_eq(left: &str, right: &str) -> bool {
    let a = left.as_bytes();
    let b = right.as_bytes();
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (&x, &y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn col(name: &str, column_type: ColumnType, nullable: bool) -> ColumnSpec {
    ColumnSpec {
        name: name.to_owned(),
        column_type,
        nullable,
        write_policy: ColumnWritePolicy::ReadOnly,
        default_value: None,
    }
}

fn writable_col(
    name: &str,
    column_type: ColumnType,
    nullable: bool,
    write_policy: ColumnWritePolicy,
    default_value: Option<ColumnDefault>,
) -> ColumnSpec {
    ColumnSpec {
        name: name.to_owned(),
        column_type,
        nullable,
        write_policy,
        default_value,
    }
}

fn individuals_table_spec() -> TableSpec {
    TableSpec {
        name: "individuals".to_owned(),
        primary_key: "id".to_owned(),
        workspace_column: Some("workspace_id".to_owned()),
        writable: false,
        columns: vec![
            col("id", ColumnType::Uuid, false),
            col("workspace_id", ColumnType::Uuid, false),
            col("concept_id", ColumnType::Uuid, false),
            col("name", ColumnType::Text, false),
            col("external_id", ColumnType::Text, false),
            col("status_id", ColumnType::Uuid, false),
            col("assigned_to", ColumnType::Uuid, true),
            col("missing_from_source_at", ColumnType::Timestamp, true),
            col("created_at", ColumnType::Timestamp, false),
            col("updated_at", ColumnType::Timestamp, false),
        ],
    }
}

fn comments_table_spec(person_id: Uuid) -> TableSpec {
    TableSpec {
        name: "comments".to_owned(),
        primary_key: "id".to_owned(),
        workspace_column: Some("workspace_id".to_owned()),
        writable: true,
        columns: vec![
            writable_col(
                "id",
                ColumnType::Uuid,
                false,
                ColumnWritePolicy::InsertOptional,
                None,
            ),
            writable_col(
                "workspace_id",
                ColumnType::Uuid,
                false,
                ColumnWritePolicy::InsertOptional,
                None,
            ),
            writable_col(
                "individual_id",
                ColumnType::Uuid,
                true,
                ColumnWritePolicy::InsertRequired,
                None,
            ),
            writable_col(
                "author_user_id",
                ColumnType::Uuid,
                true,
                ColumnWritePolicy::InsertOptional,
                Some(ColumnDefault::Literal(Value::String(person_id.to_string()))),
            ),
            writable_col(
                "body",
                ColumnType::JsonObject,
                true,
                ColumnWritePolicy::InsertRequiredUpdatable,
                None,
            ),
            writable_col(
                "body_schema_version",
                ColumnType::Integer,
                false,
                ColumnWritePolicy::InsertOptionalUpdatable,
                Some(ColumnDefault::Literal(json!(1))),
            ),
            writable_col(
                "body_text",
                ColumnType::Text,
                true,
                ColumnWritePolicy::InsertRequiredUpdatable,
                None,
            ),
            ColumnSpec {
                name: "created_at".to_owned(),
                column_type: ColumnType::Timestamp,
                nullable: false,
                write_policy: ColumnWritePolicy::ReadOnly,
                default_value: Some(ColumnDefault::SubmittedAt),
            },
            ColumnSpec {
                name: "updated_at".to_owned(),
                column_type: ColumnType::Timestamp,
                nullable: false,
                write_policy: ColumnWritePolicy::ReadOnly,
                default_value: Some(ColumnDefault::SubmittedAt),
            },
            col("edited_at", ColumnType::Timestamp, true),
            writable_col(
                "deleted_at",
                ColumnType::Timestamp,
                true,
                ColumnWritePolicy::InsertOptionalUpdatable,
                None,
            ),
        ],
    }
}

fn activity_events_table_spec() -> TableSpec {
    TableSpec {
        name: "activity_events".to_owned(),
        primary_key: "id".to_owned(),
        workspace_column: Some("workspace_id".to_owned()),
        writable: false,
        columns: vec![
            col("id", ColumnType::Uuid, false),
            col("workspace_id", ColumnType::Uuid, false),
            col("individual_id", ColumnType::Uuid, true),
            col("kind", ColumnType::Text, false),
            col("source", ColumnType::Text, false),
            col("actor_user_id", ColumnType::Uuid, true),
            col("comment_id", ColumnType::Uuid, true),
            col("occurred_at", ColumnType::Timestamp, false),
            col("recorded_at", ColumnType::Timestamp, false),
            col("payload", ColumnType::Json, false),
            col("payload_version", ColumnType::Integer, false),
        ],
    }
}

fn build_case_comment_catalog(workspace_id: Uuid, person_id: Uuid) -> Catalog {
    Catalog::new(
        workspace_id,
        person_id,
        vec![
            individuals_table_spec(),
            comments_table_spec(person_id),
            activity_events_table_spec(),
        ],
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn restarted_change_feed_flags_lagging_cursor_and_stays_quiet_for_current_cursor() {
        let fresh = ChangeFeed::new(0);
        assert!(!fresh.has_events_since(0));
        assert!(fresh.events_since(0).is_empty());

        let mut feed = ChangeFeed::new(5);
        let expected_reload = vec![ChangeEvent {
            seq: 5,
            tables: ["activity_events", "comments", "individuals"]
                .map(str::to_owned)
                .to_vec(),
        }];

        assert!(feed.has_events_since(4));
        assert_eq!(feed.events_since(4), expected_reload);
        assert!(feed.has_events_since(0));
        assert_eq!(feed.events_since(0), expected_reload);
        assert!(!feed.has_events_since(5));
        assert!(feed.events_since(5).is_empty());
        assert!(!feed.has_events_since(6));
        assert!(feed.events_since(6).is_empty());

        feed.push(ChangeEvent {
            seq: 6,
            tables: vec!["comments".to_owned()],
        });
        assert!(feed.has_events_since(5));
        assert_eq!(
            feed.events_since(5),
            vec![ChangeEvent {
                seq: 6,
                tables: vec!["comments".to_owned()],
            }]
        );
        assert_eq!(
            feed.events_since(4),
            vec![ChangeEvent {
                seq: 6,
                tables: ["activity_events", "comments", "individuals"]
                    .map(str::to_owned)
                    .to_vec(),
            }]
        );
    }

    #[test]
    fn stale_change_cursor_invalidates_all_synced_tables() {
        let mut feed = ChangeFeed::new(0);
        feed.push(ChangeEvent {
            seq: 1,
            tables: vec!["comments".to_owned()],
        });
        for seq in 2..=258 {
            feed.push(ChangeEvent {
                seq,
                tables: vec!["individuals".to_owned()],
            });
        }

        assert!(feed.events.len() <= 256);
        assert_eq!(
            feed.events_since(0),
            vec![ChangeEvent {
                seq: feed.change_seq,
                tables: ["activity_events", "comments", "individuals"]
                    .map(str::to_owned)
                    .to_vec(),
            }]
        );
        assert_eq!(feed.events_since(2).len(), 256);
        assert!(feed.events_since(feed.change_seq).is_empty());
    }
}
