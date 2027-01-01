//! Strict wire protocol contracts, bounds, and JSON parsers for the desktop host.

mod session;
mod types;
mod validation;

pub use session::{
    HostSessionPayload, SessionCancelLoginRequest, SessionLogin, SessionPerson, SessionSnapshot,
    parse_cancel_login_request_json, parse_session_snapshot_json,
};
pub use types::{
    CloseReason, HOST_EVENT_CHANNEL, HOST_EVENT_QUEUE_CAPACITY, HostClosePayload,
    HostCloseReplyRequest, HostEvent, HostEventKind, HostEventPayload, HostMenuPayload, HostParts,
    HostPartsPayload, HostPlatform, HostRetryRequest, HostSetMenuRequest, HostSnapshot,
    HostSnapshotRequest, MAIN_WEBVIEW_LABEL, MAIN_WINDOW_LABEL, MAX_ERROR_DETAIL_ENTRIES,
    MAX_ERROR_DETAIL_KEY_LENGTH, MAX_MENU_LABEL_LENGTH, MAX_PAYLOAD_BYTES, MAX_SAFE_WIRE_INT,
    MenuAction, MenuLabels, Part, PartState, REVIEWED_HOST_COMMANDS,
    REVIEWED_HOST_PERMISSION_IDENTIFIERS, REVIEWED_MAIN_CAPABILITY_PERMISSIONS,
};
pub(super) use validation::{ensure_payload_size, parse_strict_json};
pub use validation::{
    parse_close_reply_request_json, parse_event_json, parse_retry_request_json,
    parse_set_menu_request_json, parse_snapshot_json,
};
