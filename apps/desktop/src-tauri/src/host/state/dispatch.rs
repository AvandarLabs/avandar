//! Authorized IPC request dispatch and command handlers for [`HostState`].

use super::super::commands::serialize_bounded_json_body;
use super::super::error::HostError;
use super::super::policy::{CallerContext, authorize_caller};
use super::super::protocol::{
    HostCloseReplyRequest, HostEvent, HostEventPayload, HostPartsPayload, HostRetryRequest,
    HostSetMenuRequest, HostSnapshotRequest, MAX_SAFE_WIRE_INT, PartState, ensure_payload_size,
    parse_cancel_login_request_json, parse_close_reply_request_json, parse_retry_request_json,
    parse_set_menu_request_json, parse_strict_json,
};
use super::types::{HostRequest, HostResponse, PartTransition};
use super::{HostState, with_updated_part};

impl HostState {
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

    /// Authorizes `caller` first, then serializes `body` with a hard byte bound and dispatches.
    ///
    /// # Errors
    ///
    /// Returns caller-denial errors before inspecting `body`, or a structured [`HostError`]
    /// if serialization, size, parsing, or state checks fail.
    pub fn dispatch_invoke_body(
        &mut self,
        caller: &CallerContext,
        operation: &str,
        body: &tauri::ipc::InvokeBody,
    ) -> Result<HostResponse, HostError> {
        if let Err(error) = authorize_caller(caller, &self.policy) {
            self.record_diagnostic("caller_denied", Some(error.code), None, None);
            return Err(error);
        }
        let payload_json = serialize_bounded_json_body(body).inspect_err(|error| {
            self.record_diagnostic("payload_rejected", Some(error.code), None, None);
        })?;
        self.dispatch_raw_authorized(operation, &payload_json)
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
                self.parse_empty_request(payload_json)?;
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
            _ => self.dispatch_session(operation, payload_json),
        }
    }

    /// The operations of the account session, and the answer to an unknown one.
    fn dispatch_session(
        &mut self,
        operation: &str,
        payload_json: &str,
    ) -> Result<HostResponse, HostError> {
        match operation {
            "session_snapshot" => {
                self.parse_empty_request(payload_json)?;
                let snapshot = self.session_snapshot();
                self.record_diagnostic("session_snapshot", None, Some(snapshot.seq), None);
                Ok(HostResponse::Session(snapshot))
            }
            // The session itself does the work of these after the host lock is
            // free.
            "session_sign_out" => {
                self.parse_empty_request(payload_json)?;
                self.record_diagnostic("session_sign_out", None, None, None);
                Ok(HostResponse::Ack)
            }
            "session_start_login" => {
                self.parse_empty_request(payload_json)?;
                self.record_diagnostic("session_start_login", None, None, None);
                Ok(HostResponse::Ack)
            }
            "session_cancel_login" => {
                let request =
                    parse_cancel_login_request_json(payload_json).inspect_err(|error| {
                        self.record_diagnostic("payload_rejected", Some(error.code), None, None);
                    })?;
                self.record_diagnostic("session_cancel_login", None, None, None);
                Ok(HostResponse::CancelLogin(request.id))
            }
            _ => {
                let error = HostError::unknown_operation();
                self.record_diagnostic("unknown_operation", Some(error.code), None, None);
                Err(error)
            }
        }
    }

    fn parse_empty_request(&mut self, payload_json: &str) -> Result<(), HostError> {
        let _: HostSnapshotRequest = parse_strict_json(payload_json).inspect_err(|error| {
            self.record_diagnostic("payload_rejected", Some(error.code), None, None);
        })?;
        Ok(())
    }

    fn handle_retry(&mut self, request: HostRetryRequest) -> Result<HostEvent, HostError> {
        let is_failed = self.read_part_state(request.part) == PartState::Failed;
        let is_retryable = is_failed
            && self
                .part_errors
                .get(&request.part)
                .is_some_and(|error| error.retryable);
        if self.closed || !is_retryable {
            let error = HostError::part_not_retryable_with_failed(is_failed);
            self.record_diagnostic("retry_rejected", Some(error.code), None, None);
            return Err(error);
        }
        if self.background_launcher.is_some() {
            return self.begin_part_launch(request.part, true);
        }
        let transition = self.retry_handler.as_ref().map_or_else(
            || PartTransition::from_state(PartState::Starting),
            |handler| handler(request.part),
        );
        let candidate_parts = with_updated_part(self.parts, request.part, transition.state);
        let mut candidate_errors = self.part_errors.clone();
        if transition.state == PartState::Failed {
            if let Some(error) = transition.error {
                candidate_errors.insert(request.part, error);
            } else {
                candidate_errors.remove(&request.part);
            }
        } else {
            candidate_errors.remove(&request.part);
        }
        let payload = HostPartsPayload::new(candidate_parts, candidate_errors.clone());
        let event = self.queue.push(HostEventPayload::Parts(payload))?;
        self.parts = candidate_parts;
        self.part_errors = candidate_errors;
        self.record_diagnostic("host_retry", None, Some(event.seq), None);
        Ok(event)
    }

    fn handle_set_menu(&mut self, request: HostSetMenuRequest) -> Result<(), HostError> {
        if let Err(error) = request.labels.validate() {
            self.record_diagnostic("menu_rejected", Some(error.code), None, None);
            return Err(error);
        }
        if let Some(handler) = &self.menu_handler
            && let Err(error) = handler(&request.labels)
        {
            self.record_diagnostic("menu_handler_failed", Some(error.code), None, None);
            return Err(error);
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
        if let Some(handler) = &self.close_reply_handler
            && let Err(error) = handler(request.id, request.allow)
        {
            self.record_diagnostic(
                "close_reply_handler_failed",
                Some(error.code),
                None,
                Some(request.id),
            );
            return Err(error);
        }
        self.pending_close_id = None;
        self.pending_close_reemitted_at_seq = None;
        self.record_diagnostic("host_close_reply", None, None, Some(request.id));
        Ok(())
    }
}
