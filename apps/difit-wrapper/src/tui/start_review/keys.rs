//! Key handling for the start-review modal.
//!
//! The modal is asked at launch and captures every key while open, so a stray
//! keystroke can neither leak into the LLM pane nor read as an answer. The
//! key-to-intent mapping is a pure function so the whole key map is
//! unit-testable without a terminal or a spawned pane.

use crossterm::event::{KeyCode, KeyEvent, KeyModifiers};

use super::modal::Choice;
use crate::tui::app::App;

/// What a keystroke means to the start-review modal.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum StartReviewKey {
    /// Prepare the review.
    Prepare,
    /// Critique the diff.
    Critique,
    /// Dismiss without sending a prompt.
    Dismiss,
    /// Activate the selected choice.
    Confirm,
    /// Select the previous choice.
    Previous,
    /// Select the next choice.
    Next,
    /// Swallowed, so it cannot leak into the LLM pane.
    Ignore,
}

/// Apply a keystroke to the open start-review modal.
pub fn handle_start_review_key(app: &mut App, k: &KeyEvent) {
    match start_review_action(k) {
        StartReviewKey::Prepare => app.answer_start_review(Choice::Prepare),
        StartReviewKey::Critique => app.answer_start_review(Choice::Critique),
        StartReviewKey::Dismiss => app.dismiss_start_review(),
        StartReviewKey::Confirm => app.confirm_start_review(),
        StartReviewKey::Previous => app.select_start_review_previous(),
        StartReviewKey::Next => app.select_start_review_next(),
        StartReviewKey::Ignore => {}
    }
}

/// The intent a keystroke carries while the modal is open.
#[must_use]
pub const fn start_review_action(k: &KeyEvent) -> StartReviewKey {
    if k.modifiers.contains(KeyModifiers::CONTROL) {
        return match k.code {
            KeyCode::Char('c' | 'C') => StartReviewKey::Dismiss,
            _ => StartReviewKey::Ignore,
        };
    }
    match k.code {
        KeyCode::Char('p' | 'P') => StartReviewKey::Prepare,
        KeyCode::Char('c' | 'C') => StartReviewKey::Critique,
        KeyCode::Esc | KeyCode::Char('n' | 'N') => StartReviewKey::Dismiss,
        KeyCode::Enter => StartReviewKey::Confirm,
        KeyCode::Left | KeyCode::BackTab | KeyCode::Char('h' | 'H') => StartReviewKey::Previous,
        KeyCode::Right | KeyCode::Tab | KeyCode::Char('l' | 'L') => StartReviewKey::Next,
        _ => StartReviewKey::Ignore,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn modal_accelerators_and_navigation_are_distinct() {
        for (key, expected) in [
            (KeyCode::Char('p'), StartReviewKey::Prepare),
            (KeyCode::Char('P'), StartReviewKey::Prepare),
            (KeyCode::Char('c'), StartReviewKey::Critique),
            (KeyCode::Char('C'), StartReviewKey::Critique),
            (KeyCode::Char('n'), StartReviewKey::Dismiss),
            (KeyCode::Char('N'), StartReviewKey::Dismiss),
            (KeyCode::Esc, StartReviewKey::Dismiss),
            (KeyCode::Enter, StartReviewKey::Confirm),
            (KeyCode::Left, StartReviewKey::Previous),
            (KeyCode::Char('h'), StartReviewKey::Previous),
            (KeyCode::BackTab, StartReviewKey::Previous),
            (KeyCode::Right, StartReviewKey::Next),
            (KeyCode::Char('l'), StartReviewKey::Next),
            (KeyCode::Tab, StartReviewKey::Next),
            (KeyCode::Char('y'), StartReviewKey::Ignore),
            (KeyCode::Char('q'), StartReviewKey::Ignore),
            (KeyCode::Backspace, StartReviewKey::Ignore),
        ] {
            assert_eq!(
                start_review_action(&KeyEvent::new(key, KeyModifiers::NONE)),
                expected
            );
        }
    }

    #[test]
    fn ctrl_c_only_dismisses_and_other_control_keys_are_swallowed() {
        for (key, expected) in [
            ('c', StartReviewKey::Dismiss),
            ('r', StartReviewKey::Ignore),
        ] {
            assert_eq!(
                start_review_action(&KeyEvent::new(KeyCode::Char(key), KeyModifiers::CONTROL)),
                expected
            );
        }
    }
}
