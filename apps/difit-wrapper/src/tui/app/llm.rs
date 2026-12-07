//! The difit log, session metadata, and the LLM pane: liveness, code-change
//! warnings, and typing reviewer comments into it.

use std::time::Instant;

use crate::difit::poller::Poller;
use crate::inject::dispatcher::Delivery;
use crate::protocol::lock::LockOptions;
use crate::protocol::store::StoreError;
use crate::protocol::timestamp;
use crate::protocol::viewed_ops::refresh_dismissals;
use crate::pty_pane::PtyPane;
use crate::tui::change_alert::{change_alert_for, change_author};
use crate::tui::keymap::send_prompt_to_pty;
use crate::tui::startup::review_ready;
use crate::viewer_state::legacy::legacy_notice;
use crate::viewer_state::runtime::{self, RuntimeMeta};
use crate::viewer_state::storage::StorageStatus;

use super::{App, CODE_CHANGE_SETTLE, LLM_ATTRIBUTION_WINDOW};

impl App {
    /// Mirror activity into the difit pane log: a line per new agent reply,
    /// and a settled warning when the code difit is showing has changed. Also
    /// re-reads the diff guide so the guide view stays current. Called each
    /// tick from the event loop.
    pub fn update_difit_log(&mut self) {
        for line in self.comment_channels.live.take_logs() {
            self.difit
                .write_to_screen(&format!("\r\n\x1b[36m{line}\x1b[0m\r\n"));
        }
        self.note_guide_ready();
        if let Some(snapshot) = self.poller.as_ref().and_then(Poller::latest) {
            for location in self.reply_watcher.new_reply_locations(&snapshot) {
                self.difit.write_to_screen(&format!(
                    "\r\n\x1b[36m💬 Added response to comment on {location}\x1b[0m\r\n"
                ));
            }
        }
        self.guide.refresh();
        self.test_plan.refresh();
        self.warn_if_code_changed();
    }

    fn note_guide_ready(&mut self) {
        if self.guide_ready || !review_ready(&self.storage.paths) {
            return;
        }
        self.guide_ready = true;
        self.difit.write_to_screen(
            "\r\n\x1b[36m[dif] Diff guide ready. The browser sidebar is filling in.\x1b[0m\r\n",
        );
    }

    /// Record this launch in the private `session.json` (skipped when storage is disabled).
    pub(crate) fn write_runtime_meta(&self) {
        let Some(path) = self.storage.when_ready(&self.storage.viewer.session) else {
            return;
        };
        let meta = RuntimeMeta {
            pid: std::process::id(),
            difit_port: self.port,
            shell_port: self.shell_port,
            shell_url: self
                .open_url
                .clone()
                .unwrap_or_else(|| format!("http://localhost:{}/", self.port)),
            comparison: self.storage.paths.comparison.clone(),
            started_at: timestamp::utc_now(),
        };
        if let Err(error) = runtime::write(&path, &meta) {
            self.difit.write_to_screen(&format!(
                "\r\n\x1b[31m[dif] Could not write {}: {error}\x1b[0m\r\n",
                path.display()
            ));
        }
    }

    /// Launch-time notices: disabled storage, a legacy `.difit` transcript,
    /// and an unreadable private GitHub record.
    pub(crate) fn log_launch_notices(&self) {
        if let StorageStatus::Disabled(reason) = &self.storage.status {
            self.difit.write_to_screen(&format!(
                "\r\n\x1b[31m[dif] Review state is disabled for this session ({reason}). Comments, viewed files, and private files are not saved, and comments are not sent to the LLM.\x1b[0m\r\n"
            ));
        }
        let legacy = legacy_notice(
            &self.repo_root,
            &self.storage.paths.branch,
            &self.comparison,
        );
        let registry = self.comment_channels.github.take_load_notice();
        for line in legacy.into_iter().chain(registry) {
            self.difit
                .write_to_screen(&format!("\r\n\x1b[33m{line}\x1b[0m\r\n"));
        }
    }

