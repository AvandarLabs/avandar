//! The query that a session's helper is working on.

use std::{
    collections::VecDeque,
    time::{Duration, Instant},
};

use super::{
    helper::Helper,
    scratch::{Count, Scratch},
    session::Answer,
};
use crate::{ArrowPage, Limits, QueryError};

/// How often a session's helper and scratch folder are measured during a run.
pub(super) const MEASURE_INTERVAL: Duration = Duration::from_millis(50);

/// A query that is not over yet.
pub(super) struct Run {
    pub(super) number: u64,
    pub(super) sql: String,
    pub(super) askers: VecDeque<Answer<Option<ArrowPage>>>,
}

/// Where the helper's work on a run stands.
pub(super) enum Progress {
    /// The helper owes a reply.
    Awaited,
    /// A page is held until a caller takes it.
    Holding(ArrowPage),
    /// The helper waits to be asked for the next page.
    Idle,
    /// The result that the helper reported. Callers get it once the helper and
    /// its scratch folder are measured again.
    Ended(Result<(), QueryError>),
}

/// The query that the helper is working on.
pub(super) struct Active {
    pub(super) run: Run,
    pub(super) progress: Progress,
    /// Its callers were told that it is over. Only its cleanup is left.
    pub(super) is_cancelled: bool,
    pub(super) received_bytes: u64,
    /// When the broker gives up on the run or on its cleanup.
    pub(super) due: Instant,
    /// When to measure the helper and its scratch folder again.
    pub(super) measure_at: Instant,
    /// The part of the scratch folder that is counted so far, unless the driver
    /// is between two counts.
    pub(super) scratch_count: Option<Count>,
}

impl Active {
    /// The helper has just been asked to start `run`.
    pub(super) fn new(run: Run, run_time: Duration) -> Self {
        let now = Instant::now();
        Self {
            run,
            progress: Progress::Awaited,
            is_cancelled: false,
            received_bytes: 0,
            due: now + run_time,
            measure_at: now + MEASURE_INTERVAL,
            scratch_count: None,
        }
    }

    /// Keeps the result of the run until everything is measured once more, from
    /// the start, because the run can have written to scratch until now.
    pub(super) fn accept_end(&mut self, result: Result<(), QueryError>) {
        self.progress = Progress::Ended(result);
        self.scratch_count = None;
        self.measure_at = Instant::now();
    }

    /// Measures the whole helper and the next part of its scratch folder.
    /// Returns whether that was the last part, or the limit that was passed.
    pub(super) fn measure(
        &mut self,
        helper: &Helper,
        scratch: &Scratch,
        limits: &Limits,
    ) -> Result<bool, QueryError> {
        match helper.process.exceeds_memory_limit() {
            Ok(false) => {}
            Ok(true) => return Err(QueryError::MemoryLimit),
            Err(_) => return Err(QueryError::EngineUnavailable),
        }
        // A folder that cannot be counted is as good as full.
        let scratch_count = match &mut self.scratch_count {
            Some(scratch_count) => scratch_count,
            None => self
                .scratch_count
                .insert(Count::start(&scratch.0).map_err(|_| QueryError::ScratchLimit)?),
        };
        scratch_count.go_on(limits)
    }
}

/// A run whose helper has just been asked to start it.
#[cfg(test)]
pub(super) fn active_run() -> Active {
    let run = Run {
        number: 1,
        sql: String::new(),
        askers: VecDeque::new(),
    };
    Active::new(run, Limits::default().run_time)
}

#[cfg(test)]
mod tests {
    use super::*;

    use std::fs::File;

    use crate::broker::scratch::TURN_ENTRIES;

    #[test]
    fn a_result_is_held_until_scratch_is_counted_from_the_start() {
        let folder = tempfile::tempdir().unwrap();
        for file in 0..TURN_ENTRIES {
            File::create(folder.path().join(file.to_string())).unwrap();
        }
        let mut scratch_count = Count::start(folder.path()).unwrap();
        assert_eq!(scratch_count.go_on(&Limits::default()), Ok(false));
        assert!(scratch_count.entries > 0);
        let mut active = active_run();
        active.scratch_count = Some(scratch_count);

        active.accept_end(Ok(()));

        assert!(matches!(active.progress, Progress::Ended(Ok(()))));
        assert!(active.scratch_count.is_none(), "the old count went on");
        assert!(active.measure_at <= Instant::now());
    }
}
