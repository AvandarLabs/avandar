//! Pure desktop host state machine, request dispatcher, and redacted diagnostic log.

mod dispatch;
mod launches;
mod releases;
mod session;
#[cfg(test)]
mod tests;
mod types;

use crate::window::startup::LaunchedPart;
use std::collections::{BTreeMap, VecDeque};
use std::sync::Arc;

use super::error::{HostError, HostErrorCode};
use super::policy::TrustedOriginPolicy;
use super::protocol::{
    CloseReason, HOST_EVENT_QUEUE_CAPACITY, HostClosePayload, HostEvent, HostEventPayload,
    HostMenuPayload, HostParts, HostPartsPayload, HostPlatform, HostSnapshot, MAX_SAFE_WIRE_INT,
    MenuAction, MenuLabels, Part, PartState,
};
use super::sequencing::HostEventQueue;
use crate::session::{LoginFailure, SessionStatus};

pub(super) use releases::{GuardRelease, GuardReleases, Overdue, OwnerTicket};

pub(super) use launches::PartLaunchWork;
pub use types::{HostDiagnosticEntry, HostRequest, HostResponse, PartTransition};

const MAX_DIAGNOSTIC_ENTRIES: usize = 128;

type RetryHandler = Box<dyn Fn(Part) -> PartTransition + Send + Sync>;
type MenuHandler = Box<dyn Fn(&MenuLabels) -> Result<(), HostError> + Send + Sync>;
type CloseReplyHandler = Box<dyn Fn(u64, bool) -> Result<(), HostError> + Send + Sync>;

type SessionSource = Box<dyn Fn() -> SessionStatus + Send + Sync>;

type BackgroundLauncher = Arc<dyn Fn(Part, bool) -> LaunchedPart + Send + Sync>;

/// Pure, testable desktop host state machine, dispatcher, and bounded event sequencer.
pub struct HostState {
    pub(super) parts: HostParts,
    background_launcher: Option<BackgroundLauncher>,
    pending_launches: Vec<PartLaunchWork>,
    generations: BTreeMap<Part, u64>,
    resources: BTreeMap<Part, Box<dyn Send>>,
    pending_releases: Vec<GuardRelease>,
    guard_releases: Arc<GuardReleases>,
    closed: bool,
    pub(super) part_errors: BTreeMap<Part, HostError>,
    pub(super) queue: HostEventQueue,
    /// What the window was last told, always together with its event.
    session: SessionStatus,
    session_source: Option<SessionSource>,
    pub(super) menu_labels: Option<MenuLabels>,
    pub(super) pending_close_id: Option<u64>,
    pub(super) pending_close_reemitted_at_seq: Option<u64>,
    diagnostics: VecDeque<HostDiagnosticEntry>,
    pub(super) policy: TrustedOriginPolicy,
    pub(super) retry_handler: Option<RetryHandler>,
    pub(super) menu_handler: Option<MenuHandler>,
    pub(super) close_reply_handler: Option<CloseReplyHandler>,
}

impl Default for HostState {
    fn default() -> Self {
        Self::new(
            HostParts::default(),
            TrustedOriginPolicy::for_runtime(None, false, true),
        )
    }
}

impl HostState {
    /// Creates host state with explicit initial part readiness and trusted origin policy.
    ///
    /// Any failed part initialized without a typed error is treated as a bare failed state
    /// and cannot be retried.
    #[must_use]
    pub fn new(parts: HostParts, policy: TrustedOriginPolicy) -> Self {
        Self::with_part_errors(parts, BTreeMap::new(), policy)
    }

    /// Creates host state with explicit initial part readiness, typed part errors, and policy.
    ///
    /// Retains error entries only for subsystems currently in [`PartState::Failed`].
    #[must_use]
    pub fn with_part_errors(
        parts: HostParts,
        part_errors: BTreeMap<Part, HostError>,
        policy: TrustedOriginPolicy,
    ) -> Self {
        let filtered_errors = part_errors
            .into_iter()
            .filter(|(part, _)| parts.state_of(*part) == PartState::Failed)
            .collect();
        Self {
            parts,
            background_launcher: None,
            pending_launches: Vec::new(),
            generations: BTreeMap::new(),
            resources: BTreeMap::new(),
            pending_releases: Vec::new(),
            guard_releases: Arc::default(),
            closed: false,
            part_errors: filtered_errors,
            queue: HostEventQueue::with_capacity(HOST_EVENT_QUEUE_CAPACITY),
            session: SessionStatus::default(),
            session_source: None,
            menu_labels: None,
            pending_close_id: None,
            pending_close_reemitted_at_seq: None,
            diagnostics: VecDeque::with_capacity(MAX_DIAGNOSTIC_ENTRIES),
            policy,
            retry_handler: None,
            menu_handler: None,
            close_reply_handler: None,
        }
    }

