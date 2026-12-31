//! What the window was told about the session part, and in which order.

use avandar_desktop::host::{HostError, HostEventPayload, HostPartsPayload, Part, PartState};
use avandar_desktop::session::SessionState;

use super::{App, until};

impl App {
    /// The last failure of the session part directly follows its state.
    pub fn assert_failure_was_shown_with(&self, state: SessionState) {
        self.assert_session_part_change_was_shown_with(
            state,
            |before, after| {
                let error = after.part_errors.get(&Part::Session);
                error.is_some() && before.is_none_or(|b| b.part_errors.get(&Part::Session) != error)
            },
            "the failure came without its state",
        );
    }

    /// The last start of the session part directly follows the session's state,
    /// so the window never shows that state with an earlier failure.
    pub fn assert_start_was_shown_with(&self, state: SessionState) {
        self.assert_session_part_change_was_shown_with(
            state,
            |before, after| {
                after.parts().session == PartState::Starting
                    && before.is_none_or(|b| b.parts().session != PartState::Starting)
            },
            "the start came without its state",
        );
    }

    /// The event directly before the last change of the session part is its
    /// state. Every parts event repeats the session part, so only the event
    /// that first tells of the change counts.
    fn assert_session_part_change_was_shown_with(
        &self,
        state: SessionState,
        is_change: impl Fn(Option<&HostPartsPayload>, &HostPartsPayload) -> bool,
        failure: &str,
    ) {
        let events = self.events();
        let mut previous = None;
        let mut changed = None;
        for (index, event) in events.iter().enumerate() {
            if let HostEventPayload::Parts(parts) = &event.payload {
                if is_change(previous, parts) {
                    changed = Some(index);
                }
                previous = Some(parts);
            }
        }
        let changed = changed.expect("a change of the session part");
        let before = changed.checked_sub(1).map(|index| &events[index]);
        assert!(
            before.is_some_and(|event| event.seq + 1 == events[changed].seq
                && matches!(&event.payload, HostEventPayload::Session(shown)
                    if shown.state == state)),
            "{failure}"
        );
    }

    /// Why the session part failed.
    pub fn part_error(&self) -> HostError {
        let snapshot = self.snapshot();
        assert_eq!(snapshot.parts.session, PartState::Failed);
        snapshot.part_errors[&Part::Session].clone()
    }

    pub async fn failed(&self) -> HostError {
        until("the session part fails", || {
            self.part() == PartState::Failed
        })
        .await;
        self.part_error()
    }
}
