//! The desktop app's own session. Tokens stay on the native side.

pub mod config;
mod error;
mod exchange;
mod model;
mod settings;
mod store;

pub use error::SessionError;
pub use exchange::AuthServer;
pub use model::{Identity, NativeSession, StoredSession, Token};
pub use settings::{NativeSettings, return_address};
#[cfg(any(target_os = "macos", target_os = "windows"))]
pub use store::NativeSessionStore;
pub use store::{SessionStore, with_store};
