#![forbid(unsafe_code)]

//! Loopback-only local sync test host binary.
//!
//! Supports three modes:
//! - `--standard-cases-stdio`: runs scripted replies against a generated catalog
//!   and a local `SQLite` file, without opening a network connection.
//! - `--signals-stdio`: reads a JSON array of lifecycle signal names on stdin,
//!   feeds them through `sync-core`'s `Signals` port, and writes the observed
//!   JSON array on stdout without touching any database.
//! - Server mode: hosts `sync-core` over an authenticated loopback-only HTTP
//!   transport wired to this worktree's local Supabase `PostgreSQL` instance.

mod case_catalog;
mod change_feed;
mod crash_barrier;
mod local_transport;
mod schedule;
mod signals_stdio;
mod standard_cases;
mod stores;

use std::io::{self, Read as IoRead, Write as IoWrite};
use std::net::Ipv4Addr;
use std::path::PathBuf;
use std::process::ExitCode;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use sync_core::pull::{PullResponse, PullStep, install, prepare};
use sync_core::send::{claim, next_send_at, retry_now, settle};
use sync_core::{
    Catalog, Change, Core, DeliveryError, Filter, HostStatus, MissingRecord, Operation,
    OperationRecord, OperationState, OrderBy, Read, Receipt, Route, SignalKind, SyncError,
    Transport,
};
use tiny_http::{Header, Method, Request, Response, Server, StatusCode};
use uuid::Uuid;

use crate::case_catalog::build_case_comment_catalog;
use crate::change_feed::ChangeFeed;
use crate::crash_barrier::{BarrierHook, BarrierPoint};
use crate::local_transport::{
    LocalPostgresTransport, TransportError, validate_loopback_bind_addr, validate_loopback_origin,
};
use crate::schedule::{ACTIVE_POLL_INTERVAL_MS, DueSync, Schedule};
use crate::signals_stdio::run_signals_stdio;
use crate::stores::{Store, Stores, table_names};

const MAX_WAIT_MS: u64 = 15_000;
const MAX_REQUEST_BODY_BYTES: usize = 2 * 1024 * 1024;

