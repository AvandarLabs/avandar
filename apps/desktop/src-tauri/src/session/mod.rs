//! The desktop app's own session. Tokens stay on the native side.

mod actor;
mod browser;
pub mod commands;
pub mod config;
mod error;
mod exchange;
mod failure;
mod handle;
mod launcher;
mod lifecycle;
mod login;
mod model;
mod open_profile;
mod person;
mod record;
mod request;
mod service;
mod settings;
mod sign_in_watch;
mod sign_out;
mod store;
mod vault;

pub use browser::{OpenBrowser, ReturnLinks};
pub use error::SessionError;
pub use exchange::AuthServer;
pub use handle::{Session, SessionChange, SessionState, SessionStatus};
pub use launcher::{
    Clock, SessionLimits, SessionPartLauncher, SessionResources, launcher, launcher_with_store,
};
pub use login::{Login, LoginAttempt, LoginFailure, LoginId, LoginStatus};
pub use model::{Identity, NativeSession, StoredSession, Token};
pub use request::RefreshReason;
pub use settings::{NativeSettings, return_address};
#[cfg(any(target_os = "macos", target_os = "windows"))]
pub use store::NativeSessionStore;
pub use store::{SessionStore, with_store};
