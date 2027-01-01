//! An import can be followed and cancelled, stays within its limits, and leaves
//! only the result that its caller holds.

use std::{
    fmt::Write as _,
    time::{Duration, Instant},
};

use super::{
    workbook_files::{Sheet, numbers, workbook},
    *,
};

/// Converts `file` and cancels as soon as `is_time` says so. Returns the result
/// and how long the import went on after that.
fn cancel_when(
    importer: &Fixture,
    file: FileHandle,
    is_time: impl Fn(&ImportJob) -> bool,
) -> (Result<StagedDataset, ImportError>, Duration) {
    let job = ImportJob::default();
    thread::scope(|threads| {
        let import = threads.spawn(|| convert_with(importer, file, &job));
        wait_until("the import never came that far", || is_time(&job));
        let cancelled = Instant::now();
        job.clone().cancel();
        (import.join().unwrap(), cancelled.elapsed())
    })
}

fn cancel_after_first_written_byte(
    importer: &Fixture,
    file: FileHandle,
) -> (Result<StagedDataset, ImportError>, Duration) {
    cancel_when(importer, file, |job| job.progress().written_bytes > 0)
}

#[test]
fn cancelling_during_the_copy_leaves_no_file() {
    let importer = importer();
    let (result, _) = cancel_after_first_written_byte(&importer, large_parquet(&importer));
    assert_eq!(result.err(), Some(ImportError::Cancelled));
    assert!(scratch_is_empty(&importer));
    importer.assert_nothing_left();
}

#[test]
fn a_job_that_was_cancelled_first_opens_no_session() {
    let importer = importer();
    let file = importer.admit(&sample_parquet(&importer)).unwrap();
    let job = ImportJob::default();
    job.cancel();

    let staged = convert_with(&importer, file, &job);
    let preview = importer.inspect(scope("a"), file, &ImportOptions::Parquet, &job);

    assert_eq!(staged.err(), Some(ImportError::Cancelled));
    assert_eq!(preview.err(), Some(ImportError::Cancelled));
    assert_eq!(job.progress().step, ImportStep::Opening);
    importer.assert_nothing_left();
    // Only that job is over.
    assert!(convert(&importer, file).is_ok());
}

/// The program takes the place of the helper. It reads until its input ends
/// and says nothing before that, so the session never gets ready.
#[cfg(target_os = "macos")]
#[test]
fn cancelling_while_the_helper_starts_ends_it_at_once() {
    let importer = Fixture::with("/usr/bin/tail".as_ref(), Limits::for_import());
    let file = importer
        .admit(&importer.store("file.parquet", b"text"))
        .unwrap();

    let (result, time) = cancel_when(&importer, file, |job| {
        importer.num_helpers() == 1 && job.progress().step == ImportStep::Opening
    });

    assert_eq!(result.err(), Some(ImportError::Cancelled));
    assert!(time < Duration::from_secs(20), "{time:?}");
    importer.assert_nothing_left();
}

#[test]
fn cancelling_during_the_final_check_leaves_no_file() {
    let importer = importer();
    let file = large_parquet(&importer);

    let (result, _) = cancel_when(&importer, file, |job| {
        job.progress().step == ImportStep::Checking
    });

    assert_eq!(result.err(), Some(ImportError::Cancelled));
    importer.assert_nothing_left();
}

/// An import or a preview, and the moment it returned. That comes before its
/// result is dropped, which takes a while.
type Call<'a> = dyn Fn(&ImportJob) -> (Result<(), ImportError>, Instant) + Sync + 'a;

/// Whatever an import or a preview is doing when the cancel arrives, it ends
/// the same way. Only one that is over by then succeeds.
#[test]
fn a_cancel_well_before_the_end_returns_cancelled_and_leaves_nothing() {
    let importer = importer();
    let parquet = importer.admit_parquet(
        "medium.parquet",
        "SELECT md5(i::VARCHAR) AS label FROM range(300000) numbers(i)",
    );
    let workbook = workbook(&[numbers(20_000, 4)]);
    let workbook = importer
        .admit(&importer.store("medium.xlsx", &workbook))
        .unwrap();
    for file in [parquet, workbook] {
        cancel_at_many_moments(&importer, file);
    }
}