    /// Dismiss VIEWED files whose content changed since they were viewed, and
    /// say how many in the log. Paused while `viewed.json` is corrupt or newer
    /// (the shell shows that notice) or storage is disabled.
    pub(crate) fn dismiss_changed_viewed(&self) {
        let Some(path) = self.storage.when_ready(&self.storage.paths.viewed_json()) else {
            return;
        };
        let line = match refresh_dismissals(&path, &self.repo_root, &LockOptions::default()) {
            Ok(dismissed) if dismissed.is_empty() => return,
            Ok(dismissed) => format!(
                "[dif] {} viewed file(s) changed since you viewed them: {}",
                dismissed.len(),
                dismissed.join(", ")
            ),
            Err(StoreError::Corrupt(_) | StoreError::Newer(_)) => return,
            Err(error) => format!("[dif] Could not refresh viewed files: {error}"),
        };
        self.difit
            .write_to_screen(&format!("\r\n\x1b[33m{line}\x1b[0m\r\n"));
    }

    /// Warn (in orange, in the log view) that difit must be restarted when the
    /// repo's diff signature has diverged from what difit is showing and held
    /// steady. The warning re-arms on each *new* settled signature so a manual
    /// edit after a prior warning still alerts, and names the likely author
    /// (agent vs. a manual edit) from how recently `dif` last injected.
    fn warn_if_code_changed(&mut self) {
        let Some(current) = self.git_watcher.current() else {
            return;
        };
        let Some(served) = self.served_sig.clone() else {
            // Establish the served baseline on the first signature we see.
            self.served_sig = Some(current);
            return;
        };
        if current == served {
            self.pending_change = None;
            return;
        }
        match &self.pending_change {
            Some((sig, since)) if *sig == current => {
                let settled = since.elapsed() >= CODE_CHANGE_SETTLE;
                let already_warned = self.warned_sig.as_deref() == Some(current.as_str());
                if settled && !already_warned {
                    self.dismiss_changed_viewed();
                    let author = change_author(
                        self.last_inject_at.map(|t| t.elapsed()),
                        LLM_ATTRIBUTION_WINDOW,
                    );
                    self.difit
                        .write_to_screen(&change_alert_for(author, self.agent_kind.label()));
                    self.warned_sig = Some(current);
                }
            }
            // Signature changed (or first divergence): start the settle timer.
            _ => self.pending_change = Some((current, Instant::now())),
        }
    }

    /// Whether the LLM pane is present and its child still running.
    #[must_use]
    pub fn llm_alive(&self) -> bool {
        self.llm.as_ref().is_some_and(PtyPane::is_alive)
    }

    /// Drop the LLM pane if its child has exited (called each tick so the
    /// draw layer can show the "ended" placeholder).
    pub fn reap_llm(&mut self) {
        if self.llm.as_ref().is_some_and(|p| !p.is_alive()) {
            self.llm = None;
        }
    }

    /// Type newly-open reviewer comments into the LLM pane: each one at once in
    /// eager mode, or all held ones together when the browser asks to "Send
    /// all" in bulk mode (a comment marked "send now" goes at once even then).
    /// Dispatch pauses when canonical storage is unavailable. Checks the pane
    /// is alive before consuming a send-all request so a dispatch
    /// is never lost to a dead pane.
    pub fn inject_pending(&mut self) {
        let Some(llm) = self.llm.as_ref().filter(|p| p.is_alive()) else {
            return;
        };
        let Some(doc) = self
            .comment_channels
            .live
            .read(|live| live.canonical.clone())
        else {
            return;
        };
        let delivery = self.comment_channels.dispatch.take_delivery();
        self.dispatcher
            .send_now(self.comment_channels.dispatch.take_send_now());
        let outcome = self.dispatcher.next_dispatch(&doc, delivery);
        self.comment_channels
            .dispatch
            .set_queued(outcome.held.len());
        self.held_comments.save(&outcome.held);
        let prompts = outcome.prompts;
        if !prompts.is_empty() {
            self.last_inject_at = Some(Instant::now());
        }
        if delivery == Delivery::SendAll && !prompts.is_empty() {
            self.difit.write_to_screen(
                "\r\n\x1b[36m↪ Sending held review comments to the LLM (requested from the browser)…\x1b[0m\r\n",
            );
        }
        for prompt in prompts {
            send_prompt_to_pty(llm, &prompt, self.agent_kind);
        }
    }
}
