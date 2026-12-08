//! The viewer-private directory `<reviewDir>/.difit-wrapper/` and its files.

use std::path::{Path, PathBuf};

use crate::session::AgentKind;

/// The private directory's name inside the review directory.
pub const PRIVATE_DIR_NAME: &str = ".difit-wrapper";

/// Every private path for one review.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ViewerPaths {
    /// `<reviewDir>/.difit-wrapper`.
    pub dir: PathBuf,
    /// The GitHub registry, offline queues, and PR comment content.
    pub github: PathBuf,
    /// Message ids held for "Send all".
    pub held: PathBuf,
    /// Runtime metadata for the running launch.
    pub session: PathBuf,
    /// The Claude session id.
    pub claude_session: PathBuf,
    /// The Codex session id.
    pub codex_session: PathBuf,
}

impl ViewerPaths {
    /// The private paths inside `review_dir`.
    #[must_use]
    pub fn new(review_dir: &Path) -> Self {
        let dir = review_dir.join(PRIVATE_DIR_NAME);
        Self {
            github: dir.join("github.json"),
            held: dir.join("held.json"),
            session: dir.join("session.json"),
            claude_session: dir.join("claude-session"),
            codex_session: dir.join("codex-session"),
            dir,
        }
    }

    /// The session id file for `agent`.
    #[must_use]
    pub fn llm_session(&self, agent: AgentKind) -> &Path {
        match agent {
            AgentKind::Claude => &self.claude_session,
            AgentKind::Codex => &self.codex_session,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_private_file_lives_in_the_dot_directory() {
        let viewer = ViewerPaths::new(Path::new("/s/r/b/dot"));
        assert_eq!(viewer.dir, PathBuf::from("/s/r/b/dot/.difit-wrapper"));
        assert_eq!(viewer.github, viewer.dir.join("github.json"));
        assert_eq!(viewer.held, viewer.dir.join("held.json"));
        assert_eq!(viewer.session, viewer.dir.join("session.json"));
        assert_eq!(
            viewer.llm_session(AgentKind::Claude),
            viewer.dir.join("claude-session")
        );
        assert_eq!(
            viewer.llm_session(AgentKind::Codex),
            viewer.dir.join("codex-session")
        );
    }
}