fn cancel_at_many_moments(importer: &Fixture, file: FileHandle) {
    let options = options_for(importer, file);
    let convert = |job: &ImportJob| {
        let staged = convert_with(importer, file, job);
        let returned = Instant::now();
        (staged.map(drop), returned)
    };
    let inspect = |job: &ImportJob| {
        let preview = importer.inspect(scope("a"), file, &options, job);
        let returned = Instant::now();
        (preview.map(drop), returned)
    };
    let calls: [&Call; 2] = [&convert, &inspect];

    for call in calls {
        let started = Instant::now();
        let (result, returned) = call(&ImportJob::default());
        assert_eq!(result, Ok(()));
        let whole = returned - started;
        // A call that was over when its cancel arrived may still take this long
        // to return. It is far less than a whole call, so a cancel that does
        // nothing is noticed.
        let tolerance = whole / 4;
        for part in 0..20 {
            let job = ImportJob::default();
            let (cancelled, (result, returned)) = thread::scope(|threads| {
                let import = threads.spawn(|| call(&job));
                thread::sleep(whole * part / 20);
                let cancelled = Instant::now();
                job.cancel();
                (cancelled, import.join().unwrap())
            });
            if returned < cancelled {
                assert_eq!(result, Ok(()), "part {part}");
            } else if returned - cancelled > tolerance {
                assert_eq!(result, Err(ImportError::Cancelled), "part {part}");
            } else {
                let is_allowed = matches!(result, Ok(()) | Err(ImportError::Cancelled));
                assert!(is_allowed, "part {part}: {result:?}");
            }
            importer.assert_nothing_left();
        }
    }
}

#[test]
fn progress_names_each_step_and_counts_the_bytes_of_the_result() {
    let importer = importer();
    let file = large_parquet(&importer);
    let job = ImportJob::default();
    assert_eq!(job.progress(), avandar_query::ImportProgress::default());

    let (staged, seen) = thread::scope(|threads| {
        let import = threads.spawn(|| convert_with(&importer, file, &job));
        let mut seen = Vec::new();
        while !import.is_finished() {
            seen.push(job.progress());
            thread::sleep(Duration::from_millis(1));
        }
        (import.join().unwrap().unwrap(), seen)
    });

    let mut steps: Vec<_> = seen.iter().map(|progress| progress.step).collect();
    steps.dedup();
    assert_eq!(
        steps,
        [
            ImportStep::Opening,
            ImportStep::Reading,
            ImportStep::Writing,
            ImportStep::Checking
        ]
    );
    let bytes: Vec<_> = seen.iter().map(|progress| progress.written_bytes).collect();
    assert!(bytes.is_sorted(), "{bytes:?}");
    assert_eq!(bytes.last(), Some(&staged.length()));
    assert!(seen.iter().all(|progress| {
        (progress.written_bytes == 0) == (progress.step < ImportStep::Writing)
    }));
}

#[test]
fn the_result_outlives_its_session_and_is_deleted_with_its_owner() {
    let importer = importer();
    let file = importer.admit_parquet(
        "rows.parquet",
        "SELECT i, i::VARCHAR AS label FROM range(1000) numbers(i)",
    );

    let staged = convert(&importer, file).unwrap();

    #[cfg(unix)]
    assert_eq!(importer.num_helpers(), 0);
    let [folder] = scratch_folders(&importer).try_into().unwrap();
    let bytes = bytes_of(&staged);
    assert_eq!(staged.length(), bytes.len() as u64);
    assert_eq!(staged.digest(), <[u8; 32]>::from(Sha256::digest(&bytes)));
    assert_eq!(bytes_of(&staged), bytes, "a second reader starts elsewhere");
    assert_eq!(staged.rows(), 1000);
    assert_eq!(
        columns(staged.columns()),
        [("i", "BIGINT"), ("label", "VARCHAR")]
    );
    assert!(matches!(staged.details(), Details::Parquet));

    drop(staged);
    assert!(!folder.exists());
    importer.assert_nothing_left();
}

#[test]
fn a_preview_leaves_nothing_behind() {
    let importer = importer();
    let file = importer.admit(&sample_parquet(&importer)).unwrap();
    let job = ImportJob::default();

    let preview = importer.inspect(scope("a"), file, &ImportOptions::Parquet, &job);

    assert!(preview.is_ok());
    assert_eq!(job.progress().written_bytes, 0);
    importer.assert_nothing_left();
}

#[test]
fn an_import_that_passes_a_limit_names_it_and_leaves_no_file() {
    let limits = Limits::for_import();
    for (limits, error) in [
        (
            Limits {
                scratch_bytes: 1024 * 1024,
                ..limits
            },
            ImportError::ScratchLimit,
        ),
        (
            Limits {
                run_time: Duration::from_millis(200),
                ..limits
            },
            ImportError::TimeLimit,
        ),
        (
            Limits {
                memory_bytes: 4 * 1024 * 1024,
                ..limits
            },
            ImportError::MemoryLimit,
        ),
        (
            Limits {
                scratch_entries: 1,
                ..limits
            },
            ImportError::Engine(QueryError::InvalidLimits),
        ),
    ] {
        let importer = importer_with(limits);
        let file = large_parquet(&importer);
        assert_eq!(convert(&importer, file).err(), Some(error));
        importer.assert_nothing_left();
    }
}

