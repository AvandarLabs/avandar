//! Advancing the base, the projection last confirmed in a difit snapshot.
//!
//! An entity enters or moves in the base only when difit and canonical agree on
//! it, and leaves only when both have dropped it. A change difit has not
//! confirmed (a removal merged away by a stale save) keeps its old base entry,
//! so the next tick plans it again.

use std::collections::{BTreeSet, HashSet};

use super::view::{View, ViewMessage, ViewThread, find};
use crate::protocol::threads::ThreadsDoc;

/// Remember message deletions observed in the fresh, post-write document
/// before the agreement base can drop them.
pub(super) fn record_base_deletions(
    base: &View,
    doc: &ThreadsDoc,
    tombstones: &mut HashSet<String>,
) {
    for (id, thread) in base {
        let current = doc
            .thread(id)
            .map_or(&[][..], |thread| thread.messages.as_slice());
        for message in thread {
            if current.iter().all(|stored| stored.id != message.id)
                && !tombstones.contains(&message.id)
                && !doc.contains_message(&message.id)
            {
                tombstones.insert(message.id.clone());
            }
        }
    }
}

/// The base after a tick that saw `difit` and wrote `canonical`.
#[must_use]
pub fn advance_base(base: &View, difit: &View, canonical: &View) -> View {
    let ids: BTreeSet<&String> = base
        .keys()
        .chain(difit.keys())
        .chain(canonical.keys())
        .collect();
    ids.into_iter()
        .filter_map(|id| {
            let next = match (difit.get(id), canonical.get(id)) {
                (None, None) => None,
                (Some(held), Some(stored)) => Some(next_messages(
                    base.get(id).map_or(&[][..], Vec::as_slice),
                    held,
                    stored,
                )),
                _ => base.get(id).cloned(),
            }?;
            Some((id.clone(), next))
        })
        .collect()
}

fn next_messages(
    base: &[ViewMessage],
    difit: &[ViewMessage],
    canonical: &[ViewMessage],
) -> ViewThread {
    let mut ids: Vec<&str> = canonical
        .iter()
        .map(|message| message.id.as_str())
        .collect();
    for message in difit.iter().chain(base) {
        if !ids.contains(&message.id.as_str()) {
            ids.push(message.id.as_str());
        }
    }
    ids.into_iter()
        .filter_map(|id| match (find(difit, id), find(canonical, id)) {
            (Some(held), Some(stored)) if held.body == stored.body => Some(stored.clone()),
            (None, None) => None,
            _ => find(base, id).cloned(),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bridge::view::ViewMessage;

    fn view(entries: &[(&str, &[(&str, &str)])]) -> View {
        entries
            .iter()
            .map(|(thread, messages)| {
                let messages = messages
                    .iter()
                    .map(|(id, body)| ViewMessage {
                        id: (*id).into(),
                        body: (*body).into(),
                        agreed_body: true,
                        updated_at: String::new(),
                    })
                    .collect();
                ((*thread).into(), messages)
            })
            .collect()
    }

    #[test]
    fn agreement_advances_and_disagreement_keeps_the_old_base() {
        let base = view(&[("t", &[("m1", "old")])]);
        let difit = view(&[("t", &[("m1", "new"), ("m2", "pushed?")])]);
        let canonical = view(&[("t", &[("m1", "new")])]);
        let next = advance_base(&base, &difit, &canonical);
        assert_eq!(
            next,
            view(&[("t", &[("m1", "new")])]),
            "m2 is only in difit and never was in base"
        );
    }

    #[test]
    fn a_change_difit_has_not_confirmed_keeps_the_base_entry() {
        let base = view(&[("t", &[("m1", "a"), ("m2", "b")])]);
        let difit = view(&[("t", &[("m1", "a"), ("m2", "b")])]);
        let canonical = view(&[("t", &[("m1", "a")])]);
        assert_eq!(
            advance_base(&base, &difit, &canonical),
            base,
            "a removal not yet confirmed stays in base"
        );
    }

    #[test]
    fn a_thread_gone_from_both_sides_leaves_the_base() {
        let base = view(&[("t", &[("m1", "a")])]);
        assert!(advance_base(&base, &View::new(), &View::new()).is_empty());
        let one_sided = advance_base(&base, &view(&[("t", &[("m1", "a")])]), &View::new());
        assert_eq!(one_sided, base);
    }
}
