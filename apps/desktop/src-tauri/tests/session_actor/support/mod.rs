//! A sign-in server on this computer, a credential store, and one app that can
//! quit and start again on the same computer.

use uuid::Uuid;

use super::session_support::{Gate, PATIENCE, lock, pass, pause};

mod app;
mod computer;
mod server;
mod store;

pub use super::session_support::{App, Paused, until};
pub use computer::{Computer, assert_restart_ends_signed_out};
pub use server::{SignInServer, refused};
pub use store::FakeStore;

pub const PERSON: Uuid = Uuid::from_u128(7);
pub const PERSON_NAME: &str = "Zoë Marker Person";
pub const EMAIL: &str = "seed@example.test";
pub const PASSWORD: &str = "seed-password";
pub const CODE: &str = "one-time-code";
pub const VERIFIER: &str = "a-verifier-that-is-long-enough-for-the-pkce-rules";
