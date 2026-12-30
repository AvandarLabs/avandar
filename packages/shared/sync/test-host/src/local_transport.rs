#![forbid(unsafe_code)]

//! Loopback-only local `PostgreSQL` transport and crash barriers for the sync test host.

use std::fmt::Write as _;
use std::fs::{self, OpenOptions};
use std::io::Write as _;
use std::net::Ipv4Addr;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use postgres::config::Host as PgHost;
use postgres::{Config, NoTls};
use serde_json::json;
use sha2::{Digest, Sha256};
use sync_core::{DeliveryError, Route, Session, SessionError, SessionState, Transport};
use thiserror::Error;
use url::Url;
use uuid::Uuid;

/// Synchronization barrier point where tests may hard-kill the host process.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[allow(clippy::enum_variant_names)]
pub enum BarrierPoint {
    /// Immediately after `Core::submit` commits to `SQLite`, before any upstream send.
    AfterLocalCommit,
    /// After the operation is marked `sending` and dispatched, before `PostgreSQL` commits.
    AfterDispatch,
    /// After `PostgreSQL` commits `private.sync_apply`, before returning the reply to `sync-core`.
    AfterServerCommit,
}

impl BarrierPoint {
    /// Parses a barrier point identifier from an environment variable.
    #[must_use]
    pub fn from_env_value(raw: &str) -> Option<Self> {
        match raw.trim() {
            "after_local_commit" => Some(Self::AfterLocalCommit),
            "after_dispatch" => Some(Self::AfterDispatch),
            "after_server_commit" => Some(Self::AfterServerCommit),
            _ => None,
        }
    }

    /// Returns the wire/environment identifier for this barrier point.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::AfterLocalCommit => "after_local_commit",
            Self::AfterDispatch => "after_dispatch",
            Self::AfterServerCommit => "after_server_commit",
        }
    }
}

/// File-backed synchronization barrier that signals readiness and parks until killed or released.
#[derive(Debug)]
pub struct BarrierHook {
    point: BarrierPoint,
    dir: PathBuf,
    fired: AtomicBool,
}

impl BarrierHook {
    /// Creates a new one-shot barrier hook writing its marker under `dir`.
    #[must_use]
    pub const fn new(point: BarrierPoint, dir: PathBuf) -> Self {
        Self {
            point,
            dir,
            fired: AtomicBool::new(false),
        }
    }

    /// Signals `reached` and blocks until `release` appears (or the process is killed)
    /// when `point` matches the configured barrier.
    pub fn trigger_if(&self, point: BarrierPoint) {
        if self.point != point {
            return;
        }
        if self.fired.swap(true, Ordering::SeqCst) {
            return;
        }

        let tmp_path = self.dir.join("reached.tmp");
        let final_path = self.dir.join("reached");
        if let Ok(mut file) = fs::File::create(&tmp_path) {
            let _ = file.write_all(point.as_str().as_bytes());
            let _ = file.sync_all();
            let _ = fs::rename(&tmp_path, &final_path);
        }

        let release_path = self.dir.join("release");
        while !release_path.exists() {
            thread::sleep(Duration::from_millis(10));
        }
    }
}

/// Errors produced while configuring or verifying the local `PostgreSQL` transport.
#[derive(Debug, Error)]
pub enum TransportError {
    /// The configured bind address was not IPv4 loopback (`127.0.0.1`).
    #[error("refusing non-loopback bind address")]
    NonLoopbackBind,
    /// The configured `PostgreSQL` URL was invalid or did not target loopback.
    #[error("refusing non-loopback or invalid database URL")]
    NonLoopbackDatabase,
    /// The configured CORS origin was invalid or did not target loopback.
    #[error("refusing non-loopback CORS origin")]
    NonLoopbackOrigin,
    /// Connecting to local `PostgreSQL` failed while verifying caller identity.
    #[error("could not connect to local Supabase database")]
    ConnectionFailed,
    /// The configured caller UUID was not found in local `auth.users`.
    #[error("caller identity not found in local Supabase auth.users")]
    UnverifiedCaller,
}

