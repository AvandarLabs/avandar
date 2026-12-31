//! Cancels a new sign-in that the app quits too early for.

use std::convert::Infallible;
use std::sync::Arc;

use super::service::Service;
use super::sign_out::end_on_server;
use crate::signals::{Signal, SignalKind};

/// Quitting before a new sign-in is saved on this computer cancels it. The next
/// start asks the person to sign in.
///
/// The [`Service`] keeps this value from before the first save until the store
/// has confirmed it, or a sign-out or a cancel has taken the session. Whoever
/// takes the value out of the service is the one who deals with the session.
pub(super) struct SignInWatch {
    /// Lets quitting wait for the cancellation. It never waits for the save.
    _delayed_quit: Option<Box<dyn Send>>,
    /// Ends the thread that listens for the quit.
    _ends: crossbeam_channel::Sender<Infallible>,
}

impl SignInWatch {
    /// Watches the current person's session. The vault must already know of its
    /// first save, because the app can be quitting by now.
    pub(super) fn start(service: &Arc<Service>) {
        let signals = service.signals.subscribe();
        let (ends, ended) = crossbeam_channel::bounded(0);
        service.keep_sign_in_watch(Self {
            _delayed_quit: service.delay_quit(),
            _ends: ends,
        });
        let watched = Arc::downgrade(service);
        let listening = std::thread::Builder::new()
            .name("avandar-sign-in-watch".into())
            .spawn(move || {
                if wait_for_quit(&signals, &ended)
                    && let Some(service) = watched.upgrade()
                {
                    tauri::async_runtime::block_on(cancel_sign_in(&service));
                }
            });
        if listening.is_err() {
            drop(service.take_sign_in_watch());
        }
    }
}

/// Returns whether the app quits. Otherwise the watch has ended.
fn wait_for_quit(
    signals: &crossbeam_channel::Receiver<Signal>,
    ended: &crossbeam_channel::Receiver<Infallible>,
) -> bool {
    loop {
        let signal = crossbeam_channel::select! {
            recv(signals) -> signal => signal,
            recv(ended) -> _ => return false,
        };
        match signal.map(|signal| signal.kind) {
            // Once a quit has begun, a subscription ends at once.
            Ok(SignalKind::BeforeClose) | Err(_) => return true,
            Ok(
                SignalKind::Start
                | SignalKind::Foreground
                | SignalKind::Wake
                | SignalKind::Network
                | SignalKind::BeforeUpdate,
            ) => {}
        }
    }
}

/// Signs everyone out who is known here, unless the store has confirmed the new
/// session. This never calls the store. As with every sign-out, the record comes
/// before the server.
async fn cancel_sign_in(service: &Arc<Service>) {
    let Some(watch) = service.take_sign_in_watch() else {
        return;
    };
    let ended = match service.vault.cancel_first_save().await {
        Ok(true) => service.people.take_all(),
        Ok(false) => service.people.take_replaced(),
        Err(_) => Vec::new(),
    };
    end_on_server(service, ended);
    // By now each request delays quitting itself.
    drop(watch);
}
