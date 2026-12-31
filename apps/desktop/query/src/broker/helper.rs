//! Starts a session's helper and moves messages to and from it.

use std::{
    path::PathBuf,
    sync::mpsc::{self, Receiver, RecvTimeoutError, Sender, SyncSender},
    thread::{self, JoinHandle},
    time::Duration,
};

use super::{scratch::Scratch, session::Event};
use crate::{
    HelperProgram, Limits, QueryError,
    sandbox::{self, Access, Confined, Pipes, Process},
    wire::{Reply, Request, receive_reply, send},
};

/// How long a new helper may take to start its engine. The first start of a new
/// program is slow, because the system checks it.
pub(super) const START_LIMIT: Duration = Duration::from_secs(60);

/// What a session is opened for.
#[derive(Clone, Copy)]
pub(super) enum Purpose {
    Queries,
    Import,
}

impl Purpose {
    /// The time zone of the session's engine. A person who asks about a day
    /// means one of their own, but what a file says must not depend on the
    /// computer that imports it.
    fn time_zone(self) -> Option<String> {
        match self {
            Self::Queries => iana_time_zone::get_timezone().ok(),
            Self::Import => Some("UTC".into()),
        }
    }
}

/// Waits for a new helper's first reply, which says whether its engine is ready.
pub(super) fn wait_until_ready(
    events: &Receiver<Event>,
    limit: Duration,
) -> Result<(), QueryError> {
    match events.recv_timeout(limit) {
        Ok(Event::Reply(Ok(Reply::Ready))) => Ok(()),
        Ok(Event::Reply(Ok(Reply::Refused(error)))) => Err(error),
        Err(RecvTimeoutError::Timeout) => Err(QueryError::EngineUnavailable),
        Ok(Event::Close) => Err(QueryError::SessionClosed),
        Ok(
            Event::Scope(_)
            | Event::Start { .. }
            | Event::Import { .. }
            | Event::Next { .. }
            | Event::Cancel { .. }
            | Event::HandOver(_)
            | Event::Reply(
                Err(_)
                | Ok(
                    Reply::Page { .. }
                    | Reply::Imported { .. }
                    | Reply::Done { .. }
                    | Reply::Ended { .. },
                ),
            ),
        )
        | Err(RecvTimeoutError::Disconnected) => Err(QueryError::ConfinementFailed),
    }
}

/// A running helper.
pub(super) struct Helper {
    requests: Sender<Request>,
    pub(super) process: Process,
}

impl Helper {
    /// Starts a helper. Its first reply says whether its engine is ready.
    pub(super) fn launch(
        program: &HelperProgram,
        scratch: &Scratch,
        files: Vec<PathBuf>,
        limits: Limits,
        purpose: Purpose,
        events: SyncSender<Event>,
    ) -> Result<Self, QueryError> {
        let access = Access {
            files,
            scratch: scratch.path().to_path_buf(),
        };
        let Confined { pipes, process } =
            sandbox::launch(program, &[], &access, limits.helper_memory_bytes)
                .map_err(|_| QueryError::ConfinementFailed)?;
        let helper = Self {
            requests: connect(pipes, events)?,
            process,
        };
        helper.send(Request::Open {
            files: access.files,
            scratch: access.scratch,
            limits,
            time_zone: purpose.time_zone(),
        });
        Ok(helper)
    }

    pub(super) fn send(&self, request: Request) {
        // Fails only when the helper has stopped, which its last reply reports.
        let _ = self.requests.send(request);
    }
}

/// Moves messages between a helper's pipes and its session's driver, so a
/// helper that stops reading or writing never holds up the driver. Both threads
/// end once the helper is gone.
fn connect(pipes: Pipes, events: SyncSender<Event>) -> Result<Sender<Request>, QueryError> {
    let Pipes {
        mut input,
        mut output,
    } = pipes;
    let (sender, requests) = mpsc::channel::<Request>();
    spawn(move || {
        for request in requests {
            if send(&mut input, &request).is_err() {
                return;
            }
        }
    })?;
    spawn(move || {
        loop {
            let reply = receive_reply(&mut output);
            let is_last = reply.is_err();
            if events.send(Event::Reply(reply)).is_err() || is_last {
                return;
            }
        }
    })?;
    Ok(sender)
}

pub(super) fn spawn(work: impl FnOnce() + Send + 'static) -> Result<JoinHandle<()>, QueryError> {
    thread::Builder::new()
        .name("avandar-query".into())
        .spawn(work)
        .map_err(|_| QueryError::EngineUnavailable)
}

#[cfg(test)]
mod tests {
    use super::*;

    use std::io::ErrorKind;

    #[test]
    fn a_helper_that_does_not_reply_in_time_is_unavailable() {
        let (_helper, events) = mpsc::sync_channel(0);

        let waited = wait_until_ready(&events, Duration::from_millis(1));

        assert_eq!(waited, Err(QueryError::EngineUnavailable));
    }

    #[test]
    fn a_session_that_is_closed_while_it_opens_does_not_wait_for_its_helper() {
        let (caller, events) = mpsc::sync_channel(1);
        caller.send(Event::Close).unwrap();

        let waited = wait_until_ready(&events, START_LIMIT);

        assert_eq!(waited, Err(QueryError::SessionClosed));
    }

    #[test]
    fn an_import_runs_in_utc_and_a_query_in_the_zone_of_the_computer() {
        assert_eq!(Purpose::Import.time_zone().as_deref(), Some("UTC"));
        assert_eq!(
            Purpose::Queries.time_zone(),
            iana_time_zone::get_timezone().ok()
        );
    }

    #[test]
    fn a_helper_that_ends_or_breaks_the_format_before_it_is_ready_is_not_confined() {
        for first in [
            Err(ErrorKind::UnexpectedEof.into()),
            Err(ErrorKind::InvalidData.into()),
            Ok(Reply::Done {
                run: 1,
                result: Ok(()),
            }),
        ] {
            let (helper, events) = mpsc::sync_channel(1);
            helper.send(Event::Reply(first)).unwrap();

            let waited = wait_until_ready(&events, START_LIMIT);

            assert_eq!(waited, Err(QueryError::ConfinementFailed));
        }
    }
}