/// Validates that `host` resolves strictly to `127.0.0.1`.
///
/// # Errors
///
/// Returns [`TransportError::NonLoopbackBind`] for any address other than `127.0.0.1`.
pub fn validate_loopback_bind_addr(host: &str) -> Result<Ipv4Addr, TransportError> {
    let trimmed = host.trim();
    if trimmed.eq_ignore_ascii_case("localhost") {
        return Ok(Ipv4Addr::LOCALHOST);
    }
    let ip: Ipv4Addr = trimmed
        .parse()
        .map_err(|_| TransportError::NonLoopbackBind)?;
    if ip != Ipv4Addr::LOCALHOST {
        return Err(TransportError::NonLoopbackBind);
    }
    Ok(ip)
}

/// Validates that a `PostgreSQL` URL uses a postgres scheme, targets only loopback hosts,
/// contains no `host`/`hostaddr` query overrides, and parses into a loopback-only [`Config`].
///
/// # Errors
///
/// Returns [`TransportError::NonLoopbackDatabase`] if validation or parsing fails.
pub fn validate_loopback_postgres_url(raw: &str) -> Result<Config, TransportError> {
    let parsed = Url::parse(raw).map_err(|_| TransportError::NonLoopbackDatabase)?;
    if !matches!(parsed.scheme(), "postgres" | "postgresql") {
        return Err(TransportError::NonLoopbackDatabase);
    }
    let host = parsed
        .host_str()
        .ok_or(TransportError::NonLoopbackDatabase)?;
    if !is_loopback_host(host) {
        return Err(TransportError::NonLoopbackDatabase);
    }
    if parsed
        .query_pairs()
        .any(|(key, _)| key.eq_ignore_ascii_case("host") || key.eq_ignore_ascii_case("hostaddr"))
    {
        return Err(TransportError::NonLoopbackDatabase);
    }

    let config: Config = raw
        .parse()
        .map_err(|_| TransportError::NonLoopbackDatabase)?;
    if config.get_hosts().is_empty() {
        return Err(TransportError::NonLoopbackDatabase);
    }
    for pg_host in config.get_hosts() {
        match pg_host {
            PgHost::Tcp(tcp_host) if is_loopback_host(tcp_host) => {}
            _ => return Err(TransportError::NonLoopbackDatabase),
        }
    }
    for ip in config.get_hostaddrs() {
        if !ip.is_loopback() {
            return Err(TransportError::NonLoopbackDatabase);
        }
    }

    Ok(config)
}

/// Validates that an HTTP `Origin` header names a loopback origin.
///
/// # Errors
///
/// Returns [`TransportError::NonLoopbackOrigin`] if the origin is malformed or non-loopback.
pub fn validate_loopback_origin(raw: &str) -> Result<String, TransportError> {
    let parsed = Url::parse(raw).map_err(|_| TransportError::NonLoopbackOrigin)?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err(TransportError::NonLoopbackOrigin);
    }
    let host = parsed.host_str().ok_or(TransportError::NonLoopbackOrigin)?;
    if !is_loopback_host(host) {
        return Err(TransportError::NonLoopbackOrigin);
    }
    Ok(parsed.origin().ascii_serialization())
}

fn is_loopback_host(host: &str) -> bool {
    matches!(
        host.to_ascii_lowercase().as_str(),
        "127.0.0.1" | "localhost" | "[::1]" | "::1"
    )
}

/// Local `PostgreSQL` transport executing `private.sync_apply` and `private.sync_pull`
/// under a verified caller's transaction-scoped `authenticated` role and JWT claims.
pub struct LocalPostgresTransport {
    db_config: Config,
    person_id: Uuid,
    connected: Arc<AtomicBool>,
    disconnect_after_next_apply: AtomicBool,
    caller_verified: AtomicBool,
    dispatch_log_path: Option<PathBuf>,
    dispatch_log_lock: Mutex<()>,
    barrier: Option<Arc<BarrierHook>>,
}

