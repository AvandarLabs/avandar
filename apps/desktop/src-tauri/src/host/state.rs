//! Pure desktop host state machine, request dispatcher, and redacted diagnostic log.

use std::collections::VecDeque;

use super::error::{HostError, HostErrorCode};
use super::policy::{CallerContext, TrustedOriginPolicy, authorize_caller};
use super::protocol::{
    CloseReason, HOST_EVENT_QUEUE_CAPACITY, HostClosePayload, HostCloseReplyRequest, HostEvent,
    HostEventPayload, HostMenuPayload, HostParts, HostPlatform, HostRetryRequest,
    HostSetMenuRequest, HostSnapshot, HostSnapshotRequest, MAX_SAFE_WIRE_INT, MenuAction,
    MenuLabels, Part, PartState, ensure_payload_size, parse_close_reply_request_json,
    parse_retry_request_json, parse_set_menu_request_json, parse_strict_json,
};
use super::sequencing::HostEventQueue;

const MAX_DIAGNOSTIC_ENTRIES: usize = 128;

/// Redacted diagnostic record containing only static event labels, enum codes, and numeric counters.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct HostDiagnosticEntry {
    /// Static event identifier.
    pub event: &'static str,
    /// Optional structured error code.
    pub code: Option<HostErrorCode>,
    /// Optional host sequence number.
    pub seq: Option<u64>,
    /// Optional numeric count.
    pub count: Option<u64>,
}

/// Typed host operation request accepted by [`HostState::dispatch`].
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum HostRequest {
    /// Fetch the current ordered snapshot.
    Snapshot,
    /// Retry one failed native subsystem.
    Retry(HostRetryRequest),
    /// Apply localized native menu labels.
    SetMenu(Box<HostSetMenuRequest>),
    /// Reply to a pending close confirmation.
    CloseReply(HostCloseReplyRequest),
    /// Unparsed wire operation name and JSON payload string.
    Raw {
        /// Wire command name.
        operation: String,
        /// Raw JSON payload string.
        payload_json: String,
    },
}

/// Typed host operation response returned by [`HostState::dispatch`].
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum HostResponse {
    /// Ordered readiness snapshot.
    Snapshot(HostSnapshot),
    /// Empty success acknowledgement.
    Ack,
}

type RetryHandler = Box<dyn Fn(Part) -> PartState + Send + Sync>;
type MenuHandler = Box<dyn Fn(&MenuLabels) -> Result<(), HostError> + Send + Sync>;
type CloseReplyHandler = Box<dyn Fn(u64, bool) -> Result<(), HostError> + Send + Sync>;

