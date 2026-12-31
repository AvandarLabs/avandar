//! How much memory, scratch space and time a large import takes.

use std::{
    fmt::Write as _,
    io::{BufWriter, Write},
};

use super::{
    workbook_files::{Archive, SHEET_END, frame, sheet_start, spread},
    *,
};

const MEBIBYTE: u64 = 1024 * 1024;

/// Writes a CSV of at least `length` bytes with text, numbers, dates and quoted
/// cells, and returns how many rows it has. Some notes have three lines, and
/// the second one looks like a row.
fn write_large_csv(path: &Path, length: u64) -> u64 {
    let mut file = BufWriter::new(fs::File::create(path).unwrap());
    let mut written = 0;
    let mut num_rows: u64 = 0;
    writeln!(file, "case_id,city,visited_on,seen_at,temperature,notes").unwrap();
    while written < length {
        let ending = if num_rows.is_multiple_of(1000) {
            "\n7,City 7,2026-01-01,2026-01-01 07:07:00,37.7,sent home\nlater"
        } else {
            "sent home"
        };
        let row = format!(
            "{num_rows},City {},{}-{:02}-{:02},2026-01-01 {:02}:{:02}:00,{}.{},\
             \"seen by \"\"{:x}\"\", then {ending}\"\n",
            num_rows % 5000,
            2000 + num_rows % 27,
            1 + num_rows % 12,
            1 + num_rows % 28,
            num_rows % 24,
            num_rows % 60,
            35 + num_rows % 7,
            num_rows % 10,
            // Otherwise the text compresses to nothing.
            spread(num_rows),
        );
        file.write_all(row.as_bytes()).unwrap();
        written += row.len() as u64;
        num_rows += 1;
    }
    file.flush().unwrap();
    num_rows
}

/// Takes minutes and 2 GB of disk space, and its numbers mean something only
/// when nothing else runs.
#[ignore = "run it alone, in a release build"]
#[test]
fn a_large_csv_is_imported_in_bounded_memory() {
    const FILE_BYTES: u64 = 1_000_000_000;
    let importer = importer();
    let path = importer.files().join("large.csv");
    let num_rows = write_large_csv(&path, FILE_BYTES);

    let (staged, usage) = import_and_report("CSV", &importer, &path, num_rows);

    // More means that the engine keeps the whole file before it writes.
    let most_scratch = staged.length() / MEBIBYTE + 256;
    assert!(usage.peak_scratch_mebibytes < most_scratch);
}

/// Imports a file, prints what that took, and checks that every row arrived
/// within the limits.
fn import_and_report(
    name: &str,
    importer: &Fixture,
    path: &Path,
    num_rows: u64,
) -> (StagedDataset, common::Usage) {
    let limits = Limits::for_import();
    let file = importer.admit(path).unwrap();
    let helper = || {
        let process = common::own_helpers_in(importer.root.path()).pop()?;
        Some((process.parse().ok()?, scratch_folders(importer).pop()?))
    };

    let (staged, usage) = common::measured(helper, || convert(importer, file));

    common::report(name, fs::metadata(path).unwrap().len(), limits, &usage);
    let staged = staged.unwrap();
    println!("{num_rows} rows, result {} MiB", staged.length() / MEBIBYTE);
    assert_eq!(staged.rows(), num_rows);
    assert!(usage.peak_footprint_mebibytes > 0, "nothing was measured");
    assert!(usage.peak_footprint_mebibytes < limits.helper_memory_bytes / MEBIBYTE);
    (staged, usage)
}

/// As many cells as the web app takes at most.
const LARGE_ROWS: u64 = 1_000_000;
const LARGE_COLUMNS: u64 = 20;

/// Writes a workbook with a header and a cell in every place of a large table.
/// `cell` gets the number of the cell and adds it to the row.
fn write_large_workbook(path: &Path, shared_texts: bool, cell: impl Fn(&mut String, u64)) {
    let mut archive = Archive::new(BufWriter::new(fs::File::create(path).unwrap()));
    for (name, bytes) in frame(std::iter::once("Large")) {
        archive.add(&name, &bytes);
    }
    if shared_texts {
        let num_texts = LARGE_ROWS * LARGE_COLUMNS;
        archive.start("xl/sharedStrings.xml");
        write!(archive, "<sst uniqueCount=\"{num_texts}\">").unwrap();
        for text in 0..num_texts {
            write!(archive, "<si><t>case {:016x}</t></si>", spread(text)).unwrap();
        }
        archive.write_all(b"</sst>").unwrap();
    }
    archive.start("xl/worksheets/sheet1.xml");
    archive.write_all(sheet_start().as_bytes()).unwrap();
    let mut row = String::from("<row>");
    for column in 0..LARGE_COLUMNS {
        write!(row, "<c t=\"str\"><v>column {column}</v></c>").unwrap();
    }
    for number in 0..LARGE_ROWS {
        row.push_str("</row><row>");
        for column in 0..LARGE_COLUMNS {
            cell(&mut row, number * LARGE_COLUMNS + column);
        }
        archive.write_all(row.as_bytes()).unwrap();
        row.clear();
    }
    write!(archive, "</row>{SHEET_END}").unwrap();
    archive.finish().flush().unwrap();
}

/// Takes minutes, and its numbers mean something only when nothing else runs.
#[ignore = "run it alone, in a release build"]
#[test]
fn a_large_workbook_of_numbers_and_dates_is_imported_in_bounded_memory() {
    let importer = importer();
    let path = importer.files().join("numbers.xlsx");
    write_large_workbook(&path, false, |row, number| {
        let digits = spread(number);
        match number % 3 {
            0 => write!(row, "<c><v>{}</v></c>", digits % 1_000_000_000),
            1 => write!(row, "<c><v>{}.{}</v></c>", digits % 180, digits % 1_000_003),
            _ => write!(row, "<c s=\"1\"><v>{}</v></c>", 36_526 + digits % 10_000),
        }
        .unwrap();
    });

    import_and_report(
        "Workbook of numbers and dates",
        &importer,
        &path,
        LARGE_ROWS,
    );
}

/// Every cell has a text of its own, so all 20 million stay in memory while
/// the workbook is read.
#[ignore = "run it alone, in a release build"]
#[test]
fn a_large_workbook_of_different_texts_is_imported_in_bounded_memory() {
    let importer = importer();
    let path = importer.files().join("texts.xlsx");
    write_large_workbook(&path, true, |row, number| {
        write!(row, "<c t=\"s\"><v>{number}</v></c>").unwrap();
    });

    import_and_report("Workbook of texts", &importer, &path, LARGE_ROWS);
}