impl LocalPostgresTransport {
    /// Builds a validated loopback-only local `PostgreSQL` transport.
    ///
    /// # Errors
    ///
    /// Returns [`TransportError::NonLoopbackDatabase`] if `db_url` is not a loopback Postgres URL.
    pub fn new(
        db_url: &str,
        person_id: Uuid,
        start_connected: bool,
        dispatch_log_path: Option<PathBuf>,
        barrier: Option<Arc<BarrierHook>>,
    ) -> Result<Self, TransportError> {
        let db_config = validate_loopback_postgres_url(db_url)?;
        Ok(Self {
            db_config,
            person_id,
            connected: Arc::new(AtomicBool::new(start_connected)),
            disconnect_after_next_apply: AtomicBool::new(false),
            caller_verified: AtomicBool::new(false),
            dispatch_log_path,
            dispatch_log_lock: Mutex::new(()),
            barrier,
        })
    }

    /// Returns whether upstream transport is currently connected.
    #[must_use]
    pub fn is_connected(&self) -> bool {
        self.connected.load(Ordering::SeqCst)
    }

    /// Cuts or restores upstream transport without affecting the loopback server.
    pub fn set_connected(&self, connected: bool) {
        self.connected.store(connected, Ordering::SeqCst);
    }

    pub fn disconnect_after_next_apply(&self) {
        self.disconnect_after_next_apply
            .store(true, Ordering::SeqCst);
    }

    /// Returns whether the local caller UUID has already been verified against `auth.users`.
    #[must_use]
    pub fn is_caller_verified(&self) -> bool {
        self.caller_verified.load(Ordering::SeqCst)
    }

    /// Verifies that `person_id` exists in this worktree's local Supabase `auth.users` table.
    ///
    /// # Errors
    ///
    /// Returns [`TransportError::ConnectionFailed`] or [`TransportError::UnverifiedCaller`].
    pub fn verify_caller_identity(&self) -> Result<(), TransportError> {
        let mut client = self
            .db_config
            .connect(NoTls)
            .map_err(|_| TransportError::ConnectionFailed)?;
        let found = client
            .query_opt("SELECT 1 FROM auth.users WHERE id = $1", &[&self.person_id])
            .map_err(|_| TransportError::ConnectionFailed)?;
        if found.is_none() {
            return Err(TransportError::UnverifiedCaller);
        }
        self.caller_verified.store(true, Ordering::SeqCst);
        Ok(())
    }

