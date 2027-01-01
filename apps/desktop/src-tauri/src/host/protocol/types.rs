//! Wire protocol constants, data types, and strict serde envelopes for the desktop host.

use std::collections::BTreeMap;

use serde::de::Error as DeError;
use serde::{Deserialize, Deserializer, Serialize, Serializer};

use super::super::error::HostError;
use super::session::HostSessionPayload;
use super::validation::{
    deserialize_non_negative_safe_int, deserialize_positive_safe_int, is_valid_menu_label,
    validate_part_errors,
};

/// Label of the sole trusted application window.
pub const MAIN_WINDOW_LABEL: &str = "main";

/// Label of the sole trusted application webview.
pub const MAIN_WEBVIEW_LABEL: &str = "main";

/// Event channel carrying ordered [`HostEvent`] envelopes to the main webview.
pub const HOST_EVENT_CHANNEL: &str = "host:event";

/// Largest integer represented exactly across JavaScript and Rust JSON wire payloads.
pub const MAX_SAFE_WIRE_INT: u64 = 9_007_199_254_740_991;

/// Maximum serialized UTF-8 byte length accepted for any host IPC message.
pub const MAX_PAYLOAD_BYTES: usize = 16_384;

/// Maximum Unicode scalar value count permitted for a single menu label.
pub const MAX_MENU_LABEL_LENGTH: usize = 128;

/// Maximum number of scalar entries allowed inside [`HostError::details`].
pub const MAX_ERROR_DETAIL_ENTRIES: usize = 8;

/// Maximum identifier length for a key inside [`HostError::details`].
pub const MAX_ERROR_DETAIL_KEY_LENGTH: usize = 32;

/// Default upper bound on retained unread host events.
pub const HOST_EVENT_QUEUE_CAPACITY: usize = 64;

/// Exact reviewed list of Tauri commands exposed by the desktop host.
pub const REVIEWED_HOST_COMMANDS: [&str; 8] = [
    "host_snapshot",
    "host_retry",
    "host_set_menu",
    "host_close_reply",
    "session_snapshot",
    "session_sign_out",
    "session_start_login",
    "session_cancel_login",
];

/// Exact reviewed list of custom permission identifiers in `permissions/host.toml`.
pub const REVIEWED_HOST_PERMISSION_IDENTIFIERS: [&str; 8] = [
    "host-snapshot",
    "host-retry",
    "host-set-menu",
    "host-close-reply",
    "session-snapshot",
    "session-sign-out",
    "session-start-login",
    "session-cancel-login",
];

/// Exact reviewed list of permissions granted in `capabilities/main.json`.
pub const REVIEWED_MAIN_CAPABILITY_PERMISSIONS: [&str; 12] = [
    "core:event:allow-listen",
    "core:event:allow-unlisten",
    "core:window:allow-start-dragging",
    "core:window:allow-internal-toggle-maximize",
    "host-snapshot",
    "host-retry",
    "host-set-menu",
    "host-close-reply",
    "session-snapshot",
    "session-sign-out",
    "session-start-login",
    "session-cancel-login",
];

/// Platform identifier embedded in [`HostSnapshot`].
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HostPlatform {
    /// Bundled desktop Tauri host.
    #[default]
    Desktop,
}

/// Native desktop subsystem whose startup readiness is reported to the UI.
#[derive(Clone, Copy, Debug, Eq, Ord, PartialEq, PartialOrd, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Part {
    /// Native session and credential store subsystem.
    Session,
    /// Local profile database subsystem.
    Database,
    /// Confined native analytics query subsystem.
    Query,
}

/// Lifecycle state reported for a single native desktop subsystem.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PartState {
    /// Subsystem is starting or retrying.
    Starting,
    /// Subsystem initialized and is ready for use.
    Ready,
    /// Subsystem failed to initialize; retry is safe only with a retryable [`HostError`].
    Failed,
    /// Subsystem is not active yet.
    #[default]
    Inactive,
}

/// Readiness map covering all native desktop subsystems.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct HostParts {
    /// Session subsystem state.
    pub session: PartState,
    /// Database subsystem state.
    pub database: PartState,
    /// Query engine subsystem state.
    pub query: PartState,
}

impl HostParts {
    /// Returns the recorded [`PartState`] for `part`.
    #[must_use]
    pub const fn state_of(self, part: Part) -> PartState {
        match part {
            Part::Session => self.session,
            Part::Database => self.database,
            Part::Query => self.query,
        }
    }
}

