//! Only a file that was chosen can be read, and only as it was chosen.

use super::*;

#[test]
fn a_handle_that_was_never_issued_opens_nothing() {
    let forged = serde_json::from_str("\"6f1c1f7e-3f0a-4a53-9b0a-0d7f6b0f2a11\"").unwrap();
    assert_eq!(
        convert(&importer(), forged).err(),
        Some(ImportError::HandleUnknown)
    );
}

#[test]
fn a_released_handle_opens_nothing() {
    let importer = importer();
    let sample = sample_parquet(&importer);
    let [released, kept, last] = [0; 3].map(|_| importer.admit(&sample).unwrap());

    importer.release(released);

    let unknown = [Err(ImportError::HandleUnknown); 2];
    assert_eq!(both(&importer, released), unknown);
    assert_eq!(
        importer.source(released).err(),
        Some(ImportError::HandleUnknown)
    );
    assert!(importer.source(kept).is_ok());

    importer.release_all();

    assert_eq!(both(&importer, kept), unknown);
    assert_eq!(both(&importer, last), unknown);
    importer.assert_nothing_left();
}

#[test]
fn a_file_is_admitted_by_its_extension_in_any_letter_case() {
    let importer = importer();
    for (name, format) in [
        ("a.csv", SourceFormat::Csv),
        ("b.CSV", SourceFormat::Csv),
        ("c.Xlsx", SourceFormat::Workbook),
        ("d.parquet", SourceFormat::Parquet),
        ("e.PARQUET", SourceFormat::Parquet),
    ] {
        let file = importer.admit(&importer.store(name, b"text")).unwrap();
        let info = importer.source(file).unwrap();
        assert_eq!((info.name.as_str(), info.length), (name, 4));
        assert_eq!(info.format, format, "{name}");
    }
    for name in ["a.xls", "b.xlsm", "c.parquet.gz", "d.txt", "csv", ".csv"] {
        let admitted = importer.admit(&importer.store(name, b"text"));
        assert_eq!(admitted, Err(ImportError::UnsupportedFormat), "{name}");
    }
}

#[test]
fn a_file_that_cannot_be_read_is_not_admitted() {
    let importer = importer();
    let folder = importer.files().join("folder.csv");
    fs::create_dir(&folder).unwrap();

    let missing = importer.admit(&importer.files().join("missing.csv"));
    let not_a_file = importer.admit(&folder);

    assert_eq!(missing, Err(ImportError::SourceMissing));
    assert_eq!(not_a_file, Err(ImportError::SourceUnreadable));
}

#[cfg(unix)]
#[test]
fn a_file_that_would_block_or_is_closed_to_this_user_is_not_admitted() {
    use nix::sys::stat::Mode;
    use std::os::unix::fs::PermissionsExt;

    let importer = importer();
    let pipe = importer.files().join("pipe.csv");
    nix::unistd::mkfifo(&pipe, Mode::S_IRUSR | Mode::S_IWUSR).unwrap();
    let closed = importer.store("closed.csv", b"text");
    fs::set_permissions(&closed, fs::Permissions::from_mode(0o000)).unwrap();

    for path in [pipe, closed] {
        let admitted = importer.admit(&path);
        assert_eq!(admitted, Err(ImportError::SourceUnreadable), "{path:?}");
    }
}

#[cfg(unix)]
#[test]
fn a_chosen_link_stands_for_the_file_it_named_when_it_was_chosen() {
    let importer = importer();
    let first = importer.store_parquet("first.parquet", "SELECT 1::BIGINT AS id", "");
    let second = importer.store_parquet("second.parquet", "SELECT 2::BIGINT AS other", "");
    let link = importer.files().join("link.parquet");
    std::os::unix::fs::symlink(&first, &link).unwrap();
    let file = importer.admit(&link).unwrap();
    fs::remove_file(&link).unwrap();
    std::os::unix::fs::symlink(&second, &link).unwrap();

    let staged = convert(&importer, file).unwrap();

    assert_eq!(names(&staged), ["id"]);
    assert_eq!(importer.source(file).unwrap().name, "first.parquet");
}

/// Changes a chosen file with `change` and returns how both ways to read it
/// end.
fn after_change(change: impl Fn(&Path)) -> [Result<(), ImportError>; 2] {
    let importer = importer();
    let sample = sample_parquet(&importer);
    let file = importer.admit(&sample).unwrap();
    change(&sample);
    let results = both(&importer, file);
    importer.assert_nothing_left();
    results
}

#[test]
fn a_file_that_changed_since_it_was_chosen_is_refused() {
    let longer = after_change(|file| {
        let bytes = [fs::read(file).unwrap(), vec![0]].concat();
        fs::write(file, bytes).unwrap();
    });
    let newer = after_change(|file| {
        let file = fs::File::options().write(true).open(file).unwrap();
        let time = file.metadata().unwrap().modified().unwrap();
        file.set_modified(time + std::time::Duration::from_secs(1))
            .unwrap();
    });
    let gone = after_change(|file| fs::remove_file(file).unwrap());

    assert_eq!(longer, [Err(ImportError::SourceChanged); 2]);
    assert_eq!(newer, [Err(ImportError::SourceChanged); 2]);
    assert_eq!(gone, [Err(ImportError::SourceMissing); 2]);
}

