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

    // The parts lie beside the result until it is written. More means that the
    // texts of the file lie there too.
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

/// How many rows and columns a table has.
#[derive(Clone, Copy)]
struct Size {
    rows: u64,
    columns: u64,
}

/// As many cells as the web app takes at most.
const LARGE: Size = Size {
    rows: 1_000_000,
    columns: 20,
};

/// As many cells as [`LARGE`], in as many columns as an import takes.
const WIDE: Size = Size {
    rows: 20_000,
    columns: 1_000,
};

/// A text of 21 characters that no other cell has.
fn text_of_cell(number: u64) -> String {
    format!("case {:016x}", spread(number))
}

/// Writes a workbook with a header and a cell in every place of its table.
/// `cell` gets the number of the cell and adds it to the row. With
/// `shared_texts`, each cell can name a text of its own by that number.
fn write_large_workbook(
    path: &Path,
    size: Size,
    shared_texts: bool,
    cell: impl Fn(&mut String, u64),
) {
    let mut archive = Archive::new(BufWriter::new(fs::File::create(path).unwrap()));
    for (name, bytes) in frame(std::iter::once("Large")) {
        archive.add(&name, &bytes);
    }
    if shared_texts {
        let num_texts = size.rows * size.columns;
        archive.start("xl/sharedStrings.xml");
        write!(archive, "<sst uniqueCount=\"{num_texts}\">").unwrap();
        for text in 0..num_texts {
            write!(archive, "<si><t>{}</t></si>", text_of_cell(text)).unwrap();
        }
        archive.write_all(b"</sst>").unwrap();
    }
    archive.start("xl/worksheets/sheet1.xml");
    archive.write_all(sheet_start().as_bytes()).unwrap();
    let mut row = String::from("<row>");
    for column in 0..size.columns {
        write!(row, "<c t=\"str\"><v>column {column}</v></c>").unwrap();
    }
    for number in 0..size.rows {
        row.push_str("</row><row>");
        for column in 0..size.columns {
            cell(&mut row, number * size.columns + column);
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
    write_large_workbook(&path, LARGE, false, |row, number| {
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
        LARGE.rows,
    );
}

/// Every cell has a text of its own, so all 20 million stay in memory while
/// the workbook is read.
#[ignore = "run it alone, in a release build"]
#[test]
fn a_large_workbook_of_different_texts_is_imported_in_bounded_memory() {
    let importer = importer();
    let path = importer.files().join("texts.xlsx");
    write_large_workbook(&path, LARGE, true, |row, number| {
        write!(row, "<c t=\"s\"><v>{number}</v></c>").unwrap();
    });

    import_and_report("Workbook of texts", &importer, &path, LARGE.rows);
}

/// Does the same as [`import_and_report`] for a table as wide as [`WIDE`], with
/// a preview before it. Then reads the first rows of the result as the app does,
/// with the memory of an ordinary session.
fn import_and_open(name: &str, importer: &Fixture, path: &Path, num_rows: u64) {
    let preview = inspect(importer, importer.admit(path).unwrap()).unwrap();
    assert_eq!(preview.columns.len() as u64, WIDE.columns);

    let (staged, _) = import_and_report(name, importer, path, num_rows);

    let batches = read_staged(importer, &staged, "SELECT * FROM staged LIMIT 200");

    let shown: usize = batches.iter().map(RecordBatch::num_rows).sum();
    assert_eq!(shown, 200);
    assert_eq!(batches[0].num_columns() as u64, WIDE.columns);
}

/// Takes minutes, and its numbers mean something only when nothing else runs.
/// This is also true of the other tables with as many columns.
#[ignore = "run it alone, in a release build"]
#[test]
fn a_wide_csv_is_imported_and_opened_in_bounded_memory() {
    let importer = importer();
    let path = importer.files().join("wide.csv");
    let mut file = BufWriter::new(fs::File::create(&path).unwrap());
    let names: Vec<_> = (0..WIDE.columns)
        .map(|column| format!("column {column}"))
        .collect();
    writeln!(file, "{}", names.join(",")).unwrap();
    for row in 0..WIDE.rows {
        let cells: Vec<_> = (0..WIDE.columns)
            .map(|column| text_of_cell(row * WIDE.columns + column))
            .collect();
        writeln!(file, "{}", cells.join(",")).unwrap();
    }
    file.flush().unwrap();

    import_and_open("Wide CSV of texts", &importer, &path, WIDE.rows);
}

#[ignore = "run it alone, in a release build"]
#[test]
fn a_wide_workbook_is_imported_and_opened_in_bounded_memory() {
    let importer = importer();
    let path = importer.files().join("wide.xlsx");
    write_large_workbook(&path, WIDE, true, |row, number| {
        write!(row, "<c t=\"s\"><v>{number}</v></c>").unwrap();
    });

    import_and_open("Wide workbook of texts", &importer, &path, WIDE.rows);
}

/// All rows are in one row group, which the engine cannot read at once.
#[ignore = "run it alone, in a release build"]
#[test]
fn a_wide_parquet_file_is_imported_and_opened_in_bounded_memory() {
    const NUM_ROWS: u64 = 40_000;
    let importer = importer();
    let texts: Vec<_> = (0..WIDE.columns)
        .map(|column| {
            let number = format!("hash(i * {} + {column})", WIDE.columns);
            format!("'case ' || lpad(to_hex({number}), 16, '0') AS \"column {column}\"")
        })
        .collect();
    let bytes = importer.parquet_with(
        // The engine has all rows in memory before it writes them.
        Limits {
            memory_bytes: 8 * 1024 * MEBIBYTE,
            helper_memory_bytes: 16 * 1024 * MEBIBYTE,
            ..Limits::for_import()
        },
        &format!(
            "COPY (SELECT {} FROM range({NUM_ROWS}) numbers(i))",
            texts.join(", ")
        ),
        ", ROW_GROUP_SIZE 40960",
    );
    let path = importer.store("wide.parquet", &bytes);

    import_and_open("Wide Parquet of texts", &importer, &path, NUM_ROWS);
}

/// As many cells and as many columns as an import takes.
#[ignore = "run it alone, in a release build"]
#[test]
fn a_workbook_at_both_limits_is_imported_and_opened_in_bounded_memory() {
    let limits = Limits::for_import();
    let size = Size {
        rows: limits.workbook_cells / limits.import_columns,
        columns: limits.import_columns,
    };
    let importer = importer();
    let path = importer.files().join("limits.xlsx");
    write_large_workbook(&path, size, false, |row, number| {
        write!(row, "<c><v>{}</v></c>", spread(number) % 1_000_000_000).unwrap();
    });

    import_and_open("Workbook at both limits", &importer, &path, size.rows);
}
