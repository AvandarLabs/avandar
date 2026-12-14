//! Attach hashes from the full diff before the proxy narrows the frame's files.

use serde_json::Value;
use sha2::{Digest, Sha256};

/// Add difit's v1 Viewed hashes to the response consumed by the requesting frame.
pub(super) fn include_file_hashes(body: Vec<u8>) -> Vec<u8> {
    let Ok(mut diff) = serde_json::from_slice::<Value>(&body) else {
        return body;
    };
    let Some(files) = diff["files"].as_array() else {
        return body;
    };
    let projection: Vec<_> = files.iter().filter_map(file_hash).collect();
    diff["difViewedProjection"] = serde_json::json!(projection);
    serde_json::to_vec(&diff).unwrap_or(body)
}

fn file_hash(file: &Value) -> Option<(&str, String)> {
    let path = file["path"].as_str()?;
    let status = file["status"].as_str()?;
    let mut hash = Sha256::new();
    hash.update(path);
    hash.update("\n");
    hash.update(status);
    hash.update("\n");
    if let Some(chunks) = file["chunks"].as_array() {
        for (index, chunk) in chunks.iter().enumerate() {
            if index > 0 {
                hash.update("\n\n");
            }
            hash.update(chunk["header"].as_str()?);
            hash.update("\n");
            append_lines(&mut hash, &chunk["lines"])?;
        }
    }
    Some((path, format!("{:x}", hash.finalize())))
}

fn append_lines(hash: &mut Sha256, lines: &Value) -> Option<()> {
    let mut has_line = false;
    for line in lines.as_array().into_iter().flatten() {
        let kind = line["type"].as_str()?;
        if matches!(kind, "hunk" | "header") {
            continue;
        }
        if has_line {
            hash.update("\n");
        }
        hash.update(kind);
        hash.update(":");
        hash.update(line["content"].as_str()?);
        has_line = true;
    }
    Some(())
}