/// Pure, testable desktop host state machine, dispatcher, and bounded event sequencer.
pub struct HostState {
    parts: HostParts,
    queue: HostEventQueue,
    menu_labels: Option<MenuLabels>,
    pending_close_id: Option<u64>,
    diagnostics: VecDeque<HostDiagnosticEntry>,
    policy: TrustedOriginPolicy,
    retry_handler: Option<RetryHandler>,
    menu_handler: Option<MenuHandler>,
    close_reply_handler: Option<CloseReplyHandler>,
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
    #[must_use]
    pub fn new(parts: HostParts, policy: TrustedOriginPolicy) -> Self {
        Self {
            parts,
            queue: HostEventQueue::with_capacity(HOST_EVENT_QUEUE_CAPACITY),
            menu_labels: None,
            pending_close_id: None,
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
        F: Fn(Part) -> PartState + Send + Sync + 'static,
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

    /// Returns the current ordered readiness snapshot.
    #[must_use]
    pub const fn snapshot(&self) -> HostSnapshot {
        HostSnapshot {
            seq: self.queue.current_seq(),
            platform: HostPlatform::Desktop,
            parts: self.parts,
        }
    }

    /// Transitions one native part's state and enqueues an ordered `parts` event.
    ///
    /// # Errors
    ///
    /// Returns [`HostErrorCode::InternalError`] if the event sequence overflows [`MAX_SAFE_WIRE_INT`].
    pub fn set_part_state(&mut self, part: Part, state: PartState) -> Result<HostEvent, HostError> {
        self.write_part_state(part, state);
        let event = self.queue.push(HostEventPayload::Parts(self.parts))?;
        self.record_diagnostic("part_state_changed", None, Some(event.seq), None);
        Ok(event)
    }

    /// Registers an in-flight close confirmation request and enqueues a `close` event.
    ///
    /// # Errors
    ///
    /// Returns [`HostErrorCode::InvalidPayload`] if `id` is out of wire bounds or
    /// [`HostErrorCode::InternalError`] if sequence numbering overflows.
    pub fn enqueue_close_request(
        &mut self,
        id: u64,
        reason: CloseReason,
    ) -> Result<HostEvent, HostError> {
        if id == 0 || id > MAX_SAFE_WIRE_INT {
            return Err(HostError::invalid_payload());
        }
        self.pending_close_id = Some(id);
        let event = self
            .queue
            .push(HostEventPayload::Close(HostClosePayload { id, reason }))?;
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

    /// Returns a snapshot of bounded, redacted diagnostic records.
    #[must_use]
    pub fn diagnostics(&self) -> Vec<HostDiagnosticEntry> {
        self.diagnostics.iter().copied().collect()
    }

    /// Authorizes `caller` and executes one typed [`HostRequest`].
    ///
    /// # Errors
    ///
    /// Returns a structured [`HostError`] when authorization, parsing, payload size,
    /// or state preconditions fail.
    pub fn dispatch(
        &mut self,
        caller: &CallerContext,
        request: HostRequest,
    ) -> Result<HostResponse, HostError> {
        if let Err(error) = authorize_caller(caller, &self.policy) {
            self.record_diagnostic("caller_denied", Some(error.code), None, None);
            return Err(error);
        }

        match request {
            HostRequest::Snapshot => {
                let snapshot = self.snapshot();
                self.record_diagnostic("host_snapshot", None, Some(snapshot.seq), None);
                Ok(HostResponse::Snapshot(snapshot))
            }
            HostRequest::Retry(retry) => self.handle_retry(retry).map(|_| HostResponse::Ack),
            HostRequest::SetMenu(set_menu) => {
                self.handle_set_menu(*set_menu).map(|()| HostResponse::Ack)
            }
            HostRequest::CloseReply(reply) => {
                self.handle_close_reply(reply).map(|()| HostResponse::Ack)
            }
            HostRequest::Raw {
                operation,
                payload_json,
            } => self.dispatch_raw_authorized(&operation, &payload_json),
        }
    }

    /// Authorizes `caller`, checks byte size, strictly parses `payload_json`, and executes `operation`.
    ///
    /// # Errors
    ///
    /// Returns a structured [`HostError`] with safe scalar details only.
    pub fn dispatch_raw(
        &mut self,
        caller: &CallerContext,
        operation: &str,
        payload_json: &str,
    ) -> Result<HostResponse, HostError> {
        if let Err(error) = authorize_caller(caller, &self.policy) {
            self.record_diagnostic("caller_denied", Some(error.code), None, None);
            return Err(error);
        }
        self.dispatch_raw_authorized(operation, payload_json)
    }

    fn dispatch_raw_authorized(
        &mut self,
        operation: &str,
        payload_json: &str,
    ) -> Result<HostResponse, HostError> {
        if let Err(error) = ensure_payload_size(payload_json.len()) {
            self.record_diagnostic("payload_rejected", Some(error.code), None, None);
            return Err(error);
        }

        match operation {
            "host_snapshot" => {
                let _: HostSnapshotRequest =
                    parse_strict_json(payload_json).inspect_err(|error| {
                        self.record_diagnostic("payload_rejected", Some(error.code), None, None);
                    })?;
                let snapshot = self.snapshot();
                self.record_diagnostic("host_snapshot", None, Some(snapshot.seq), None);
                Ok(HostResponse::Snapshot(snapshot))
            }
            "host_retry" => {
                let request = parse_retry_request_json(payload_json).inspect_err(|error| {
                    self.record_diagnostic("payload_rejected", Some(error.code), None, None);
                })?;
                self.handle_retry(request).map(|_| HostResponse::Ack)
            }
            "host_set_menu" => {
                let request = parse_set_menu_request_json(payload_json).inspect_err(|error| {
                    self.record_diagnostic("payload_rejected", Some(error.code), None, None);
                })?;
                self.handle_set_menu(request).map(|()| HostResponse::Ack)
            }
            "host_close_reply" => {
                let request =
                    parse_close_reply_request_json(payload_json).inspect_err(|error| {
                        self.record_diagnostic("payload_rejected", Some(error.code), None, None);
                    })?;
                self.handle_close_reply(request).map(|()| HostResponse::Ack)
            }
            _ => {
                let error = HostError::unknown_operation();
                self.record_diagnostic("unknown_operation", Some(error.code), None, None);
                Err(error)
            }
        }
    }

    fn handle_retry(&mut self, request: HostRetryRequest) -> Result<HostEvent, HostError> {
        if self.read_part_state(request.part) != PartState::Failed {
            let error = HostError::part_not_retryable();
            self.record_diagnostic("retry_rejected", Some(error.code), None, None);
            return Err(error);
        }
        let next_state = self
            .retry_handler
            .as_ref()
            .map_or(PartState::Starting, |handler| handler(request.part));
        self.write_part_state(request.part, next_state);
        let event = self.queue.push(HostEventPayload::Parts(self.parts))?;
        self.record_diagnostic("host_retry", None, Some(event.seq), None);
        Ok(event)
    }

    fn handle_set_menu(&mut self, request: HostSetMenuRequest) -> Result<(), HostError> {
        if let Err(error) = request.labels.validate() {
            self.record_diagnostic("menu_rejected", Some(error.code), None, None);
            return Err(error);
        }
        if let Some(handler) = &self.menu_handler {
            handler(&request.labels)?;
        }
        self.menu_labels = Some(request.labels);
        self.record_diagnostic("host_set_menu", None, Some(self.queue.current_seq()), None);
        Ok(())
    }

    fn handle_close_reply(&mut self, request: HostCloseReplyRequest) -> Result<(), HostError> {
        if request.id == 0 || request.id > MAX_SAFE_WIRE_INT {
            let error = HostError::invalid_payload();
            self.record_diagnostic("close_reply_rejected", Some(error.code), None, None);
            return Err(error);
        }
        if self.pending_close_id != Some(request.id) {
            let error = HostError::close_reply_unknown();
            self.record_diagnostic("close_reply_rejected", Some(error.code), None, None);
            return Err(error);
        }
        self.pending_close_id = None;
        if let Some(handler) = &self.close_reply_handler {
            handler(request.id, request.allow)?;
        }
        self.record_diagnostic("host_close_reply", None, None, Some(request.id));
        Ok(())
    }

    const fn read_part_state(&self, part: Part) -> PartState {
        match part {
            Part::Session => self.parts.session,
            Part::Database => self.parts.database,
            Part::Query => self.parts.query,
        }
    }

    const fn write_part_state(&mut self, part: Part, state: PartState) {
        match part {
            Part::Session => self.parts.session = state,
            Part::Database => self.parts.database = state,
            Part::Query => self.parts.query = state,
        }
    }

    fn record_diagnostic(
        &mut self,
        event: &'static str,
        code: Option<HostErrorCode>,
        seq: Option<u64>,
        count: Option<u64>,
    ) {
        if self.diagnostics.len() == MAX_DIAGNOSTIC_ENTRIES {
            let _ = self.diagnostics.pop_front();
        }
        self.diagnostics.push_back(HostDiagnosticEntry {
            event,
            code,
            seq,
            count,
        });
    }
}
