//! Supply metadata for the projected comment badges.

use std::collections::HashSet;
use std::hash::BuildHasher;

use serde_json::{Map, Value, json};

use crate::protocol::threads::{Severity, ThreadsDoc};

/// Metadata for open threads the current diff shows.
#[must_use]
pub fn threads_meta_json<S: BuildHasher>(doc: &ThreadsDoc, unplaced: &HashSet<String, S>) -> Value {
    let map: Map<String, Value> = doc
        .threads
        .iter()
        .filter(|thread| thread.is_open() && !unplaced.contains(&thread.id))
        .map(|thread| {
            let meta = json!({
                "category": thread.category.as_str(),
                "severity": thread.severity.flatten().map(Severity::as_str),
                "outdated": thread.outdated,
            });
            (thread.id.clone(), meta)
        })
        .collect();
    Value::Object(map)
}

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    use serde_json::json;

    use super::*;
    use crate::protocol::store::{ReadOutcome, parse_doc};

    #[test]
    fn maps_projected_threads_to_their_badges() {
        let text = r#"{"version": 1, "threads": [
          {"id": "t1", "anchor": {"kind": "diff", "side": "RIGHT"}, "state": "open", "outdated": true, "category": "finding", "severity": "high",
           "messages": [{"id": "m1", "author": "a", "authorRole": "agent", "body": "b", "createdAt": "2026-12-07T00:00:00Z", "updatedAt": "2026-12-07T00:00:00Z"}]},
          {"id": "t2", "anchor": {"kind": "diff", "side": "RIGHT"}, "state": "open", "outdated": false, "category": "comment",
           "messages": [{"id": "m2", "author": "a", "authorRole": "human", "body": "b", "createdAt": "2026-12-07T00:00:00Z", "updatedAt": "2026-12-07T00:00:00Z"}]},
          {"id": "t3", "anchor": {"kind": "diff", "side": "RIGHT"}, "state": "resolved", "outdated": false, "category": "comment",
           "messages": [{"id": "m3", "author": "a", "authorRole": "human", "body": "b", "createdAt": "2026-12-07T00:00:00Z", "updatedAt": "2026-12-07T00:00:00Z"}]}]}"#;
        let ReadOutcome::Valid { doc, .. } = parse_doc::<ThreadsDoc>(text.as_bytes().to_vec())
        else {
            panic!()
        };
        let unplaced: HashSet<String> = ["t2".to_owned()].into();
        assert_eq!(
            threads_meta_json(&doc, &unplaced),
            json!({"t1": {"category": "finding", "severity": "high", "outdated": true}})
        );
        assert_eq!(
            threads_meta_json(&doc, &HashSet::<String>::new())["t2"],
            json!({"category": "comment", "severity": null, "outdated": false})
        );
    }
}
