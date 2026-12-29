//! Stateful injection driver: turns successive canonical documents into the
//! prompts to type into the LLM pane, exactly once per reviewer comment.
//!
//! Kept free of any PTY so the baseline-then-dispatch-once behavior is unit
//! testable. The first snapshot seeds a baseline of existing reviewer comment
//! ids (so only comments added *after* launch trigger work), except the ones
//! still held for "Send all" when `dif` last quit; every snapshot yields
//! prompts for newly-open comments and marks them dispatched.
//!
//! Delivery is either eager (one prompt per comment, as soon as it appears) or
//! held for a bulk "Send all", which flushes every held comment as one prompt.
//! A held comment is simply not marked dispatched, so an edit made while it
//! waits is sent in its final form and a deleted one is never sent at all. A
//! comment the reviewer marked "send now" skips the hold and goes alone.
//! Comments bound for the GitHub PR are excluded entirely: they never reach
//! the LLM.

use std::collections::HashSet;

use crate::protocol::threads::ThreadsDoc;

use super::dispatch::{PendingComment, human_message_ids, pending_dispatches};
use super::prompt::PromptTarget;

/// What to do with open comments on this tick.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Delivery {
    /// Send each open comment as its own prompt now.
    Eager,
    /// Hold open comments and only report how many are waiting.
    Hold,
    /// Send every open comment now, batched into one prompt.
    SendAll,
}

/// The outcome of one dispatch tick.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct DispatchOutcome {
    /// Prompts to type into the LLM pane, in order.
    pub prompts: Vec<String>,
    /// Message ids of the open comments still held for a later "Send all".
    pub held: Vec<String>,
}

/// Tracks which reviewer comments have already been handed to the LLM.
pub struct Dispatcher {
    target: PromptTarget,
    dispatched: HashSet<String>,
    baseline_seeded: bool,
    /// Comments to send even while delivery holds, once they reach canonical storage.
    send_now: HashSet<String>,
    /// Comments held when `dif` last quit, kept out of the launch baseline.
    restored: HashSet<String>,
}

impl Dispatcher {
    /// A fresh dispatcher with an empty baseline.
    #[must_use]
    pub fn new(target: PromptTarget) -> Self {
        Self {
            target,
            dispatched: HashSet::new(),
            baseline_seeded: false,
            send_now: HashSet::new(),
            restored: HashSet::new(),
        }
    }

    /// A fresh dispatcher that keeps `held` (the comments still held for
    /// "Send all" when `dif` last quit) out of the launch baseline, so they are
    /// held again instead of being taken as already sent.
    #[must_use]
    pub fn restoring(held: impl IntoIterator<Item = String>, target: PromptTarget) -> Self {
        Self {
            restored: held.into_iter().collect(),
            ..Self::new(target)
        }
    }

    /// Send these comments as soon as they are open, even while delivery
    /// holds the rest for "Send all".
    pub fn send_now(&mut self, message_ids: impl IntoIterator<Item = String>) {
        self.send_now.extend(message_ids);
    }

    /// Dispatch `doc`'s open reviewer comments per `delivery`. The first call
    /// establishes the baseline: only comments restored as held can come out of it.
    pub fn next_dispatch(&mut self, doc: &ThreadsDoc, delivery: Delivery) -> DispatchOutcome {
        if !self.baseline_seeded {
            self.dispatched = human_message_ids(doc)
                .into_iter()
                .filter(|id| !self.restored.contains(id))
                .collect();
            self.baseline_seeded = true;
        }
        let open = pending_dispatches(doc, &self.dispatched);
        let (open, held) = self.split_held(open, delivery);
        for comment in &open {
            self.send_now.remove(&comment.message_id);
            self.dispatched.insert(comment.message_id.clone());
        }
        let prompts = match delivery {
            Delivery::SendAll if !open.is_empty() => vec![self.target.respond(&open)],
            _ => open
                .iter()
                .map(|comment| self.target.respond(std::slice::from_ref(comment)))
                .collect(),
        };
        DispatchOutcome { prompts, held }
    }

