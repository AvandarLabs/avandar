//! What an import and the thread that follows it share.

use std::{
    fmt, fs,
    path::PathBuf,
    sync::{Arc, Mutex},
};

use serde::Serialize;

use super::ImportError;
use crate::{broker::Closer, lock};

/// What an import is doing.
#[derive(Clone, Copy, Debug, Default, Eq, Ord, PartialEq, PartialOrd, Serialize)]
pub enum ImportStep {
    /// The helper starts.
    #[default]
    Opening,
    /// The helper reads the file.
    Reading,
    /// The helper writes the result and may still read the file.
    Writing,
    /// The helper is gone, and its result is checked.
    Checking,
}

/// How far an import has come.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize)]
pub struct ImportProgress {
    pub step: ImportStep,
    /// The length of the result so far. A preview has none.
    pub written_bytes: u64,
}

/// Follows and cancels one call of [`Importer::inspect`] or
/// [`Importer::convert`]. Its clones belong to the same call.
///
/// [`Importer::inspect`]: super::Importer::inspect
/// [`Importer::convert`]: super::Importer::convert
#[derive(Clone, Default)]
pub struct ImportJob(Arc<Mutex<State>>);

#[derive(Default)]
struct State {
    is_cancelled: bool,
    step: ImportStep,
    /// Ends the session of the import, once there is one.
    closer: Option<Closer>,
    /// Where the helper writes the result.
    staged: Option<PathBuf>,
}

impl fmt::Debug for ImportJob {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("ImportJob").finish_non_exhaustive()
    }
}

impl ImportJob {
    /// Ends the import at any point, and its helper with it. The call returns
    /// [`ImportError::Cancelled`] once everything it wrote is deleted. One that
    /// is already over is left as it is, so it can still succeed when a cancel
    /// arrives just as it returns.
    pub fn cancel(&self) {
        let closer = {
            let mut state = lock(&self.0);
            state.is_cancelled = true;
            state.closer.take()
        };
        // Waits until the session takes notice, so the lock is released first.
        if let Some(closer) = closer {
            closer.close();
        }
    }

    /// Returns how far the import has come.
    #[must_use]
    pub fn progress(&self) -> ImportProgress {
        let (step, staged) = {
            let state = lock(&self.0);
            (state.step, state.staged.clone())
        };
        // A helper could put a link there, which must not be followed.
        let written_bytes = staged
            .and_then(|staged| fs::symlink_metadata(staged).ok())
            .map_or(0, |metadata| metadata.len());
        ImportProgress {
            step: if step == ImportStep::Reading && written_bytes > 0 {
                ImportStep::Writing
            } else {
                step
            },
            written_bytes,
        }
    }

    /// Fails once the job is cancelled.
    pub(crate) fn check(&self) -> Result<(), ImportError> {
        if lock(&self.0).is_cancelled {
            Err(ImportError::Cancelled)
        } else {
            Ok(())
        }
    }

    /// Lets a cancel end the session that is about to open. Its result will be
    /// at `staged`.
    pub(crate) fn follow(&self, closer: Closer, staged: PathBuf) -> Result<(), ImportError> {
        {
            let mut state = lock(&self.0);
            state.closer = Some(closer);
            state.staged = Some(staged);
        }
        // An earlier cancel had nothing to close, and a later one has.
        self.check()
    }

    pub(super) fn enter(&self, step: ImportStep) {
        lock(&self.0).step = step;
    }
}
