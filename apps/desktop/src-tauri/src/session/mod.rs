//! The desktop app's own session. Tokens stay on the native side.

mod actor;
pub mod commands;
pub mod config;
mod error;
mod exchange;
mod failure;
mod handle;
mod launcher;
mod lifecycle;
mod model;
mod open_profile;
mod person;
mod record;
mod service;
mod settings;
mod sign_in_watch;
mod sign_out;
mod store;
mod vault;

pub use error::SessionError;
pub use exchange::AuthServer;
pub use handle::{RefreshReason, Session, SessionChange, SessionState, SessionStatus};
pub use launcher::{
    SessionLimits, SessionPartLauncher, SessionResources, launcher, launcher_with_store,
};
pub use model::{Identity, NativeSession, StoredSession, Token};
pub use settings::{NativeSettings, return_address};
#[cfg(any(target_os = "macos", target_os = "windows"))]
pub use store::NativeSessionStore;
pub use store::{SessionStore, with_store};
