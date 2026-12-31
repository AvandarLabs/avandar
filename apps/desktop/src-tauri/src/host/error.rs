//! Redacted, machine-readable host IPC error types carrying only safe scalar metadata.

use std::collections::BTreeMap;
use std::fmt;

use serde::de::Error as DeError;
use serde::{Deserialize, Deserializer, Serialize};

use super::protocol::{
    MAX_ERROR_DETAIL_ENTRIES, MAX_ERROR_DETAIL_KEY_LENGTH, ensure_payload_size, parse_strict_json,
};

const MAX_SAFE_WIRE_I64: i64 = 9_007_199_254_740_991;
const MAX_SAFE_WIRE_F64: f64 = 9_007_199_254_740_991.0;

/// Machine-readable error code returned across the desktop host IPC boundary.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HostErrorCode {
    /// Request came from a disallowed or remote origin.
    UnauthorizedOrigin,
    /// Request came from a webview or window other than `main`.
    UnauthorizedWebview,
    /// Request originated from a subframe instead of the top-level main frame.
    SubframeDenied,
    /// Requested operation is not part of the reviewed host allowlist.
    UnknownOperation,
    /// Payload failed strict schema or semantic validation.
    InvalidPayload,
    /// Serialized payload exceeded [`super::MAX_PAYLOAD_BYTES`].
    PayloadTooLarge,
    /// Requested subsystem is not in a retryable failed state.
    PartNotRetryable,
    /// Close reply did not match an active close confirmation request.
    CloseReplyUnknown,
    /// Another process holds this person's storage.
    ProfileInUse,
    /// Local storage cannot currently be accessed.
    StorageUnavailable,
    /// The storage volume has insufficient space.
    InsufficientSpace,
    /// Storage ownership changed. Never reset or delete in response.
    ProfileLeaseLost,
    /// The person must unlock the credential store first.
    CredentialStoreLocked,
    /// The credential store refused this app.
    CredentialAccessDenied,
    /// The build has no complete set of sign-in values.
    SessionNotConfigured,
    /// Internal host state failure.
    InternalError,
}

/// Safe scalar detail value allowed in [`HostError::details`].
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum HostErrorDetail {
    /// Boolean diagnostic flag.
    Boolean(bool),
    /// Exact integer count or bound.
    Integer(i64),
    /// Finite floating-point measurement.
    Number(f64),
}

/// Structured host IPC error containing only safe scalar metadata.
///
/// Raw strings, tokens, SQL text, and filesystem paths are excluded by type.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct HostError {
    /// Stable error classification code.
    pub code: HostErrorCode,
    /// Whether retrying the operation may succeed.
    pub retryable: bool,
    /// Safe scalar diagnostic counts and flags.
    pub details: BTreeMap<String, HostErrorDetail>,
}

impl HostError {
    /// Builds a structured host error with no extra details.
    #[must_use]
    pub const fn simple(code: HostErrorCode, retryable: bool) -> Self {
        Self {
            code,
            retryable,
            details: BTreeMap::new(),
        }
    }

    /// Builds an unauthorized-origin error.
    #[must_use]
    pub const fn unauthorized_origin() -> Self {
        Self::simple(HostErrorCode::UnauthorizedOrigin, false)
    }

    /// Builds an unauthorized-webview error.
    #[must_use]
    pub const fn unauthorized_webview() -> Self {
        Self::simple(HostErrorCode::UnauthorizedWebview, false)
    }

    /// Builds a subframe-denied error.
    #[must_use]
    pub const fn subframe_denied() -> Self {
        Self::simple(HostErrorCode::SubframeDenied, false)
    }

    /// Builds an unknown-operation error.
    #[must_use]
    pub const fn unknown_operation() -> Self {
        Self::simple(HostErrorCode::UnknownOperation, false)
    }

    /// Builds an invalid-payload error without echoing raw caller input.
    #[must_use]
    pub const fn invalid_payload() -> Self {
        Self::simple(HostErrorCode::InvalidPayload, false)
    }

