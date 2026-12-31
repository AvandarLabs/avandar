//! Thin Tauri commands with which the window reads the session and ends it.

use tauri::Manager;

use super::{Session, SessionError};
use crate::host::{HostCommandInput, HostError, HostResponse, SessionSnapshot};

/// Tauri command returning who is signed in, and the number of the last host
/// event before that. This reads memory only and sends no event.
///
/// # Errors
///
/// Returns a redacted [`HostError`] when caller verification or payload
/// validation fails.
#[tauri::command]
pub fn session_snapshot(input: HostCommandInput) -> Result<SessionSnapshot, HostError> {
    match input.dispatch("session_snapshot")? {
        HostResponse::Session(snapshot) => Ok(snapshot),
        HostResponse::Snapshot(_) | HostResponse::Ack => Err(HostError::internal()),
    }
}

/// Tauri command that signs the person out, and answers when the credentials
/// are gone from this computer. An event brings the new state, and it comes
/// before the answer if the sign-out could be recorded.
///
/// # Errors
///
/// Returns a redacted [`HostError`] when caller verification or payload
/// validation fails, when the credential store kept the session, or when this
/// app has no session service, for example because it could not open the store.
#[tauri::command]
pub async fn session_sign_out(input: HostCommandInput) -> Result<(), HostError> {
    let session = input.app_handle().state::<Session>().inner().clone();
    input.dispatch("session_sign_out")?;
    session
        .sign_out()
        .await
        .map_err(SessionError::as_part_error)
}
