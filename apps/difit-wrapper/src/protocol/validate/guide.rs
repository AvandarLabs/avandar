//! `guide.json` v1: comparison, timestamp, unique group numbers, and unique
//! safe file paths across every group.

use std::collections::HashSet;

use serde_json::{Map, Value};

use super::{
    Verdict, check_allowed_keys, is_absent_or_null, is_nonempty_str, is_positive_int,
    is_safe_path_value, is_timestamp, run,
};

#[derive(Default)]
struct Seen {
    numbers: HashSet<u64>,
    paths: HashSet<String>,
}

/// Validate a decoded `guide.json`.
#[must_use]
pub fn validate_guide(value: &Value) -> Verdict {
    run(value, |root, errors| {
        let allowed = ["version", "comparison", "generatedAt", "groups"];
        check_allowed_keys(root, &allowed, "root", errors);
        if !is_nonempty_str(root.get("comparison")) {
            errors.push("root.comparison: must be a non-empty string".to_owned());
        }
        if !is_timestamp(root.get("generatedAt")) {
            errors.push(
                "root.generatedAt: must be a valid ISO-8601 timestamp with timezone".to_owned(),
            );
        }
        let Some(groups) = root.get("groups").and_then(Value::as_array) else {
            errors.push("root.groups: must be an array".to_owned());
            return;
        };
        let mut seen = Seen::default();
        for (index, group) in groups.iter().enumerate() {
            validate_group(group, &format!("groups[{index}]"), &mut seen, errors);
        }
    })
}

fn validate_group(group: &Value, location: &str, seen: &mut Seen, errors: &mut Vec<String>) {
    let Some(object) = group.as_object() else {
        errors.push(format!("{location}: must be an object"));
        return;
    };
    let allowed = ["n", "kind", "ticket", "name", "orient", "files"];
    check_allowed_keys(object, &allowed, location, errors);
    check_group_number(object, location, seen, errors);
    validate_group_text(object, location, errors);
    let Some(files) = object.get("files").and_then(Value::as_array) else {
        errors.push(format!("{location}.files: must be an array"));
        return;
    };
    for (index, entry) in files.iter().enumerate() {
        validate_file(entry, &format!("{location}.files[{index}]"), seen, errors);
    }
}

fn check_group_number(
    object: &Map<String, Value>,
    location: &str,
    seen: &mut Seen,
    errors: &mut Vec<String>,
) {
    let number = object.get("n");
    if !is_positive_int(number) {
        errors.push(format!("{location}.n: must be a positive integer"));
        return;
    }
    let number = number.and_then(Value::as_u64).unwrap_or_default();
    if !seen.numbers.insert(number) {
        errors.push(format!("{location}.n: duplicate group number {number}"));
    }
}

fn validate_group_text(object: &Map<String, Value>, location: &str, errors: &mut Vec<String>) {
    if !is_nonempty_str(object.get("kind")) {
        errors.push(format!("{location}.kind: must be a non-empty string"));
    }
    let ticket = object.get("ticket");
    if !is_absent_or_null(ticket) && !is_nonempty_str(ticket) {
        errors.push(format!(
            "{location}.ticket: must be null or a non-empty string"
        ));
    }
    if !is_nonempty_str(object.get("name")) {
        errors.push(format!("{location}.name: must be a non-empty string"));
    }
    if !object.get("orient").is_some_and(Value::is_string) {
        errors.push(format!("{location}.orient: must be a string"));
    }
}

fn validate_file(entry: &Value, location: &str, seen: &mut Seen, errors: &mut Vec<String>) {
    let Some(object) = entry.as_object() else {
        errors.push(format!("{location}: must be an object"));
        return;
    };
    check_allowed_keys(object, &["path", "tag"], location, errors);
    let path = object.get("path");
    if !is_safe_path_value(path) {
        errors.push(format!(
            "{location}.path: must be a safe repo-relative path"
        ));
    } else if let Some(text) = path.and_then(Value::as_str)
        && !seen.paths.insert(text.to_owned())
    {
        errors.push(format!("{location}.path: duplicate file path '{text}'"));
    }
    if !object.get("tag").is_some_and(Value::is_string) {
        errors.push(format!("{location}.tag: must be a string"));
    }
}
