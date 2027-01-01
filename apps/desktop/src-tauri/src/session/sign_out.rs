//! Ends sessions, on this computer first and then on the server.

use std::convert::Infallible;
use std::future::Future;
use std::sync::{Arc, PoisonError};

use super::SessionError;
use super::person::{People, Person};
use super::request::Reply;
use super::service::Service;
use super::vault::AnnouncedSignOut;

/// Keeps the release of an actor waiting for as long as it exists.
pub(super) type Holder = crossbeam_channel::Sender<Infallible>;

/// How the end of an entry in the credential store went.
pub(super) struct Ended {
    /// Whether the next start of the app knows of the end.
    pub is_recorded: bool,
    pub removed: Result<(), SessionError>,
}

impl Ended {
    /// For work that was lost before it could say how it went.
    pub(super) const UNKNOWN: Self = Self {
        is_recorded: false,
        removed: Err(SessionError::StoreUnavailable),
    };
}

/// Records that the server rejected the session, so that no later start opens
/// it. The rejection counts from this call on, like a sign-out.
///
/// The record is written on its own, because a closing actor must not stop it.
/// Through `holder`, quitting waits for it.
pub(super) fn record_rejection(
    service: &Arc<Service>,
    holder: Holder,
) -> impl Future<Output = ()> + Send + use<> {
    service.vault.request_removal();
    let service = Arc::clone(service);
    let recording = tauri::async_runtime::spawn(async move {
        service.vault.record_removal().await;
        drop(holder);
    });
    async {
        let _ = recording.await;
    }
}

/// Removes what the store keeps of a session after [`record_rejection`], and
/// returns how that ended.
pub(super) fn remove_rejected(
    service: &Arc<Service>,
    holder: Holder,
) -> impl Future<Output = Result<(), SessionError>> + Send + use<> {
    let removal = finish_removal(service, Some(holder), |_| Vec::new());
    async { removal.await.removed }
}

/// Ends the new session of a browser sign-in that the person has cancelled. A
/// save of it can still run, or have ended. The end counts from this call on,
/// like a sign-out.
pub(super) fn end_cancelled_session(
    service: &Arc<Service>,
    holder: Holder,
) -> impl Future<Output = Ended> + Send + use<> {
    service.vault.request_removal();
    finish_removal(service, Some(holder), People::take_all)
}

/// Signs everyone out who is known here. Returns and replies how the removal
/// from the store ended.
///
/// The sign-out counts from this call on, so no later start of the session part
/// can open the stored session. All of it runs on its own, because a closing
/// actor must not stop it.
pub(super) fn sign_out(
    service: &Arc<Service>,
    announced: AnnouncedSignOut,
    holder: Option<Holder>,
    reply: Reply<()>,
) -> impl Future<Output = Result<(), SessionError>> + Send + use<> {
    service.vault.request_sign_out(announced);
    let removal = finish_removal(service, holder, People::take_all);
    let signing_out = tauri::async_runtime::spawn(async move {
        let removed = removal.await.removed;
        let _ = reply.send(removed);
        removed
    });
    async {
        signing_out
            .await
            .unwrap_or(Err(SessionError::StoreUnavailable))
    }
}

/// Finishes what an earlier actor or an earlier run of the app left of a
/// sign-out. Reads the entry first, because the server may not have heard of the
/// end of its session. It never hears of a session of another project.
pub(super) async fn finish_sign_out(
    service: &Arc<Service>,
    holder: Holder,
) -> Result<(), SessionError> {
    let stored = service.vault.load_for_removal().await?;
    if let Some(stored) = stored
        && stored.identity.project == service.server.project()
    {
        service.people.replace_current(stored.into());
    }
    service.vault.request_removal();
    finish_removal(service, Some(holder), People::take_all)
        .await
        .removed
}

/// Records the requested removal, carries it out, and ends the sessions of the
/// people whom `take_ended` returns on the server. Quitting always waits until
/// these requests have begun, and through `holder` also for the removal.
///
/// This computer always comes first. The server hears of the end as soon as the
/// record is safe, also when the store makes the person wait or refuses. If the
/// record cannot be written, the server waits for the store instead.
fn finish_removal(
    service: &Arc<Service>,
    holder: Option<Holder>,
    take_ended: fn(&People) -> Vec<Person>,
) -> impl Future<Output = Ended> + Send + use<> {
    let service = Arc::clone(service);
    // Before anyone is taken. A quit that cancels their sign-in right now finds
    // nobody any more, and stops delaying itself.
    let delayed_quit = service.delay_quit();
    let ended = take_ended(&service.people);
    // `ended` holds the watched session too, so no quit has to cancel it.
    drop(service.take_sign_in_watch());
    let removal = tauri::async_runtime::spawn(async move {
        let is_recorded = service.vault.record_removal().await;
        let removed = if is_recorded {
            end_on_server(&service, ended);
            // By now each request delays quitting itself.
            drop(delayed_quit);
            service.vault.finish_change().await
        } else {
            let removed = service.vault.finish_change().await;
            end_on_server(&service, ended);
            drop(delayed_quit);
            removed
        };
        drop(holder);
        Ended {
            is_recorded,
            removed,
        }
    });
    async { removal.await.unwrap_or(Ended::UNKNOWN) }
}

/// Ends the sessions of `people` on the server, each on its own.
pub(super) fn end_on_server(service: &Arc<Service>, people: Vec<Person>) {
    // Delays quitting from here on and not from the task, so that quitting waits
    // also before the task has begun. This takes the locks of `quit_delay` and of
    // the host's guard releases, so `server_sign_outs` is locked only afterwards.
    let endings: Vec<_> = people
        .into_iter()
        .map(|person| end_session(Arc::clone(service), person, service.delay_quit()))
        .collect();
    let runtime = tauri::async_runtime::handle();
    let mut sign_outs = service
        .server_sign_outs
        .lock()
        .unwrap_or_else(PoisonError::into_inner);
    // Drops the sign-outs that the server has answered since the last call.
    while sign_outs.try_join_next().is_some() {}
    for ending in endings {
        sign_outs.spawn_on(ending, runtime.inner());
    }
}

/// Tries again until the server answers. A store that refused the removal still
/// holds the refresh token, and only the server can make that token worthless.
///
/// The access token is used once, while it works. Later attempts renew the
/// session first, and store nothing. A refused renewal means that the session
/// has already ended.
///
/// Quitting waits for each attempt, and not for the pauses between them.
/// `delayed_quit` belongs to the first attempt.
async fn end_session(
    service: Arc<Service>,
    person: Person,
    mut delayed_quit: Option<Box<dyn Send>>,
) {
    let server = &service.server;
    let (refresh_token, mut working) = person.into_tokens();
    let mut pause = service.sign_out_retry;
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
        drop(delayed_quit.take());
        tokio::time::sleep(pause.next_delay()).await;
        delayed_quit = service.delay_quit();
    }
}
