//! A sign-in server and one computer, on which the app can quit and start again,
//! and whose clock the test sets.

use uuid::Uuid;

use super::session_support::{Gate, PATIENCE, Paused, lock, pass, pause, until};

mod app;
mod computer;
mod server;

pub use app::{App, OpenedPage, link};
pub use computer::Computer;
pub use server::SignInServer;

const RETURN_ADDRESS: &str = "avandar-test://auth";
pub const CODE: &str = "MARKER-one-time-code";
/// The person who signs in through the browser.
pub const PERSON: Uuid = Uuid::from_u128(7);
/// The person who used this computer before.
pub const EARLIER_PERSON: Uuid = Uuid::from_u128(8);