    fn split_held(
        &self,
        open: Vec<PendingComment>,
        delivery: Delivery,
    ) -> (Vec<PendingComment>, Vec<String>) {
        if delivery != Delivery::Hold {
            return (open, Vec::new());
        }
        let (now, held): (Vec<_>, Vec<_>) = open
            .into_iter()
            .partition(|comment| self.send_now.contains(&comment.message_id));
        (
            now,
            held.into_iter().map(|comment| comment.message_id).collect(),
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn target() -> PromptTarget {
        PromptTarget {
            agent: crate::session::AgentKind::Claude,
            comparison: "develop".into(),
        }
    }

    use crate::protocol::threads::{
        Anchor, AnchorKind, AuthorRole, Category, Message, Side, Thread, ThreadState, ThreadsDoc,
    };

    fn human(id: &str) -> Message {
        Message {
            id: id.into(),
            author: "reviewer".into(),
            author_role: AuthorRole::Human,
            body: format!("body {id}"),
            created_at: "2026-12-07T00:00:00Z".into(),
            updated_at: "2026-12-07T00:00:00Z".into(),
        }
    }

    fn agent(id: &str) -> Message {
        Message {
            author: "codex".into(),
            author_role: AuthorRole::Agent,
            ..human(id)
        }
    }

    fn thread(id: &str, messages: Vec<Message>) -> Thread {
        Thread {
            id: id.into(),
            anchor: Anchor {
                kind: AnchorKind::Line,
                file: Some(Some("a.rs".into())),
                side: Side::Right,
                start: Some(Some(1)),
                end: Some(Some(1)),
                commit: None,
                snapshot: None,
            },
            state: ThreadState::Open,
            outdated: false,
            category: Category::Comment,
            severity: None,
            messages,
        }
    }

    fn doc_with(threads: Vec<Thread>) -> ThreadsDoc {
        ThreadsDoc {
            version: 1,
            threads,
        }
    }

    fn one_open() -> ThreadsDoc {
        doc_with(vec![thread(
            "t1",
            vec![Message {
                body: "fix".into(),
                ..human("m1")
            }],
        )])
    }

    fn two_open() -> ThreadsDoc {
        let mut doc = one_open();
        doc.threads.push(thread(
            "t2",
            vec![Message {
                body: "rename".into(),
                ..human("m2")
            }],
        ));
        doc
    }

    fn eager(d: &mut Dispatcher, doc: &ThreadsDoc) -> Vec<String> {
        d.next_dispatch(doc, Delivery::Eager).prompts
    }

    #[test]
    fn first_snapshot_seeds_baseline_and_dispatches_nothing() {
        let mut d = Dispatcher::new(target());
        assert!(eager(&mut d, &one_open()).is_empty());
    }

    #[test]
    fn comment_added_after_baseline_is_dispatched_once() {
        let mut d = Dispatcher::new(target());
        // Baseline: empty review.
        assert!(eager(&mut d, &ThreadsDoc::empty()).is_empty());
        // New comment appears.
        let first = eager(&mut d, &one_open());
        assert_eq!(first.len(), 1);
        assert!(first[0].contains("fix"));
        // Same snapshot again: already dispatched, nothing new.
        assert!(eager(&mut d, &one_open()).is_empty());
    }

    fn seeded() -> Dispatcher {
        let mut d = Dispatcher::new(target());
        d.next_dispatch(&ThreadsDoc::empty(), Delivery::Eager);
        d
    }

    #[test]
    fn bulk_holds_comments_and_reports_the_queue() {
        let mut d = seeded();
        let out = d.next_dispatch(&two_open(), Delivery::Hold);
        assert!(out.prompts.is_empty());
        assert_eq!(out.held.len(), 2);
        // Still held on the next tick: nothing was marked dispatched.
        let again = d.next_dispatch(&two_open(), Delivery::Hold);
        assert_eq!(again.held.len(), 2);
    }

    #[test]
    fn send_all_flushes_held_comments_as_one_prompt() {
        let mut d = seeded();
        d.next_dispatch(&two_open(), Delivery::Hold);
        let out = d.next_dispatch(&two_open(), Delivery::SendAll);
        assert_eq!(
            out.prompts.len(),
            1,
            "one batched prompt: {:?}",
            out.prompts
        );
        assert!(out.prompts[0].contains("fix") && out.prompts[0].contains("rename"));
        assert_eq!(out.held.len(), 0);
        let after = d.next_dispatch(&two_open(), Delivery::Hold);
        assert!(after.prompts.is_empty());
        assert_eq!(after.held.len(), 0, "flushed comments are never re-queued");
    }

    #[test]
    fn a_send_now_comment_skips_the_bulk_queue_alone() {
        let mut d = seeded();
        d.send_now(["m2".to_owned()]);
        let out = d.next_dispatch(&two_open(), Delivery::Hold);
        assert_eq!(out.prompts.len(), 1, "{:?}", out.prompts);
        assert!(out.prompts[0].contains("rename"), "{}", out.prompts[0]);
        assert_eq!(out.held.len(), 1, "the other comment stays held");
        let again = d.next_dispatch(&two_open(), Delivery::Hold);
        assert!(again.prompts.is_empty(), "sent once");
        assert_eq!(again.held.len(), 1);
    }

    #[test]
    fn a_send_now_id_waits_for_its_comment_to_reach_difit() {
        let mut d = seeded();
        d.send_now(["m2".to_owned()]);
        let early = d.next_dispatch(&one_open(), Delivery::Hold);
        assert!(early.prompts.is_empty());
        let out = d.next_dispatch(&two_open(), Delivery::Hold);
        assert_eq!(out.prompts.len(), 1);
        assert!(out.prompts[0].contains("rename"), "{}", out.prompts[0]);
    }

    #[test]
    fn eager_sends_one_prompt_per_comment() {
        let mut d = seeded();
        let out = d.next_dispatch(&two_open(), Delivery::Eager);
        assert_eq!(out.prompts.len(), 2);
        assert_eq!(out.held.len(), 0);
    }

    #[test]
    fn comments_held_when_dif_last_quit_are_held_again() {
        let mut d = Dispatcher::restoring(["m1".to_owned()], target());
        let launch = d.next_dispatch(&two_open(), Delivery::Hold);
        assert!(launch.prompts.is_empty());
        assert_eq!(launch.held, vec!["m1"], "m2 is baseline, m1 is still held");
        let out = d.next_dispatch(&two_open(), Delivery::SendAll);
        assert_eq!(out.prompts.len(), 1);
        assert!(out.prompts[0].contains("fix"), "{}", out.prompts[0]);
        assert!(!out.prompts[0].contains("rename"), "{}", out.prompts[0]);
    }

    #[test]
    fn comments_present_at_launch_are_not_dispatched() {
        let mut d = Dispatcher::new(target());
        // Baseline already contains the open comment → never dispatched.
        assert!(eager(&mut d, &one_open()).is_empty());
        assert!(eager(&mut d, &one_open()).is_empty());
    }
    #[test]
    fn a_human_reply_after_an_agent_answer_is_dispatched_again() {
        let mut d = Dispatcher::new(target());
        let mut doc = doc_with(vec![thread("t1", vec![human("m1"), agent("m2")])]);
        assert!(d.next_dispatch(&doc, Delivery::Eager).prompts.is_empty());
        doc.threads[0].messages.push(human("m3"));
        let prompts = d.next_dispatch(&doc, Delivery::Eager).prompts;
        assert_eq!(prompts.len(), 1);
        assert!(prompts[0].contains("body m3"));
    }
}
