//! `threads.json` v1: closed shapes, unique thread ids, globally unique
//! message ids, anchor bounds per kind, safe paths, and timestamps.

use std::collections::HashSet;

use serde_json::{Map, Value};

use super::{
    Verdict, check_allowed_keys, is_absent_or_null, is_commit_oid, is_nonempty_str,
    is_positive_int, is_safe_path_value, is_timestamp, one_of, run,
};

const ANCHOR_KINDS: [&str; 4] = ["line", "range", "file", "diff"];
const CATEGORIES: [&str; 3] = ["comment", "explainer", "finding"];
const SEVERITIES: [&str; 5] = ["critical", "high", "low", "medium", "nit"];

#[derive(Default)]
struct Seen {
    threads: HashSet<String>,
    messages: HashSet<String>,
}

/// Validate a decoded `threads.json`.
#[must_use]
pub fn validate_threads(value: &Value) -> Verdict {
    run(value, |root, errors| {
        check_allowed_keys(root, &["version", "threads"], "root", errors);
        let Some(threads) = root.get("threads").and_then(Value::as_array) else {
            errors.push("root.threads: must be an array".to_owned());
            return;
        };
        let mut seen = Seen::default();
        for (index, thread) in threads.iter().enumerate() {
            validate_thread(thread, &format!("threads[{index}]"), &mut seen, errors);
        }
    })
}

fn validate_thread(thread: &Value, location: &str, seen: &mut Seen, errors: &mut Vec<String>) {
    let Some(object) = thread.as_object() else {
        errors.push(format!("{location}: must be an object"));
        return;
    };
    let allowed = [
        "id", "anchor", "state", "outdated", "category", "severity", "messages",
    ];
    check_allowed_keys(object, &allowed, location, errors);
    check_unique_id(
        object.get("id"),
        "thread",
        location,
        &mut seen.threads,
        errors,
    );
    validate_anchor(object.get("anchor"), location, errors);
    validate_thread_fields(object, location, errors);
    let Some(messages) = object
        .get("messages")
        .and_then(Value::as_array)
        .filter(|messages| !messages.is_empty())
    else {
        errors.push(format!("{location}.messages: must be a non-empty array"));
        return;
    };
    for (index, message) in messages.iter().enumerate() {
        let message_location = format!("{location}.messages[{index}]");
        validate_message(message, &message_location, &mut seen.messages, errors);
    }
}

fn validate_thread_fields(object: &Map<String, Value>, location: &str, errors: &mut Vec<String>) {
    if !one_of(object.get("state"), &["open", "resolved"]) {
        errors.push(format!("{location}.state: must be 'open' or 'resolved'"));
    }
    if !matches!(object.get("outdated"), Some(Value::Bool(_))) {
        errors.push(format!("{location}.outdated: must be a boolean"));
    }
    if !one_of(object.get("category"), &CATEGORIES) {
        errors.push(format!(
            "{location}.category: must be one of {CATEGORIES:?}"
        ));
    }
    let severity = object.get("severity");
    if !is_absent_or_null(severity) && !one_of(severity, &SEVERITIES) {
        errors.push(format!(
            "{location}.severity: must be null or one of {SEVERITIES:?}"
        ));
    }
}

fn check_unique_id(
    id: Option<&Value>,
    noun: &str,
    location: &str,
    seen: &mut HashSet<String>,
    errors: &mut Vec<String>,
) {
    match id
        .and_then(Value::as_str)
        .filter(|text| !text.trim().is_empty())
    {
        None => errors.push(format!("{location}.id: must be a non-empty string")),
        Some(text) if !seen.insert(text.to_owned()) => {
            errors.push(format!("{location}.id: duplicate {noun} id '{text}'"));
        }
        Some(_) => {}
    }
}

fn validate_anchor(anchor: Option<&Value>, location: &str, errors: &mut Vec<String>) {
    let anchor_location = format!("{location}.anchor");
    let Some(object) = anchor.and_then(Value::as_object) else {
        errors.push(format!("{anchor_location}: must be an object"));
        return;
    };
    let allowed = ["kind", "file", "side", "start", "end", "commit", "snapshot"];
    check_allowed_keys(object, &allowed, &anchor_location, errors);
    let Some(kind) = object
        .get("kind")
        .and_then(Value::as_str)
        .filter(|kind| ANCHOR_KINDS.contains(kind))
    else {
        errors.push(format!(
            "{anchor_location}.kind: must be one of {ANCHOR_KINDS:?}"
        ));
        return;
    };
    if !one_of(object.get("side"), &["LEFT", "RIGHT"]) {
        errors.push(format!("{anchor_location}.side: must be 'LEFT' or 'RIGHT'"));
    }
    let commit = object.get("commit");
    if !is_absent_or_null(commit) && !commit.and_then(Value::as_str).is_some_and(is_commit_oid) {
        errors.push(format!(
            "{anchor_location}.commit: must be null or 40/64 lowercase hex chars"
        ));
    }
    let snapshot = object.get("snapshot");
    if !is_absent_or_null(snapshot) && !snapshot.is_some_and(Value::is_string) {
        errors.push(format!(
            "{anchor_location}.snapshot: must be null or string"
        ));
    }
    validate_bounds(object, kind, &anchor_location, errors);
}