/// Neither its length nor its time tells the other file apart.
#[cfg(unix)]
#[test]
fn another_file_in_the_place_of_the_chosen_one_is_refused() {
    let replace = |file: &Path, put: &dyn Fn(&Path, &Path)| {
        let time = fs::metadata(file).unwrap().modified().unwrap();
        let other = file.with_file_name("other.blob");
        fs::copy(file, &other).unwrap();
        fs::remove_file(file).unwrap();
        let copy = fs::File::options().write(true).open(&other).unwrap();
        copy.set_modified(time).unwrap();
        put(&other, file);
        assert_eq!(fs::metadata(file).unwrap().modified().unwrap(), time);
    };

    let moved = after_change(|file| {
        replace(file, &|other, file| fs::rename(other, file).unwrap());
    });
    let linked = after_change(|file| {
        replace(file, &|other, file| {
            std::os::unix::fs::symlink(other, file).unwrap();
        });
    });

    assert_eq!(moved, [Err(ImportError::SourceChanged); 2]);
    assert_eq!(linked, [Err(ImportError::SourceChanged); 2]);
}

#[test]
fn a_file_that_changes_during_the_import_is_refused() {
    let importer = importer();
    let file = large_parquet(&importer);
    let job = ImportJob::default();

    let result = thread::scope(|threads| {
        let import = threads.spawn(|| convert_with(&importer, file, &job));
        wait_until("nothing was written", || job.progress().written_bytes > 0);
        // The engine has the file open and reads the old one to its end.
        let path = importer.files().join("large.parquet");
        fs::remove_file(&path).unwrap();
        fs::write(&path, "another file").unwrap();
        import.join().unwrap()
    });

    assert_eq!(result.err(), Some(ImportError::SourceChanged));
    importer.assert_nothing_left();
}

#[test]
fn options_for_another_format_are_refused() {
    let importer = importer();
    let file = importer.admit(&sample_parquet(&importer)).unwrap();
    let job = ImportJob::default();
    for options in [
        ImportOptions::Csv(avandar_query::CsvOptions::default()),
        ImportOptions::Workbook(avandar_query::WorkbookOptions::default()),
    ] {
        let preview = importer.inspect(scope("a"), file, &options, &job);
        let staged = importer.convert(scope("a"), file, &options, &job);
        assert_eq!(preview.err(), Some(ImportError::InvalidOptions));
        assert_eq!(staged.err(), Some(ImportError::InvalidOptions));
    }
}

/// Converts a file called `name`, which has one row with the column `id`.
/// Beside it lies "ab.parquet" with two rows and another column.
fn convert_named(name: &str) -> Result<StagedDataset, ImportError> {
    let importer = importer();
    let chosen = importer.store_parquet(name, "SELECT 7::BIGINT AS id", "");
    let other = importer.parquet("COPY (SELECT i AS other FROM range(2) numbers(i))", "");
    fs::write(chosen.with_file_name("ab.parquet"), other).unwrap();
    let file = importer.admit(&chosen).unwrap();

    let preview = inspect(&importer, file)?;
    assert_eq!(columns(&preview.columns), [("id", "BIGINT")], "{name}");
    let rows: usize = preview_batches(preview)
        .iter()
        .map(RecordBatch::num_rows)
        .sum();
    assert_eq!(rows, 1, "{name}");
    let staged = convert(&importer, file)?;
    assert!(chosen.exists(), "the import deleted the chosen file");
    Ok(staged)
}

/// Windows does not allow such a name.
#[cfg(unix)]
#[test]
fn a_file_name_never_reads_another_file() {
    // Beside "a*.parquet" lies "ab.parquet" with other rows, in a folder
    // "country=KE".
    let staged = convert_named("country=KE/a*.parquet").unwrap();
    assert_eq!((staged.rows(), names(&staged)), (1, vec!["id"]));
}

#[cfg(unix)]
#[test]
fn a_file_is_read_whatever_it_or_its_folder_is_called() {
    for name in [
        "a?.parquet",
        "a[b].parquet",
        "[a]*/year=2026/**.parquet",
        "it's \"new\"; SELECT 1 -- .parquet",
        "Datos de Búsqueda/año 🙂 #1%20.parquet",
        "back\\slash$HOME~.parquet",
    ] {
        let staged = convert_named(name).unwrap();
        assert_eq!((staged.rows(), names(&staged)), (1, vec!["id"]), "{name}");
    }
}

/// The engine would take the name for a pattern, and there is no link to give
/// the file another one.
#[cfg(windows)]
#[test]
fn a_name_that_the_engine_takes_for_a_pattern_is_refused() {
    let staged = convert_named("a[b].parquet");
    assert_eq!(staged.err(), Some(ImportError::SourceUnreadable));
}

#[test]
fn a_handle_and_debug_output_do_not_name_the_file() {
    let importer = importer();
    let path = importer.store_parquet(
        "private-name.parquet",
        "SELECT 1::BIGINT AS \"private-column\"",
        "",
    );
    let file = importer.admit(&path).unwrap();

    let sent = serde_json::to_string(&file).unwrap();
    let info = importer.source(file).unwrap();
    let sent_info = serde_json::to_string(&info).unwrap();
    let preview = inspect(&importer, file).unwrap();
    let staged = convert(&importer, file).unwrap();

    assert_eq!(sent.len(), 38, "{sent}");
    assert_eq!(info.name, "private-name.parquet");
    assert!(!sent_info.contains("files"), "{sent_info}");
    for text in [
        format!("{info:?}"),
        format!("{:?}", importer.importer),
        format!("{preview:?} {:?}", preview.columns),
        format!("{staged:?} {:?}", staged.columns()),
    ] {
        assert!(!text.contains("private-"), "{text}");
        assert!(!text.contains("scratch"), "{text}");
    }
}
