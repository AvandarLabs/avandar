//! The browser **web shell**: a single-origin reverse proxy in front of difit
//! that adds a guide-as-nav sidebar and per-group filtered views.
//!
//! difit is never forked. It is proxied verbatim; only its HTML document is
//! augmented (one injected `<script>`) and its `/api/diff` response is filtered
//! per group. One origin means one `localStorage`, so difit's "viewed" state
//! and comments stay shared across the full view and every group view.
//!
//! See `docs/web-shell.md` for the full design. Pure core:
//!   - [`router`] — request routing incl. group-from-`Referer`.
//!   - [`filter`] — `/api/diff` `files[]` filter (fail-open).
//!   - [`inject`] — one-time `<script>` injection into difit's HTML.
//!   - [`groups`] — the `-guide.json` roster + per-group file sets.
//!
//! I/O layer: [`proxy`] (ureq upstream calls) and [`server`] (the `tiny_http`
//! request loop). [`WebShell`] owns the server thread.

pub mod assets;
pub mod filter;
pub mod github_routes;
pub mod groups;
pub mod groups_json;
pub mod inject;
pub mod meta;
pub mod proxy;
pub mod review_routes;
pub mod router;
pub mod server;
pub mod shell_routes;
pub mod threads_meta;
mod viewed_projection;
pub mod viewed_routes;
pub mod walkthrough;

use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::thread::JoinHandle;

use anyhow::{Result, anyhow};
use tiny_http::Server;

use server::Ctx;

use crate::bridge::live::BridgeLive;
use crate::github::registry::SharedRegistry;
use crate::inject::mode::DispatchControl;

/// The state the shell shares with the rest of `dif` to steer reviewer
/// comments: how they reach the LLM pane, and which go to the GitHub PR.
#[derive(Clone)]
pub struct CommentChannels {
    /// Bulk vs eager delivery to the LLM pane, read by the TUI event loop.
    pub dispatch: Arc<DispatchControl>,
    /// PR-bound comments, shared with the poller's GitHub sync pass.
    pub github: SharedRegistry,
    /// Canonical thread visibility and browser diff selection.
    pub live: BridgeLive,
}

/// Everything the shell serves besides the comment channels.
#[derive(Debug, Clone)]
pub struct ShellConfig {
    /// The difit server to proxy.
    pub difit_port: u16,
    /// The port to bind.
    pub shell_port: u16,
    /// This review's canonical paths.
    pub review: crate::protocol::addressing::ReviewPaths,
    /// The branch under review (header title).
    pub branch: String,
    /// The checkout directory name (header pill when it differs).
    pub worktree: String,
    /// The repository root (viewed hashing reads files here).
    pub repo_root: PathBuf,
    /// Whether review state may be written.
    pub storage_ready: bool,
}

/// A short version tag derived from the embedded frontend. It changes whenever
/// any frontend asset changes (i.e. on every rebuilt binary), and is appended as
/// `?v=<tag>` to the `shell.js` / `shell.css` URLs in the served page. Combined
/// with `no-store`, this guarantees a browser can never run a stale frontend
/// after `dif` relaunches with new code: the URL itself differs.
fn asset_version() -> String {
    let mut h = DefaultHasher::new();
    assets::SHELL_HTML.hash(&mut h);
    assets::SHELL_CSS.hash(&mut h);
    assets::SHELL_JS.hash(&mut h);
    assets::INJECT_JS.hash(&mut h);
    format!("{:x}", h.finish())
}

/// A running web-shell server. Drop (or [`shutdown`](WebShell::shutdown)) stops it.
pub struct WebShell {
    port: u16,
    server: Arc<Server>,
    handle: Option<JoinHandle<()>>,
    /// Shared with the server: set when the browser asks to regenerate the guide.
    regen: Arc<AtomicBool>,
    /// Shared with the server: bumped on each difit restart (`meta.json`).
    difit_restarts: Arc<AtomicU64>,
}

impl WebShell {
    /// Bind the shell on `config.shell_port` and start serving.
    pub fn start(config: ShellConfig, channels: CommentChannels) -> Result<Self> {
        let shell_port = config.shell_port;
        let server = Server::http(("127.0.0.1", shell_port))
            .map_err(|e| anyhow!("web shell failed to bind port {shell_port}: {e}"))?;
        let server = Arc::new(server);
        let regen = Arc::new(AtomicBool::new(false));
        let difit_restarts = Arc::new(AtomicU64::new(0));
        let ctx = Arc::new(Ctx {
            difit_port: config.difit_port,
            review: config.review,
            branch: config.branch,
            worktree: config.worktree,
            repo_root: config.repo_root,
            storage_ready: config.storage_ready,
            regen: Arc::clone(&regen),
            difit_restarts: Arc::clone(&difit_restarts),
            asset_version: asset_version(),
            dispatch: channels.dispatch,
            github: channels.github,
            live: channels.live,
            viewed: std::sync::Mutex::default(),
            viewed_session: uuid::Uuid::new_v4().to_string(),
        });
        let srv = Arc::clone(&server);
        let handle = std::thread::spawn(move || server::serve(&srv, &ctx));
        Ok(Self {
            port: shell_port,
            server,
            handle: Some(handle),
            regen,
            difit_restarts,
        })
    }

    /// Take a pending "regenerate the diff guide" request from the browser,
    /// clearing it. Returns `true` at most once per browser POST; the TUI event
    /// loop polls this each tick and triggers the regeneration when it sees one.
    #[must_use]
    pub fn take_regen_request(&self) -> bool {
        self.regen.swap(false, Ordering::Relaxed)
    }

    /// Record that difit restarted. Open shell tabs see the count grow in
    /// `meta.json` and reload themselves, so a restart never needs a new tab.
    pub fn note_difit_restart(&self) {
        self.difit_restarts.fetch_add(1, Ordering::Relaxed);
    }

    /// The URL to open in the browser. Uses `127.0.0.1` to match the shell's
    /// own IPv4 bind, so the shell page and the difit iframe share one origin.
    #[must_use]
    pub fn url(&self) -> String {
        format!("http://127.0.0.1:{}/", self.port)
    }

    /// The port the shell is bound to.
    #[must_use]
    pub const fn port(&self) -> u16 {
        self.port
    }

    /// Stop the server and join its accept thread.
    pub fn shutdown(&mut self) {
        self.server.unblock();
        if let Some(handle) = self.handle.take() {
            let _ = handle.join();
        }
    }
}

impl Drop for WebShell {
    fn drop(&mut self) {
        self.shutdown();
    }
}