    /// Registers a custom retry transition handler for subsystem recovery or test doubles.
    pub fn set_retry_handler<F>(&mut self, handler: F)
    where
        F: Fn(Part) -> PartTransition + Send + Sync + 'static,
    {
        self.retry_handler = Some(Box::new(handler));
    }

    /// Registers a handler invoked after `host_set_menu` validates menu labels.
    pub fn set_menu_handler<F>(&mut self, handler: F)
    where
        F: Fn(&MenuLabels) -> Result<(), HostError> + Send + Sync + 'static,
    {
        self.menu_handler = Some(Box::new(handler));
    }

    /// Registers a handler invoked after `host_close_reply` validates the pending close id.
    pub fn set_close_reply_handler<F>(&mut self, handler: F)
    where
        F: Fn(u64, bool) -> Result<(), HostError> + Send + Sync + 'static,
    {
        self.close_reply_handler = Some(Box::new(handler));
    }

    /// Returns the most recently accepted localized menu labels, if any.
    #[must_use]
    pub const fn current_menu_labels(&self) -> Option<&MenuLabels> {
        self.menu_labels.as_ref()
    }

    /// Returns the active pending close confirmation identifier, if any.
    #[must_use]
    pub const fn pending_close_id(&self) -> Option<u64> {
        self.pending_close_id
    }

    /// Returns the sequence number of the last post-snapshot pending close re-emission, if any.
    #[must_use]
    pub const fn pending_close_reemitted_at_seq(&self) -> Option<u64> {
        self.pending_close_reemitted_at_seq
    }

    /// Records the sequence number emitted for a post-snapshot pending close re-emission.
    pub const fn mark_pending_close_reemitted_at(&mut self, seq: u64) {
        self.pending_close_reemitted_at_seq = Some(seq);
    }

    /// Clears the post-snapshot pending-close replay guard when a fresh main document loads.
    pub const fn clear_pending_close_reemitted_at(&mut self) {
        self.pending_close_reemitted_at_seq = None;
    }

    /// Clears the pending close confirmation identifier only when it matches `id`.
    ///
    /// Used to roll back host state if emitting the corresponding `close` event fails.
    pub const fn clear_pending_close_if_matches(&mut self, id: u64) -> bool {
        if matches!(self.pending_close_id, Some(current) if current == id) {
            self.pending_close_id = None;
            self.pending_close_reemitted_at_seq = None;
            true
        } else {
            false
        }
    }

    /// Returns the current ordered readiness snapshot, preserving typed part errors.
    #[must_use]
    pub fn snapshot(&self) -> HostSnapshot {
        HostSnapshot {
            seq: self.queue.current_seq(),
            platform: HostPlatform::Desktop,
            parts: self.parts,
            part_errors: self.part_errors.clone(),
        }
    }

    /// Atomically transitions one native part's state, clears any prior error for that part,
    /// and enqueues an ordered `parts` event.
    ///
    /// Setting [`PartState::Failed`] through this method produces a bare failed state with no
    /// typed [`HostError`], which is never retryable. Use [`Self::set_part_failed`] to attach a
    /// typed [`HostError`].
    ///
    /// # Errors
    ///
    /// Returns [`HostErrorCode::InternalError`] if the event sequence overflows [`MAX_SAFE_WIRE_INT`],
    /// leaving `parts` and `part_errors` unchanged.
    pub fn set_part_state(&mut self, part: Part, state: PartState) -> Result<HostEvent, HostError> {
        let candidate_parts = with_updated_part(self.parts, part, state);
        let mut candidate_errors = self.part_errors.clone();
        candidate_errors.remove(&part);
        let payload = HostPartsPayload::new(candidate_parts, candidate_errors.clone());
        let event = self.queue.push(HostEventPayload::Parts(payload))?;
        self.invalidate_part(part);
        if matches!(state, PartState::Failed | PartState::Inactive) {
            self.retire_guard(part);
        }
        self.parts = candidate_parts;
        self.part_errors = candidate_errors;
        self.record_diagnostic("part_state_changed", None, Some(event.seq), None);
        Ok(event)
    }