    fn record_dispatch(&self, route: Route, bytes: &[u8]) {
        let Some(path) = &self.dispatch_log_path else {
            return;
        };
        let Ok(_guard) = self.dispatch_log_lock.lock() else {
            return;
        };
        let route_label = match route {
            Route::Apply => "apply",
            Route::Pull => "pull",
        };
        let digest = Sha256::digest(bytes);
        let entry = json!({
            "route": route_label,
            "byteLen": bytes.len(),
            "sha256": encode_hex(digest.as_slice()),
        });
        if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
            let _ = writeln!(file, "{entry}");
            let _ = file.sync_all();
        }
    }

    fn execute_private_rpc(
        &self,
        route: Route,
        payload_str: &str,
    ) -> Result<Vec<u8>, DeliveryError> {
        let mut client = self
            .db_config
            .connect(NoTls)
            .map_err(|_| DeliveryError::never_sent("local postgres connection refused"))?;
        let mut tx = client
            .transaction()
            .map_err(|_| DeliveryError::never_sent("failed to begin local postgres transaction"))?;

        tx.batch_execute("SET LOCAL ROLE authenticated;")
            .map_err(|_| DeliveryError::never_sent("failed to assume authenticated role"))?;

        let person_str = self.person_id.to_string();
        let app_name = format!("sync-test-host-{}", self.person_id.simple());
        let claims_json = json!({
            "sub": person_str,
            "role": "authenticated",
            "aud": "authenticated",
        })
        .to_string();

        tx.query_one(
            "SELECT
               set_config('request.jwt.claims', $1, true),
               set_config('request.jwt.claim.sub', $2, true),
               set_config('request.jwt.claim.role', 'authenticated', true),
               set_config('application_name', $3, true)",
            &[&claims_json, &person_str, &app_name],
        )
        .map_err(|_| DeliveryError::never_sent("failed to configure caller JWT claims"))?;

        let sql = match route {
            Route::Apply => "SELECT private.sync_apply(($1::text)::jsonb)::text",
            Route::Pull => "SELECT private.sync_pull(($1::text)::jsonb)::text",
        };

        let row = tx.query_one(sql, &[&payload_str]).map_err(|err| {
            err.as_db_error().map_or_else(
                || DeliveryError::unknown("upstream connection dropped during sync rpc"),
                |db_err| {
                    DeliveryError::never_sent(format!("postgres sqlstate {}", db_err.code().code()))
                },
            )
        })?;

        let response_text: String = row.get(0);
        if route == Route::Apply {
            if let Some(barrier) = &self.barrier {
                barrier.trigger_if(BarrierPoint::AfterDispatch);
            }
        }
        tx.commit().map_err(|err| {
            err.as_db_error().map_or_else(
                || DeliveryError::unknown("upstream connection dropped during commit"),
                |db_err| {
                    DeliveryError::never_sent(format!(
                        "postgres commit rolled back ({})",
                        db_err.code().code()
                    ))
                },
            )
        })?;

        Ok(response_text.into_bytes())
    }
}

impl Transport for LocalPostgresTransport {
    fn request(&self, route: Route, bytes: &[u8]) -> Result<Vec<u8>, DeliveryError> {
        if !self.is_connected() {
            return Err(DeliveryError::never_sent("upstream transport disconnected"));
        }
        if !self.is_caller_verified() {
            return Err(DeliveryError::never_sent("caller identity not verified"));
        }

        let payload_str = std::str::from_utf8(bytes)
            .map_err(|_| DeliveryError::never_sent("request bytes must be valid UTF-8"))?;

        self.record_dispatch(route, bytes);

        let response_bytes = self.execute_private_rpc(route, payload_str)?;

        if route == Route::Apply
            && self
                .disconnect_after_next_apply
                .swap(false, Ordering::SeqCst)
        {
            self.set_connected(false);
        }
        if let Some(barrier) = self.barrier.as_ref().filter(|_| route == Route::Apply) {
            barrier.trigger_if(BarrierPoint::AfterServerCommit);
        }

        Ok(response_bytes)
    }
}

impl Session for LocalPostgresTransport {
    fn state(&self) -> SessionState {
        if self.is_connected() {
            SessionState::Online {
                person_id: self.person_id,
            }
        } else {
            SessionState::OfflineKnownPerson {
                person_id: self.person_id,
            }
        }
    }

    fn person_id(&self) -> Option<Uuid> {
        Some(self.person_id)
    }

    fn refresh(&mut self) -> Result<SessionState, SessionError> {
        if !self.is_connected() {
            return Err(SessionError::Unavailable {
                detail: "upstream transport disconnected".to_owned(),
            });
        }
        self.verify_caller_identity().map_err(|err| match err {
            TransportError::UnverifiedCaller => SessionError::Rejected {
                detail: "caller not found in local Supabase".to_owned(),
            },
            _ => SessionError::Unavailable {
                detail: err.to_string(),
            },
        })?;
        Ok(SessionState::Online {
            person_id: self.person_id,
        })
    }

    fn request(&self, route: Route, bytes: &[u8]) -> Result<Vec<u8>, DeliveryError> {
        <Self as Transport>::request(self, route, bytes)
    }
}

fn encode_hex(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        let _ = write!(&mut out, "{byte:02x}");
    }
    out
}
