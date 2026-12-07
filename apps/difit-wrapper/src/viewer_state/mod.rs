//! Viewer-private state under `<reviewDir>/.difit-wrapper/`: the GitHub sync
//! record, held comment ids, runtime metadata, and LLM session ids. No skill
//! or other viewer reads anything in this directory.

pub mod held;
pub mod legacy;
pub mod llm_session;
pub mod paths;
pub mod runtime;
pub mod storage;
