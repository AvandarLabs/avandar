//! Build review skill prompts for Claude Code and Codex.

use super::dispatch::{PendingComment, location_label};
use crate::session::AgentKind;

/// The agent and comparison every prompt targets.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PromptTarget {
    /// The LLM frontend.
    pub agent: AgentKind,
    /// The canonical comparison (`.`, `working`, `staged`, or a base ref).
    pub comparison: String,
}

impl PromptTarget {
    fn skill(&self, name: &str) -> String {
        match self.agent {
            AgentKind::Claude => format!("/{name}"),
            AgentKind::Codex => format!("${name}"),
        }
    }

    /// Prepare the review (`review-prep`).
    #[must_use]
    pub fn prepare(&self) -> String {
        let skill = self.skill("review-prep");
        let comparison = &self.comparison;
        match comparison.as_str() {
            "walkthrough" | "guide" | "summary" | "cleanup" => {
                format!("{skill} Prepare the review for comparison {comparison}.")
            }
            _ => format!("{skill} {comparison}"),
        }
    }

    /// Critique the diff (`review-critique`).
    #[must_use]
    pub fn critique(&self) -> String {
        format!("{} {}", self.skill("review-critique"), self.comparison)
    }

    /// Regenerate the guide (`review-prep` guide mode).
    #[must_use]
    pub fn regenerate_guide(&self) -> String {
        format!("{} guide {}", self.skill("review-prep"), self.comparison)
    }

    /// Answer `comments` (`review-respond`) with explicit thread ids.
    #[must_use]
    pub fn respond(&self, comments: &[PendingComment]) -> String {
        let invocation = self.skill("review-respond");
        if let [only] = comments {
            return format!(
                "{invocation} Comparison: {}. Handle only thread {}.\nNew review comment on {}:\n\"{}\"",
                self.comparison,
                only.thread_id,
                location(only),
                only.body
            );
        }
        let ids: Vec<&str> = comments
            .iter()
            .map(|comment| comment.thread_id.as_str())
            .collect();
        let items: Vec<String> = comments
            .iter()
            .enumerate()
            .map(|(index, comment)| {
                format!(
                    "{}. On {} (thread {}):\n\"{}\"",
                    index + 1,
                    location(comment),
                    comment.thread_id,
                    comment.body
                )
            })
            .collect();
        format!(
            "{invocation} Comparison: {}. Handle only threads {}.\n{} new review comments:\n\n{}",
            self.comparison,
            ids.join(", "),
            comments.len(),
            items.join("\n\n")
        )
    }
}

fn location(comment: &PendingComment) -> String {
    location_label(comment.file_path.as_deref(), &comment.line_label)
}

/// The orientation a fresh `Ctrl+N` session starts with: it names the skills
/// and the comparison without invoking anything.
#[must_use]
pub fn orientation_prompt(comparison: &str) -> String {
    format!(
        "This conversation is about the code review of the current diff (comparison {comparison}). \
         Use the review-prep skill to prepare the review, the review-critique skill to critique it, \
         and the review-respond skill to answer review threads, always for comparison {comparison}. \
         I'll leave comments in the browser as we go."
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn comment(thread: &str, body: &str) -> PendingComment {
        PendingComment {
            thread_id: thread.to_owned(),
            message_id: format!("{thread}-m"),
            file_path: Some("src/a.rs".to_owned()),
            line_label: "L42".to_owned(),
            body: body.to_owned(),
        }
    }

    fn claude() -> PromptTarget {
        PromptTarget {
            agent: AgentKind::Claude,
            comparison: "develop".to_owned(),
        }
    }

    fn codex() -> PromptTarget {
        PromptTarget {
            agent: AgentKind::Codex,
            comparison: ".".to_owned(),
        }
    }

    #[test]
    fn actions_use_each_agents_native_skill_syntax() {
        assert_eq!(claude().prepare(), "/review-prep develop");
        assert_eq!(claude().critique(), "/review-critique develop");
        assert_eq!(claude().regenerate_guide(), "/review-prep guide develop");
        assert_eq!(codex().prepare(), "$review-prep .");
        assert_eq!(codex().critique(), "$review-critique .");
        assert_eq!(codex().regenerate_guide(), "$review-prep guide .");
    }

    #[test]
    fn a_base_named_like_a_mode_still_requests_preparation() {
        let target = PromptTarget {
            agent: AgentKind::Claude,
            comparison: "cleanup".into(),
        };
        assert_eq!(
            target.prepare(),
            "/review-prep Prepare the review for comparison cleanup."
        );
    }

    #[test]
    fn one_comment_names_its_thread_and_quotes_its_body() {
        assert_eq!(
            claude().respond(&[comment("thr-1", "drop this fallback")]),
            "/review-respond Comparison: develop. Handle only thread thr-1.\nNew review comment on src/a.rs:L42:\n\"drop this fallback\""
        );
        assert!(
            codex()
                .respond(&[comment("thr-1", "x")])
                .starts_with("$review-respond Comparison: .. Handle only thread thr-1.")
        );
    }

    #[test]
    fn send_all_lists_every_thread_once() {
        let prompt = claude().respond(&[comment("thr-1", "a"), comment("thr-2", "b")]);
        assert!(prompt.starts_with("/review-respond Comparison: develop. Handle only threads thr-1, thr-2.\n2 new review comments:"), "{prompt}");
        assert!(
            prompt.contains("1. On src/a.rs:L42 (thread thr-1):\n\"a\""),
            "{prompt}"
        );
        assert!(
            prompt.contains("2. On src/a.rs:L42 (thread thr-2):\n\"b\""),
            "{prompt}"
        );
        assert_eq!(prompt.matches("/review-respond").count(), 1);
    }

    #[test]
    fn orientation_names_the_skills_without_invoking_them() {
        let text = orientation_prompt("develop");
        for skill in [
            "review-prep",
            "review-critique",
            "review-respond",
            "develop",
        ] {
            assert!(text.contains(skill), "{text}");
        }
        assert!(
            !text.contains("/review-") && !text.contains("$review-"),
            "{text}"
        );
    }

    #[test]
    fn no_prompt_names_legacy_coordination() {
        let prompts = [
            claude().prepare(),
            claude().critique(),
            claude().regenerate_guide(),
            claude().respond(&[comment("thr-1", "a")]),
            codex().respond(&[comment("thr-1", "a"), comment("thr-2", "b")]),
            orientation_prompt("develop"),
        ];
        for prompt in prompts {
            for banned in ["/diff-review", "session", "POST", "port", "http"] {
                assert!(!prompt.contains(banned), "{banned:?} in {prompt:?}");
            }
        }
    }
}
