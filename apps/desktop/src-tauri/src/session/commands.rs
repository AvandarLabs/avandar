//! Thin Tauri commands with which the window reads the session, starts it through
//! the browser, and ends it.

use tauri::Manager;

use super::{LoginId, Session, SessionError};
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
        HostResponse::Snapshot(_) | HostResponse::CancelLogin(_) | HostResponse::Ack => {
            Err(HostError::internal())
        }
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

/// Tauri command that starts a sign-in in the person's browser, in the place of
/// an earlier one, and returns its ID. An event brings each change of it. The
/// address of the page never reaches the window.
///
/// # Errors
///
/// Returns a redacted [`HostError`] when caller verification or payload
/// validation fails, when a person is signed in, or when the credential store
/// did not keep the sign-in. No page opens then.
#[tauri::command]
pub async fn session_start_login(input: HostCommandInput) -> Result<LoginId, HostError> {
    let session = input.app_handle().state::<Session>().inner().clone();
    input.dispatch("session_start_login")?;
    session
        .start_login()
        .await
        .map_err(SessionError::as_part_error)
}

/// Tauri command that ends the browser sign-in with the given ID.
///
/// A session that it has brought by now ends too. Nothing happens if a newer
/// sign-in has replaced it or if the app shows the person as signed in.
///
/// # Errors
///
/// Returns a redacted [`HostError`] when caller verification or payload
/// validation fails, or when the next start of the app could take the sign-in
/// up again.
#[tauri::command]
pub async fn session_cancel_login(input: HostCommandInput) -> Result<(), HostError> {
    let session = input.app_handle().state::<Session>().inner().clone();
    let id = match input.dispatch("session_cancel_login")? {
        HostResponse::CancelLogin(id) => id,
        HostResponse::Snapshot(_) | HostResponse::Session(_) | HostResponse::Ack => {
            return Err(HostError::internal());
        }
    };
    session
        .cancel_login(id)
        .await
        .map_err(SessionError::as_part_error)
}
