//! Handle browser requests and restart the review panes.

use std::time::Instant;

use crate::difit::server;
use crate::github::conflicts::{resolve_prompt, reviewer_resolves_notice};
use crate::github::session::Session;
use crate::tui::keymap::send_prompt_to_pty;
use crate::tui::mouse::Target;
use crate::tui::startup::fresh_llm_command;

use super::App;

impl App {
    /// Service a pending "Regenerate guide" request from the browser web shell.
    ///
    /// The shell server (a background thread) can't type into the LLM pane
    /// itself, so it flags the request and this, polled each event-loop tick,
    /// runs the same regeneration as `Ctrl+G`. A no-op when nothing is pending.
    pub fn poll_web_shell_requests(&mut self) {
        self.resolve_conflicts_if_asked();
        if self
            .web_shell
            .as_ref()
            .is_some_and(crate::web::WebShell::take_regen_request)
        {
            self.difit.write_to_screen(
                "\r\n\x1b[36m↻ Regenerating diff guide (requested from the browser)…\x1b[0m\r\n",
            );
            self.regenerate_guide();
        }
    }

    /// Type the "resolve these merge conflicts" request into the LLM pane when
    /// the reviewer chose auto-resolve in the browser's conflict modal.
    fn resolve_conflicts_if_asked(&mut self) {
        let Some(files) = self
            .comment_channels
            .github
            .session(|s| s.conflicts_for_llm.take())
        else {
            return;
        };
        let Some(llm) = self.llm.as_ref().filter(|p| p.is_alive()) else {
            self.difit.write_to_screen(
                "\r\n\x1b[31m[dif] Can't auto-resolve the merge conflicts: the LLM pane isn't running.\x1b[0m\r\n",
            );
            let notice = reviewer_resolves_notice(files.len());
            self.comment_channels
                .github
                .session(|s| s.notice = Some(notice));
            return;
        };
        self.difit.write_to_screen(
            "\r\n\x1b[36m↻ Asking the LLM to resolve the merge conflicts from the GitHub pull…\x1b[0m\r\n",
        );
        send_prompt_to_pty(llm, &resolve_prompt(&files), self.agent_kind);
        self.last_inject_at = Some(Instant::now());
    }

    /// Ask the LLM to regenerate the diff guide (via the `review-prep`
    /// skill). `dif` only types the request; the skill writes the guide file,
    /// which the diff guide view then picks up on its next refresh.
    pub fn regenerate_guide(&mut self) {
        if let Some(llm) = self.llm.as_ref().filter(|p| p.is_alive()) {
            send_prompt_to_pty(llm, &self.prompts.regenerate_guide(), self.agent_kind);
            self.last_inject_at = Some(Instant::now());
        }
    }

    /// Ask the LLM to critique the diff (`review-critique`).
    pub fn critique_diff(&mut self) {
        if let Some(llm) = self.llm.as_ref().filter(|pane| pane.is_alive()) {
            send_prompt_to_pty(llm, &self.prompts.critique(), self.agent_kind);
            self.last_inject_at = Some(Instant::now());
        }
    }

    /// Interrupt the current LLM session and start a brand-new one in the
    /// pane.
    ///
    /// `Ctrl+N` is treated as an *interrupt*, not a queued message: typing
    /// `/new` would merely land in the LLM's input queue and, if it were
    /// mid-thought, could sit unsent for minutes (and the follow-up seed prompt
    /// with it). So instead we kill the running child and respawn the
    /// pane with the orientation prompt from [`fresh_llm_command`]. The pane
    /// keeps its size and scrollback. Initial launch and resume start idle.
    pub fn new_llm_session(&mut self) {
        let Some(llm) = self.llm.as_mut() else {
            return;
        };
        let label = self.agent_kind.label();
        llm.write_to_screen(&format!(
            "\r\n\x1b[33m[dif] Starting a new {label} session...\x1b[0m\r\n"
        ));
        self.mouse.forget_target(&Target::Agent);
        llm.kill_child();
        let command = fresh_llm_command(
            &self.repo_root,
            self.session_id_path.as_deref(),
            self.agent_kind,
            &self.llm_cmd,
            &self.prompts.comparison,
        );
        if let Err(e) = llm.respawn_shell_command_with_env(&command, &[], &self.repo_root) {
            llm.write_to_screen(&format!(
                "\x1b[31m[dif] Failed to start a new {label} session: {e}\x1b[0m\r\n"
            ));
        }
    }

    /// "Refresh diff" (`Ctrl+R`): tear down the difit server and relaunch it with the same comparison,
    /// port, and comments restored by the bridge. The left pane's log is kept
    /// continuous: `dif` writes its own `[dif]` status lines into the pane and
    /// the new server output appends below them, rather than clearing the pane
    /// or quitting the shell. The LLM pane and poller are untouched (the
    /// poller simply reconnects once difit is back on the same port).
    pub fn restart_difit(&mut self) {
        let command = server::build_command(
            &self.repo_root,
            &self.comparison,
            self.port,
            &self.difit_host,
            // difit must not open its own frontend: the web shell owns the
            // browser surface, so restart spawns difit with `--no-open` (exactly
            // as the original launch) and the open shell tab reloads itself.
            false,
        );
        self.difit
            .write_to_screen("\r\n\x1b[33m[dif] Refreshing diff: stopping difit…\x1b[0m\r\n");
        // Stop the old upstream before waiting for any request it handles.
        // The gate prevents its unfinished writes from reaching the new one.
        self.difit.kill_child();
        let live = self.comment_channels.live.clone();
        let comment_save = live.lock_comment_save();
        live.invalidate_selection();
        // Wait for difit to release the port so the relaunch binds the same one
        // (keeping the poller valid) instead of difit silently reassigning.
        let _ = server::wait_until_port_free(self.port, 50);
        self.difit
            .write_to_screen("\x1b[33m[dif] Refreshing diff: starting difit…\x1b[0m\r\n");
        if let Err(e) = self
            .difit
            .respawn_shell_command_with_env(&command, &[], &self.repo_root)
        {
            self.difit.write_to_screen(&format!(
                "\x1b[31m[dif] Failed to refresh the diff: {e}\x1b[0m\r\n"
            ));
        }
        drop(comment_save);
        // The relaunched difit now shows the current diff: re-baseline so the
        // restart warning clears and re-arms for any further changes. If git is
        // momentarily unavailable, `warn_if_code_changed` re-establishes the
        // baseline from the next signature.
        self.served_sig = self.git_watcher.current();
        self.warned_sig = None;
        // The shell keeps serving on the same port, so the open tab reloads
        // itself once it sees the restart. Opening the URL again would only
        // stack up tabs (`Ctrl+O` is there when no tab is open).
        if let Some(shell) = self.web_shell.as_ref() {
            shell.note_difit_restart();
        }
    }

    /// "Resync with GitHub" (`Ctrl+S`): ask the poller's GitHub sync for a pull
    /// now, the same request the browser's Sync button makes, and say so in the
    /// log view. The open browser tab reloads itself once the pull finishes.
    pub fn resync_with_github(&self) {
        let line = if self
            .comment_channels
            .github
            .session(Session::request_reviewer_pull)
        {
            "\r\n\x1b[36m↻ Resyncing with GitHub…\x1b[0m\r\n"
        } else {
            "\r\n\x1b[33m[dif] This branch has no open GitHub PR to resync with.\x1b[0m\r\n"
        };
        self.difit.write_to_screen(line);
    }
}