    /// Builds a payload-too-large error reporting only numeric byte counts clamped to safe wire ints.
    #[must_use]
    pub fn payload_too_large(bytes: usize, max_bytes: usize) -> Self {
        let mut details = BTreeMap::new();
        details.insert(
            "bytes".to_owned(),
            HostErrorDetail::Integer(clamp_usize_to_safe_wire_int(bytes)),
        );
        details.insert(
            "max_bytes".to_owned(),
            HostErrorDetail::Integer(clamp_usize_to_safe_wire_int(max_bytes)),
        );
        Self {
            code: HostErrorCode::PayloadTooLarge,
            retryable: false,
            details,
        }
    }

    /// Builds a non-retryable-part error for a part that is not in [`super::PartState::Failed`].
    #[must_use]
    pub fn part_not_retryable() -> Self {
        Self::part_not_retryable_with_failed(false)
    }

    /// Builds a non-retryable-part error recording whether the target part was in
    /// [`super::PartState::Failed`] without a retryable [`HostError`].
    #[must_use]
    pub fn part_not_retryable_with_failed(is_failed: bool) -> Self {
        let mut details = BTreeMap::new();
        details.insert("is_failed".to_owned(), HostErrorDetail::Boolean(is_failed));
        Self {
            code: HostErrorCode::PartNotRetryable,
            retryable: false,
            details,
        }
    }

    /// Builds an unknown-close-reply error.
    #[must_use]
    pub const fn close_reply_unknown() -> Self {
        Self::simple(HostErrorCode::CloseReplyUnknown, false)
    }

    /// Builds a retryable internal error.
    #[must_use]
    pub const fn internal() -> Self {
        Self::simple(HostErrorCode::InternalError, true)
    }
}

impl fmt::Display for HostError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            formatter,
            "host_error(code={:?}, retryable={})",
            self.code, self.retryable
        )
    }
}

impl std::error::Error for HostError {}

impl<'de> Deserialize<'de> for HostError {
    fn deserialize<D>(deserializer: D) -> Result<Self, D::Error>
    where
        D: Deserializer<'de>,
    {
        #[derive(Deserialize)]
        #[serde(deny_unknown_fields)]
        struct RawHostError {
            code: HostErrorCode,
            retryable: bool,
            details: BTreeMap<String, HostErrorDetail>,
        }

        let raw = RawHostError::deserialize(deserializer)?;
        if raw.details.len() > MAX_ERROR_DETAIL_ENTRIES {
            return Err(D::Error::custom("too many error detail entries"));
        }
        for (key, value) in &raw.details {
            if !is_valid_detail_key(key) {
                return Err(D::Error::custom("invalid error detail key"));
            }
            if !is_valid_detail_value(*value) {
                return Err(D::Error::custom("invalid error detail value"));
            }
        }
        Ok(Self {
            code: raw.code,
            retryable: raw.retryable,
            details: raw.details,
        })
    }
}

/// Parses and validates a wire JSON [`HostError`].
///
/// # Errors
///
/// Returns [`HostErrorCode::PayloadTooLarge`] or [`HostErrorCode::InvalidPayload`].
pub fn parse_error_json(raw: &str) -> Result<HostError, HostError> {
    ensure_payload_size(raw.len())?;
    parse_strict_json(raw)
}

fn is_valid_detail_key(key: &str) -> bool {
    let mut bytes = key.bytes();
    let Some(first) = bytes.next() else {
        return false;
    };
    key.len() <= MAX_ERROR_DETAIL_KEY_LENGTH
        && first.is_ascii_lowercase()
        && bytes.all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_')
}

fn clamp_usize_to_safe_wire_int(value: usize) -> i64 {
    i64::try_from(value).map_or(MAX_SAFE_WIRE_I64, |signed| signed.min(MAX_SAFE_WIRE_I64))
}

fn is_valid_detail_value(detail: HostErrorDetail) -> bool {
    match detail {
        HostErrorDetail::Boolean(_) => true,
        HostErrorDetail::Integer(value) => {
            (-MAX_SAFE_WIRE_I64..=MAX_SAFE_WIRE_I64).contains(&value)
        }
        HostErrorDetail::Number(value) => {
            value.is_finite() && (-MAX_SAFE_WIRE_F64..=MAX_SAFE_WIRE_F64).contains(&value)
        }
    }
}
