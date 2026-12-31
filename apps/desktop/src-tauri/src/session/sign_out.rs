//! Ends sessions, on this computer first and then on the server.

use std::convert::Infallible;
use std::future::Future;
use std::sync::Arc;

use super::SessionError;
use super::actor::Service;
use super::handle::Reply;
use super::person::Person;

/// Keeps the release of an actor waiting for as long as it exists.
pub(super) type Holder = crossbeam_channel::Sender<Infallible>;

/// Removes the stored session, and returns how that ended.
///
/// The removal counts from this call on, so no later start of the session part
/// can open the stored session. It runs on its own, because a closing actor
/// must not stop it. Through `holder`, quitting waits for it.
pub(super) fn remove_stored(
    service: &Arc<Service>,
    holder: Option<Holder>,
) -> impl Future<Output = Result<(), SessionError>> + Send + use<> {
    service.vault.request_removal();
    let service = Arc::clone(service);
    let removal = tauri::async_runtime::spawn(async move {
        let removed = service.vault.finish_change().await;
        drop(holder);
        removed
    });
    async { removal.await.unwrap_or(Err(SessionError::StoreUnavailable)) }
}

/// Signs out: removes the stored session, and then ends every known session on
/// the server, also when the store refused. Returns and replies how the removal
/// ended. All of it runs on its own, like the removal.
pub(super) fn sign_out(
    service: &Arc<Service>,
    holder: Option<Holder>,
    reply: Reply<()>,
) -> impl Future<Output = Result<(), SessionError>> + Send + use<> {
    let removal = remove_stored(service, holder);
    let ended = service.people.take_all();
    let service = Arc::clone(service);
    let signing_out = tauri::async_runtime::spawn(async move {
        let removed = removal.await;
        end_on_server(&service, ended);
        let _ = reply.send(removed);
        removed
    });
    async {
        signing_out
            .await
            .unwrap_or(Err(SessionError::StoreUnavailable))
    }
}

/// Ends the sessions of `people` on the server, each on its own.
pub(super) fn end_on_server(service: &Arc<Service>, people: Vec<Person>) {
    for person in people {
        tauri::async_runtime::spawn(end_session(Arc::clone(service), person));
    }
}

/// Tries again until the server answers. A store that refused the removal still
/// holds the refresh token, and only the server can make that token worthless.
///
/// The access token is used once, while it works. Later attempts renew the
/// session first, and store nothing. A refused renewal means that the session
/// has already ended.
async fn end_session(service: Arc<Service>, person: Person) {
    let server = &service.server;
    let (refresh_token, mut working) = person.into_tokens();
    let mut pause = service.retry;
    loop {
        let ended = match working.take() {
            Some(token) => server.sign_out(&token).await,
            None => match server.renew(&refresh_token).await {
                Ok(renewed) => server.sign_out(&renewed.access_token).await,
                Err(error) => Err(error),
            },
        };
        if matches!(ended, Ok(()) | Err(SessionError::Rejected)) {
            return;
        }
        tokio::time::sleep(pause.next_delay()).await;
    }
}
