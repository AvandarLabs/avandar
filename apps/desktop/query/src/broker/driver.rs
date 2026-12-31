//! The one thread of a session that decides anything about it.

use std::{
    collections::VecDeque,
    io, mem,
    sync::mpsc::{Receiver, RecvTimeoutError},
    time::{Duration, Instant},
};

use super::{
    active::{Active, MEASURE_INTERVAL, Progress, Run},
    helper::Helper,
    scratch::Scratch,
    session::{Answer, Event, Unread, reply},
};
use crate::{
    ArrowPage, Limits, QueryError, Scope, lock,
    wire::{MAX_TEXT_BYTES, Reply, Request},
};

use super::MAX_WAITING;

/// How long a helper may take to clean up a cancelled run.
const CANCEL_LIMIT: Duration = Duration::from_secs(5);

/// Owns one session. It lives on a thread of its own until the session closes.
///
/// Fields drop in order: the way for callers first, and the scratch folder last,
/// after its helper.
pub(super) struct Driver {
    pub(super) scope: Scope,
    pub(super) limits: Limits,
    pub(super) events: Receiver<Event>,
    /// Empty once the session is closed.
    pub(super) helper: Option<Helper>,
    pub(super) run_count: u64,
    pub(super) waiting: VecDeque<Run>,
    pub(super) active: Option<Active>,
    pub(super) unread: Unread,
    pub(super) scratch: Scratch,
}

impl Driver {
    pub(super) fn drive(mut self) {
        while self.helper.is_some() {
            match self.next_event() {
                Ok(event) => self.handle(event),
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => return,
            }
            self.enforce_limits();
            self.start_next_run();
        }
    }

    fn next_event(&self) -> Result<Event, RecvTimeoutError> {
        let active = self.active.as_ref();
        let due = active.map(|active| active.due.min(active.measure_at));
        due.map_or_else(
            || {
                self.events
                    .recv()
                    .map_err(|_| RecvTimeoutError::Disconnected)
            },
            |due| {
                self.events
                    .recv_timeout(due.saturating_duration_since(Instant::now()))
            },
        )
    }

    fn handle(&mut self, event: Event) {
        match event {
            Event::Scope(answer) => reply(&answer, Ok(self.scope.clone())),
            Event::Start { sql, answer } => reply(&answer, self.enqueue(sql)),
            Event::Next { run, answer } => self.next(run, answer),
            Event::Cancel { run, answer } => {
                self.cancel(run);
                reply(&answer, Ok(()));
            }
            Event::Close => self.helper = None,
            Event::Reply(reply) => self.handle_reply(reply),
        }
    }

    fn enqueue(&mut self, sql: String) -> Result<u64, QueryError> {
        if sql.len() > MAX_TEXT_BYTES {
            return Err(QueryError::StatementTooLong);
        }
        if self.waiting.len() >= MAX_WAITING {
            return Err(QueryError::TooManyWaiting);
        }
        self.run_count += 1;
        self.waiting.push_back(Run {
            number: self.run_count,
            sql,
            askers: VecDeque::new(),
        });
        Ok(self.run_count)
    }

    fn next(&mut self, run: u64, asker: Answer<Option<ArrowPage>>) {
        if let Some(active) = self.current(run) {
            active.run.askers.push_back(asker);
            self.hand_over();
        } else if let Some(waiting) = self.waiting.iter_mut().find(|other| other.number == run) {
            waiting.askers.push_back(asker);
        } else {
            let result = lock(&self.unread).remove(&run);
            reply(
                &asker,
                result.map_or(Err(QueryError::QueryClosed), |result| result.map(|()| None)),
            );
        }
    }

    fn cancel(&mut self, run: u64) {
        if let Some(active) = self.current(run) {
            active.is_cancelled = true;
            // A helper that is done with the run does not answer a cancel.
            if !matches!(active.progress, Progress::Ended(_)) {
                active.progress = Progress::Awaited;
            }
            active.due = active.due.min(Instant::now() + CANCEL_LIMIT);
            let askers = mem::take(&mut active.run.askers);
            self.settle(run, askers, Err(QueryError::Cancelled));
            if let Some(helper) = &self.helper {
                helper.send(Request::Cancel { run });
            }
        } else if let Some(index) = self.waiting.iter().position(|other| other.number == run)
            && let Some(waiting) = self.waiting.remove(index)
        {
            self.settle(run, waiting.askers, Err(QueryError::Cancelled));
        }
    }

    /// The active run, when it has this number and was not cancelled.
    fn current(&mut self, run: u64) -> Option<&mut Active> {
        self.active
            .as_mut()
            .filter(|active| active.run.number == run && !active.is_cancelled)
    }

    /// Gives the page to whoever asked first, and asks the helper for another
    /// only when someone still waits.
    fn hand_over(&mut self) {
        let Some(active) = &mut self.active else {
            return;
        };
        if matches!(active.progress, Progress::Holding(_))
            && let Some(asker) = active.run.askers.pop_front()
            && let Progress::Holding(page) = mem::replace(&mut active.progress, Progress::Idle)
        {
            reply(&asker, Ok(Some(page)));
        }
        if !active.run.askers.is_empty() && matches!(active.progress, Progress::Idle) {
            active.progress = Progress::Awaited;
            if let Some(helper) = &self.helper {
                helper.send(Request::Next {
                    run: active.run.number,
                });
            }
        }
    }

