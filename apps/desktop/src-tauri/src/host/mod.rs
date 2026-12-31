//! Least-privilege desktop host IPC boundary, contracts, and ordered events.

pub mod commands;
mod error;
mod policy;
mod protocol;
mod sequencing;
mod state;

pub(crate) use commands::HostCommandInput;
pub use commands::{
    ManagedHost, PartReporter, caller_context_from_parts, guard_plugin, host_close_reply,
    host_retry, host_set_menu, host_snapshot, policy_from_config, serialize_bounded_json_body,
};
pub use error::{HostError, HostErrorCode, HostErrorDetail, parse_error_json};
pub use policy::{
    CallerContext, TrustedOriginPolicy, authorize_caller, csp_disallows_child_frames,
};
pub use protocol::{
    CloseReason, HOST_EVENT_CHANNEL, HOST_EVENT_QUEUE_CAPACITY, HostClosePayload,
    HostCloseReplyRequest, HostEvent, HostEventKind, HostEventPayload, HostMenuPayload, HostParts,
    HostPartsPayload, HostPlatform, HostRetryRequest, HostSessionPayload, HostSetMenuRequest,
    HostSnapshot, HostSnapshotRequest, MAIN_WEBVIEW_LABEL, MAIN_WINDOW_LABEL,
    MAX_ERROR_DETAIL_ENTRIES, MAX_ERROR_DETAIL_KEY_LENGTH, MAX_MENU_LABEL_LENGTH,
    MAX_PAYLOAD_BYTES, MAX_SAFE_WIRE_INT, MenuAction, MenuLabels, Part, PartState,
    REVIEWED_HOST_COMMANDS, REVIEWED_HOST_PERMISSION_IDENTIFIERS,
    REVIEWED_MAIN_CAPABILITY_PERMISSIONS, SessionCancelLoginRequest, SessionLogin, SessionPerson,
    SessionSnapshot, parse_cancel_login_request_json, parse_close_reply_request_json,
    parse_event_json, parse_retry_request_json, parse_session_snapshot_json,
    parse_set_menu_request_json, parse_snapshot_json,
};
pub use sequencing::{Action, HostEventQueue, next_action};
pub use state::{HostDiagnosticEntry, HostRequest, HostResponse, HostState, PartTransition};