    /// Atomically marks one native part failed with a typed [`HostError`] and enqueues an
    /// ordered `parts` event carrying the updated `partErrors`.
    ///
    /// # Errors
    ///
    /// Returns [`HostErrorCode::InternalError`] if the event sequence overflows [`MAX_SAFE_WIRE_INT`],
    /// leaving `parts` and `part_errors` unchanged.
    pub fn set_part_failed(
        &mut self,
        part: Part,
        error: HostError,
    ) -> Result<HostEvent, HostError> {
        let candidate_parts = with_updated_part(self.parts, part, PartState::Failed);
        let mut candidate_errors = self.part_errors.clone();
        let error_code = error.code;
        candidate_errors.insert(part, error);
        let payload = HostPartsPayload::new(candidate_parts, candidate_errors.clone());
        let event = self.queue.push(HostEventPayload::Parts(payload))?;
        self.invalidate_part(part);
        self.retire_guard(part);
        self.parts = candidate_parts;
        self.part_errors = candidate_errors;
        self.record_diagnostic("part_failed", Some(error_code), Some(event.seq), None);
        Ok(event)
    }

    /// Atomically registers an in-flight close confirmation request and enqueues a `close` event.
    ///
    /// # Errors
    ///
    /// Returns [`HostErrorCode::InvalidPayload`] if `id` is out of wire bounds or
    /// [`HostErrorCode::InternalError`] if sequence numbering overflows, leaving state unchanged.
    pub fn enqueue_close_request(
        &mut self,
        id: u64,
        reason: CloseReason,
    ) -> Result<HostEvent, HostError> {
        if id == 0 || id > MAX_SAFE_WIRE_INT {
            return Err(HostError::invalid_payload());
        }
        let event = self
            .queue
            .push(HostEventPayload::Close(HostClosePayload { id, reason }))?;
        self.pending_close_id = Some(id);
        self.pending_close_reemitted_at_seq = None;
        self.record_diagnostic("close_requested", None, Some(event.seq), Some(id));
        Ok(event)
    }

    /// Enqueues an ordered `menu` event for the renderer.
    ///
    /// # Errors
    ///
    /// Returns [`HostErrorCode::InternalError`] if sequence numbering overflows.
    pub fn enqueue_menu_action(&mut self, action: MenuAction) -> Result<HostEvent, HostError> {
        let event = self
            .queue
            .push(HostEventPayload::Menu(HostMenuPayload { action }))?;
        self.record_diagnostic("menu_action", None, Some(event.seq), None);
        Ok(event)
    }

    /// Drains all buffered events in ascending sequence order.
    pub fn drain_events(&mut self) -> Vec<HostEvent> {
        self.queue.drain()
    }

    /// Records a redacted diagnostic when emitting an ordered host event fails.
    pub fn record_emit_failure(&mut self, seq: u64) {
        self.record_diagnostic(
            "event_emit_failed",
            Some(HostErrorCode::InternalError),
            Some(seq),
            None,
        );
    }

    /// Returns a snapshot of bounded, redacted diagnostic records.
    #[must_use]
    pub fn diagnostics(&self) -> Vec<HostDiagnosticEntry> {
        self.diagnostics.iter().copied().collect()
    }

    pub(super) const fn read_part_state(&self, part: Part) -> PartState {
        self.parts.state_of(part)
    }

    pub(super) fn record_diagnostic(
        &mut self,
        event: &'static str,
        code: Option<HostErrorCode>,
        seq: Option<u64>,
        count: Option<u64>,
    ) {
        self.push_diagnostic(HostDiagnosticEntry {
            event,
            code,
            seq,
            count,
            login_failure: None,
        });
    }

    /// Records why a browser sign-in failed, without any message.
    pub(super) fn record_login_failure(&mut self, failure: LoginFailure) {
        self.push_diagnostic(HostDiagnosticEntry {
            event: "session_login_failed",
            code: None,
            seq: None,
            count: None,
            login_failure: Some(failure),
        });
    }

    fn push_diagnostic(&mut self, entry: HostDiagnosticEntry) {
        if self.diagnostics.len() == MAX_DIAGNOSTIC_ENTRIES {
            let _ = self.diagnostics.pop_front();
        }
        self.diagnostics.push_back(entry);
    }
}

pub(super) const fn with_updated_part(
    mut parts: HostParts,
    part: Part,
    state: PartState,
) -> HostParts {
    match part {
        Part::Session => parts.session = state,
        Part::Database => parts.database = state,
        Part::Query => parts.query = state,
    }
    parts
}
