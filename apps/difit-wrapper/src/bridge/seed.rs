//! New difit comment sessions: when HEAD or the base moves, or difit restarts.
//!
//! difit starts an empty session at version 0. The bridge seeds it from the
//! canonical projection instead of reading it as mass deletion.

use serde_json::Value;

use super::difit_shape::{message_id, messages, thread_id};
use crate::github::content::prefers_stored_message;

/// Detect a new comment session from a lower version or an empty reset.
#[must_use]
pub const fn is_new_session(version: i64, is_empty: bool, last_version: Option<i64>) -> bool {
    match last_version {
        None => false,
        Some(last) => version < last || (version == 0 && is_empty && last != 0),
    }
}

/// What difit holds, plus any missing projected threads and replies. A
/// comment typed before the seed lands is kept, and adopted on the next tick.
#[must_use]
pub fn seed_threads(
    current: &[Value],
    projection: &[Value],
    is_private: &dyn Fn(&str) -> bool,
) -> Vec<Value> {
    let mut threads = current.to_vec();
    for projected in projection {
        if let Some(held) = threads
            .iter_mut()
            .find(|thread| thread_id(thread) == thread_id(projected))
        {
            merge_seed_messages(held, projected, is_private);
        } else {
            threads.push(projected.clone());
        }
    }
    threads
}

fn merge_seed_messages(held: &mut Value, projected: &Value, is_private: &dyn Fn(&str) -> bool) {
    let Some(held_messages) = held["messages"].as_array_mut() else {
        return;
    };
    let mut insertion = 0;
    for message in messages(projected) {
        if let Some(existing) = held_messages
            .iter()
            .position(|held| message_id(held) == message_id(message))
        {
            if message_id(message).is_some_and(is_private)
                && prefers_stored_message(&held_messages[existing], message)
            {
                held_messages[existing] = message.clone();
            }
            insertion = existing + 1;
        } else {
            held_messages.insert(insertion, message.clone());
            insertion += 1;
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn detects_a_restarted_or_switched_session_without_looping_on_an_empty_one() {
        assert!(
            !is_new_session(0, true, None),
            "the first fetch seeds through the driver"
        );
        assert!(is_new_session(0, true, Some(5)));
        assert!(is_new_session(3, false, Some(5)));
        assert!(
            !is_new_session(0, true, Some(0)),
            "an empty session that stayed empty"
        );
        assert!(!is_new_session(6, false, Some(5)));
    }

    #[test]
    fn the_seed_keeps_what_difit_holds_and_adds_the_rest() {
        let current = vec![
            json!({"id": "typed-early", "v": "difit"}),
            json!({"id": "thr-1", "v": "difit"}),
        ];
        let projection = vec![
            json!({"id": "thr-1", "v": "canonical"}),
            json!({"id": "thr-2", "v": "canonical"}),
        ];
        let seeded = seed_threads(&current, &projection, &|_| false);
        let ids: Vec<_> = seeded
            .iter()
            .map(|thread| thread["id"].as_str().unwrap())
            .collect();
        assert_eq!(ids, ["typed-early", "thr-1", "thr-2"]);
        assert_eq!(seeded[1]["v"], "difit");
    }
}