fn validate_bounds(
    object: &Map<String, Value>,
    kind: &str,
    location: &str,
    errors: &mut Vec<String>,
) {
    let file = object.get("file");
    if kind == "diff" {
        if !is_absent_or_null(file) {
            errors.push(format!("{location}.file: must be null for 'diff' anchor"));
        }
    } else if !is_safe_path_value(file) {
        errors.push(format!(
            "{location}.file: must be a safe repo-relative path"
        ));
    }
    let (start, end) = (object.get("start"), object.get("end"));
    if kind == "file" || kind == "diff" {
        if !is_absent_or_null(start) || !is_absent_or_null(end) {
            errors.push(format!(
                "{location}: start and end must be null for '{kind}' anchor"
            ));
        }
        return;
    }
    if !is_positive_int(start) || !is_positive_int(end) {
        errors.push(format!(
            "{location}: start and end must be positive integers for '{kind}'"
        ));
        return;
    }
    let start = start.and_then(Value::as_u64).unwrap_or_default();
    let end = end.and_then(Value::as_u64).unwrap_or_default();
    if kind == "line" && end != start {
        errors.push(format!(
            "{location}.end: must equal start ({start}) for 'line' anchor"
        ));
    }
    if kind == "range" && start >= end {
        errors.push(format!(
            "{location}.start: must be strictly less than end for 'range' anchor"
        ));
    }
}

fn validate_message(
    message: &Value,
    location: &str,
    seen: &mut HashSet<String>,
    errors: &mut Vec<String>,
) {
    let Some(object) = message.as_object() else {
        errors.push(format!("{location}: must be an object"));
        return;
    };
    let allowed = [
        "id",
        "author",
        "authorRole",
        "body",
        "createdAt",
        "updatedAt",
    ];
    check_allowed_keys(object, &allowed, location, errors);
    check_unique_id(object.get("id"), "message", location, seen, errors);
    if !is_nonempty_str(object.get("author")) {
        errors.push(format!("{location}.author: must be a non-empty string"));
    }
    if !one_of(object.get("authorRole"), &["human", "agent"]) {
        errors.push(format!("{location}.authorRole: must be 'human' or 'agent'"));
    }
    if !is_nonempty_str(object.get("body")) {
        errors.push(format!("{location}.body: must be a non-empty string"));
    }
    for field in ["createdAt", "updatedAt"] {
        if !is_timestamp(object.get(field)) {
            errors.push(format!(
                "{location}.{field}: must be a valid ISO-8601 timestamp with timezone"
            ));
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn doc(thread: &Value) -> Value {
        json!({"version": 1, "threads": [thread]})
    }

    fn thread_with(anchor: &Value) -> Value {
        json!({"id": "t", "anchor": anchor, "state": "open", "outdated": false,
               "category": "comment", "messages": [{"id": "m", "author": "a",
               "authorRole": "human", "body": "b", "createdAt": "2026-12-06T12:00:00Z",
               "updatedAt": "2026-12-06T12:00:00Z"}]})
    }

    #[test]
    fn a_whitespace_body_and_a_bad_commit_are_invalid() {
        let mut thread = thread_with(&json!({"kind": "line", "file": "a.rs", "side": "RIGHT",
            "start": 1, "end": 1, "commit": "ABC"}));
        thread["messages"][0]["body"] = json!("   ");
        let described = validate_threads(&doc(&thread)).describe().unwrap();
        assert!(described.contains("body"), "{described}");
        assert!(described.contains("commit"), "{described}");
    }

    #[test]
    fn a_message_id_repeated_across_threads_is_a_duplicate() {
        let first = thread_with(&json!({"kind": "diff", "side": "RIGHT"}));
        let mut second = first.clone();
        second["id"] = json!("t2");
        let value = json!({"version": 1, "threads": [first, second]});
        assert!(
            validate_threads(&value)
                .describe()
                .unwrap()
                .contains("duplicate message id")
        );
    }

    #[test]
    fn version_zero_is_invalid_and_version_two_is_newer() {
        let mut value = json!({"version": 0, "threads": []});
        assert!(matches!(validate_threads(&value), Verdict::Invalid(_)));
        value["version"] = json!(2);
        assert!(matches!(validate_threads(&value), Verdict::Newer(_)));
    }
}
