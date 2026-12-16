//! Review protocol v1 validation over decoded JSON. Diagnostics use the
//! reference helper's wording, so the shared invalid fixtures fail with the
//! same expected substrings in every implementation.

pub mod guide;
pub mod threads;
pub mod viewed;

use serde_json::{Map, Value};

use super::addressing::is_safe_repo_path;
use super::timestamp::is_rfc3339_with_tz;

pub use guide::validate_guide;
pub use threads::validate_threads;
pub use viewed::validate_viewed;

/// The outcome of validating one document.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Verdict {
    /// Version 1 and every invariant holds.
    Valid,
    /// A version above 1: readable by a newer tool, never written by this one.
    Newer(String),
    /// Corrupt: a missing or lower version, a bad shape, or a broken invariant.
    Invalid(Vec<String>),
}

impl Verdict {
    /// Every diagnostic joined with `; `, or `None` when valid.
    #[must_use]
    pub fn describe(&self) -> Option<String> {
        match self {
            Self::Valid => None,
            Self::Newer(message) => Some(message.clone()),
            Self::Invalid(errors) => Some(errors.join("; ")),
        }
    }
}

/// Check the envelope (`version == 1`), then run `rules` over the object.
pub fn run(value: &Value, rules: impl FnOnce(&Map<String, Value>, &mut Vec<String>)) -> Verdict {
    let Some(object) = value.as_object() else {
        return Verdict::Invalid(vec!["top-level value must be a JSON object".to_owned()]);
    };
    let version = object.get("version").and_then(|version| {
        version
            .as_i64()
            .map(i128::from)
            .or_else(|| version.as_u64().map(i128::from))
    });
    match version {
        None => Verdict::Invalid(vec![
            "missing or non-integer 'version' field (expected 1)".to_owned(),
        ]),
        Some(newer) if newer > 1 => Verdict::Newer(format!(
            "file uses format version {newer}, but this tool supports up to version 1 (upgrade before writing)"
        )),
        Some(older) if older < 1 => Verdict::Invalid(vec![format!(
            "unsupported format version {older} (expected 1)"
        )]),
        Some(_) => {
            let mut errors = Vec::new();
            rules(object, &mut errors);
            if errors.is_empty() {
                Verdict::Valid
            } else {
                Verdict::Invalid(errors)
            }
        }
    }
}

/// Report every key of `object` outside `allowed`, in sorted order.
pub fn check_allowed_keys(
    object: &Map<String, Value>,
    allowed: &[&str],
    location: &str,
    errors: &mut Vec<String>,
) {
    for key in object.keys().filter(|key| !allowed.contains(&key.as_str())) {
        errors.push(format!("{location}: unknown field '{key}'"));
    }
}

/// An integer of at least 1 (never a boolean or float).
#[must_use]
pub fn is_positive_int(value: Option<&Value>) -> bool {
    value
        .and_then(Value::as_u64)
        .is_some_and(|number| number >= 1)
}

/// A string with at least one non-whitespace character.
#[must_use]
pub fn is_nonempty_str(value: Option<&Value>) -> bool {
    value
        .and_then(Value::as_str)
        .is_some_and(|text| !text.trim().is_empty())
}

/// An RFC 3339 timestamp with a zone.
#[must_use]
pub fn is_timestamp(value: Option<&Value>) -> bool {
    value
        .and_then(Value::as_str)
        .is_some_and(is_rfc3339_with_tz)
}

/// A safe repo-relative path string.
#[must_use]
pub fn is_safe_path_value(value: Option<&Value>) -> bool {
    value.and_then(Value::as_str).is_some_and(is_safe_repo_path)
}

/// A string that is one of `allowed`.
#[must_use]
pub fn one_of(value: Option<&Value>, allowed: &[&str]) -> bool {
    value
        .and_then(Value::as_str)
        .is_some_and(|text| allowed.contains(&text))
}

/// A missing key or an explicit `null`.
#[must_use]
pub fn is_absent_or_null(value: Option<&Value>) -> bool {
    value.is_none_or(Value::is_null)
}

/// 40 or 64 lowercase hex digits.
#[must_use]
pub fn is_commit_oid(text: &str) -> bool {
    matches!(text.len(), 40 | 64) && is_lower_hex(text)
}

/// Only `0-9` and `a-f`.
#[must_use]
pub fn is_lower_hex(text: &str) -> bool {
    text.bytes()
        .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}