/// Ordered readiness snapshot returned by `host_snapshot`.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct HostSnapshot {
    /// Monotonic sequence number corresponding to this snapshot.
    #[serde(deserialize_with = "deserialize_non_negative_safe_int")]
    pub seq: u64,
    /// Fixed desktop platform tag.
    pub platform: HostPlatform,
    /// Current state of every native subsystem.
    pub parts: HostParts,
    /// Optional typed errors explaining failed subsystems.
    #[serde(
        default,
        rename = "partErrors",
        skip_serializing_if = "BTreeMap::is_empty"
    )]
    pub part_errors: BTreeMap<Part, HostError>,
}

impl HostSnapshot {
    /// Validates that every `part_errors` entry belongs to a failed subsystem.
    ///
    /// # Errors
    ///
    /// Returns [`crate::host::HostErrorCode::InvalidPayload`] if a non-failed subsystem
    /// carries an error entry.
    pub fn validate(&self) -> Result<(), HostError> {
        validate_part_errors(self.parts, &self.part_errors)
    }
}

/// Payload for a host `parts` readiness update event.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct HostPartsPayload {
    /// Session subsystem state.
    pub session: PartState,
    /// Database subsystem state.
    pub database: PartState,
    /// Query engine subsystem state.
    pub query: PartState,
    /// Optional typed errors explaining failed subsystems.
    #[serde(
        default,
        rename = "partErrors",
        skip_serializing_if = "BTreeMap::is_empty"
    )]
    pub part_errors: BTreeMap<Part, HostError>,
}

impl HostPartsPayload {
    /// Builds a `parts` event payload from subsystem states and optional typed errors.
    #[must_use]
    pub const fn new(parts: HostParts, part_errors: BTreeMap<Part, HostError>) -> Self {
        Self {
            session: parts.session,
            database: parts.database,
            query: parts.query,
            part_errors,
        }
    }

    /// Returns the flat [`HostParts`] view without per-part errors.
    #[must_use]
    pub const fn parts(&self) -> HostParts {
        HostParts {
            session: self.session,
            database: self.database,
            query: self.query,
        }
    }

    /// Validates that every `part_errors` entry belongs to a failed subsystem.
    ///
    /// # Errors
    ///
    /// Returns [`crate::host::HostErrorCode::InvalidPayload`] if a non-failed subsystem
    /// carries an error entry.
    pub fn validate(&self) -> Result<(), HostError> {
        validate_part_errors(self.parts(), &self.part_errors)
    }
}

/// Reason a close confirmation was requested.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CloseReason {
    /// Main window close button or menu item.
    Window,
    /// Application quit request.
    Quit,
    /// Application restart request.
    Restart,
    /// Application update restart request.
    Update,
}

/// Native menu action dispatched from Rust to the renderer.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MenuAction {
    /// Open the About surface.
    About,
}

/// Fixed localized labels applied to the native desktop menu bar.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MenuLabels {
    /// Top-level application menu title.
    pub app: String,
    /// Top-level File menu title.
    pub file: String,
    /// Top-level Edit menu title.
    pub edit: String,
    /// Top-level Window menu title.
    pub window: String,
    /// Top-level Help menu title.
    pub help: String,
    /// About menu item label.
    pub about: String,
    /// Close Window menu item label.
    pub close: String,
    /// Quit menu item label.
    pub quit: String,
    /// Undo menu item label.
    pub undo: String,
    /// Redo menu item label.
    pub redo: String,
    /// Cut menu item label.
    pub cut: String,
    /// Copy menu item label.
    pub copy: String,
    /// Paste menu item label.
    pub paste: String,
    /// Select All menu item label.
    pub select_all: String,
    /// Minimize menu item label.
    pub minimize: String,
    /// Zoom menu item label.
    pub zoom: String,
}

impl MenuLabels {
    /// Validates every localized label against length and control-character limits.
    ///
    /// # Errors
    ///
    /// Returns [`crate::host::HostErrorCode::InvalidPayload`] if any label is blank, too long,
    /// or contains an ASCII control character.
    pub fn validate(&self) -> Result<(), HostError> {
        let all_labels = [
            &self.app,
            &self.file,
            &self.edit,
            &self.window,
            &self.help,
            &self.about,
            &self.close,
            &self.quit,
            &self.undo,
            &self.redo,
            &self.cut,
            &self.copy,
            &self.paste,
            &self.select_all,
            &self.minimize,
            &self.zoom,
        ];
        if all_labels
            .into_iter()
            .all(|label| is_valid_menu_label(label.as_str()))
        {
            Ok(())
        } else {
            Err(HostError::invalid_payload())
        }
    }
}

/// Payload for a host close-confirmation event.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct HostClosePayload {
    /// Positive numeric identifier echoed back in `host_close_reply`.
    #[serde(deserialize_with = "deserialize_positive_safe_int")]
    pub id: u64,
    /// Trigger that initiated the close request.
    pub reason: CloseReason,
}