struct ServerConfig {
    db_path: PathBuf,
    /// Generated catalog to serve instead of the three comment tables.
    catalog_path: Option<PathBuf>,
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

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct RemoveInput {
    #[serde(default)]
    discard_unsent: bool,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct SignalInput {
    signal: SignalKind,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct PendingOutcomeSummary {
    operation_id: String,
    /// The workspace of the edit, or none for an edit of the account.
    workspace_id: Option<String>,
    state: OperationState,
    outcome: &'static str,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct OperationRecordPayload {
    seq: i64,
    operation_id: String,
    workspace_id: Option<String>,
    state: OperationState,
    outcome: &'static str,
    request_bytes: Vec<u8>,
    attempts: i64,
    last_error: Option<String>,
    refusal_reason: Option<String>,
    refused_change: Option<u32>,
    refusal_message: Option<String>,
    refusal_hint: Option<String>,
    missing: Vec<MissingRecord>,
    blocked_by: Option<String>,
    has_repeated_failures: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct StatusResponsePayload {
    connected: bool,
    status: HostStatus,
    pending_outcomes: Vec<PendingOutcomeSummary>,
}

/// State shared by the request threads and the sync schedule.
///
/// Lock order: `sync_turn`, then one store, then `change_feed`. The two stores
/// are never held together.
struct HostState {
    stores: Stores,
    /// Held for one whole sync attempt, so that attempts run one at a time.
    /// Reads and saves never wait for it.
    sync_turn: Mutex<()>,
    schedule: Schedule,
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
    fn trigger_shutdown(&self) {
        self.shutdown.store(true, Ordering::SeqCst);
        self.schedule.stop();

        // Hold the feed lock so a long poll cannot miss the shutdown
        // notification.
        let _feed = self
            .change_feed
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        self.change_cond.notify_all();
    }

    fn spawn_scheduled_sync(state: &Arc<Self>) -> thread::JoinHandle<()> {
        let state = Arc::clone(state);
        thread::spawn(move || {
            while let Some(due) = state.schedule.wait_until_due() {
                if !state.transport.is_connected() {
                    continue;
                }
                let sync = |store: &Store| state.sync_store(store);
                let synced = match due {
                    DueSync::Planned => state.sync_in_turn(sync),
                    DueSync::Signalled => state.send_in_turn(sync),
                };
                if matches!(synced, Err(SyncError::StoreRemoved)) {
                    state.schedule.stop();
                }
            }
        })
    }

    /// Runs one step on a store and announces what it committed, also when the
    /// step fails. The store stays locked until then, so that its changes reach
    /// the feed in commit order.
    fn with_core<T>(
        &self,
        store: &Store,
        step: impl FnOnce(&mut Core) -> Result<T, SyncError>,
    ) -> Result<T, SyncError> {
        let mut guard = store.lock()?;
        let core = guard.as_mut().ok_or(SyncError::StoreRemoved)?;
        let result = step(core);
        self.publish_core_changes(store, core);
        drop(guard);
        result
    }

    fn publish_core_changes(&self, store: &Store, core: &Core) {
        let Ok(mut feed) = self.change_feed.lock() else {
            return;
        };
        let events = core.changes_since(feed.store_seq(store.feed_index));
        let has_events = !events.is_empty();
        feed.publish(store.feed_index, core.change_seq(), events);
        drop(feed);
        if has_events {
            self.change_cond.notify_all();
        }
    }

    fn change_seq(&self) -> Result<u64, SyncError> {
        let feed = self.change_feed.lock();
        feed.map(|feed| feed.change_seq)
            .map_err(|_| SyncError::CorruptState {
                detail: "change feed lock poisoned".to_owned(),
            })
    }

    /// Lists the edits of the workspace, then those of the account. Each line
    /// counts its edits on its own.
    fn list_operations(&self) -> Result<Vec<OperationRecord>, SyncError> {
        let mut operations = Vec::new();
        for store in self.stores.iter() {
            operations.extend(self.with_core(store, |core| core.operations())?);
        }
        Ok(operations)
    }

    fn status_payload(&self) -> Result<StatusResponsePayload, SyncError> {
        let read = |core: &mut Core| Ok((core.status()?, core.operations()?));
        let (mut status, mut operations) = self.with_core(&self.stores.workspace, read)?;
        if let Some(account) = &self.stores.account {
            let (account_status, account_operations) = self.with_core(account, read)?;
            add_status(&mut status, &account_status);
            operations.extend(account_operations);
        }
        status.change_seq = self.change_seq()?;
        let pending_outcomes = operations
            .into_iter()
            .map(|op| PendingOutcomeSummary {
                operation_id: op.operation_id.to_string(),
                workspace_id: op.workspace_id.map(|id| id.to_string()),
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

    /// Runs `attempt` on the account and then on the workspace, once every
    /// earlier sync attempt has ended. A failure in one store does not stop the
    /// other. The first one is reported, unless the workspace was removed: that
    /// ends its syncs, so no other failure may hide it.
    fn sync_in_turn(
        &self,
        attempt: impl Fn(&Store) -> Result<(), SyncError>,
    ) -> Result<(), SyncError> {
        let turn = self.sync_turn.lock().map_err(|_| SyncError::CorruptState {
            detail: "sync turn lock poisoned".to_owned(),
        })?;
        let account = self.stores.account.as_ref().map_or(Ok(()), &attempt);
        let workspace = attempt(&self.stores.workspace);
        self.plan_next_send();
        drop(turn);
        match workspace {
            Err(SyncError::StoreRemoved) => workspace,
            Ok(()) | Err(_) => account.and(workspace),
        }
    }

    /// Like [`Self::sync_in_turn`], without waiting until a failed edit may be
    /// sent again, unless the server asked for that wait.
    fn send_in_turn(
        &self,
        attempt: impl Fn(&Store) -> Result<(), SyncError>,
    ) -> Result<(), SyncError> {
        self.sync_in_turn(|store| {
            self.with_core(store, |core| {
                retry_now(core);
                Ok(())
            })?;
            attempt(store)
        })
    }

    /// Makes the schedule run when the wait of a failed edit ends.
    fn plan_next_send(&self) {
        let mut send_times = Vec::new();
        for store in self.stores.iter() {
            // A removed store fails here and has nothing to send.
            let send_at = self.with_core(store, |core| Ok(next_send_at(core)));
            send_times.extend(send_at.ok().flatten());
        }
        self.schedule.plan_sends(&send_times);
    }

    /// Syncs soon when a signal means that the server may have changed
    /// unnoticed or can be reached again. Returns whether the schedule will act
    /// on it.
    fn signal(&self, signal: SignalKind) -> bool {
        match signal {
            SignalKind::Start | SignalKind::Foreground | SignalKind::Wake | SignalKind::Network => {
                self.schedule.request_sync(DueSync::Signalled)
            }
            SignalKind::BeforeClose | SignalKind::BeforeUpdate => false,
        }
    }

    /// Brings one store up to date with the server.
    ///
    /// The core refuses a pull while it is unknown whether the server stored an
    /// edit, so that edit is sent again first. If that fails, nothing is pulled.
    /// Otherwise the waiting edits are sent, also after a failed pull, and a
    /// second pull brings back what the server made of them.
    fn sync_store(&self, store: &Store) -> Result<(), SyncError> {
        let mut pulled = self.pull_store(store);
        if matches!(pulled, Err(SyncError::UnknownOperationInFlight { .. })) {
            self.send_store(store)?;
            pulled = self.pull_store(store);
        }
        let mut has_sent = false;
        let sent = loop {
            match self.send_store(store) {
                Ok(true) => has_sent = true,
                Ok(false) => break Ok(()),
                Err(error) => break Err(error),
            }
        };
        let pulled_again = if has_sent {
            self.pull_store(store)
        } else {
            Ok(())
        };
        pulled.and(sent).and(pulled_again)
    }

    /// Sends the next edit of one store without holding it while the server
    /// answers. Returns whether there was one that may be sent now.
    fn send_store(&self, store: &Store) -> Result<bool, SyncError> {
        let claimed = self.with_core(store, |core| claim(core, Instant::now()))?;
        let Some(attempt) = claimed else {
            return Ok(false);
        };
        if let Some(barrier) = &self.barrier {
            barrier.trigger_if(BarrierPoint::BeforeDispatch);
        }
        let reply = Transport::request(&self.transport, Route::Apply, attempt.request_bytes());
        // Settle also after an error, because the line waits for it.
        self.with_core(store, |core| settle(core, attempt, reply, Instant::now()))?;
        Ok(true)
    }

    /// Pulls one store without holding it while the server answers.
    fn pull_store(&self, store: &Store) -> Result<(), SyncError> {
        let mut state = self.with_core(store, prepare)?;
        loop {
            let bytes = Transport::request(&self.transport, Route::Pull, state.request_bytes())?;
            let response = PullResponse::parse(&bytes)?;
            match self.with_core(store, |core| install(core, state, response))? {
                PullStep::Continue(next) => state = next,
                PullStep::Installed => return Ok(()),
            }
        }
    }

    /// Removes the workspace from the computer and ends the schedule, also when
    /// some of its files remain. A refused removal leaves both in use.
    fn remove_workspace(&self, discard_unsent: bool) -> Result<(), SyncError> {
        let workspace = &self.stores.workspace;
        let removed = workspace.remove(discard_unsent);
        let status = self.with_core(workspace, |core| core.status());
        if matches!(status, Err(SyncError::StoreRemoved)) {
            self.schedule.stop();
        }
        removed
    }
}

/// Adds the account's line to the status of the workspace.
fn add_status(status: &mut HostStatus, account: &HostStatus) {
    status.waiting_count += account.waiting_count;
    status.sending_count += account.sending_count;
    status.accepted_count += account.accepted_count;
    status.refused_count += account.refused_count;
    status.blocked_count += account.blocked_count;
    status.last_pull_complete &= account.last_pull_complete;
    status.pause = status.pause.or(account.pause);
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
    if args.iter().any(|arg| arg == "--standard-cases-stdio") {
        return standard_cases::run_standard_cases_stdio();
    }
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

fn parse_server_config(args: &[String]) -> Result<ServerConfig, String> {
    let mut db_path: Option<PathBuf> = None;
    let mut catalog_path: Option<PathBuf> = None;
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
            "--catalog" => {
                let value = next_arg_value(args, &mut idx, "--catalog")?;
                catalog_path = Some(PathBuf::from(value));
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

    let poll_interval_ms = std::env::var("SYNC_TEST_HOST_POLL_INTERVAL_MS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(ACTIVE_POLL_INTERVAL_MS);

    Ok(ServerConfig {
        db_path: db_path.ok_or_else(|| "--db-path is required".to_owned())?,
        catalog_path,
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
        barrier: read_barrier_from_env()?,
        poll_interval_ms,
    })
}

/// Returns the point at which a test wants the host to wait, if it set one.
fn read_barrier_from_env() -> Result<Option<Arc<BarrierHook>>, String> {
    match (
        std::env::var("SYNC_TEST_HOST_BARRIER_POINT").ok(),
        std::env::var("SYNC_TEST_HOST_BARRIER_DIR").ok(),
    ) {
        (Some(point_raw), Some(dir_raw))
            if !point_raw.trim().is_empty() && !dir_raw.trim().is_empty() =>
        {
            let point = BarrierPoint::from_env_value(&point_raw)
                .ok_or_else(|| format!("unknown barrier point: {point_raw}"))?;
            let hook = BarrierHook::new(point, PathBuf::from(dir_raw));
            Ok(Some(Arc::new(hook)))
        }
        _ => Ok(None),
    }
}

fn next_arg_value<'a>(args: &'a [String], idx: &mut usize, flag: &str) -> Result<&'a str, String> {
    *idx += 1;
    args.get(*idx)
        .map(String::as_str)
        .ok_or_else(|| format!("missing value for {flag}"))
}

fn load_catalog(config: &ServerConfig) -> Result<Catalog, String> {
    let Some(path) = &config.catalog_path else {
        return Ok(build_case_comment_catalog(
            config.workspace_id,
            config.person_id,
        ));
    };
    let bytes =
        std::fs::read(path).map_err(|err| format!("could not read catalog ({:?})", err.kind()))?;
    Catalog::parse(&bytes, config.workspace_id, config.person_id).map_err(|err| err.to_string())
}

fn run_server(config: ServerConfig) -> Result<(), String> {
    let catalog = load_catalog(&config)?;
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

    let stores = Stores::open(&config.db_path, &catalog).map_err(|err| err.to_string())?;
    let mut store_seqs = Vec::new();
    for store in stores.iter() {
        let core = store.lock().map_err(|err| err.to_string())?;
        store_seqs.push(core.as_ref().map_or(0, Core::change_seq));
    }
    let change_feed = ChangeFeed::new(store_seqs, table_names(&catalog).collect());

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
        stores,
        sync_turn: Mutex::new(()),
        schedule: Schedule::new(config.poll_interval_ms),
        transport,
        page_token: config.page_token,
        control_token: config.control_token,
        allowed_origin: config.allowed_origin,
        barrier: config.barrier,
        change_feed: Mutex::new(change_feed),
        change_cond: Condvar::new(),
        shutdown: AtomicBool::new(false),
    });

    let scheduled_sync = HostState::spawn_scheduled_sync(&state);

    {
        let mut stdout = io::stdout().lock();
        let ready = json!({
            "port": bound_port,
            "url": format!("http://127.0.0.1:{bound_port}"),
        });
        let _ = writeln!(stdout, "{ready}");
        let _ = stdout.flush();
    }

    let mut worker_handles: Vec<thread::JoinHandle<()>> = Vec::new();
    for request in server.incoming_requests() {
        if state.shutdown.load(Ordering::SeqCst) {
            break;
        }
        worker_handles.retain(|handle| !handle.is_finished());
        let req_state = Arc::clone(&state);
        let req_server = Arc::clone(&server);
        worker_handles.push(thread::spawn(move || {
            handle_http_request(&req_state, &req_server, request);
        }));
    }

    state.trigger_shutdown();
    let _ = scheduled_sync.join();
    worker_handles
        .into_iter()
        .map(thread::JoinHandle::join)
        .for_each(drop);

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
                let (status, code) = match err {
                    TransportError::UnverifiedCaller => (403, "unverified_caller"),
                    TransportError::NonLoopbackBind
                    | TransportError::NonLoopbackDatabase
                    | TransportError::NonLoopbackOrigin
                    | TransportError::ConnectionFailed { .. }
                    | TransportError::CallerVerificationQueryFailed { .. } => {
                        (503, "upstream_disconnected")
                    }
                };
                let _ = respond_json(
                    request,
                    status,
                    &json!({ "code": code, "error": err.to_string() }),
                    cors_origin,
                );
                return;
            }
            state.transport.set_connected(true);
            let result = state.send_in_turn(|store| state.sync_store(store));
            respond_sync_result(state, request, result, cors_origin);
        }
        (Method::Post, "/control/sync") => {
            let result = state.send_in_turn(|store| state.sync_store(store));
            respond_sync_result(state, request, result, cors_origin);
        }
        (Method::Post, "/control/pull") => {
            let result = state.sync_in_turn(|store| state.pull_store(store));
            respond_sync_result(state, request, result, cors_origin);
        }
        (Method::Post, "/control/send-next") => {
            let result = state.send_in_turn(|store| state.send_store(store).map(drop));
            respond_sync_result(state, request, result, cors_origin);
        }
        (Method::Post, "/control/remove") => {
            handle_remove(state, request, cors_origin);
        }
        (Method::Post, "/control/signal") => {
            handle_signal(state, request, cors_origin);
        }
        (Method::Get, "/control/operations") => {
            let result = state.list_operations();
            match result {
                Ok(ops) => {
                    let payload: Vec<OperationRecordPayload> =
                        ops.into_iter().map(to_operation_payload).collect();
                    let _ = respond_json(request, 200, &payload, cors_origin);
                }
                Err(err) => {
                    respond_sync_error(request, &err, (500, "storage_error"), cors_origin);
                }
            }
        }
        (Method::Get, "/control/status") => {
            handle_status(state, request, cors_origin);
        }
        (Method::Post, "/control/shutdown") => {
            state.trigger_shutdown();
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

/// Reads a JSON control body, or answers the request when it is not valid.
fn read_control_input<T: serde::de::DeserializeOwned>(
    mut request: Request,
    cors_origin: Option<&str>,
) -> Option<(Request, T)> {
    let input = read_request_body(&mut request).and_then(|body| {
        serde_json::from_slice(&body).map_err(|err| sanitized_json_parse_error(&err))
    });
    match input {
        Ok(input) => Some((request, input)),
        Err(error) => {
            let body = json!({ "code": "invalid_request", "error": error });
            let _ = respond_json(request, 400, &body, cors_origin);
            None
        }
    }
}

fn handle_remove(state: &HostState, request: Request, cors_origin: Option<&str>) {
    let Some((request, input)) = read_control_input::<RemoveInput>(request, cors_origin) else {
        return;
    };
    match state.remove_workspace(input.discard_unsent) {
        Ok(()) => {
            let _ = respond_json(request, 200, &json!({ "removed": true }), cors_origin);
        }
        Err(err) => respond_sync_error(request, &err, (500, "storage_error"), cors_origin),
    }
}

fn handle_signal(state: &HostState, request: Request, cors_origin: Option<&str>) {
    let Some((request, input)) = read_control_input::<SignalInput>(request, cors_origin) else {
        return;
    };
    let body = json!({ "syncs": state.signal(input.signal) });
    let _ = respond_json(request, 200, &body, cors_origin);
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
        SyncError::TableNotDeletable { .. } => "table does not allow deletes",
        SyncError::UnknownColumn { .. } => "unknown catalog column",
        SyncError::ColumnNotWritable { .. } => "column is not writable",
        SyncError::MissingRequiredColumn { .. } => "missing required column",
        SyncError::InvalidValue { .. } => "invalid column value",
        SyncError::KeyMismatch { .. } => "change key mismatch",
        SyncError::RowAlreadyExists { .. } => "target row already exists",
        SyncError::RowNotFound { .. } => "target row not found",
        SyncError::OperationIdReused { .. } => "operation ID reused with different request payload",
        SyncError::DependentsChanged => "the edits that depend on this one have changed",
        SyncError::NotUndoable => "edit is not waiting to be sent",
        SyncError::NotRefused => "edit was not refused",
        SyncError::CorrectionMismatch => "correction changes other records than the refused edit",
        SyncError::UnknownOperationInFlight { .. } => {
            "cannot pull while an operation has an unconfirmed delivery outcome"
        }
        SyncError::NotDownloaded => "workspace data is not downloaded yet",
        SyncError::StoreRemoved => "workspace was removed from this computer",
        SyncError::UnsentEdits { .. } => "edits have not reached the server",
        SyncError::UpdateRequired => "server requires a newer version of the app",
        SyncError::TableBusy { .. } => "a table changed too often to finish the pull",
        SyncError::RequestTooLarge => "pull request exceeds the size limit",
        SyncError::SendSuperseded => "send attempt is no longer open",
        SyncError::PullSuperseded => "pull was replaced by a newer one",
        SyncError::IncompletePull { .. } => "incomplete pull response",
        SyncError::Delivery(DeliveryError::NeverSent { .. }) => "upstream stored nothing",
        SyncError::Delivery(DeliveryError::Unknown { .. }) => "upstream delivery outcome unknown",
        SyncError::InvalidResponse { .. } => "invalid server response",
        SyncError::StorageFull(_) => "no space left to store data",
        SyncError::StorageDamaged(_) => "stored data is damaged",
        SyncError::Storage(_) => "local storage error",
        SyncError::Json(_) => "JSON encoding error",
    }
}

/// HTTP status and code of an error that means the same on every route.
const fn shared_error_code(err: &SyncError) -> Option<(u16, &'static str)> {
    match err {
        SyncError::NotDownloaded => Some((409, "not_downloaded")),
        SyncError::RowAlreadyExists { .. } => Some((409, "row_already_exists")),
        SyncError::StoreRemoved => Some((410, "store_removed")),
        SyncError::UnsentEdits { .. } => Some((409, "unsent_edits")),
        SyncError::UpdateRequired => Some((426, "update_required")),
        SyncError::TableBusy { .. } => Some((503, "table_busy")),
        SyncError::RequestTooLarge => Some((413, "request_too_large")),
        SyncError::SendSuperseded => Some((409, "send_superseded")),
        SyncError::StorageFull(_) => Some((507, "storage_full")),
        SyncError::StorageDamaged(_) => Some((500, "storage_damaged")),
        _ => None,
    }
}

/// Answers with the error's own code, or with the route's code for errors that
/// have none.
fn respond_sync_error(
    request: Request,
    err: &SyncError,
    route_code: (u16, &'static str),
    cors_origin: Option<&str>,
) {
    let (status, code) = shared_error_code(err).unwrap_or(route_code);
    let mut body = json!({ "code": code, "error": safe_sync_error_detail(err) });
    if let SyncError::UnsentEdits { count } = err {
        body["count"] = json!(count);
    }
    let _ = respond_json(request, status, &body, cors_origin);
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
    let store = state
        .stores
        .holding(parsed.changes.iter().map(|change| change.table.as_str()));
    let submit_result = state
        .with_core(store, |core| {
            let given_id = parsed.workspace_id.filter(|id| !id.trim().is_empty());
            // The account store has no workspace to fill in.
            let store_id = core.catalog().workspace_id.map(|id| id.to_string());
            core.submit(Operation {
                operation_id: parsed.operation_id,
                workspace_id: given_id.or(store_id),
                changes: parsed.changes,
            })
        })
        .and_then(|receipt| {
            Ok(Receipt {
                change_seq: state.change_seq()?,
                ..receipt
            })
        });

    match submit_result {
        Ok(receipt) => {
            if let Some(barrier) = &state.barrier {
                barrier.trigger_if(BarrierPoint::AfterLocalCommit);
            }
            state.schedule.request_sync(DueSync::Planned);
            let _ = respond_json(request, 200, &receipt, cors_origin);
        }
        Err(err) => {
            let (status, code) = shared_error_code(&err).unwrap_or((422, "local_commit_failed"));
            let mut body = Map::from_iter([
                ("code".to_owned(), Value::from(code)),
                (
                    "error".to_owned(),
                    Value::from(safe_sync_error_detail(&err)),
                ),
            ]);
            if let Some(valid_id) = validated_op_id {
                body.insert("operationId".to_owned(), Value::from(valid_id));
            }
            let _ = respond_json(request, status, &body, cors_origin);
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
    let store = state.stores.holding(std::iter::once(read.table.as_str()));
    let read_result = state.with_core(store, |core| core.read(read));

    match read_result {
        Ok(rows) => {
            let _ = respond_json(request, 200, &rows, cors_origin);
        }
        Err(err) => respond_sync_error(request, &err, (400, "invalid_read"), cors_origin),
    }
}

fn handle_status(state: &HostState, request: Request, cors_origin: Option<&str>) {
    match state.status_payload() {
        Ok(payload) => {
            let _ = respond_json(request, 200, &payload, cors_origin);
        }
        Err(err) => respond_sync_error(request, &err, (500, "storage_error"), cors_origin),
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

/// Answers with the status after a sync attempt, or with its error.
fn respond_sync_result(
    state: &HostState,
    request: Request,
    result: Result<(), SyncError>,
    cors_origin: Option<&str>,
) {
    match result.and_then(|()| state.status_payload()) {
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
        Err(err) => respond_sync_error(request, &err, (500, "sync_failed"), cors_origin),
    }
}

fn to_operation_payload(record: OperationRecord) -> OperationRecordPayload {
    OperationRecordPayload {
        seq: record.seq,
        operation_id: record.operation_id.to_string(),
        workspace_id: record.workspace_id.map(|id| id.to_string()),
        state: record.state,
        outcome: outcome_for_state(record.state),
        request_bytes: record.request_bytes,
        attempts: record.attempts,
        last_error: record.last_error,
        refusal_reason: record.refusal_reason,
        refused_change: record.refused_change,
        refusal_message: record.refusal_message,
        refusal_hint: record.refusal_hint,
        missing: record.missing,
        blocked_by: record.blocked_by.map(|id| id.to_string()),
        has_repeated_failures: record.has_repeated_failures,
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
