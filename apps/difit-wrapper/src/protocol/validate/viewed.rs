//! `viewed.json` v1: safe path keys, states, content hash forms, timestamps,
//! and sources.

use serde_json::Value;

use super::{Verdict, check_allowed_keys, is_lower_hex, is_timestamp, one_of, run};
use crate::protocol::addressing::is_safe_repo_path;

/// Validate a decoded `viewed.json`.
#[must_use]
pub fn validate_viewed(value: &Value) -> Verdict {
    run(value, |root, errors| {
        check_allowed_keys(root, &["version", "files"], "root", errors);
        let Some(files) = root.get("files").and_then(Value::as_object) else {
            errors.push("root.files: must be an object".to_owned());
            return;
        };
        for (path, entry) in files {
            validate_entry(path, entry, errors);
        }
    })
}

/// `null`, `"deleted"`, or `"sha256:<64 lowercase hex>"`.
#[must_use]
pub fn is_content_hash(value: &Value) -> bool {
    match value {
        Value::Null => true,
        Value::String(text) => {
            text == "deleted"
                || text
                    .strip_prefix("sha256:")
                    .is_some_and(|hex| hex.len() == 64 && is_lower_hex(hex))
        }
        _ => false,
    }
}

fn validate_entry(path: &str, entry: &Value, errors: &mut Vec<String>) {
    let location = format!("files[{path:?}]");
    if !is_safe_repo_path(path) {
        errors.push(format!("{location}: key must be a safe repo-relative path"));
    }
    let Some(object) = entry.as_object() else {
        errors.push(format!("{location}: must be an object"));
        return;
    };
    let allowed = ["state", "contentHash", "updatedAt", "source"];
    check_allowed_keys(object, &allowed, &location, errors);
    if !one_of(object.get("state"), &["VIEWED", "UNVIEWED", "DISMISSED"]) {
        errors.push(format!(
            "{location}.state: must be one of [\"DISMISSED\", \"UNVIEWED\", \"VIEWED\"]"
        ));
    }
    if !object.get("contentHash").is_some_and(is_content_hash) {
        errors.push(format!(
            "{location}.contentHash: must be null, 'deleted', or 'sha256:<64-hex>'"
        ));
    }
    if !is_timestamp(object.get("updatedAt")) {
        errors.push(format!(
            "{location}.updatedAt: must be a valid ISO-8601 timestamp with timezone"
        ));
    }
    if !one_of(object.get("source"), &["local", "github"]) {
        errors.push(format!("{location}.source: must be 'local' or 'github'"));
    }
}