/// Payload for a host menu-action event.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct HostMenuPayload {
    /// Selected menu action identifier.
    pub action: MenuAction,
}

/// Wire discriminator tag for [`HostEvent`].
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HostEventKind {
    /// Subsystem readiness update.
    Parts,
    /// Close confirmation request.
    Close,
    /// Native menu action.
    Menu,
    /// Change of the session.
    Session,
}

/// Per-kind validated payload carried inside [`HostEvent`].
#[derive(Clone, Debug, PartialEq)]
pub enum HostEventPayload {
    /// Full subsystem readiness map with optional typed part errors.
    Parts(HostPartsPayload),
    /// Close confirmation request.
    Close(HostClosePayload),
    /// Menu action trigger.
    Menu(HostMenuPayload),
    /// New state of the session, without the person.
    Session(HostSessionPayload),
}

impl HostEventPayload {
    /// Returns the wire discriminator matching this payload variant.
    #[must_use]
    pub const fn kind(&self) -> HostEventKind {
        match self {
            Self::Parts(_) => HostEventKind::Parts,
            Self::Close(_) => HostEventKind::Close,
            Self::Menu(_) => HostEventKind::Menu,
            Self::Session(_) => HostEventKind::Session,
        }
    }
}

/// Ordered event emitted from the desktop host to the main window.
#[derive(Clone, Debug, PartialEq)]
pub struct HostEvent {
    /// Strictly positive, monotonically increasing event sequence number.
    pub seq: u64,
    /// Validated per-kind payload.
    pub payload: HostEventPayload,
}

impl Serialize for HostEvent {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        #[derive(Serialize)]
        struct WireEvent<'a, T> {
            seq: u64,
            kind: HostEventKind,
            payload: &'a T,
        }

        match &self.payload {
            HostEventPayload::Parts(parts) => WireEvent {
                seq: self.seq,
                kind: HostEventKind::Parts,
                payload: parts,
            }
            .serialize(serializer),
            HostEventPayload::Close(close) => WireEvent {
                seq: self.seq,
                kind: HostEventKind::Close,
                payload: close,
            }
            .serialize(serializer),
            HostEventPayload::Menu(menu) => WireEvent {
                seq: self.seq,
                kind: HostEventKind::Menu,
                payload: menu,
            }
            .serialize(serializer),
            HostEventPayload::Session(session) => WireEvent {
                seq: self.seq,
                kind: HostEventKind::Session,
                payload: session,
            }
            .serialize(serializer),
        }
    }
}

impl<'de> Deserialize<'de> for HostEvent {
    fn deserialize<D>(deserializer: D) -> Result<Self, D::Error>
    where
        D: Deserializer<'de>,
    {
        #[derive(Deserialize)]
        #[serde(deny_unknown_fields)]
        struct RawWireEvent {
            #[serde(deserialize_with = "deserialize_positive_safe_int")]
            seq: u64,
            kind: HostEventKind,
            payload: serde_json::Value,
        }

        let raw = RawWireEvent::deserialize(deserializer)?;
        let payload = match raw.kind {
            HostEventKind::Parts => HostEventPayload::Parts(
                serde_json::from_value(raw.payload).map_err(D::Error::custom)?,
            ),
            HostEventKind::Close => HostEventPayload::Close(
                serde_json::from_value(raw.payload).map_err(D::Error::custom)?,
            ),
            HostEventKind::Menu => HostEventPayload::Menu(
                serde_json::from_value(raw.payload).map_err(D::Error::custom)?,
            ),
            HostEventKind::Session => HostEventPayload::Session(
                serde_json::from_value(raw.payload).map_err(D::Error::custom)?,
            ),
        };
        Ok(Self {
            seq: raw.seq,
            payload,
        })
    }
}

/// Empty request envelope accepted by `host_snapshot`, `session_snapshot`,
/// `session_sign_out` and `session_start_login`.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct HostSnapshotRequest {}

/// Request envelope accepted by `host_retry`.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct HostRetryRequest {
    /// Subsystem to retry.
    pub part: Part,
}

/// Request envelope accepted by `host_set_menu`.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct HostSetMenuRequest {
    /// Complete localized menu label table.
    pub labels: MenuLabels,
}

/// Request envelope accepted by `host_close_reply`.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct HostCloseReplyRequest {
    /// Pending close confirmation identifier.
    #[serde(deserialize_with = "deserialize_positive_safe_int")]
    pub id: u64,
    /// Whether the renderer permits closing.
    pub allow: bool,
}
