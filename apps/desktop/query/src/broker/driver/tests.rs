use super::*;

use std::{path::Path, sync::mpsc};

use crate::{
    broker::active::active_run,
    import::{CsvDetails, Details, ImportOptions, WorkbookDetails},
    wire::{ImportAction, Imported},
};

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
        heir: None,
        scratch: Scratch::create(folder.join("scratch")).unwrap(),
    }
}

/// A driver that works on an import, and the end of its caller.
fn importing_driver(folder: &Path) -> (Driver, Receiver<Result<Outcome, QueryError>>) {
    let (asker, answer) = mpsc::sync_channel(1);
    let mut active = active_run();
    active.run.work = Work::Import(Box::new(Import {
        task: ImportTask {
            action: ImportAction::Convert,
            source: "source".into(),
            options: ImportOptions::Parquet,
        },
        asker,
        outcome: None,
    }));
    (driver_with(active, folder), answer)
}

fn imported(outcome: Result<Details, ImportError>) -> Reply {
    Reply::Imported {
        run: 1,
        outcome: outcome.map(|details| Imported {
            columns: Vec::new(),
            rows: 3,
            details,
        }),
    }
}

const DONE: Reply = Reply::Done {
    run: 1,
    result: Ok(()),
};

#[test]
fn an_import_is_answered_only_after_the_last_measurement() {
    let folder = tempfile::tempdir().unwrap();
    let (mut driver, answer) = importing_driver(folder.path());

    driver.handle(Event::Reply(Ok(imported(Ok(Details::Parquet)))));
    assert!(answer.try_recv().is_err(), "the run is not over");
    driver.handle(Event::Reply(Ok(DONE)));
    assert!(answer.try_recv().is_err(), "nothing was measured");
    driver.accept_measurement();

    let outcome = answer.try_recv().unwrap().unwrap();
    assert_eq!(outcome.map(|imported| imported.rows), Ok(3));
}

#[test]
fn an_import_that_passes_a_limit_after_its_outcome_does_not_succeed() {
    let folder = tempfile::tempdir().unwrap();
    let (mut driver, answer) = importing_driver(folder.path());
    driver.handle(Event::Reply(Ok(imported(Ok(Details::Parquet)))));
    driver.handle(Event::Reply(Ok(DONE)));

    driver.end(QueryError::ScratchLimit);

    let outcome = answer.try_recv().unwrap();
    assert!(matches!(outcome, Err(QueryError::ScratchLimit)));
}

#[test]
fn an_import_keeps_its_own_reason_when_the_helper_stops_after_it() {
    let folder = tempfile::tempdir().unwrap();
    let (mut driver, answer) = importing_driver(folder.path());
    driver.handle(Event::Reply(Ok(imported(Err(ImportError::BrokenFile)))));

    driver.handle(Event::Reply(Ok(Reply::Ended {
        run: 1,
        error: QueryError::EngineUnavailable,
    })));

    let outcome = answer.try_recv().unwrap();
    assert!(matches!(outcome, Ok(Err(ImportError::BrokenFile))));
}

/// Gives `driver` a helper that reads until its input ends and says nothing
/// before that, so only the driver can end it.
#[cfg(target_os = "macos")]
fn start_silent_helper(driver: &mut Driver) {
    use crate::{HelperProgram, broker::helper::Purpose};

    let program = HelperProgram::new("/usr/bin/tail").unwrap();
    let (replies, events) = mpsc::sync_channel(0);
    let (scratch, limits) = (&driver.scratch, driver.limits);
    let helper = Helper::launch(
        &program,
        scratch,
        Vec::new(),
        limits,
        Purpose::Import,
        replies,
    );
    driver.helper = Some(helper.unwrap());
    driver.events = events;
}

#[test]
fn a_helper_that_breaks_the_rules_of_an_import_ends_its_session() {
    let page = || Reply::Page {
        run: 1,
        page: Vec::new(),
    };
    let only_the_library_knows = [
        ImportError::Cancelled,
        ImportError::HandleUnknown,
        ImportError::SourceMissing,
        ImportError::SourceLocked,
        ImportError::SourceChanged,
    ]
    .map(|reason| vec![imported(Err(reason)), DONE]);
    for replies in [
        vec![DONE],
        vec![page(), imported(Ok(Details::Parquet)), DONE],
        vec![imported(Ok(Details::Parquet)), page(), DONE],
        vec![
            imported(Ok(Details::Parquet)),
            imported(Ok(Details::Parquet)),
            DONE,
        ],
        // The chosen file is Parquet.
        vec![imported(Ok(Details::Csv(CsvDetails::default()))), DONE],
        vec![
            imported(Ok(Details::Workbook(WorkbookDetails::default()))),
            DONE,
        ],
    ]
    .into_iter()
    .chain(only_the_library_knows)
    {
        let folder = tempfile::tempdir().unwrap();
        let (mut driver, answer) = importing_driver(folder.path());
        #[cfg(target_os = "macos")]
        start_silent_helper(&mut driver);

        for reply in replies {
            driver.handle(Event::Reply(Ok(reply)));
        }
        driver.accept_measurement();

        let outcome = answer.try_recv().unwrap();
        assert!(matches!(outcome, Err(QueryError::HelperStopped)));
        assert!(driver.helper.is_none(), "the helper still runs");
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
