//! Choose a review action when the comparison has no prepared guide.

use crate::inject::prompt::PromptTarget;

/// The modal's buttons, in display order.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Choice {
    /// Inject `review-prep`.
    Prepare,
    /// Inject `review-critique`.
    Critique,
    /// Do nothing.
    NotNow,
}

const ORDER: [Choice; 3] = [Choice::Prepare, Choice::Critique, Choice::NotNow];

/// What the caller should do once the modal resolves.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Outcome {
    /// Type this prompt into the LLM pane, then close.
    Inject(String),
    /// Close and do nothing.
    Dismiss,
}

/// The open modal.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StartReviewModal {
    prepare: String,
    critique: String,
    comparison_label: String,
    choice: Choice,
}

impl StartReviewModal {
    /// Open the modal for `target`, starting on Prepare.
    #[must_use]
    pub fn new(target: &PromptTarget, comparison_label: String) -> Self {
        Self {
            prepare: target.prepare(),
            critique: target.critique(),
            comparison_label,
            choice: Choice::Prepare,
        }
    }

    /// The selected button.
    #[must_use]
    pub const fn choice(&self) -> Choice {
        self.choice
    }

    /// The comparison label, e.g. `@ develop`.
    #[must_use]
    pub fn comparison_label(&self) -> &str {
        &self.comparison_label
    }

    /// Move to the next button, wrapping.
    pub fn select_next(&mut self) {
        self.choice = self.offset(1);
    }

    /// Move to the previous button, wrapping.
    pub fn select_previous(&mut self) {
        self.choice = self.offset(ORDER.len() - 1);
    }

    fn offset(&self, step: usize) -> Choice {
        let index = ORDER
            .iter()
            .position(|choice| *choice == self.choice)
            .unwrap_or(0);
        ORDER[(index + step) % ORDER.len()]
    }

    /// Resolve on the selection (`Enter`).
    #[must_use]
    pub fn confirm(&self) -> Outcome {
        self.answer(self.choice)
    }

    /// Resolve as `choice` whatever is selected (`p`, `c`, `n`).
    #[must_use]
    pub fn answer(&self, choice: Choice) -> Outcome {
        match choice {
            Choice::Prepare => Outcome::Inject(self.prepare.clone()),
            Choice::Critique => Outcome::Inject(self.critique.clone()),
            Choice::NotNow => Outcome::Dismiss,
        }
    }
}

/// The modal's title.
#[must_use]
pub const fn title() -> &'static str {
    "No diff review found"
}

/// The modal's body paragraphs.
#[must_use]
pub fn body_lines(comparison: &str) -> Vec<String> {
    vec![
        format!("No prepared diff guide exists for {comparison}."),
        String::new(),
        "Prepare writes the guide, summary, and test plan. Critique reviews the diff and leaves findings.".to_owned(),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::inject::prompt::PromptTarget;
    use crate::session::AgentKind;

    fn modal() -> StartReviewModal {
        let target = PromptTarget {
            agent: AgentKind::Claude,
            comparison: "develop".to_owned(),
        };
        StartReviewModal::new(&target, "@ develop".to_owned())
    }

    #[test]
    fn it_opens_on_prepare_and_confirming_prepares() {
        assert_eq!(modal().choice(), Choice::Prepare);
        assert_eq!(
            modal().confirm(),
            Outcome::Inject("/review-prep develop".to_owned())
        );
    }

    #[test]
    fn critique_injects_the_critique_and_not_now_injects_nothing() {
        let mut start_review_modal = modal();
        start_review_modal.select_next();
        assert_eq!(
            start_review_modal.confirm(),
            Outcome::Inject("/review-critique develop".to_owned())
        );
        start_review_modal.select_next();
        assert_eq!(start_review_modal.choice(), Choice::NotNow);
        assert_eq!(start_review_modal.confirm(), Outcome::Dismiss);
        start_review_modal.select_next();
        assert_eq!(
            start_review_modal.choice(),
            Choice::Prepare,
            "the selection wraps"
        );
        start_review_modal.select_previous();
        assert_eq!(start_review_modal.choice(), Choice::NotNow);
    }

    #[test]
    fn direct_answers_ignore_the_selection() {
        let start_review_modal = modal();
        assert_eq!(
            start_review_modal.answer(Choice::Critique),
            Outcome::Inject("/review-critique develop".to_owned())
        );
        assert_eq!(start_review_modal.answer(Choice::NotNow), Outcome::Dismiss);
    }
}