/// More rows than the engine writes together, so they become several groups.
#[test]
fn the_rows_of_every_format_keep_their_order() {
    const NUM_ROWS: u32 = 100_000;
    let importer = importer();
    let mut csv = String::from("id\n");
    let mut sheet = Sheet::new("Numbers");
    sheet.row(&["<c t=\"str\"><v>id</v></c>"]);
    for id in 0..NUM_ROWS {
        writeln!(csv, "{id}").unwrap();
        sheet.row(&[&format!("<c><v>{id}</v></c>")]);
    }
    for path in [
        importer.store("ordered.csv", csv.as_bytes()),
        importer.store("ordered.xlsx", &workbook(&[sheet])),
        importer.store_parquet(
            "ordered.parquet",
            &format!("SELECT id FROM range({NUM_ROWS}) numbers(id)"),
            "",
        ),
    ] {
        let staged = convert(&importer, importer.admit(&path).unwrap()).unwrap();

        let in_place = query_staged(
            &importer,
            &staged,
            "SELECT count(*) FILTER (id = place)::VARCHAR \
             FROM (SELECT id, row_number() OVER () - 1 AS place FROM staged)",
        );
        assert_eq!(in_place, Some(NUM_ROWS.to_string()), "{}", path.display());
    }
}

#[test]
fn an_import_gets_more_time_and_scratch_than_a_query() {
    let import = Limits::for_import();
    assert_eq!(import.run_time, Duration::from_secs(30 * 60));
    assert_eq!(import.scratch_bytes, 8 * 1024 * 1024 * 1024);
    assert_eq!(import.scratch_entries, 40_000);
    assert_eq!(import.import_columns, 1_000);
    let rest = Limits {
        run_time: Limits::default().run_time,
        scratch_bytes: Limits::default().scratch_bytes,
        scratch_entries: Limits::default().scratch_entries,
        ..import
    };
    assert_eq!(rest, Limits::default());
    assert!(import.run_time > Limits::default().run_time);
    assert!(import.scratch_bytes > Limits::default().scratch_bytes);
    assert!(import.scratch_entries > Limits::default().scratch_entries);
}

#[cfg(unix)]
#[test]
fn a_helper_that_ends_during_the_copy_leaves_no_file() {
    // Slow enough to find the helper before it is done.
    let importer = importer_with(Limits {
        threads: 1,
        ..Limits::for_import()
    });
    let file = large_parquet(&importer);
    let job = ImportJob::default();

    let result = thread::scope(|threads| {
        let import = threads.spawn(|| convert_with(&importer, file, &job));
        wait_until("the helper never started", || importer.num_helpers() == 1);
        let helpers = common::own_helpers_in(importer.root.path());
        wait_until("nothing was written", || job.progress().written_bytes > 0);
        let killed = std::process::Command::new("/bin/kill")
            .args(["-KILL", &helpers[0]])
            .status();
        assert!(killed.unwrap().success());
        import.join().unwrap()
    });

    assert_eq!(
        result.err(),
        Some(ImportError::Engine(QueryError::HelperStopped))
    );
    importer.assert_nothing_left();
    // The app goes on.
    assert!(convert(&importer, file).is_ok());
}

#[test]
fn two_imports_run_at_once_without_seeing_each_other() {
    let importer = importer();
    let files = ["one", "two"].map(|name| {
        importer.admit_parquet(
            &format!("{name}.parquet"),
            &format!("SELECT i, '{name}' AS label FROM range(100000) numbers(i)"),
        )
    });

    let convert = |file| convert(&importer, file).unwrap();
    let staged = thread::scope(|threads| {
        files
            .map(|file| threads.spawn(move || convert(file)))
            .map(|import| import.join().unwrap())
    });

    let labels = staged.each_ref().map(|staged| {
        query_staged(
            &importer,
            staged,
            "SELECT string_agg(DISTINCT label, ',' ORDER BY label) FROM staged",
        )
    });
    assert_eq!(labels, [Some("one".into()), Some("two".into())]);
    assert_eq!(staged.each_ref().map(StagedDataset::rows), [100_000; 2]);
    assert_eq!(scratch_folders(&importer).len(), 2);
}
