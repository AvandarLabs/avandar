//! Strict JSON parsers, byte bounds, and safe-integer deserializers for host IPC.

use std::collections::BTreeMap;

use serde::de::Error as DeError;
use serde::{Deserialize, Deserializer};

use super::super::error::HostError;
use super::types::{
    HostCloseReplyRequest, HostEvent, HostEventPayload, HostParts, HostRetryRequest,
    HostSetMenuRequest, HostSnapshot, MAX_MENU_LABEL_LENGTH, MAX_PAYLOAD_BYTES, MAX_SAFE_WIRE_INT,
    Part, PartState,
};

/// Parses and validates a wire JSON [`HostSnapshot`].
///
/// # Errors
///
/// Returns [`crate::host::HostErrorCode::PayloadTooLarge`] or
/// [`crate::host::HostErrorCode::InvalidPayload`].
pub fn parse_snapshot_json(raw: &str) -> Result<HostSnapshot, HostError> {
    ensure_payload_size(raw.len())?;
    let snapshot: HostSnapshot = parse_strict_json(raw)?;
    snapshot.validate()?;
    Ok(snapshot)
}

/// Parses and validates a wire JSON [`HostEvent`].
///
/// # Errors
///
/// Returns [`crate::host::HostErrorCode::PayloadTooLarge`] or
/// [`crate::host::HostErrorCode::InvalidPayload`].
pub fn parse_event_json(raw: &str) -> Result<HostEvent, HostError> {
    ensure_payload_size(raw.len())?;
    let event: HostEvent = parse_strict_json(raw)?;
    if let HostEventPayload::Parts(parts) = &event.payload {
        parts.validate()?;
    }
    Ok(event)
}

/// Parses and validates a wire JSON [`HostRetryRequest`].
///
/// # Errors
///
/// Returns [`crate::host::HostErrorCode::PayloadTooLarge`] or
/// [`crate::host::HostErrorCode::InvalidPayload`].
pub fn parse_retry_request_json(raw: &str) -> Result<HostRetryRequest, HostError> {
    ensure_payload_size(raw.len())?;
    parse_strict_json(raw)
}

/// Parses and validates a wire JSON [`HostSetMenuRequest`].
///
/// # Errors
///
/// Returns [`crate::host::HostErrorCode::PayloadTooLarge`] or
/// [`crate::host::HostErrorCode::InvalidPayload`].
pub fn parse_set_menu_request_json(raw: &str) -> Result<HostSetMenuRequest, HostError> {
    ensure_payload_size(raw.len())?;
    let request: HostSetMenuRequest = parse_strict_json(raw)?;
    request.labels.validate()?;
    Ok(request)
}

/// Parses and validates a wire JSON [`HostCloseReplyRequest`].
///
/// # Errors
///
/// Returns [`crate::host::HostErrorCode::PayloadTooLarge`] or
/// [`crate::host::HostErrorCode::InvalidPayload`].
pub fn parse_close_reply_request_json(raw: &str) -> Result<HostCloseReplyRequest, HostError> {
    ensure_payload_size(raw.len())?;
    parse_strict_json(raw)
}

pub(in crate::host) fn ensure_payload_size(bytes: usize) -> Result<(), HostError> {
    if bytes > MAX_PAYLOAD_BYTES {
        return Err(HostError::payload_too_large(bytes, MAX_PAYLOAD_BYTES));
    }
    Ok(())
}

fn contains_json_array(root: &serde_json::Value) -> bool {
    let mut stack = vec![root];
    while let Some(value) = stack.pop() {
        match value {
            serde_json::Value::Array(_) => return true,
            serde_json::Value::Object(map) => {
                for child in map.values() {
                    stack.push(child);
                }
            }
            serde_json::Value::Null
            | serde_json::Value::Bool(_)
            | serde_json::Value::Number(_)
            | serde_json::Value::String(_) => {}
        }
    }
    false
}

pub(in crate::host) fn parse_strict_json<T>(raw: &str) -> Result<T, HostError>
where
    T: for<'de> Deserialize<'de>,
{
    let value: serde_json::Value =
        serde_json::from_str(raw).map_err(|_| HostError::invalid_payload())?;
    if !value.is_object() || contains_json_array(&value) {
        return Err(HostError::invalid_payload());
    }
    serde_json::from_str(raw).map_err(|_| HostError::invalid_payload())
}

pub(super) fn validate_part_errors(
    parts: HostParts,
    part_errors: &BTreeMap<Part, HostError>,
) -> Result<(), HostError> {
    if part_errors
        .keys()
        .all(|part| parts.state_of(*part) == PartState::Failed)
    {
        Ok(())
    } else {
        Err(HostError::invalid_payload())
    }
}

pub(super) fn is_valid_menu_label(label: &str) -> bool {
    !label.trim().is_empty()
        && label.chars().count() <= MAX_MENU_LABEL_LENGTH
        && !label.chars().any(|character| character.is_ascii_control())
}

pub(super) fn deserialize_non_negative_safe_int<'de, D>(deserializer: D) -> Result<u64, D::Error>
where
    D: Deserializer<'de>,
{
    let value = u64::deserialize(deserializer)?;
    if value > MAX_SAFE_WIRE_INT {
        return Err(D::Error::custom("integer exceeds MAX_SAFE_WIRE_INT"));
    }
    Ok(value)
}

pub(super) fn deserialize_positive_safe_int<'de, D>(deserializer: D) -> Result<u64, D::Error>
where
    D: Deserializer<'de>,
{
    let value = deserialize_non_negative_safe_int(deserializer)?;
    if value == 0 {
        return Err(D::Error::custom("integer must be at least 1"));
    }
    Ok(value)
}