    fn handle_reply(&mut self, reply: io::Result<Reply>) {
        let is_awaited = |run: u64| {
            self.active.as_ref().is_some_and(|active| {
                active.run.number == run && matches!(active.progress, Progress::Awaited)
            })
        };
        match reply {
            Ok(Reply::Page { run, page }) if is_awaited(run) => self.accept_page(page),
            Ok(Reply::Done { run, result }) if is_awaited(run) => {
                if let Some(active) = &mut self.active {
                    active.accept_end(result);
                }
            }
            Ok(Reply::Ended { run, error }) if is_awaited(run) => self.end(error),
            // The helper is gone, or nothing that it says can be trusted any
            // more.
            Ok(
                Reply::Ready
                | Reply::Refused(_)
                | Reply::Page { .. }
                | Reply::Done { .. }
                | Reply::Ended { .. },
            )
            | Err(_) => self.end(QueryError::HelperStopped),
        }
    }

    fn accept_page(&mut self, page: Vec<u8>) {
        let Some(active) = &mut self.active else {
            return;
        };
        // The cancelled run's last reply is still to come.
        if active.is_cancelled {
            return;
        }
        active.received_bytes += page.len() as u64;
        if active.received_bytes > self.limits.result_bytes {
            self.end(QueryError::ResultLimit);
            return;
        }
        active.progress = Progress::Holding(ArrowPage(page));
        self.hand_over();
    }

    fn enforce_limits(&mut self) {
        let now = Instant::now();
        // A session that was just closed has nothing left to measure.
        let (Some(helper), Some(active)) = (&self.helper, &mut self.active) else {
            return;
        };
        if active.due <= now {
            self.end(QueryError::TimeLimit);
        } else if active.measure_at <= now {
            match active.measure(helper, &self.scratch, &self.limits) {
                Ok(true) => self.accept_measurement(),
                // The next turn goes on with the count.
                Ok(false) => {}
                Err(error) => self.end(error),
            }
        }
    }

    /// Goes on after a measurement that found nothing above its limit.
    fn accept_measurement(&mut self) {
        let Some(active) = &mut self.active else {
            return;
        };
        active.scratch_count = None;
        active.measure_at = Instant::now() + MEASURE_INTERVAL;
        if let Progress::Ended(result) = active.progress {
            self.finish(result);
        }
    }

    fn start_next_run(&mut self) {
        let Some(helper) = &self.helper else {
            return;
        };
        if self.active.is_some() {
            return;
        }
        let Some(mut run) = self.waiting.pop_front() else {
            return;
        };
        helper.send(Request::Start {
            run: run.number,
            sql: mem::take(&mut run.sql),
        });
        self.active = Some(Active::new(run, self.limits.run_time));
    }

    /// Closes the session. The helper is gone when the active run gets `error`.
    /// The runs that wait never start.
    fn end(&mut self, error: QueryError) {
        self.helper = None;
        self.finish(Err(error));
    }

    fn finish(&mut self, result: Result<(), QueryError>) {
        if let Some(active) = self.active.take()
            && !active.is_cancelled
        {
            self.settle(active.run.number, active.run.askers, result);
        }
    }

    /// Tells everyone who waits for a run how it ended, or keeps the result for
    /// the next call.
    fn settle(
        &self,
        run: u64,
        askers: VecDeque<Answer<Option<ArrowPage>>>,
        result: Result<(), QueryError>,
    ) {
        if askers.is_empty() {
            lock(&self.unread).insert(run, result);
        }
        for asker in askers {
            reply(&asker, result.map(|()| None));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    use std::{path::Path, sync::mpsc};

    use crate::broker::active::active_run;

    #[test]
    fn a_run_does_not_succeed_when_its_session_closes_first() {
        let folder = tempfile::tempdir().unwrap();
        let (asker, answer) = mpsc::sync_channel(1);
        let mut active = active_run();
        active.run.askers.push_back(asker);
        active.accept_end(Ok(()));
        let mut driver = driver_with(active, folder.path());

        driver.handle(Event::Close);
        driver.enforce_limits();
        drop(driver);

        assert!(answer.recv().is_err(), "the caller got a result");
    }

    /// A driver without a helper that works on `active`.
    fn driver_with(active: Active, folder: &Path) -> Driver {
        let (_callers, events) = mpsc::sync_channel(0);
        Driver {
            scope: Scope {
                project: String::new(),
                person: String::new(),
                workspace: String::new(),
                public_revision: None,
            },
            limits: Limits::default(),
            events,
            helper: None,
            run_count: 1,
            waiting: VecDeque::new(),
            active: Some(active),
            unread: Unread::default(),
            scratch: Scratch::create(folder.join("scratch")).unwrap(),
        }
    }

    #[test]
    fn cancelling_answers_a_caller_that_waits_for_a_page() {
        let folder = tempfile::tempdir().unwrap();
        let mut driver = driver_with(active_run(), folder.path());
        let (asker, page) = mpsc::sync_channel(1);
        driver.handle(Event::Next {
            run: 1,
            answer: asker,
        });
        assert!(page.try_recv().is_err(), "the caller does not wait");
        let (answer, _cancelled) = mpsc::sync_channel(1);

        driver.handle(Event::Cancel { run: 1, answer });

        assert_eq!(page.try_recv(), Ok(Err(QueryError::Cancelled)));
    }
}
